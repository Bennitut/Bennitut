import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addEntry, addGlass, emptyDiary, undoGlass } from "../src/lib/diary";
import type { DiaryEntry } from "../src/lib/types";
import {
  DEFAULT_GLASS_ML,
  DEFAULT_WATER_GOAL_ML,
  GLASS_CHOICES,
  WATER_GOAL_STEP_ML,
  formatLiters,
  isMeal,
  isWater,
  readWaterAmount,
  readWaterGoal,
  stepWaterGoal,
  waterEntry,
  waterGoalStatus,
  waterOfDay,
} from "../src/lib/water";

// Wasser trinken (Backlog V5.5): Jedes Glas ist ein Eintrag im Tagebuch – so wird es für immer gespeichert, gesichert
// und gleicht sich ab wie die Mahlzeiten, und zwei Geräte verlieren keine Gläser, wenn beide offline etwas eintragen.

const DAY = "2026-12-27";
const meal: DiaryEntry = {
  id: "m1",
  date: DAY,
  time: "12:30",
  title: "Linsen-Bolognese",
  nutrients: { kcal: 600, protein: 30, carbs: 70, fat: 15 },
  source: "plan",
  updatedAt: "2026-12-27T03:30:00.000Z",
};
const glass = (id: string, time: string, ml: number, updatedAt: string, date = DAY): DiaryEntry => ({ ...waterEntry(id, date, time, ml), updatedAt });

describe("Wasser trinken – Einträge im Tagebuch (V5.5)", () => {
  it("legt ein Glas als Eintrag ohne Nährwerte an, mit Menge und einem Titel, den auch ältere Fassungen lesen", () => {
    assert.deepEqual(waterEntry("w1", DAY, "08:15", 250), {
      id: "w1",
      date: DAY,
      time: "08:15",
      title: "💧 250 ml",
      nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      source: "wasser",
      water: 250,
    });
  });

  it("unterscheidet Gläser von Mahlzeiten", () => {
    const water = waterEntry("w1", DAY, "08:15", 250);
    assert.equal(isWater(water), true);
    assert.equal(isMeal(water), false);
    assert.equal(isWater(meal), false);
    assert.equal(isMeal(meal), true);
  });

  it("zählt die Gläser eines Tages und findet das zuletzt eingetragene für „Rückgängig“", () => {
    const entries = [
      glass("w1", "08:00", 250, "2026-12-26T23:00:00.000Z"),
      meal,
      // Später eingetragen, aber mit früherer Uhrzeit (z. B. auf einem anderen Gerät nachgetragen): zählt als letztes.
      glass("w3", "07:30", 500, "2026-12-27T05:00:00.000Z"),
      glass("w2", "10:00", 330, "2026-12-27T01:00:00.000Z"),
      glass("gestern", "21:00", 250, "2026-12-26T12:00:00.000Z", "2026-12-26"),
    ];
    const today = waterOfDay(entries, DAY);
    assert.equal(today.ml, 1080);
    assert.equal(today.glasses, 3);
    assert.equal(today.last?.id, "w3");
    assert.deepEqual(waterOfDay(entries, "2026-12-26"), { ml: 250, glasses: 1, last: entries[4] });
  });

  it("ohne Wasser an dem Tag: 0 ml und nichts zum Zurücknehmen", () => {
    assert.deepEqual(waterOfDay([meal], DAY), { ml: 0, glasses: 0, last: null });
    assert.deepEqual(waterOfDay([], DAY), { ml: 0, glasses: 0, last: null });
  });

  it("nimmt bei gleichem Zeitpunkt die spätere Uhrzeit, dann die größere Kennung als letztes Glas", () => {
    const same = "2026-12-27T05:00:00.000Z";
    assert.equal(waterOfDay([glass("a", "09:00", 250, same), glass("b", "08:00", 250, same)], DAY).last?.id, "a");
    assert.equal(waterOfDay([glass("b", "09:00", 250, same), glass("a", "09:00", 250, same)], DAY).last?.id, "b");
  });
});

describe("Wasser trinken – Glasgröße und Tagesziel (V5.5)", () => {
  it("startet mit 250 ml je Glas und 2 l am Tag; die Auswahl enthält den Standard", () => {
    assert.equal(DEFAULT_GLASS_ML, 250);
    assert.equal(DEFAULT_WATER_GOAL_ML, 2000);
    assert.ok(GLASS_CHOICES.includes(DEFAULT_GLASS_ML));
    assert.deepEqual([...GLASS_CHOICES].sort((a, b) => a - b), [...GLASS_CHOICES], "aufsteigend");
    for (const ml of GLASS_CHOICES) assert.equal(readWaterAmount(ml), ml, String(ml));
  });

  it("nimmt als Menge eines Eintrags ganze Milliliter von 50 bis 2000", () => {
    for (const ml of [50, 250, 333, 2000]) assert.equal(readWaterAmount(ml), ml, String(ml));
    for (const broken of [0, 49, 2001, 250.5, -250, Number.NaN, Number.POSITIVE_INFINITY, "250", null, undefined, {}]) {
      assert.equal(readWaterAmount(broken), null, String(broken));
    }
  });

  it("nimmt als Tagesziel ganze Milliliter von 500 bis 6000", () => {
    for (const ml of [500, 1750, 2000, 6000]) assert.equal(readWaterGoal(ml), ml, String(ml));
    for (const broken of [0, 499, 6001, 2000.5, Number.NaN, "2000", null, undefined]) assert.equal(readWaterGoal(broken), null, String(broken));
  });
});

describe("Wasser trinken – ein Glas dazu und „Rückgängig“ auf „Heute“ (V5.5 Teil 2)", () => {
  const at = (iso: string) => new Date(iso);

  it("trägt ein Glas als neuen Eintrag ein, zum Hochladen vorgemerkt", () => {
    const state = addGlass(emptyDiary(), "w1", DAY, "08:15", 250, at("2026-12-27T07:15:00.000Z"));
    assert.deepEqual(state.entries, [{ ...waterEntry("w1", DAY, "08:15", 250), updatedAt: "2026-12-27T07:15:00.000Z" }]);
    assert.deepEqual(state.pending, ["w1"]);
    assert.equal(waterOfDay(state.entries, DAY).ml, 250);
  });

  it("nimmt keine Menge außerhalb von 50 bis 2000 ml an – das Tagebuch bleibt, wie es war", () => {
    const before = addGlass(emptyDiary(), "w1", DAY, "08:15", 250, at("2026-12-27T07:15:00.000Z"));
    for (const broken of [0, 49, 2001, 250.5, Number.NaN]) assert.equal(addGlass(before, "w2", DAY, "09:00", broken), before, String(broken));
  });

  it("„Rückgängig“ löscht das zuletzt eingetragene Glas des Tages – mit Löschmarke, damit es beim Abgleich nicht zurückkommt", () => {
    let state = addEntry(emptyDiary(), meal, at("2026-12-27T03:30:00.000Z"));
    state = addGlass(state, "w1", DAY, "08:00", 250, at("2026-12-27T07:00:00.000Z"));
    state = addGlass(state, "w2", DAY, "09:00", 500, at("2026-12-27T08:00:00.000Z"));
    const undone = undoGlass(state, DAY, at("2026-12-27T08:01:00.000Z"));
    assert.deepEqual(undone.entries.map((e) => e.id), ["w1", "m1"]);
    assert.deepEqual(undone.deleted, [{ id: "w2", deletedAt: "2026-12-27T08:01:00.000Z" }]);
    assert.ok(undone.pending.includes("w2"));
    assert.equal(waterOfDay(undone.entries, DAY).ml, 250);
  });

  it("„Rückgängig“ ohne Glas an dem Tag ändert nichts – Mahlzeiten und Gläser anderer Tage bleiben", () => {
    let state = addEntry(emptyDiary(), meal, at("2026-12-27T03:30:00.000Z"));
    state = addGlass(state, "gestern", "2026-12-26", "21:00", 250, at("2026-12-26T20:00:00.000Z"));
    assert.equal(undoGlass(state, DAY), state);
    assert.equal(undoGlass(emptyDiary(), DAY).entries.length, 0);
  });
});

describe("Wasser trinken – Tagesziel und Fortschritt (V5.5 Teil 2)", () => {
  it("ändert das Tagesziel in Schritten zu 250 ml, von 0,5 bis 6 l", () => {
    assert.equal(WATER_GOAL_STEP_ML, 250);
    assert.equal(stepWaterGoal(2000, 1), 2250);
    assert.equal(stepWaterGoal(2000, -1), 1750);
    assert.equal(stepWaterGoal(6000, 1), 6000);
    assert.equal(stepWaterGoal(500, -1), 500);
    assert.equal(stepWaterGoal(5900, 1), 6000);
    assert.equal(stepWaterGoal(600, -1), 500);
  });

  it("rastet ein Ziel außerhalb der Schritte (etwa von einem anderen Gerät) auf den nächsten Schritt ein", () => {
    assert.equal(stepWaterGoal(1800, 1), 2000);
    assert.equal(stepWaterGoal(1800, -1), 1750);
    assert.equal(stepWaterGoal(2010, -1), 2000);
  });

  it("zeigt Liter mit höchstens zwei Nachkommastellen im Format der Sprache", () => {
    assert.equal(formatLiters(1250, "de"), "1,25");
    assert.equal(formatLiters(2000, "de"), "2");
    assert.equal(formatLiters(500, "de"), "0,5");
    assert.equal(formatLiters(330, "de"), "0,33");
    assert.equal(formatLiters(0, "de"), "0");
    assert.equal(formatLiters(1250, "en"), "1.25");
    for (const language of ["fr", "it", "es"]) assert.equal(formatLiters(1750, language), "1,75", language);
  });

  it("sagt, was bis zum Tagesziel fehlt (nie weniger als nichts) und ob es erreicht ist", () => {
    assert.deepEqual(waterGoalStatus(0, 2000), { left: 2000, reached: false });
    assert.deepEqual(waterGoalStatus(1250, 2000), { left: 750, reached: false });
    assert.deepEqual(waterGoalStatus(2000, 2000), { left: 0, reached: true });
    assert.deepEqual(waterGoalStatus(2600, 2000), { left: 0, reached: true });
  });
});
