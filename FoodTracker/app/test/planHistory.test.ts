import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { KeyValueStorage } from "../src/lib/diary";
import { PLAN_HISTORY_KEY, keepPastDays, loadPlanHistory, pastPlanDays, readPastDay, recordPastDays, savePlanHistory, type PastMeal, type PlanHistory } from "../src/lib/planHistory";
import type { MonthPlan, PlannedMeal, WeekPlan } from "../src/lib/types";
import { meal } from "./fixtures";

// V4.1 Teil 2 (Benjamins Wunsch vom 09.12.2026): Ersetzt ein neuer Plan den alten – auf dem Gerät oder über den
// Abgleich –, bleiben dessen vergangene Tage als Verlauf: je Tag Datum, Mahlzeit, Rezept, Portionen, kcal pro Portion
// und ob es gegessen wurde. Nichts daraus wird automatisch gelöscht, ein Tag kommt nur einmal vor.

const START = "2026-12-01";

/** Monatsplan mit den vier Wochen (7, 7, 8, 8 Tage); der Verlauf braucht nur Startdatum, Wochen und Gerichte. */
function monthPlan(meals: PlannedMeal[], startDate = START): MonthPlan {
  const weeks = [
    [0, 7],
    [7, 7],
    [14, 8],
    [22, 8],
  ].map(([startDay, days]) => ({ startDay, days, meals: meals.filter((m) => m.day >= startDay! && m.day < startDay! + days!) }) as WeekPlan);
  return { startDate, weeks };
}

const kcal = (n: number) => ({ kcal: n, protein: 10, carbs: 50, fat: 10 });

/** Plan ab 1.12.: am 1. Mittag (zuerst eingetragen) und Frühstück, am 2. Abendessen, am 3. Mittag, am 9. Mittag. */
const plan = monthPlan([
  meal({ day: 0, mealType: "lunch", recipeId: "linsen_dal", recipeName: "Linsen-Dal", portions: 2, nutrientsPerPortion: kcal(612.4) }),
  meal({ day: 0, mealType: "breakfast", recipeId: "porridge", recipeName: "Porridge", nutrientsPerPortion: kcal(350) }),
  meal({ day: 1, mealType: "dinner", recipeId: "chili", recipeName: "Chili sin Carne", nutrientsPerPortion: kcal(700) }),
  meal({ day: 2, mealType: "lunch", recipeId: "pasta_pesto", recipeName: "Pasta Pesto", nutrientsPerPortion: kcal(650) }),
  meal({ day: 8, mealType: "lunch", recipeId: "ofengemuese", recipeName: "Ofengemüse", nutrientsPerPortion: kcal(500) }),
]);

const porridge: PastMeal = { mealType: "breakfast", recipeId: "porridge", recipeName: "Porridge", portions: 1, kcalPerPortion: 350, eaten: false };
const dal: PastMeal = { mealType: "lunch", recipeId: "linsen_dal", recipeName: "Linsen-Dal", portions: 2, kcalPerPortion: 612, eaten: false };
const chili: PastMeal = { mealType: "dinner", recipeId: "chili", recipeName: "Chili sin Carne", portions: 1, kcalPerPortion: 700, eaten: false };

/** Speicher wie AsyncStorage bzw. localStorage – mit Liste der Schreibvorgänge und „unlesbar“. */
class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  writes: string[] = [];
  broken = false;
  async getItem(key: string) {
    if (this.broken) throw new Error("SecurityError");
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.writes.push(key);
    this.data.set(key, value);
  }
}

describe("Verlauf vergangener Plan-Tage", () => {
  it("nimmt nur Tage vor heute – mit Datum, Mahlzeit, Rezept, Portionen, kcal pro Portion und ob gegessen", () => {
    assert.deepEqual(recordPastDays({}, plan, ["0:lunch"], "2026-12-03"), {
      "2026-12-01": [porridge, { ...dal, eaten: true }],
      "2026-12-02": [chili],
    });
  });

  it("ersetzt ein neuer Plan den alten, bleiben dessen vergangene Tage – und am nächsten Tag kommt der neue dazu", () => {
    const before = { plan, eatenMeals: ["0:lunch"], planHistory: {} as PlanHistory };
    // So setzt der Store einen neuen Plan, der heute beginnt (Neu planen bzw. Abgleich): Gegessenes des alten Plans ist weg.
    const newPlan = monthPlan([meal({ day: 0, mealType: "lunch", recipeId: "gulasch", recipeName: "Gulasch", nutrientsPerPortion: kcal(800) })], "2026-12-03");
    const after = keepPastDays(before, { plan: newPlan, eatenMeals: [] as string[], planHistory: before.planHistory }, "2026-12-03");
    assert.deepEqual(after.planHistory, { "2026-12-01": [porridge, { ...dal, eaten: true }], "2026-12-02": [chili] });
    assert.deepEqual(pastPlanDays(after.planHistory, after.plan, after.eatenMeals, "2026-12-03"), [
      { date: "2026-12-02", meals: [chili] },
      { date: "2026-12-01", meals: [porridge, { ...dal, eaten: true }] },
    ]);
    const gulasch: PastMeal = { mealType: "lunch", recipeId: "gulasch", recipeName: "Gulasch", portions: 1, kcalPerPortion: 800, eaten: true };
    assert.deepEqual(
      pastPlanDays(after.planHistory, after.plan, ["0:lunch"], "2026-12-04").map((d) => [d.date, d.meals]),
      [
        ["2026-12-03", [gulasch]],
        ["2026-12-02", [chili]],
        ["2026-12-01", [porridge, { ...dal, eaten: true }]],
      ],
    );
  });

  it("ein Tag kommt nur einmal vor: je Mahlzeit gilt die neuere Fassung, was sie nicht hat, bleibt", () => {
    const history = recordPastDays({}, plan, [], "2026-12-03");
    // Neuer Stand desselben Monats: ohne Frühstück (Fragebogen geändert), Mittag am 1. gegessen, Abend am 2. getauscht.
    const newer = monthPlan([
      meal({ day: 0, mealType: "lunch", recipeId: "linsen_dal", recipeName: "Linsen-Dal", portions: 2, nutrientsPerPortion: kcal(612.4) }),
      meal({ day: 1, mealType: "dinner", recipeId: "curry", recipeName: "Gemüsecurry", nutrientsPerPortion: kcal(640) }),
    ]);
    const merged = recordPastDays(history, newer, ["0:lunch"], "2026-12-03");
    assert.deepEqual(merged, {
      "2026-12-01": [porridge, { ...dal, eaten: true }],
      "2026-12-02": [{ mealType: "dinner", recipeId: "curry", recipeName: "Gemüsecurry", portions: 1, kcalPerPortion: 640, eaten: false }],
    });
    assert.deepEqual(
      pastPlanDays(merged, newer, ["0:lunch"], "2026-12-03").map((d) => d.date),
      ["2026-12-02", "2026-12-01"],
    );
  });

  it("nichts wird automatisch gelöscht – auch nicht, wenn der Plan wegfällt oder ein späterer ihn ersetzt", () => {
    const history = recordPastDays({}, plan, ["0:lunch"], "2026-12-03");
    const withoutPlan = keepPastDays({ plan, eatenMeals: ["0:lunch"], planHistory: history }, { plan: null, eatenMeals: [] as string[], planHistory: history }, "2026-12-20");
    assert.deepEqual(Object.keys(withoutPlan.planHistory).sort(), ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-09"]);
    assert.deepEqual(withoutPlan.planHistory["2026-12-01"], [porridge, { ...dal, eaten: true }]);
    assert.equal(recordPastDays(history, null, [], "2027-01-15"), history);
    assert.equal(recordPastDays(history, monthPlan([], "2027-01-15"), [], "2027-01-15"), history);
  });

  it("ohne Änderung an Plan und Gegessenem bleibt alles, wie es ist – dann wird auch nichts gespeichert", () => {
    const state = { plan, eatenMeals: ["0:lunch"], planHistory: recordPastDays({}, plan, ["0:lunch"], "2026-12-03"), pantry: 1 };
    const pantryChanged = { ...state, pantry: 2 };
    assert.equal(keepPastDays(state, pantryChanged, "2026-12-03"), pantryChanged);
    // 🔒 an einem künftigen Tag ändert den Plan, aber keinen vergangenen Tag.
    const lockedLater = { ...state, plan: { ...plan, weeks: plan.weeks.map((w) => ({ ...w, meals: w.meals.map((m) => (m.day === 8 ? { ...m, locked: true } : m)) })) } };
    assert.equal(keepPastDays(state, lockedLater, "2026-12-03").planHistory, state.planHistory);
  });

  it("zeigt keine Tage ab heute – auch wenn die Uhr zurückgestellt wurde", () => {
    const history = recordPastDays({}, plan, [], "2026-12-10");
    assert.deepEqual(
      pastPlanDays(history, null, [], "2026-12-02").map((d) => d.date),
      ["2026-12-01"],
    );
  });
});

describe("Verlauf im Speicher (eigene Schlüssel, ein Teil pro Jahr)", () => {
  const history: PlanHistory = {
    "2025-12-31": [porridge],
    "2026-01-01": [{ ...dal, eaten: true }, chili],
  };
  const now = new Date("2026-12-09T10:00:00Z");

  it("speichert je Jahr einen Teil, lädt alles wieder und schreibt nur, was sich geändert hat", async () => {
    const storage = new MemoryStorage();
    const written = new Map<string, string>();
    await savePlanHistory(storage, history, written);
    assert.deepEqual(storage.writes.sort(), [PLAN_HISTORY_KEY, `${PLAN_HISTORY_KEY}/2025`, `${PLAN_HISTORY_KEY}/2026`].sort());
    const loaded = await loadPlanHistory(storage, now);
    assert.deepEqual(loaded.history, history);
    assert.deepEqual(loaded.corrupt, []);

    storage.writes = [];
    await savePlanHistory(storage, history, loaded.written);
    assert.deepEqual(storage.writes, [], "nichts geändert – nichts geschrieben");
    await savePlanHistory(storage, { ...history, "2026-12-08": [chili] }, loaded.written);
    assert.deepEqual(storage.writes, [`${PLAN_HISTORY_KEY}/2026`], "nur das geänderte Jahr");
    assert.deepEqual((await loadPlanHistory(storage, now)).history["2026-12-08"], [chili]);
  });

  it("legt einen kaputten Teil beiseite, übergeht unbrauchbare Zeilen und lädt den Rest", async () => {
    const storage = new MemoryStorage();
    await savePlanHistory(storage, history, new Map());
    storage.data.set(`${PLAN_HISTORY_KEY}/2025`, "{kaputt");
    const rows = JSON.parse(storage.data.get(`${PLAN_HISTORY_KEY}/2026`)!) as unknown[];
    storage.data.set(`${PLAN_HISTORY_KEY}/2026`, JSON.stringify([...rows, ["2026-13-01", "lunch", "x", "X", 1, 1, 0], ["2026-02-01", "brunch", "x", "X", 1, 1, 0], "Zeile"]));
    const loaded = await loadPlanHistory(storage, now);
    assert.deepEqual(loaded.history, { "2026-01-01": history["2026-01-01"] });
    assert.deepEqual(loaded.corrupt, [`${PLAN_HISTORY_KEY}/2025`]);
    assert.equal(storage.data.get(`${PLAN_HISTORY_KEY}/2025/kaputt-${now.getTime()}`), "{kaputt");
  });

  it("findet das laufende und das letzte Jahr auch ohne Übersicht", async () => {
    const storage = new MemoryStorage();
    await savePlanHistory(storage, history, new Map());
    storage.data.delete(PLAN_HISTORY_KEY);
    assert.deepEqual((await loadPlanHistory(storage, new Date("2026-03-01T10:00:00Z"))).history, history);
  });

  it("wirft, wenn der Speicher selbst nicht lesbar ist – dann darf die App nichts überschreiben", async () => {
    const storage = new MemoryStorage();
    storage.broken = true;
    await assert.rejects(loadPlanHistory(storage, now));
  });
});

// V5.3 Teil 2: Der Verlauf merkt sich doppelt gekochte Gerichte und ihre Reste – beim Gericht, wann die Reste kamen, bei
// den Resten, von welchem Gericht sie sind (Datum und Mahlzeit).
describe("Verlauf mit Resten (V5.3)", () => {
  const chiliKcal = kcal(700);
  /** Am 1.12. abends doppelt gekocht, Reste am 2.12. mittags. */
  const doubled = monthPlan([
    meal({ day: 0, mealType: "dinner", recipeId: "chili", recipeName: "Chili sin Carne", portions: 2, nutrientsPerPortion: chiliKcal, locked: true, leftovers: { day: 1, mealType: "lunch", portions: 2 } }),
    meal({ day: 1, mealType: "lunch", recipeId: "chili", recipeName: "Chili sin Carne", portions: 2, nutrientsPerPortion: chiliKcal, locked: true, leftoverOf: { day: 0, mealType: "dinner" } }),
  ]);
  const dish: PastMeal = { ...chili, portions: 2, eaten: true, leftovers: { date: "2026-12-02", mealType: "lunch" } };
  const rest: PastMeal = { ...chili, mealType: "lunch", portions: 2, leftoverOf: { date: "2026-12-01", mealType: "dinner" } };

  it("merkt sich, welches Gericht doppelt gekocht war und welche Mahlzeit Reste davon war", () => {
    assert.deepEqual(recordPastDays({}, doubled, ["0:dinner"], "2026-12-03"), { "2026-12-01": [dish], "2026-12-02": [rest] });
  });

  it("wird aus den Resten ein eigenes Gericht, gilt wie immer die neuere Fassung", () => {
    const history = recordPastDays({}, doubled, ["0:dinner"], "2026-12-02");
    const own = monthPlan([meal({ day: 1, mealType: "lunch", recipeId: "chili", recipeName: "Chili sin Carne", portions: 2, nutrientsPerPortion: chiliKcal })]);
    const { leftoverOf: _, ...plain } = rest;
    assert.deepEqual(recordPastDays(history, own, [], "2026-12-03")["2026-12-02"], [plain]);
  });

  it("speichert und lädt Gericht und Reste mit; ältere Zeilen ohne Angabe sind eigene Gerichte, Unbrauchbares fällt weg", async () => {
    const storage = new MemoryStorage();
    const history = recordPastDays({}, doubled, ["0:dinner"], "2026-12-03");
    await savePlanHistory(storage, history, new Map());
    const now = new Date("2026-12-09T10:00:00Z");
    assert.deepEqual((await loadPlanHistory(storage, now)).history, history);
    const old = ["2026-12-05", "dinner", "chili", "Chili sin Carne", 2, 700, 0];
    const broken = [
      ["2026-12-06", "lunch", "chili", "Chili", 2, 700, 0, { leftoverOf: "2026-12-01:dinner" }],
      ["2026-12-06", "dinner", "chili", "Chili", 2, 700, 0, { leftovers: "2026-12-06:breakfast" }],
      ["2026-12-07", "lunch", "chili", "Chili", 2, 700, 0, { leftoverOf: "2026-12-07:brunch" }],
      ["2026-12-07", "dinner", "chili", "Chili", 2, 700, 0, "2026-12-08:lunch"],
    ];
    const rows = JSON.parse(storage.data.get(`${PLAN_HISTORY_KEY}/2026`)!) as unknown[];
    storage.data.set(`${PLAN_HISTORY_KEY}/2026`, JSON.stringify([...rows, old, ...broken]));
    const loaded = (await loadPlanHistory(storage, now)).history;
    assert.deepEqual(loaded["2026-12-01"], [dish]);
    assert.deepEqual(loaded["2026-12-02"], [rest]);
    assert.deepEqual(loaded["2026-12-05"], [{ ...chili, portions: 2 }]);
    // Reste vier Tage später, vor dem Gericht oder mit unbekannter Mahlzeit: Das Gericht bleibt, ohne die Angabe.
    for (const date of ["2026-12-06", "2026-12-07"]) {
      for (const m of loaded[date]!) assert.ok(!("leftovers" in m) && !("leftoverOf" in m), `${date} ${m.mealType}`);
    }
  });

  it("ein Tag von einem anderen Gerät: Angaben zu Resten nur, wenn sie passen", () => {
    assert.deepEqual(readPastDay({ meals: [rest] }, "2026-12-02"), [rest]);
    assert.deepEqual(readPastDay({ meals: [{ ...dish, leftovers: { ...dish.leftovers, neu: 1 } }] }, "2026-12-01"), [dish]);
    const { leftoverOf: _, ...plain } = rest;
    for (const leftoverOf of [{ date: "2026-11-27", mealType: "dinner" }, { date: "2026-12-02", mealType: "dinner" }, { date: "1.12.2026", mealType: "dinner" }, "2026-12-01:dinner", null]) {
      assert.deepEqual(readPastDay({ meals: [{ ...rest, leftoverOf }] }, "2026-12-02"), [plain], JSON.stringify(leftoverOf));
    }
  });
});
