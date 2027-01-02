import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_REMINDERS, REMINDER_ID_PREFIX, readReminders, type PlannedReminder } from "../src/lib/reminders";
import {
  TIME_STEP_MINUTES,
  formatClock,
  isReminderOn,
  keepOpenOnTap,
  nextReminderDay,
  reminderChanges,
  reminderContent,
  reminderDate,
  reminderFingerprint,
  reminderTapHandler,
  reminderTapTarget,
  scheduledReminders,
  setReminderTime,
  shiftTime,
  shiftWaterWindow,
  switchReminder,
  weekdayName,
  type NotificationTap,
  type ScheduledRequest,
} from "../src/lib/reminderSchedule";

// Erinnerungen beim Betriebssystem planen (Backlog V5.7 Teil 2): Was die App plant (lib/reminders.ts), wird mit dem
// verglichen, was schon beim Betriebssystem liegt – nur Geändertes wird abgesagt bzw. neu geplant. Dazu das Einstellen
// im Profil: Schalter, Uhrzeiten in Schritten, Wochentage und die Zeile „Als Nächstes …“. Ohne native Module.

function reminder(patch: Partial<PlannedReminder> = {}): PlannedReminder {
  return {
    id: `${REMINDER_ID_PREFIX}meal-2027-01-02-lunch`,
    kind: "meal",
    date: "2027-01-02",
    time: "12:30",
    title: "🍽️ Mittagessen",
    body: "Linsen-Bolognese – schon gegessen? Auf „Heute“ hakst du es ab.",
    url: "/",
    ...patch,
  };
}

/** So, wie das Betriebssystem eine geplante Benachrichtigung zurückgibt (getAllScheduledNotificationsAsync). */
function request(r: PlannedReminder): ScheduledRequest {
  return { identifier: r.id, content: { title: r.title, body: r.body, data: reminderContent(r).data } };
}

const lunch = reminder();
const water = reminder({ id: `${REMINDER_ID_PREFIX}water-2027-01-02-1500`, kind: "water", time: "15:00", title: "💧 Wasser", body: "Zeit für ein Glas Wasser." });

describe("Erinnerungen planen: Vergleich mit dem Betriebssystem", () => {
  it("plant alles, solange beim Betriebssystem noch nichts liegt", () => {
    assert.deepEqual(reminderChanges([lunch, water], []), { cancel: [], schedule: [lunch, water] });
  });

  it("lässt Geplantes, das sich nicht geändert hat, in Ruhe", () => {
    assert.deepEqual(reminderChanges([lunch, water], scheduledReminders([request(lunch), request(water)])), { cancel: [], schedule: [] });
  });

  it("sagt eine Erinnerung ab und plant sie neu, wenn sich Uhrzeit, Titel, Text oder Bildschirm ändern", () => {
    const before = scheduledReminders([request(lunch)]);
    for (const changed of [
      reminder({ time: "13:00" }),
      reminder({ date: "2027-01-03" }),
      reminder({ title: "🍽️ Lunch" }),
      reminder({ body: "Reste von Linsen-Bolognese – schon gegessen? Auf „Heute“ hakst du es ab." }),
      reminder({ url: "/pantry" }),
    ]) {
      assert.deepEqual(reminderChanges([changed], before), { cancel: [lunch.id], schedule: [changed] }, JSON.stringify(changed));
    }
  });

  it("sagt ab, was nicht mehr geplant ist – etwa nach dem Abhaken oder Ausschalten", () => {
    assert.deepEqual(reminderChanges([water], scheduledReminders([request(lunch), request(water)])), { cancel: [lunch.id], schedule: [] });
    assert.deepEqual(reminderChanges([], scheduledReminders([request(lunch), request(water)])), { cancel: [lunch.id, water.id], schedule: [] });
  });

  it("rührt andere Benachrichtigungen der App nicht an", () => {
    const timer: ScheduledRequest = { identifier: "cook-timer-1", content: { title: "⏱", body: "Fertig", data: { url: "/recipe/cook" } } };
    assert.deepEqual(scheduledReminders([timer]), []);
    assert.deepEqual(reminderChanges([], [{ id: "cook-timer-1", fingerprint: null, at: null }]), { cancel: [], schedule: [] });
  });

  it("plant Erinnerungen ohne lesbaren Fingerabdruck neu", () => {
    const old: ScheduledRequest = { identifier: lunch.id, content: { title: lunch.title, body: lunch.body, data: { fingerprint: 3 } } };
    const without: ScheduledRequest = { identifier: water.id, content: { title: water.title, body: water.body, data: null } };
    assert.deepEqual(scheduledReminders([old, without]), [
      { id: lunch.id, fingerprint: null, at: null },
      { id: water.id, fingerprint: null, at: null },
    ]);
    assert.deepEqual(reminderChanges([lunch, water], scheduledReminders([old, without])), { cancel: [lunch.id, water.id], schedule: [lunch, water] });
  });

  it("lässt eine gerade fällige Erinnerung stehen – Android stellt ohne genauen Wecker oft ein paar Minuten später zu", () => {
    // Um 12:33 plant die App 12:30 nicht mehr (nur, was noch kommt); das Betriebssystem hat sie aber noch nicht gezeigt.
    const due = scheduledReminders([request(lunch)]);
    assert.equal(due[0]!.at, new Date(2027, 0, 2, 12, 30).getTime());
    assert.deepEqual(reminderChanges([], due, new Date(2027, 0, 2, 12, 33)), { cancel: [], schedule: [] });
    assert.deepEqual(reminderChanges([water], due, new Date(2027, 0, 2, 13, 29)), { cancel: [], schedule: [water] });
  });

  it("sagt Fälliges ab, wenn es über eine Stunde her ist oder ohne Uhrzeit (alles ausgeschaltet)", () => {
    const due = scheduledReminders([request(lunch)]);
    assert.deepEqual(reminderChanges([], due, new Date(2027, 0, 2, 13, 31)), { cancel: [lunch.id], schedule: [] });
    assert.deepEqual(reminderChanges([], due), { cancel: [lunch.id], schedule: [] });
  });

  it("nimmt eine doppelt gemeldete Kennung nur einmal", () => {
    assert.deepEqual(reminderChanges([], scheduledReminders([request(lunch), request(lunch)])), { cancel: [lunch.id], schedule: [] });
  });

  it("gibt der Benachrichtigung Titel, Text und in den Daten Bildschirm und Fingerabdruck mit", () => {
    const content = reminderContent(reminder({ url: "/shopping" }));
    assert.equal(content.title, lunch.title);
    assert.equal(content.body, lunch.body);
    assert.deepEqual(content.data, {
      url: "/shopping",
      fingerprint: reminderFingerprint(reminder({ url: "/shopping" })),
      at: new Date(2027, 0, 2, 12, 30).getTime(),
    });
    assert.notEqual(reminderFingerprint(lunch), reminderFingerprint(reminder({ body: `${lunch.body} ` })));
  });

  it("plant nach einem Wechsel der Zeitzone neu – der Zeitpunkt beim Betriebssystem gilt absolut", () => {
    const before = process.env.TZ;
    try {
      process.env.TZ = "Asia/Tokyo";
      const planned = scheduledReminders([request(lunch)]);
      assert.deepEqual(reminderChanges([lunch], planned), { cancel: [], schedule: [] });
      process.env.TZ = "Europe/Vienna";
      assert.deepEqual(reminderChanges([lunch], planned), { cancel: [lunch.id], schedule: [lunch] });
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it("rechnet Tag und Uhrzeit in Ortszeit um", () => {
    assert.equal(reminderDate(lunch).getTime(), new Date(2027, 0, 2, 12, 30).getTime());
    assert.equal(reminderDate({ date: "2027-03-28", time: "08:05" }).getTime(), new Date(2027, 2, 28, 8, 5).getTime());
  });
});

describe("Erinnerungen einstellen", () => {
  it("schaltet eine Erinnerung ein und aus, ohne die anderen zu ändern", () => {
    const lunchOn = switchReminder(DEFAULT_REMINDERS, "lunch", true);
    assert.equal(isReminderOn(lunchOn, "lunch"), true);
    assert.equal(isReminderOn(lunchOn, "breakfast"), false);
    assert.equal(lunchOn.meals.lunch.time, DEFAULT_REMINDERS.meals.lunch.time);
    const all = (["breakfast", "dinner", "shopping", "pantry", "water"] as const).reduce((s, which) => switchReminder(s, which, true), lunchOn);
    for (const which of ["breakfast", "lunch", "dinner", "shopping", "pantry", "water"] as const) assert.equal(isReminderOn(all, which), true, which);
    const off = switchReminder(all, "water", false);
    assert.equal(isReminderOn(off, "water"), false);
    assert.equal(off.water.from, DEFAULT_REMINDERS.water.from);
    assert.deepEqual(readReminders(JSON.parse(JSON.stringify(off))), off);
    assert.equal(DEFAULT_REMINDERS.meals.lunch.on, false, "der Standard bleibt unverändert");
  });

  it("gibt dieselben Einstellungen zurück, wenn sich nichts ändert", () => {
    assert.equal(switchReminder(DEFAULT_REMINDERS, "pantry", false), DEFAULT_REMINDERS);
    assert.equal(setReminderTime(DEFAULT_REMINDERS, "dinner", DEFAULT_REMINDERS.meals.dinner.time), DEFAULT_REMINDERS);
  });

  it("setzt die Uhrzeit je Mahlzeit, fürs Einkaufen und für den Vorrat", () => {
    const changed = setReminderTime(setReminderTime(setReminderTime(DEFAULT_REMINDERS, "breakfast", "07:15"), "shopping", "17:45"), "pantry", "20:00");
    assert.equal(changed.meals.breakfast.time, "07:15");
    assert.equal(changed.shopping.time, "17:45");
    assert.equal(changed.shopping.weekday, DEFAULT_REMINDERS.shopping.weekday);
    assert.equal(changed.pantry.time, "20:00");
    assert.equal(setReminderTime(DEFAULT_REMINDERS, "lunch", "25:00"), DEFAULT_REMINDERS, "keine ungültige Uhrzeit");
  });

  it("verschiebt Uhrzeiten in Schritten und bleibt am Rand des Tages stehen", () => {
    assert.equal(TIME_STEP_MINUTES, 15);
    assert.equal(shiftTime("08:00", TIME_STEP_MINUTES), "08:15");
    assert.equal(shiftTime("08:00", -TIME_STEP_MINUTES), "07:45");
    assert.equal(shiftTime("08:10", TIME_STEP_MINUTES), "08:25");
    assert.equal(shiftTime("00:00", -TIME_STEP_MINUTES), "00:00");
    assert.equal(shiftTime("00:10", -TIME_STEP_MINUTES), "00:10");
    assert.equal(shiftTime("23:45", TIME_STEP_MINUTES), "23:45");
    assert.equal(shiftTime("23:30", TIME_STEP_MINUTES), "23:45");
  });

  it("verschiebt beim Wasser „von“ und „bis“ um eine Stunde – „von“ bleibt mindestens eine Stunde vor „bis“", () => {
    const water = { ...DEFAULT_REMINDERS.water, on: true, from: "09:00", to: "19:00" };
    assert.deepEqual(shiftWaterWindow(water, "from", -1), { ...water, from: "08:00" });
    assert.deepEqual(shiftWaterWindow(water, "to", 1), { ...water, to: "20:00" });
    const narrow = { ...water, from: "17:00", to: "18:00" };
    assert.equal(shiftWaterWindow(narrow, "from", 1), narrow);
    assert.equal(shiftWaterWindow(narrow, "to", -1), narrow);
    assert.equal(shiftWaterWindow({ ...water, from: "00:00" }, "from", -1).from, "00:00");
    assert.equal(shiftWaterWindow({ ...water, to: "23:00" }, "to", 1).to, "23:00");
    assert.equal(shiftWaterWindow({ ...water, to: "23:30" }, "to", 1).to, "23:30");
  });

  it("nennt Wochentage ab Montag in der Sprache der App", () => {
    // Kurzformen hängen an der ICU-Fassung („Mo“ oder „Mo.“) – hier nur der Anfang, die langen Namen genau.
    assert.match(weekdayName(1, "de"), /^Mo\.?$/);
    assert.match(weekdayName(6, "de"), /^Sa\.?$/);
    assert.equal(weekdayName(7, "de", "long"), "Sonntag");
    assert.equal(weekdayName(1, "en", "long"), "Monday");
    assert.match(weekdayName(1, "en"), /^Mon/);
    assert.equal(weekdayName(3, "fr", "long"), "mercredi");
    assert.equal(weekdayName(5, "it", "long"), "venerdì");
    assert.equal(weekdayName(2, "es", "long"), "martes");
  });

  it("zeigt Uhrzeiten im Format der Sprache – auf Englisch mit AM und PM", () => {
    assert.equal(formatClock("08:00", "de"), "08:00");
    assert.equal(formatClock("18:30", "de"), "18:30");
    assert.match(formatClock("18:30", "en"), /^0?6:30\sPM$/);
    assert.equal(formatClock("kaputt", "de"), "kaputt");
  });

  it("sagt zur nächsten Erinnerung „heute“, „morgen“ oder den Tag", () => {
    assert.equal(nextReminderDay("2027-01-01", "2027-01-01"), "today");
    assert.equal(nextReminderDay("2027-01-02", "2027-01-01"), "tomorrow");
    assert.equal(nextReminderDay("2027-01-05", "2027-01-01"), "later");
  });
});

describe("Tipp auf die Benachrichtigung (Backlog V5.7 Teil 3)", () => {
  /** So heißt bei expo-notifications der Tipp auf die Benachrichtigung selbst (`DEFAULT_ACTION_IDENTIFIER`). */
  const TAP = "expo.modules.notifications.actions.DEFAULT";

  /** Ein Tipp, wie ihn expo-notifications meldet – für eine geplante Erinnerung mit den Daten aus `reminderContent`. */
  function tap(r: PlannedReminder, patch: { action?: string; date?: number; data?: Record<string, unknown> | null } = {}): NotificationTap {
    return {
      actionIdentifier: patch.action ?? TAP,
      notification: {
        date: patch.date ?? reminderDate(r).getTime(),
        request: { identifier: r.id, content: { data: patch.data === undefined ? reminderContent(r).data : patch.data } },
      },
    };
  }

  it("öffnet für Mahlzeiten und Wasser „Heute“, fürs Einkaufen die Einkaufsliste und für den Vorrat den Vorrat", () => {
    assert.equal(reminderTapTarget(tap(reminder()), TAP), "/");
    assert.equal(reminderTapTarget(tap(reminder({ id: `${REMINDER_ID_PREFIX}water-2027-01-02-1100`, kind: "water", time: "11:00" })), TAP), "/");
    assert.equal(reminderTapTarget(tap(reminder({ id: `${REMINDER_ID_PREFIX}shopping-2027-01-02`, kind: "shopping", url: "/shopping" })), TAP), "/shopping");
    assert.equal(reminderTapTarget(tap(reminder({ id: `${REMINDER_ID_PREFIX}pantry-2027-01-02`, kind: "pantry", url: "/pantry" })), TAP), "/pantry");
  });

  it("öffnet nichts für andere Aktionen als den Tipp selbst", () => {
    assert.equal(reminderTapTarget(tap(reminder(), { action: "com.apple.UNNotificationDismissActionIdentifier" }), TAP), null);
    assert.equal(reminderTapTarget(tap(reminder(), { action: "add-glass" }), TAP), null);
  });

  it("öffnet nichts für Benachrichtigungen, die keine Erinnerung sind (etwa künftige Timer)", () => {
    const other = tap(reminder(), { data: { url: "/shopping" } });
    other.notification.request.identifier = "ft-timer-1";
    assert.equal(reminderTapTarget(other, TAP), null);
  });

  it("geht nur zu den drei Bildschirmen der Erinnerungen – fremde oder kaputte Ziele öffnen nichts", () => {
    for (const url of ["/admin", "/recipe/edit", "https://example.com", "//example.com", "/shopping?x=1", "/pantry/", "", 42, null]) {
      assert.equal(reminderTapTarget(tap(reminder(), { data: { url } }), TAP), null, String(url));
    }
    assert.equal(reminderTapTarget(tap(reminder(), { data: null }), TAP), null);
    assert.equal(reminderTapTarget(tap(reminder(), { data: {} }), TAP), null);
    assert.equal(reminderTapTarget(null, TAP), null);
  });

  it("öffnet denselben Tipp nur einmal – auch wenn er beim Start und über den Listener ankommt", () => {
    const opened: string[] = [];
    const handle = reminderTapHandler((url) => opened.push(url), TAP);
    const shopping = tap(reminder({ id: `${REMINDER_ID_PREFIX}shopping-2027-01-02`, kind: "shopping", url: "/shopping" }));
    assert.equal(handle(shopping), true);
    assert.equal(handle(shopping), false);
    assert.deepEqual(opened, ["/shopping"]);
  });

  it("lässt Bildschirme mit Eingaben offen – Rezept-Editor, Import, Fragebogen, Anmeldung und Kontakt", () => {
    for (const path of ["/recipe/edit", "/recipe/import", "/onboarding", "/login", "/contact"]) assert.equal(keepOpenOnTap(path), true, path);
    for (const path of ["/", "/plan", "/shopping", "/profile", "/settings", "/recipe/linsen_bolognese", "/recipe/cook", "/leftovers", "/legal"]) {
      assert.equal(keepOpenOnTap(path), false, path);
    }
  });

  it("öffnet einen neuen Tipp wieder – auch auf dieselbe Erinnerung, wenn sie neu zugestellt wurde", () => {
    const opened: string[] = [];
    const handle = reminderTapHandler((url) => opened.push(url), TAP);
    const lunch = reminder();
    assert.equal(handle(tap(lunch)), true);
    assert.equal(handle(tap(reminder({ id: `${REMINDER_ID_PREFIX}pantry-2027-01-02`, kind: "pantry", url: "/pantry" }))), true);
    assert.equal(handle(tap(lunch, { date: reminderDate(lunch).getTime() + 86_400_000 })), true);
    assert.equal(handle(tap(lunch, { action: "add-glass" })), false);
    assert.deepEqual(opened, ["/", "/pantry", "/"]);
  });
});
