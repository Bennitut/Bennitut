// Erinnerungen beim Betriebssystem planen (Backlog V5.7 Teil 2). Was die App für die nächsten Tage plant
// (`plannedReminders` in lib/reminders.ts), wird mit dem verglichen, was schon beim Betriebssystem liegt: Nur Geändertes
// wird abgesagt bzw. neu geplant – über die feste Kennung und einen Fingerabdruck aus Zeitpunkt, Bildschirm, Titel und
// Text, den jede Benachrichtigung in ihren Daten mitbekommt. So bleibt der Vergleich unabhängig davon, wie iOS oder
// Android den Auslöser zurückgeben. Dazu das Einstellen im Profil (Schalter, Uhrzeiten in Schritten, Wochentage).
// Ohne native Module, damit alles in test/ läuft; das Planen selbst steht in lib/notifications.ts.
import { addDays } from "./dates";
import { REMINDER_ID_PREFIX, type PlannedReminder, type ReminderSettings, type WaterReminder, type Weekday } from "./reminders";
import { MEAL_TYPES, type MealType } from "./types";

/** Ob die App Mitteilungen zeigen darf: erlaubt, abgelehnt oder noch nicht gefragt. */
export type NotificationPermission = "granted" | "denied" | "undetermined";

/** Was beim Betriebssystem liegt – so, wie es `getAllScheduledNotificationsAsync` zurückgibt (nur, was wir lesen). */
export interface ScheduledRequest {
  identifier: string;
  content: { title?: string | null; body?: string | null; data?: Record<string, unknown> | null };
}

/** Eine schon geplante Erinnerung: Kennung, Fingerabdruck und Zeitpunkt beim Planen (null, wenn fehlt oder unlesbar). */
export interface ScheduledReminder {
  id: string;
  fingerprint: string | null;
  /** Zeitpunkt in ms seit 1970. */
  at: number | null;
}

/**
 * So lange bleibt eine fällige Erinnerung stehen, die das Betriebssystem noch nicht gezeigt hat: Android stellt ohne die
 * Erlaubnis für genaue Wecker mitunter ein paar Minuten später zu. Was älter ist, hängt fest und wird abgesagt.
 */
const DUE_GRACE_MS = 60 * 60_000;

export interface ReminderChanges {
  /** Kennungen, die abgesagt werden – auch die, die gleich mit neuem Inhalt wieder geplant werden. */
  cancel: string[];
  schedule: PlannedReminder[];
}

/**
 * Alles, was eine Benachrichtigung ausmacht: ändert sich eines davon, wird sie neu geplant. Dazu der Zeitpunkt selbst –
 * das Betriebssystem merkt ihn sich absolut; nach einem Wechsel der Zeitzone (Reise) käme „12:30“ sonst zur alten Zeit.
 */
export function reminderFingerprint(r: PlannedReminder): string {
  return JSON.stringify([r.date, r.time, reminderDate(r).getTime(), r.url, r.title, r.body]);
}

/**
 * Inhalt für `scheduleNotificationAsync`: Titel und Text, in den Daten der Bildschirm für den Tipp, der Fingerabdruck und
 * der Zeitpunkt.
 */
export function reminderContent(r: PlannedReminder): {
  title: string;
  body: string;
  data: { url: PlannedReminder["url"]; fingerprint: string; at: number };
} {
  return { title: r.title, body: r.body, data: { url: r.url, fingerprint: reminderFingerprint(r), at: reminderDate(r).getTime() } };
}

/** Kalendertag und Uhrzeit in Ortszeit als Zeitpunkt (für den Auslöser `DATE`). */
export function reminderDate(r: Pick<PlannedReminder, "date" | "time">): Date {
  const [y, m, d] = r.date.split("-").map(Number);
  const [hours, minutes] = r.time.split(":").map(Number);
  return new Date(y!, m! - 1, d!, hours!, minutes!);
}

/** Nur unsere Erinnerungen (Kennung mit `REMINDER_ID_PREFIX`), jede Kennung einmal – andere Benachrichtigungen bleiben. */
export function scheduledReminders(requests: readonly ScheduledRequest[]): ScheduledReminder[] {
  const found = new Map<string, ScheduledReminder>();
  for (const { identifier, content } of requests) {
    if (!identifier.startsWith(REMINDER_ID_PREFIX) || found.has(identifier)) continue;
    const fingerprint = content.data?.fingerprint;
    const at = content.data?.at;
    found.set(identifier, {
      id: identifier,
      fingerprint: typeof fingerprint === "string" ? fingerprint : null,
      at: typeof at === "number" && Number.isFinite(at) ? at : null,
    });
  }
  return [...found.values()];
}

/**
 * Was sich beim Betriebssystem ändern muss: absagen, was nicht mehr geplant ist oder anders aussieht, und planen, was
 * fehlt oder anders aussieht. Anderes als unsere Erinnerungen bleibt unberührt. Mit `now` bleiben gerade fällige
 * Erinnerungen stehen, die das Betriebssystem noch zeigen wird (`plannedReminders` kennt nur, was noch kommt); ohne
 * `now` – alles ausgeschaltet – wird auch Fälliges abgesagt.
 */
export function reminderChanges(planned: readonly PlannedReminder[], scheduled: readonly ScheduledReminder[], now?: Date): ReminderChanges {
  const wanted = new Map(planned.map((r) => [r.id, reminderFingerprint(r)]));
  const existing = new Map<string, ScheduledReminder>();
  for (const s of scheduled) if (s.id.startsWith(REMINDER_ID_PREFIX) && !existing.has(s.id)) existing.set(s.id, s);
  const due = (s: ScheduledReminder) => now !== undefined && s.at !== null && s.at <= now.getTime() && s.at > now.getTime() - DUE_GRACE_MS;
  const cancel = [...existing.values()].filter((s) => wanted.get(s.id) !== s.fingerprint && (wanted.has(s.id) || !due(s))).map((s) => s.id);
  const schedule = planned.filter((r) => existing.get(r.id)?.fingerprint !== wanted.get(r.id));
  return { cancel, schedule };
}

/** Ein Tipp auf eine Benachrichtigung, wie ihn expo-notifications meldet (`NotificationResponse`, nur was wir lesen). */
export interface NotificationTap {
  actionIdentifier: string;
  notification: {
    /** Wann das Betriebssystem die Benachrichtigung gezeigt hat (ms seit 1970). */
    date: number;
    request: { identifier: string; content: { data?: Record<string, unknown> | null } };
  };
}

/** Die Bildschirme, die ein Tipp auf eine Erinnerung öffnen darf: „Heute“, die Einkaufsliste und der Vorrat. */
const TAP_TARGETS: readonly PlannedReminder["url"][] = ["/", "/shopping", "/pantry"];

/**
 * Welchen Bildschirm ein Tipp öffnet (Backlog V5.7 Teil 3): den aus den Daten der Erinnerung (`reminderContent`), aber
 * nur einen der drei aus `TAP_TARGETS` – die Daten kommen vom Betriebssystem zurück und werden deshalb geprüft. Andere
 * Aktionen als der Tipp selbst (`defaultAction`, bei expo-notifications `DEFAULT_ACTION_IDENTIFIER`) und
 * Benachrichtigungen ohne unsere Kennung öffnen nichts.
 */
export function reminderTapTarget(tap: NotificationTap | null | undefined, defaultAction: string): PlannedReminder["url"] | null {
  if (!tap || tap.actionIdentifier !== defaultAction) return null;
  const { identifier, content } = tap.notification.request;
  if (!identifier.startsWith(REMINDER_ID_PREFIX)) return null;
  const url = content.data?.url;
  return TAP_TARGETS.find((target) => target === url) ?? null;
}

/**
 * Für lib/notifications.ts: öffnet den Bildschirm zu einem Tipp und gibt zurück, ob es einer unserer war. Denselben Tipp
 * (Kennung und Zeitpunkt des Zeigens) öffnet es nur einmal – nach einem Start aus der Benachrichtigung kann er sowohl
 * als letzter Tipp (`getLastNotificationResponse`) als auch über den Listener ankommen.
 */
export function reminderTapHandler(open: (url: PlannedReminder["url"]) => void, defaultAction: string): (tap: NotificationTap | null | undefined) => boolean {
  let last: string | null = null;
  return (tap) => {
    const url = reminderTapTarget(tap, defaultAction);
    if (url === null || !tap) return false;
    const key = `${tap.notification.request.identifier}@${tap.notification.date}`;
    if (key === last) return false;
    last = key;
    open(url);
    return true;
  };
}

/**
 * Bildschirme mit Eingaben, die ein Tipp auf eine Erinnerung nicht schließt: Ein halb eingetipptes Rezept, ein laufender
 * Import, der Fragebogen, die Anmeldung und eine Nachricht an den Betreiber gingen sonst ohne Rückfrage verloren. Die App
 * kommt dann nur nach vorn, mit dem offenen Bildschirm.
 */
const KEEP_OPEN_ON_TAP: readonly string[] = ["/recipe/edit", "/recipe/import", "/onboarding", "/login", "/contact"];

export function keepOpenOnTap(pathname: string): boolean {
  return KEEP_OPEN_ON_TAP.includes(pathname);
}

/** Schalter im Profil: je Mahlzeit, Einkaufen, Vorrat und Wasser. */
export type ReminderSwitch = MealType | "shopping" | "pantry" | "water";
/** Erinnerungen mit einer Uhrzeit. */
export type TimedSwitch = Exclude<ReminderSwitch, "water">;

const isMeal = (which: ReminderSwitch): which is MealType => (MEAL_TYPES as readonly string[]).includes(which);
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isReminderOn(settings: ReminderSettings, which: ReminderSwitch): boolean {
  return isMeal(which) ? settings.meals[which].on : settings[which].on;
}

/** Ein- oder ausschalten; Uhrzeiten bleiben. Ohne Änderung dieselben Einstellungen (kein neues Speichern). */
export function switchReminder(settings: ReminderSettings, which: ReminderSwitch, on: boolean): ReminderSettings {
  if (isReminderOn(settings, which) === on) return settings;
  if (isMeal(which)) return { ...settings, meals: { ...settings.meals, [which]: { ...settings.meals[which], on } } };
  return { ...settings, [which]: { ...settings[which], on } };
}

/** Uhrzeit („HH:MM“) einer Mahlzeit, des Einkaufens oder des Vorrats; eine ungültige Uhrzeit ändert nichts. */
export function setReminderTime(settings: ReminderSettings, which: TimedSwitch, time: string): ReminderSettings {
  const current = isMeal(which) ? settings.meals[which].time : settings[which].time;
  if (!CLOCK.test(time) || current === time) return settings;
  if (isMeal(which)) return { ...settings, meals: { ...settings.meals, [which]: { ...settings.meals[which], time } } };
  return { ...settings, [which]: { ...settings[which], time } };
}

/** Uhrzeiten im Profil ändern sich in Viertelstunden. */
export const TIME_STEP_MINUTES = 15;
const LAST_MINUTE = 23 * 60 + 59;

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Uhrzeit um `minutes` verschieben – über Mitternacht hinaus geht es nicht, dann bleibt sie stehen (Knopf gesperrt). */
export function shiftTime(time: string, minutes: number): string {
  const shifted = minutesOf(time) + minutes;
  return shifted < 0 || shifted > LAST_MINUTE ? time : clock(shifted);
}

/** Wasser: „von“ oder „bis“ um ganze Stunden verschieben; „von“ bleibt mindestens eine Stunde vor „bis“. */
export function shiftWaterWindow(water: WaterReminder, edge: "from" | "to", hours: number): WaterReminder {
  const from = minutesOf(water.from);
  const to = minutesOf(water.to);
  const moved = (edge === "from" ? from : to) + hours * 60;
  const ok = edge === "from" ? moved >= 0 && moved <= to - 60 : moved <= LAST_MINUTE && moved >= from + 60;
  return ok ? { ...water, [edge]: clock(moved) } : water;
}

/** Ein Montag – von ihm aus zählen die Wochentage (ISO: 1 = Montag … 7 = Sonntag). */
const A_MONDAY = "2027-01-04";

/** Name eines Wochentags in der Sprache der App, kurz („Mo.“) oder lang („Montag“). */
export function weekdayName(weekday: Weekday, language: string, width: "short" | "long" = "short"): string {
  const [y, m, d] = addDays(A_MONDAY, weekday - 1).split("-").map(Number);
  try {
    return new Date(y!, m! - 1, d!).toLocaleDateString(language, { weekday: width });
  } catch {
    return String(weekday);
  }
}

/** Uhrzeit („HH:MM“) im Format der Sprache, etwa „18:30“ bzw. „06:30 PM“; Unlesbares bleibt, wie es ist. */
export function formatClock(time: string, language: string): string {
  if (!CLOCK.test(time)) return time;
  try {
    const minutes = minutesOf(time);
    return new Date(2027, 0, 4, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" });
  } catch {
    return time;
  }
}

/** Für die Zeile „Als Nächstes …“: heute, morgen oder ein späterer Tag. */
export function nextReminderDay(date: string, today: string): "today" | "tomorrow" | "later" {
  return date === today ? "today" : date === addDays(today, 1) ? "tomorrow" : "later";
}
