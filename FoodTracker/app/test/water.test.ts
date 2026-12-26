import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DiaryEntry } from "../src/lib/types";
import {
  DEFAULT_GLASS_ML,
  DEFAULT_WATER_GOAL_ML,
  GLASS_CHOICES,
  isMeal,
  isWater,
  readWaterAmount,
  readWaterGoal,
  waterEntry,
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
