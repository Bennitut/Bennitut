import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEFTOVER_MAX_DAYS, cookedPortions, leftoverFits } from "../src/lib/leftovers";
import { addToPantry, consumeMeal, totalOf } from "../src/lib/pantry";
import { splitStock, type SplitContext } from "../src/lib/pantryRecipes";
import { plannedAmounts } from "../src/lib/recipeAmounts";
import type { MonthPlan, PlannedMeal, WeekPlan } from "../src/lib/types";
import { ingredient, meal, recipe } from "./fixtures";

// V5.3 Teil 1: Vorkochen und Reste. Ein doppelt gekochtes Gericht kocht für seine Reste mit – „Gegessen“ nimmt beides
// aus dem Vorrat, „Was kann ich damit kochen?“ verplant beides, und das Rezept aus dem Plan zeigt die Mengen für beide
// Mahlzeiten. Die Reste selbst werden nicht gekocht und brauchen nichts.

const START = "2026-12-23";
const lasagne = recipe({
  id: "lasagne",
  mealTypes: ["dinner"],
  ingredients: [
    { ingredientId: "nudeln", amount: 100 },
    { ingredientId: "tomaten", amount: 150 },
  ],
});
const ingredients = new Map([ingredient({ id: "nudeln", shelfLifeDays: 365 }), ingredient({ id: "tomaten", shelfLifeDays: 30 })].map((i) => [i.id, i]));

/** Sonntag, 27.12. (Tag 4): Abendessen für zwei, doppelt gekocht – 2,4 Portionen Reste am Montag zu Mittag. */
const source = meal({ recipeId: "lasagne", day: 4, mealType: "dinner", portions: 2.4, locked: true, leftovers: { day: 5, mealType: "lunch", portions: 2.4 } });
const rest = meal({ recipeId: "lasagne", day: 5, mealType: "lunch", portions: 2.4, locked: true, leftoverOf: { day: 4, mealType: "dinner" } });

function planWith(meals: PlannedMeal[]): MonthPlan {
  const week: WeekPlan = {
    meals,
    shoppingList: [],
    totalPrice: 0,
    wasteRatio: 0,
    unusedPantry: [],
    dailyKcalPerPerson: [],
    spoilageWarnings: [],
    startDay: 0,
    days: 7,
    endPantry: [],
    people: 2,
  };
  return { startDate: START, weeks: [week] };
}

describe("Reste: wie viel gekocht wird und wann sie passen", () => {
  it("gekocht wird beim Gericht samt Resten, die Reste selbst kocht niemand", () => {
    assert.equal(cookedPortions(source), 4.8);
    assert.equal(cookedPortions(rest), 0);
    assert.equal(cookedPortions(meal({ recipeId: "lasagne", portions: 1.5 })), 1.5);
  });

  it("Reste passen später am selben Tag und bis zu drei Tage danach – im Kühlschrank halten sie etwa 2–3 Tage", () => {
    assert.equal(LEFTOVER_MAX_DAYS, 3);
    const dinner = { day: 4, mealType: "dinner" as const };
    for (const target of [
      { day: 5, mealType: "breakfast" as const },
      { day: 5, mealType: "lunch" as const },
      { day: 7, mealType: "dinner" as const },
    ]) {
      assert.ok(leftoverFits(dinner, target), `${target.day}:${target.mealType}`);
    }
    for (const target of [dinner, { day: 4, mealType: "lunch" as const }, { day: 3, mealType: "dinner" as const }, { day: 8, mealType: "breakfast" as const }]) {
      assert.ok(!leftoverFits(dinner, target), `${target.day}:${target.mealType}`);
    }
    assert.ok(leftoverFits({ day: 4, mealType: "breakfast" }, { day: 4, mealType: "lunch" }));
  });
});

describe("Reste: Vorrat und Mengen im Rezept", () => {
  it("„Gegessen“ beim Gericht nimmt aus dem Vorrat, was für beide Mahlzeiten gekocht wird – bei den Resten nichts", () => {
    const stock = addToPantry([], [
      { ingredientId: "nudeln", amount: 1000 },
      { ingredientId: "tomaten", amount: 1000 },
    ], "2026-12-26");
    const cooked = consumeMeal(stock, source, lasagne);
    assert.deepEqual([totalOf(cooked, "nudeln"), totalOf(cooked, "tomaten")], [520, 280]);
    assert.deepEqual(consumeMeal(cooked, rest, lasagne), cooked);
  });

  it("verplant für die kommenden Tage auch die Reste – beim Gericht, nicht noch einmal bei den Resten", () => {
    const plan = planWith([source, rest]);
    const stock = addToPantry([], [{ ingredientId: "nudeln", amount: 1000 }], "2026-12-25");
    const ctx: SplitContext = { today: "2026-12-25", eaten: [], recipe: (id) => (id === "lasagne" ? lasagne : undefined), ingredients };
    assert.deepEqual(splitStock(stock, plan, ctx).reserved, [{ ingredientId: "nudeln", amount: 480 }]);
    // Ist das Gericht gegessen, sind die Reste schon gekocht: Sie verplanen nichts mehr.
    assert.deepEqual(splitStock(stock, plan, { ...ctx, eaten: ["4:dinner"] }).reserved, []);
  });

  it("das Rezept aus dem Plan zeigt beim Gericht die Mengen für beide Mahlzeiten, bei den Resten ihre", () => {
    const plan = planWith([source, rest]);
    const atSource = plannedAmounts(plan, { date: "2026-12-27", mealType: "dinner" }, lasagne, 2)!;
    assert.equal(atSource.portions, 4.8);
    assert.deepEqual(atSource.lines, [
      { ingredientId: "nudeln", amount: 480, extra: 0 },
      { ingredientId: "tomaten", amount: 720, extra: 0 },
    ]);
    const atRest = plannedAmounts(plan, { date: "2026-12-28", mealType: "lunch" }, lasagne, 2)!;
    assert.equal(atRest.portions, 2.4);
    assert.deepEqual(atRest.lines, [
      { ingredientId: "nudeln", amount: 240, extra: 0 },
      { ingredientId: "tomaten", amount: 360, extra: 0 },
    ]);
  });
});
