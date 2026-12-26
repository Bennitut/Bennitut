import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INGREDIENTS, RECIPES, planMonth, type PlanRequest } from "../src/lib/catalog";
import { setMealPeople, type DayEditContext } from "../src/lib/dayEdit";
import { addToPantry, consumeMeal, totalOf } from "../src/lib/pantry";
import { planOptions } from "../src/lib/profile";
import { parseSlotParam, plannedAmounts, plannedMealAt, plannedRecipeHref, portionAmounts, slotParam } from "../src/lib/recipeAmounts";
import type { MonthPlan, PlannedMeal, Recipe, WeekPlan } from "../src/lib/types";
import { meal, recipe, settings } from "./fixtures";

// V4.3 Teil 3b: Ein Tipp aufs Gericht im Plan öffnet das Rezept mit dem Platz – die Zutaten für alle, die dort essen
// (Gäste), samt Resteverwertung, umschaltbar auf eine Portion; steht dort inzwischen ein anderes Gericht, wie bisher.

const START = "2026-12-23";

const lentils = recipe({
  id: "linsen",
  mealTypes: ["dinner"],
  ingredients: [
    { ingredientId: "linsen", amount: 80 },
    { ingredientId: "karotte", amount: 1.5 },
    { ingredientId: "tomaten", amount: 33.3 },
  ],
});

function week(meals: PlannedMeal[], patch: Partial<WeekPlan> = {}): WeekPlan {
  return {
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
    ...patch,
  };
}

/** Ein Plan ab 23.12.2026: Samstag, 27.12. (Tag 4) Abendessen Linsen für sechs – 6,6 Portionen, dazu Reste. */
function guestPlan(patch: Partial<MonthPlan> = {}): MonthPlan {
  return {
    startDate: START,
    weeks: [
      week([
        meal({ recipeId: "linsen", day: 4, mealType: "dinner", portions: 6.6, extras: [{ ingredientId: "linsen", unit: "g", amount: 50 }] }),
        meal({ recipeId: "linsen", day: 5, mealType: "dinner", portions: 2.2 }),
      ]),
      week([meal({ recipeId: "linsen", day: 8, mealType: "lunch", portions: 3 })], { startDay: 7, people: 3 }),
    ],
    slotPeople: { "4:dinner": 6 },
    ...patch,
  };
}

describe("Link vom Plan zum Rezept: Kalendertag und Mahlzeit", () => {
  it("schreibt und liest „2026-12-27:dinner“", () => {
    assert.equal(slotParam("2026-12-27", "dinner"), "2026-12-27:dinner");
    assert.deepEqual(parseSlotParam("2026-12-27:dinner"), { date: "2026-12-27", mealType: "dinner" });
    assert.deepEqual(parseSlotParam(["2026-12-28:breakfast", "2026-12-29:lunch"]), { date: "2026-12-28", mealType: "breakfast" });
  });

  it("nimmt nur gültige Tage und Mahlzeiten", () => {
    for (const bad of [undefined, "", "4:dinner", "2026-12-27", "2026-12-27:snack", "2026-02-30:lunch", "2026-13-01:lunch", "27.12.2026:dinner", "2026-12-27:dinner:x", []]) {
      assert.equal(parseSlotParam(bad), null, JSON.stringify(bad));
    }
  });

  it("öffnet das Rezept mit dem Platz – auch bei Rezept-IDs mit Sonderzeichen", () => {
    const href = plannedRecipeHref(START, meal({ recipeId: "eigen_a b/c", day: 4, mealType: "dinner" }));
    assert.equal(href, "/recipe/eigen_a%20b%2Fc?slot=2026-12-27%3Adinner");
    const query = new URLSearchParams(href.split("?")[1]);
    assert.deepEqual(parseSlotParam(query.get("slot") ?? undefined), { date: "2026-12-27", mealType: "dinner" });
  });
});

describe("Zutaten für alle am Platz", () => {
  it("Rezeptmengen × Portionen plus Resteverwertung, mit Personen und Portionen des Platzes", () => {
    const amounts = plannedAmounts(guestPlan(), { date: "2026-12-27", mealType: "dinner" }, lentils, 1);
    assert.deepEqual(amounts, {
      date: "2026-12-27",
      day: 4,
      mealType: "dinner",
      people: 6,
      portions: 6.6,
      lines: [
        { ingredientId: "linsen", amount: 578, extra: 50 },
        { ingredientId: "karotte", amount: 9.9, extra: 0 },
        // 33,3 × 6,6 = 219,78 – auf eine Nachkommastelle wie im Vorrat.
        { ingredientId: "tomaten", amount: 219.8, extra: 0 },
      ],
    });
  });

  it("ohne Gäste für die Personen der Woche, bei älteren Plänen für die aus den Einstellungen", () => {
    assert.equal(plannedAmounts(guestPlan(), { date: "2026-12-28", mealType: "dinner" }, lentils, 1)?.people, 2);
    assert.equal(plannedAmounts(guestPlan(), { date: "2026-12-31", mealType: "lunch" }, lentils, 1)?.people, 3);
    const older = guestPlan({ weeks: guestPlan().weeks.map(({ people: _people, ...w }) => w) });
    assert.equal(plannedAmounts(older, { date: "2026-12-28", mealType: "dinner" }, lentils, 4)?.people, 4);
    assert.deepEqual(plannedAmounts(guestPlan(), { date: "2026-12-28", mealType: "dinner" }, lentils, 1)?.lines, [
      { ingredientId: "linsen", amount: 176, extra: 0 },
      { ingredientId: "karotte", amount: 3.3, extra: 0 },
      { ingredientId: "tomaten", amount: 73.3, extra: 0 },
    ]);
  });

  it("Reste einer Zutat, die das Rezept inzwischen nicht mehr hat, stehen hinten", () => {
    const edited: Recipe = { ...lentils, ingredients: lentils.ingredients.filter((ri) => ri.ingredientId !== "linsen") };
    const amounts = plannedAmounts(guestPlan(), { date: "2026-12-27", mealType: "dinner" }, edited, 1);
    assert.deepEqual(amounts?.lines.at(-1), { ingredientId: "linsen", amount: 50, extra: 50 });
    assert.equal(amounts?.lines.length, 3);
  });

  it("wie bisher je Portion, wenn dort ein anderes Gericht steht, nichts oder der Tag nicht im Plan liegt", () => {
    const other = recipe({ id: "andere", ingredients: [{ ingredientId: "linsen", amount: 80 }] });
    assert.equal(plannedAmounts(guestPlan(), { date: "2026-12-27", mealType: "dinner" }, other, 1), null);
    assert.equal(plannedAmounts(guestPlan(), { date: "2026-12-27", mealType: "lunch" }, lentils, 1), null);
    assert.equal(plannedAmounts(guestPlan({ skipped: ["5:dinner"] , weeks: [week([])] }), { date: "2026-12-28", mealType: "dinner" }, lentils, 1), null);
    assert.equal(plannedAmounts(guestPlan(), { date: "2026-12-22", mealType: "dinner" }, lentils, 1), null);
    assert.equal(plannedAmounts(guestPlan(), { date: "2027-01-20", mealType: "dinner" }, lentils, 1), null);
    assert.equal(plannedAmounts(null, { date: "2026-12-27", mealType: "dinner" }, lentils, 1), null);
    assert.equal(plannedAmounts(guestPlan(), null, lentils, 1), null);
  });

  it("nach „Neu planen“ mit anderem Startdatum zählt der Kalendertag", () => {
    const moved = guestPlan({ startDate: "2026-12-25", weeks: [week([meal({ recipeId: "linsen", day: 2, mealType: "dinner", portions: 6.6 })])], slotPeople: { "2:dinner": 6 } });
    const amounts = plannedAmounts(moved, { date: "2026-12-27", mealType: "dinner" }, lentils, 1);
    assert.equal(amounts?.day, 2);
    assert.equal(amounts?.people, 6);
  });

  // V5.1 Teil 4: „Als gegessen abhaken“ im Kochmodus hakt das Gericht am Platz ab – nur, wenn dort noch dieses Rezept steht.
  it("das Gericht am Platz, wenn dort dieses Rezept steht – auch nach „Neu planen“ mit anderem Startdatum", () => {
    const plan = guestPlan();
    assert.equal(plannedMealAt(plan, { date: "2026-12-27", mealType: "dinner" }, "linsen"), plan.weeks[0]!.meals[0]);
    assert.equal(plannedMealAt(plan, { date: "2026-12-31", mealType: "lunch" }, "linsen"), plan.weeks[1]!.meals[0]);
    const moved = guestPlan({ startDate: "2026-12-25", weeks: [week([meal({ recipeId: "linsen", day: 2, mealType: "dinner", portions: 6.6 })])] });
    assert.equal(plannedMealAt(moved, { date: "2026-12-27", mealType: "dinner" }, "linsen"), moved.weeks[0]!.meals[0]);
  });

  it("kein Gericht, wenn dort ein anderes Rezept, nichts oder ein Gericht ohne Portionen steht oder der Tag nicht im Plan liegt", () => {
    const plan = guestPlan();
    assert.equal(plannedMealAt(plan, { date: "2026-12-27", mealType: "dinner" }, "andere"), null);
    assert.equal(plannedMealAt(plan, { date: "2026-12-27", mealType: "lunch" }, "linsen"), null);
    assert.equal(plannedMealAt(guestPlan({ weeks: [week([meal({ recipeId: "linsen", day: 4, mealType: "dinner", portions: 0 })])] }), { date: "2026-12-27", mealType: "dinner" }, "linsen"), null);
    assert.equal(plannedMealAt(plan, { date: "2026-12-22", mealType: "dinner" }, "linsen"), null);
    assert.equal(plannedMealAt(plan, { date: "2027-01-20", mealType: "dinner" }, "linsen"), null);
    assert.equal(plannedMealAt(null, { date: "2026-12-27", mealType: "dinner" }, "linsen"), null);
    assert.equal(plannedMealAt(plan, null, "linsen"), null);
  });

  it("eine Portion: die Mengen des Rezepts wie bisher", () => {
    assert.deepEqual(portionAmounts(lentils), [
      { ingredientId: "linsen", amount: 80, extra: 0 },
      { ingredientId: "karotte", amount: 1.5, extra: 0 },
      { ingredientId: "tomaten", amount: 33.3, extra: 0 },
    ]);
  });

  it("in einem echten Plan mit Gästen genau das, was „Gegessen“ aus dem Vorrat bucht", () => {
    const ingredients = new Map(INGREDIENTS.map((i) => [i.id, i]));
    const recipes = new Map(RECIPES.map((r) => [r.id, r]));
    const s = settings({ people: 2 });
    const request: Omit<PlanRequest, "days"> = {
      ...planOptions(s),
      people: s.people,
      kcalPerPersonPerDay: s.kcalPerPersonPerDay,
      mealTypes: s.mealTypes,
      pantry: [],
      favoriteRecipeIds: [],
      recipeRatings: {},
      locked: [],
      effort: 0.5,
    };
    let plan = planMonth({ request, recipes: RECIPES, ingredients, startDate: START });
    const ctx: DayEditContext = { todayIndex: 0, eaten: [], people: 2, ingredients, recipe: (id) => recipes.get(id) };
    const firstWeek = plan.weeks[0]!.meals;
    const guest = firstWeek.find((m) => m.day === 3)!;
    const changed = setMealPeople(plan, guest, 6, ctx);
    assert.ok("plan" in changed);
    plan = changed.plan;
    const withExtras = plan.weeks.flatMap((w) => w.meals).filter((m) => m.extras.length > 0);
    assert.ok(withExtras.length > 0, "der Plan verwertet Reste");
    for (const m of plan.weeks.flatMap((w) => w.meals)) {
      const r = recipes.get(m.recipeId)!;
      const date = slotDate(plan.startDate, m.day);
      const amounts = plannedAmounts(plan, { date, mealType: m.mealType }, r, 2);
      assert.ok(amounts, `${date} ${m.mealType}`);
      const ids = [...new Set([...r.ingredients.map((ri) => ri.ingredientId), ...m.extras.map((e) => e.ingredientId)])];
      const full = addToPantry([], ids.map((ingredientId) => ({ ingredientId, amount: 100_000 })), "2026-12-01");
      const left = consumeMeal(full, m, r);
      for (const line of amounts.lines) {
        const used = 100_000 - totalOf(left, line.ingredientId);
        assert.ok(Math.abs(used - line.amount) <= 0.1 + 1e-9, `${m.recipeId}/${line.ingredientId}: ${line.amount} statt ${used}`);
      }
    }
    const atGuest = plannedAmounts(plan, { date: slotDate(START, guest.day), mealType: guest.mealType }, recipes.get(guest.recipeId)!, 2);
    assert.equal(atGuest?.people, 6);
  });
});

function slotDate(start: string, day: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const date = new Date(y!, m! - 1, d! + day);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
