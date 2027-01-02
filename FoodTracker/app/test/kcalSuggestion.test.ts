import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays } from "../src/lib/dates";
import {
  KCAL_SUGGESTION_MAX_AGE_DAYS,
  acceptKcalSuggestion,
  dailyKcal,
  dismissKcalSuggestion,
  kcalBox,
  kcalSuggestion,
  kcalSuggestionTexts,
  readKcalDismissal,
  recentWeight,
  sameBody,
} from "../src/lib/profile";
import type { Body, DiaryEntry, Settings } from "../src/lib/types";
import type { KcalDone } from "../src/lib/profile";
import { weightEntry } from "../src/lib/weight";

// Vorschlag fürs Kalorienziel (Backlog V5.6 Teil 3b): Weicht das Gewicht im Tagebuch deutlich vom Gewicht im Fragebogen
// ab, schlägt die App vor, das Kalorienziel mit derselben Rechnung neu zu berechnen – nur als Vorschlag mit Knopf, nie
// automatisch. „Deutlich“: mindestens 2 kg bzw. 3 % des Gewichts im Fragebogen, gemessen am Ø der Woche bis zum letzten
// Wiegen (eine einzelne Schwankung löst nichts aus), und das neu berechnete Ziel ist ein anderes.

const TODAY = "2027-01-01";
const BODY: Body = { sex: "w", age: 30, heightCm: 170, weightKg: 70, activity: "mittel" };
/** 2300 kcal: (10 × 70 + 6,25 × 170 − 5 × 30 − 161) × 1,6, auf 50 kcal gerundet. */
const settingsWith = (patch: Partial<Pick<Settings, "body" | "goal" | "kcalPerPersonPerDay">> = {}) => ({
  body: BODY,
  goal: "halten" as const,
  kcalPerPersonPerDay: 2300,
  ...patch,
});
const weighed = (daysAgo: number, kg: number): DiaryEntry => {
  const date = addDays(TODAY, -daysAgo);
  return { ...weightEntry(`g${daysAgo}`, date, "07:00", kg), updatedAt: `${date}T06:00:00.000Z` };
};
const meal: DiaryEntry = {
  id: "m1",
  date: TODAY,
  time: "12:30",
  title: "Linsen-Bolognese",
  nutrients: { kcal: 600, protein: 30, carbs: 70, fat: 15 },
  source: "plan",
};

describe("Kalorienziel – Gewicht zurzeit (V5.6 Teil 3b)", () => {
  it("nimmt den Ø der Tage mit Gewicht in der Woche bis zum letzten Wiegen – ältere Werte zählen nicht", () => {
    // Vor 8 Tagen liegt außerhalb der Woche bis heute; vor 6, 2 und 0 Tagen zählen: (67 + 66 + 65,8) / 3 = 66,27.
    const entries = [weighed(8, 60), weighed(6, 67), meal, weighed(2, 66), weighed(0, 65.8)];
    assert.equal(recentWeight(entries, TODAY), 66.27);
  });

  it("zählt die Woche ab dem letzten Wiegen, auch wenn das ein paar Tage her ist", () => {
    // Letztes Wiegen vor 10 Tagen: die Woche reicht von vor 16 bis vor 10 Tagen.
    assert.equal(recentWeight([weighed(17, 80), weighed(16, 68), weighed(10, 66)], TODAY), 67);
  });

  it("ohne Wiegen in den letzten zwei Wochen gibt es kein Gewicht zurzeit", () => {
    assert.equal(recentWeight([meal], TODAY), null);
    assert.equal(recentWeight([weighed(KCAL_SUGGESTION_MAX_AGE_DAYS + 1, 66)], TODAY), null);
    assert.equal(recentWeight([weighed(KCAL_SUGGESTION_MAX_AGE_DAYS, 66)], TODAY), 66);
  });

  it("übergeht Werte nach heute (etwa von einem Gerät mit falsch gestellter Uhr)", () => {
    const tomorrow = { ...weightEntry("g-1", addDays(TODAY, 1), "07:00", 50), updatedAt: "2027-01-02T06:00:00.000Z" };
    assert.equal(recentWeight([weighed(1, 66), tomorrow], TODAY), 66);
  });
});

describe("Kalorienziel – Vorschlag (V5.6 Teil 3b)", () => {
  it("schlägt bei deutlich weniger Gewicht das neu berechnete Ziel vor – mit ganzen kg wie im Fragebogen", () => {
    const suggestion = kcalSuggestion(settingsWith(), [weighed(4, 66.6), weighed(0, 66.2)], TODAY);
    assert.deepEqual(suggestion, { bodyKg: 70, currentKg: 66.4, newKg: 66, kcal: 2300, newKcal: 2250 });
    assert.equal(suggestion?.newKcal, dailyKcal({ ...BODY, weightKg: 66 }, "halten"));
  });

  it("schlägt auch bei deutlich mehr Gewicht vor und rechnet mit dem Ziel aus dem Fragebogen", () => {
    const suggestion = kcalSuggestion(settingsWith({ goal: "muskelaufbau", kcalPerPersonPerDay: 2550 }), [weighed(0, 74.4)], TODAY);
    assert.deepEqual(suggestion, { bodyKg: 70, currentKg: 74.4, newKg: 74, kcal: 2550, newKcal: dailyKcal({ ...BODY, weightKg: 74 }, "muskelaufbau") });
  });

  it("schlägt nichts vor ohne Körperdaten (Kalorien selbst festgelegt) oder ohne Wiegen", () => {
    assert.equal(kcalSuggestion(settingsWith({ body: null, kcalPerPersonPerDay: 1800 }), [weighed(0, 60)], TODAY), null);
    assert.equal(kcalSuggestion(settingsWith(), [meal], TODAY), null);
  });

  it("schlägt unter 2 kg Unterschied nichts vor", () => {
    assert.equal(kcalSuggestion(settingsWith(), [weighed(0, 68.1)], TODAY), null);
    assert.equal(kcalSuggestion(settingsWith(), [weighed(0, 71.9)], TODAY), null);
  });

  it("verlangt bei viel Gewicht mindestens 3 % Unterschied (bei 120 kg also 3,6 kg)", () => {
    const heavy = settingsWith({ body: { ...BODY, weightKg: 120 }, kcalPerPersonPerDay: dailyKcal({ ...BODY, weightKg: 120 }, "halten") });
    assert.equal(kcalSuggestion(heavy, [weighed(0, 117)], TODAY), null);
    assert.equal(kcalSuggestion(heavy, [weighed(0, 116.4)], TODAY)?.newKg, 116);
  });

  it("löst mit einer einzelnen Schwankung nichts aus – es zählt der Ø der Woche", () => {
    // Ø (69,6 + 69,8 + 66,5) / 3 = 68,63 – nur 1,37 kg unter dem Fragebogen.
    assert.equal(kcalSuggestion(settingsWith(), [weighed(3, 69.6), weighed(1, 69.8), weighed(0, 66.5)], TODAY), null);
  });

  it("schlägt nichts vor, wenn das letzte Wiegen mehr als zwei Wochen her ist", () => {
    assert.equal(kcalSuggestion(settingsWith(), [weighed(KCAL_SUGGESTION_MAX_AGE_DAYS + 1, 60)], TODAY), null);
  });

  it("schlägt nichts vor, wenn die Rechnung dasselbe Ziel ergibt (auf 50 kcal gerundet)", () => {
    // 60 kg wenig aktiv: 1900 kcal – mit 62 kg ebenfalls 1900.
    const light = { ...BODY, weightKg: 60, activity: "wenig" as const };
    assert.equal(dailyKcal(light, "halten"), 1900);
    assert.equal(dailyKcal({ ...light, weightKg: 62 }, "halten"), 1900);
    assert.equal(kcalSuggestion(settingsWith({ body: light, kcalPerPersonPerDay: 1900 }), [weighed(0, 62)], TODAY), null);
  });

  it("plant wie bisher nie unter 1200 kcal – steht das Ziel schon dort, gibt es nichts vorzuschlagen", () => {
    const small: Body = { sex: "w", age: 80, heightCm: 150, weightKg: 45, activity: "wenig" };
    assert.equal(dailyKcal(small, "abnehmen"), 1200);
    const settings = settingsWith({ body: small, goal: "abnehmen", kcalPerPersonPerDay: 1200 });
    assert.equal(kcalSuggestion(settings, [weighed(0, 40)], TODAY), null);
    // Nach oben schlägt sie vor, nach unten höchstens bis 1200.
    assert.equal(kcalSuggestion(settingsWith({ body: small, goal: "abnehmen", kcalPerPersonPerDay: 1300 }), [weighed(0, 40)], TODAY)?.newKcal, 1200);
  });

  it("vergleicht mit dem Ziel, das gerade gilt", () => {
    // Gilt (etwa von einer älteren Fassung) ein anderes Ziel als die Rechnung mit dem Fragebogen, nennt der Vorschlag es.
    assert.equal(kcalSuggestion(settingsWith({ kcalPerPersonPerDay: 2400 }), [weighed(0, 66)], TODAY)?.kcal, 2400);
  });
});

describe("Kalorienziel – Annehmen und „Nein, danke“ (V5.6 Teil 3b)", () => {
  const entries = [weighed(4, 66.6), weighed(0, 66.2)];

  it("übernimmt mit dem Knopf das Gewicht in ganzen kg in den Fragebogen und das neue Ziel – danach kein Vorschlag mehr", () => {
    const settings = settingsWith();
    const suggestion = kcalSuggestion(settings, entries, TODAY);
    assert.ok(suggestion);
    const patch = acceptKcalSuggestion(BODY, suggestion);
    assert.deepEqual(patch, { body: { ...BODY, weightKg: 66 }, kcalPerPersonPerDay: 2250 });
    assert.equal(kcalSuggestion({ ...settings, ...patch }, entries, TODAY), null);
  });

  it("„Nein, danke“ merkt sich beide Gewichte: Erst eine weitere deutliche Änderung fragt wieder", () => {
    const settings = settingsWith();
    const suggestion = kcalSuggestion(settings, entries, TODAY);
    assert.ok(suggestion);
    const dismissed = dismissKcalSuggestion(suggestion);
    assert.deepEqual(dismissed, { bodyKg: 70, kg: 66.4 });
    assert.equal(kcalSuggestion(settings, entries, TODAY, dismissed), null);
    // 1 kg weniger als beim Ablehnen: noch nicht deutlich (bei 70 kg im Fragebogen zählen erst 2,1 kg, also 3 %).
    assert.equal(kcalSuggestion(settings, [weighed(0, 65.4)], TODAY, dismissed), null);
    // 2,4 kg weniger als beim Ablehnen: wieder ein Vorschlag.
    assert.equal(kcalSuggestion(settings, [weighed(0, 64)], TODAY, dismissed)?.newKg, 64);
  });

  it("fragt wieder, wenn sich das Gewicht im Fragebogen seit dem Ablehnen geändert hat", () => {
    const dismissed = { bodyKg: 70, kg: 66.4 };
    const edited = settingsWith({ body: { ...BODY, weightKg: 75 }, kcalPerPersonPerDay: dailyKcal({ ...BODY, weightKg: 75 }, "halten") });
    assert.equal(kcalSuggestion(edited, entries, TODAY, dismissed)?.bodyKg, 75);
  });

  it("erkennt dieselben Körperdaten auch als anderes Objekt – „Rückgängig“ bleibt nach einem Abgleich", () => {
    assert.equal(sameBody({ ...BODY, weightKg: 66 }, { ...BODY, weightKg: 66 }), true);
    assert.equal(sameBody({ ...BODY, weightKg: 66 }, BODY), false);
    assert.equal(sameBody({ ...BODY, age: 31 }, BODY), false);
    assert.equal(sameBody(null, BODY), false);
    assert.equal(sameBody(null, null), true);
  });

  it("liest ein gespeichertes „Nein, danke“ nur mit zwei brauchbaren Gewichten", () => {
    assert.deepEqual(readKcalDismissal({ bodyKg: 70, kg: 66.4 }), { bodyKg: 70, kg: 66.4 });
    assert.equal(readKcalDismissal(null), null);
    assert.equal(readKcalDismissal(undefined), null);
    assert.equal(readKcalDismissal({ bodyKg: 70 }), null);
    assert.equal(readKcalDismissal({ bodyKg: "70", kg: 66.4 }), null);
    assert.equal(readKcalDismissal({ bodyKg: 70, kg: Number.NaN }), null);
    assert.equal(readKcalDismissal({ bodyKg: 70, kg: 900 }), null);
  });
});

describe("Kalorienziel – Texte des Vorschlags (V5.6 Teil 3b)", () => {
  const suggestion = { bodyKg: 70, currentKg: 66.43, newKg: 66, kcal: 2300, newKcal: 2250 };

  it("nennt die Gewichte in kg mit höchstens einer Nachkommastelle im Format der Sprache", () => {
    assert.deepEqual(kcalSuggestionTexts(suggestion, "kg", "de"), { now: "66,4", before: "70", next: "66", unit: "kg", kcal: 2250, current: 2300 });
    assert.equal(kcalSuggestionTexts(suggestion, "kg", "en").now, "66.4");
  });

  it("rechnet für Pfund um – der Fragebogen speichert weiter kg", () => {
    assert.deepEqual(kcalSuggestionTexts(suggestion, "lb", "en"), { now: "146.5", before: "154.3", next: "145.5", unit: "lb", kcal: 2250, current: 2300 });
  });
});

describe("Kalorienziel – was die Karte zeigt (V5.6 Teil 3b)", () => {
  const suggestion = { bodyKg: 70, currentKg: 63.7, newKg: 64, kcal: 2300, newKcal: 2250 };
  const dismissal = { bodyKg: 70, kg: 66.2 };
  const dismissed: KcalDone = { kind: "dismissed", body: BODY, kcal: 2300, dismissal, before: null };
  const accepted: KcalDone = {
    kind: "accepted",
    body: { ...BODY, weightKg: 66 },
    kcal: 2250,
    before: { body: BODY, kcal: 2300, dismissal: null },
  };

  it("zeigt einen neuen Vorschlag vor der Zeile nach „Nein, danke“ – etwa nach einem weiteren deutlich anderen Wiegen", () => {
    assert.deepEqual(kcalBox(suggestion, dismissed, { body: BODY, kcalPerPersonPerDay: 2300 }, dismissal), { kind: "suggestion", suggestion });
  });

  it("zeigt nach „Nein, danke“ die Zeile mit „Rückgängig“, solange Fragebogen, Ziel und das „Nein, danke“ so sind", () => {
    const settings = { body: { ...BODY }, kcalPerPersonPerDay: 2300 };
    assert.deepEqual(kcalBox(null, dismissed, settings, { ...dismissal }), { kind: "dismissed", done: dismissed });
    assert.equal(kcalBox(null, dismissed, { ...settings, body: { ...BODY, weightKg: 68 } }, dismissal), null);
    assert.equal(kcalBox(null, dismissed, { ...settings, kcalPerPersonPerDay: 2350 }, dismissal), null);
    assert.equal(kcalBox(null, dismissed, settings, null), null);
    assert.equal(kcalBox(null, dismissed, settings, { bodyKg: 70, kg: 60 }), null);
  });

  it("zeigt nach dem Knopf die Zeile mit „Rückgängig“ nur, solange Fragebogen und Ziel noch so sind", () => {
    assert.deepEqual(kcalBox(null, accepted, { body: { ...BODY, weightKg: 66 }, kcalPerPersonPerDay: 2250 }, null), { kind: "accepted", done: accepted });
    // Danach im Fragebogen geändert: „Rückgängig“ würde das überschreiben – die Zeile verschwindet.
    assert.equal(kcalBox(null, accepted, { body: { ...BODY, weightKg: 66, age: 31 }, kcalPerPersonPerDay: 2250 }, null), null);
    assert.equal(kcalBox(null, accepted, { body: { ...BODY, weightKg: 66 }, kcalPerPersonPerDay: 2200 }, null), null);
  });

  it("zeigt ohne Vorschlag und ohne Zeile nichts", () => {
    assert.equal(kcalBox(null, null, { body: BODY, kcalPerPersonPerDay: 2300 }, null), null);
  });
});
