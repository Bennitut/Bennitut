import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addEntry, emptyDiary, removeWeight, setWeight } from "../src/lib/diary";
import type { DiaryEntry } from "../src/lib/types";
import { isMeal, isWater, waterEntry } from "../src/lib/water";
import {
  KG_PER_LB,
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  defaultWeightUnit,
  formatWeight,
  formatWeightChange,
  isWeight,
  isWeightUnit,
  kgToLb,
  lbToKg,
  parseWeight,
  readWeightKg,
  stepWeightDay,
  weightAxis,
  weightBackup,
  weightEntry,
  weightToSave,
  weightOfDay,
  weightSeries,
} from "../src/lib/weight";

// Gewicht und Fortschritt (Backlog V5.6): Jedes Wiegen ist ein Eintrag im Tagebuch – so wird es für immer gespeichert,
// gesichert und gleicht sich ab wie Mahlzeiten und Wasser. Je Tag zählt ein Wert; gespeichert wird in kg.

const DAY = "2026-12-31";
const meal: DiaryEntry = {
  id: "m1",
  date: DAY,
  time: "12:30",
  title: "Linsen-Bolognese",
  nutrients: { kcal: 600, protein: 30, carbs: 70, fat: 15 },
  source: "plan",
  updatedAt: "2026-12-31T03:30:00.000Z",
};
const weighed = (id: string, date: string, kg: number, updatedAt: string, time = "07:10"): DiaryEntry => ({ ...weightEntry(id, date, time, kg), updatedAt });

describe("Gewicht – Einträge im Tagebuch (V5.6)", () => {
  it("legt ein Wiegen als Eintrag ohne Nährwerte an, mit Gewicht in kg und einem Titel, den auch ältere Fassungen lesen", () => {
    assert.deepEqual(weightEntry("g1", DAY, "07:10", 72.5), {
      id: "g1",
      date: DAY,
      time: "07:10",
      title: "⚖️ 72.5 kg",
      nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      source: "gewicht",
      weight: 72.5,
    });
  });

  it("unterscheidet Gewicht von Mahlzeiten und Wasser – es zählt nie als Mahlzeit", () => {
    const weight = weightEntry("g1", DAY, "07:10", 72.5);
    const glass = waterEntry("w1", DAY, "08:00", 250);
    assert.equal(isWeight(weight), true);
    assert.equal(isMeal(weight), false);
    assert.equal(isWater(weight), false);
    assert.equal(isWeight(glass), false);
    assert.equal(isWeight(meal), false);
    assert.equal(isMeal(meal), true);
  });

  it("nimmt als Gewicht kg von 20 bis 400 an, auf 0,01 kg gerundet", () => {
    assert.equal(WEIGHT_MIN_KG, 20);
    assert.equal(WEIGHT_MAX_KG, 400);
    assert.equal(readWeightKg(72.5), 72.5);
    assert.equal(readWeightKg(20), 20);
    assert.equal(readWeightKg(400), 400);
    assert.equal(readWeightKg(72.555), 72.56);
    assert.equal(readWeightKg(72.761), 72.76);
    for (const broken of [19.99, 400.01, 0, -70, Number.NaN, Number.POSITIVE_INFINITY, "72,5", "72.5", null, undefined]) {
      assert.equal(readWeightKg(broken), null, String(broken));
    }
  });
});

describe("Gewicht – kg oder lb (V5.6)", () => {
  it("rechnet mit 1 lb = 0,45359237 kg", () => {
    assert.equal(KG_PER_LB, 0.45359237);
    assert.ok(Math.abs(kgToLb(100) - 220.46226) < 1e-5);
    assert.ok(Math.abs(lbToKg(220.46226218) - 100) < 1e-6);
  });

  it("liest Eingaben mit Komma oder Punkt in der gewählten Einheit und speichert kg", () => {
    assert.equal(parseWeight("72,5", "kg"), 72.5);
    assert.equal(parseWeight(" 72.5 ", "kg"), 72.5);
    assert.equal(parseWeight("72", "kg"), 72);
    assert.equal(parseWeight("160,4", "lb"), 72.76);
    assert.equal(parseWeight("160.4", "lb"), 72.76);
    for (const broken of ["", "abc", "72,5,1", "7,25", "725", "1e2", "-72", "72 kg"]) assert.equal(parseWeight(broken, "kg"), null, broken);
    assert.equal(parseWeight("40", "lb"), null, "40 lb sind weniger als 20 kg");
    assert.equal(parseWeight("900", "lb"), null, "900 lb sind mehr als 400 kg");
  });

  it("zeigt höchstens eine Nachkommastelle im Zahlenformat der Sprache", () => {
    assert.equal(formatWeight(72.5, "kg", "de"), "72,5");
    assert.equal(formatWeight(72.5, "kg", "en"), "72.5");
    assert.equal(formatWeight(72, "kg", "de"), "72");
    assert.equal(formatWeight(72.76, "kg", "de"), "72,8");
    assert.equal(formatWeight(72.76, "lb", "en"), "160.4");
  });

  it("kommt in lb wie in kg ohne Rundungsfehler hin und zurück: Was man eintippt, zeigt die App wieder", () => {
    for (let tenth = 450; tenth <= 8800; tenth++) {
      const lb = tenth / 10;
      const text = formatWeight(parseWeight(String(lb), "lb")!, "lb", "en");
      assert.equal(text, String(lb), `${lb} lb`);
    }
    for (let tenth = 200; tenth <= 4000; tenth++) {
      const kg = tenth / 10;
      assert.equal(formatWeight(parseWeight(String(kg), "kg")!, "kg", "en"), String(kg), `${kg} kg`);
    }
  });

  it("nimmt Pfund nur, wo man das Körpergewicht so angibt (USA, Liberia, Myanmar), sonst kg", () => {
    assert.equal(defaultWeightUnit("US"), "lb");
    assert.equal(defaultWeightUnit("us"), "lb");
    assert.equal(defaultWeightUnit("LR"), "lb");
    assert.equal(defaultWeightUnit("MM"), "lb");
    for (const region of ["DE", "AT", "CH", "GB", "FR", "", null, undefined]) assert.equal(defaultWeightUnit(region), "kg", String(region));
  });

  it("kennt als Einheit nur kg und lb", () => {
    assert.equal(isWeightUnit("kg"), true);
    assert.equal(isWeightUnit("lb"), true);
    for (const other of ["st", "KG", "", null, 1]) assert.equal(isWeightUnit(other), false, String(other));
  });
});

describe("Gewicht – Wert eines Tages und Verlauf (V5.6)", () => {
  it("nimmt je Tag den zuletzt eingetragenen Wert (neuester Zeitpunkt, dann spätere Uhrzeit, dann Kennung)", () => {
    const entries = [
      weighed("g1", DAY, 73.1, "2026-12-30T22:10:00.000Z", "07:10"),
      meal,
      weighed("g2", DAY, 72.8, "2026-12-31T06:00:00.000Z", "06:55"),
      weighed("g0", "2026-12-30", 73.4, "2026-12-31T07:00:00.000Z"),
    ];
    const day = weightOfDay(entries, DAY);
    assert.equal(day.kg, 72.8);
    assert.equal(day.last?.id, "g2");
    assert.deepEqual(day.all.map((e) => e.id).sort(), ["g1", "g2"]);
    const tie = [weighed("a", DAY, 70, "2026-12-31T06:00:00.000Z", "07:00"), weighed("b", DAY, 71, "2026-12-31T06:00:00.000Z", "07:30")];
    assert.equal(weightOfDay(tie, DAY).last?.id, "b");
  });

  it("ohne Gewicht an dem Tag: kein Wert", () => {
    assert.deepEqual(weightOfDay([meal], DAY), { kg: null, last: null, all: [] });
  });

  it("liefert den Verlauf mit einem Wert je Tag, älteste zuerst – auf Wunsch nur von … bis", () => {
    const entries = [
      weighed("g3", "2026-12-31", 72.4, "2026-12-31T06:00:00.000Z"),
      weighed("g1", "2026-12-01", 74, "2026-12-01T06:00:00.000Z"),
      weighed("g2", "2026-12-15", 73.2, "2026-12-15T06:00:00.000Z"),
      weighed("g2b", "2026-12-15", 73.0, "2026-12-15T19:00:00.000Z", "20:00"),
      meal,
      waterEntry("w1", "2026-12-20", "08:00", 250),
    ];
    assert.deepEqual(weightSeries(entries), [
      { date: "2026-12-01", kg: 74 },
      { date: "2026-12-15", kg: 73 },
      { date: "2026-12-31", kg: 72.4 },
    ]);
    assert.deepEqual(weightSeries(entries, "2026-12-10", "2026-12-30"), [{ date: "2026-12-15", kg: 73 }]);
    assert.deepEqual(weightSeries([meal]), []);
  });
});

describe("Gewicht eintragen und löschen (V5.6)", () => {
  const NOW = new Date("2026-12-31T06:10:00.000Z");
  const LATER = new Date("2026-12-31T19:00:00.000Z");

  it("trägt das Gewicht eines Tages als neuen Eintrag ein, zum Hochladen vorgemerkt", () => {
    const state = setWeight(addEntry(emptyDiary(), meal), "g1", DAY, "07:10", 72.5, NOW);
    const entry = state.entries.find((e) => e.id === "g1");
    assert.deepEqual(entry, { ...weightEntry("g1", DAY, "07:10", 72.5), updatedAt: NOW.toISOString() });
    assert.deepEqual(state.pending, ["m1", "g1"]);
  });

  it("ersetzt den Wert eines Tages, statt einen zweiten anzulegen – dieselbe Kennung, neuer Zeitpunkt", () => {
    let state = setWeight(emptyDiary(), "g1", DAY, "07:10", 72.5, NOW);
    state = { ...state, pending: [] };
    state = setWeight(state, "g-neu", DAY, "21:00", 72.9, LATER);
    assert.deepEqual(
      state.entries.map((e) => [e.id, e.time, e.weight, e.title, e.updatedAt]),
      [["g1", "21:00", 72.9, "⚖️ 72.9 kg", LATER.toISOString()]],
    );
    assert.deepEqual(state.pending, ["g1"]);
    assert.deepEqual(state.deleted, []);
  });

  it("räumt dabei weitere Werte desselben Tages (etwa von einem zweiten Gerät ohne Verbindung) mit Löschmarke weg", () => {
    let state = addEntry(emptyDiary(), weighed("a", DAY, 73, "2026-12-31T05:00:00.000Z"), NOW);
    state = addEntry(state, weighed("b", DAY, 72, "2026-12-31T05:30:00.000Z"), NOW);
    state = addEntry(state, weighed("c", "2026-12-30", 73.5, "2026-12-30T05:30:00.000Z"), NOW);
    state = setWeight({ ...state, pending: [] }, "neu", DAY, "07:10", 72.6, LATER);
    const today = state.entries.filter((e) => e.date === DAY);
    assert.equal(today.length, 1);
    assert.equal(today[0]!.weight, 72.6);
    assert.equal(state.entries.find((e) => e.id === "c")?.weight, 73.5, "andere Tage bleiben");
    assert.equal(state.deleted.length, 1);
    assert.deepEqual(state.pending.sort(), [today[0]!.id, state.deleted[0]!.id].sort());
  });

  it("nimmt kein Gewicht außerhalb von 20 bis 400 kg an – das Tagebuch bleibt, wie es war", () => {
    const state = addEntry(emptyDiary(), meal);
    assert.equal(setWeight(state, "g1", DAY, "07:10", 19, NOW), state);
    assert.equal(setWeight(state, "g1", DAY, "07:10", Number.NaN, NOW), state);
    assert.equal(setWeight(state, "g1", DAY, "07:10", 401, NOW), state);
  });

  it("speichert ein gerundetes Gewicht (0,01 kg)", () => {
    const state = setWeight(emptyDiary(), "g1", DAY, "07:10", lbToKg(160.4), NOW);
    assert.equal(state.entries[0]!.weight, 72.76);
  });

  it("löscht das Gewicht eines Tages mit Löschmarke, Mahlzeiten und andere Tage bleiben", () => {
    let state = addEntry(emptyDiary(), meal, NOW);
    state = setWeight(state, "g1", DAY, "07:10", 72.5, NOW);
    state = setWeight(state, "g0", "2026-12-30", "07:10", 72.9, NOW);
    state = removeWeight({ ...state, pending: [] }, DAY, LATER);
    assert.deepEqual(state.entries.map((e) => e.id), ["g0", "m1"]);
    assert.deepEqual(state.deleted, [{ id: "g1", deletedAt: LATER.toISOString() }]);
    assert.deepEqual(state.pending, ["g1"]);
    assert.equal(removeWeight(state, "2026-12-29", LATER), state, "ohne Gewicht an dem Tag ändert sich nichts");
  });
});

describe("Gewicht – Kurve und Eintragen in der App (V5.6 Teil 2)", () => {
  it("Achse in ganzen kg: vom abgerundeten kleinsten bis zum aufgerundeten größten Wert", () => {
    assert.deepEqual(weightAxis([70.2, 75.6, 72], "kg"), { lo: 70, hi: 76 });
  });

  it("Achse mit mindestens 2 kg bzw. 4 lb um die Mitte der Werte – kleine Schwankungen sehen nicht wie große aus", () => {
    assert.deepEqual(weightAxis([72.3, 72.8], "kg"), { lo: 71, hi: 74 }, "Mitte 72,55 – die Achse 71 bis 74 hat ihre Mitte bei 72,5");
    assert.deepEqual(weightAxis([72], "kg"), { lo: 71, hi: 73 }, "ein Wert steht in der Mitte");
    assert.deepEqual(weightAxis([72.5], "kg"), { lo: 71, hi: 74 }, "auch ein Wert mit Nachkommastelle");
    assert.deepEqual(weightAxis([160.4], "lb"), { lo: 158, hi: 163 });
    assert.equal(weightAxis([], "kg"), null);
  });

  it("Änderung mit Vorzeichen in der gewählten Einheit, eine Nachkommastelle", () => {
    assert.equal(formatWeightChange(-0.8, "kg", "de"), "−0,8");
    assert.equal(formatWeightChange(1.25, "kg", "en"), "+1.3");
    assert.equal(formatWeightChange(-0.5, "lb", "en"), "−1.1");
    assert.equal(formatWeightChange(0.02, "kg", "de"), "±0", "weniger als 0,05 ist keine Änderung");
  });

  it("Speichern: ein unverändertes Feld speichert nichts – auch wenn die Anzeige mit einer Nachkommastelle rundet", () => {
    assert.deepEqual(weightToSave("72,5", "kg", 72.45, false), { kind: "unchanged" }, "sonst würde aus 72,45 kg 72,5 kg");
    assert.deepEqual(weightToSave("159,8", "lb", 72.5, false), { kind: "unchanged" }, "sonst würde aus 72,5 kg 72,48 kg");
  });

  it("Speichern: Getipptes wird in kg gespeichert, derselbe Wert wie bisher ändert nichts", () => {
    assert.deepEqual(weightToSave("72,4", "kg", 72.45, true), { kind: "save", kg: 72.4 });
    assert.deepEqual(weightToSave("160", "lb", null, true), { kind: "save", kg: 72.57 });
    assert.deepEqual(weightToSave("72.5", "kg", 72.5, true), { kind: "unchanged" });
  });

  it("Speichern: ein leeres oder unbrauchbares Feld meldet den Bereich", () => {
    assert.deepEqual(weightToSave("7,25", "kg", null, true), { kind: "invalid" });
    assert.deepEqual(weightToSave("", "kg", null, false), { kind: "invalid" });
    assert.deepEqual(weightToSave("abc", "kg", 72.5, true), { kind: "invalid" });
  });

  it("Tag zum Eintragen: einen Tag zurück oder vor, nie nach heute", () => {
    assert.equal(stepWeightDay("2027-01-01", -1, "2027-01-01"), "2026-12-31");
    assert.equal(stepWeightDay("2026-12-31", 1, "2027-01-01"), "2027-01-01");
    assert.equal(stepWeightDay("2027-01-01", 1, "2027-01-01"), "2027-01-01", "nicht in die Zukunft");
    assert.equal(stepWeightDay("2027-01-03", -1, "2027-01-01"), "2027-01-01", "ein Tag nach heute (Uhr umgestellt) springt auf heute");
    assert.equal(stepWeightDay("2000-01-01", -1, "2027-01-01"), "2000-01-01", "nicht vor 2000");
  });
});

// V5.6 Teil 3: Die Karte „⚖️ Gewicht“ sagt, wo das Gewicht liegt. Auf den Server geht es nur mit Konto und der
// Einwilligung in Fassung 2 (lib/diaryBackup.ts); `heldBack`: Gewichte, die der Server laut seiner letzten Antwort für
// diesen Besitzer nicht annimmt (lib/diary.ts, heldBackByServer) – etwa ein älterer Server.
describe("Gewicht – wo es gesichert ist (V5.6 Teil 3)", () => {
  const signedIn = { server: true, signedIn: true, backup: "on", heldBack: 0 } as const;

  it("bleibt ohne Server auf dem Gerät", () => {
    assert.equal(weightBackup({ ...signedIn, server: false }), "device");
    assert.equal(weightBackup({ server: false, signedIn: false, backup: "unasked", heldBack: 0 }), "device");
  });

  it("bleibt ohne Konto auf dem Gerät – auch wenn das übrige Tagebuch gesichert wird", () => {
    for (const backup of ["on", "off", "unasked"] as const) {
      assert.equal(weightBackup({ ...signedIn, signedIn: false, backup, heldBack: 3 }), "needsAccount", backup);
    }
  });

  it("bleibt mit Konto bis zum Ja zur Sicherung auf dem Gerät", () => {
    assert.equal(weightBackup({ ...signedIn, backup: "unasked" }), "needsConsent");
    assert.equal(weightBackup({ ...signedIn, backup: "off" }), "needsConsent");
  });

  it("wartet mit Konto und Ja, solange der Server es nicht annimmt", () => {
    assert.equal(weightBackup({ ...signedIn, heldBack: 1 }), "waiting");
  });

  it("ist mit Konto und Ja im Konto gesichert", () => {
    assert.equal(weightBackup(signedIn), "account");
  });
});
