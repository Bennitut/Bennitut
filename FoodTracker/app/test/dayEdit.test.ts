import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { keepsAfterPlan } from "../../server/src/planner/zeroWastePlanner";
import { INGREDIENTS, MONTH_WEEKS, RECIPES, planMonth, type PlanRequest } from "../src/lib/catalog";
import { addDays } from "../src/lib/dates";
import {
  addMeal,
  applyDayEdit,
  cookDouble,
  linkLeftovers,
  removeMeal,
  replaceMeal,
  replanWeek,
  setDayPeople,
  setMealPeople,
  weekStartPantry,
  type DayEditContext,
  type DayEditResult,
  type MealSlot,
} from "../src/lib/dayEdit";
import { LEFTOVER_MAX_DAYS, leftoverFits } from "../src/lib/leftovers";
import { addToPantry, aggregatePantry, consumeMeal, totalOf, type StockItem } from "../src/lib/pantry";
import { planOptions } from "../src/lib/profile";
import { finishReplan, mealKey, prepareReplan } from "../src/lib/replan";
import { MAX_MEAL_PEOPLE, MEAL_TYPES, type Ingredient, type MealType, type MonthPlan, type PlannedMeal, type Recipe, type Settings, type WeekPlan } from "../src/lib/types";
import { ingredient, recipe, settings } from "./fixtures";

// V4.2 Teil 1: Gerichte einzelner Tage ändern – ersetzen, entfernen, hinzufügen –, ohne dass sich andere Tage ändern.
// Die Einkaufsliste der Woche (und was davon in die folgenden Wochen weiterwandert) passt sich an.

const catalogIngredients = new Map(INGREDIENTS.map((i) => [i.id, i]));
const catalogRecipes = new Map(RECIPES.map((r) => [r.id, r]));
const START = "2026-11-24";
/** Rundung: Mengen in der Einkaufsliste und im Vorrat mit einer Nachkommastelle. */
const TOLERANCE = 0.15;
const round2 = (n: number) => Math.round(n * 100) / 100;

function requestFor(s: Settings, pantry: StockItem[]): Omit<PlanRequest, "days"> {
  return {
    ...planOptions(s),
    people: s.people,
    kcalPerPersonPerDay: s.kcalPerPersonPerDay,
    mealTypes: s.mealTypes,
    pantry: aggregatePantry(pantry),
    favoriteRecipeIds: [],
    recipeRatings: {},
    locked: [],
    effort: 0.5,
  };
}

function planFor(s: Settings, pantry: StockItem[] = [], recipes: Recipe[] = RECIPES, ingredients = catalogIngredients): MonthPlan {
  return planMonth({ request: requestFor(s, pantry), recipes, ingredients, startDate: START });
}

const context = (patch: Partial<DayEditContext> = {}): DayEditContext => ({
  todayIndex: 0,
  eaten: [],
  people: 2,
  ingredients: catalogIngredients,
  recipe: (id) => catalogRecipes.get(id),
  ...patch,
});

function edited(result: DayEditResult): MonthPlan {
  if ("refused" in result) assert.fail(`abgelehnt: ${result.refused}`);
  return result.plan;
}

const allMeals = (plan: MonthPlan) => plan.weeks.flatMap((w) => w.meals);
const at = (plan: MonthPlan, day: number, mealType: MealType) => allMeals(plan).find((m) => m.day === day && m.mealType === mealType);
const recipeKcal = (r: Recipe, ingredients = catalogIngredients) =>
  r.ingredients.reduce((sum, ri) => {
    const i = ingredients.get(ri.ingredientId)!;
    return sum + (i.nutrients.kcal * ri.amount) / (i.unit === "stk" ? 1 : 100);
  }, 0);

/**
 * Rechnet eine Woche unabhängig von lib/dayEdit.ts aus ihren Gerichten nach, so wie der Planer rechnet: Rezeptmengen ×
 * Portionen und Resteverwertung, zuerst aus dem Vorrat zu Beginn der Woche, der Rest in ganzen Packungen. Was ein
 * Gericht aus Vorrat nimmt, den der Plan nicht kennt (`fromStock`, V5.2 Teil 3b), braucht es nicht einzukaufen –
 * höchstens seinen Bedarf; kommt eine Zutat ganz daraus, zählt das Gericht für sie nicht als letzte Verwendung. Ein
 * doppelt gekochtes Gericht (V5.3) kauft für seine Reste mit ein; die Reste selbst kaufen nichts, und ihr Tag zählt nicht
 * als letzte Verwendung – gekocht wird am Tag des Gerichts.
 */
function recompute(week: WeekPlan, pantry: Map<string, number>, recipes: Map<string, Recipe>, ingredients: Map<string, Ingredient>) {
  const add = (m: Map<string, number>, id: string, n: number) => m.set(id, (m.get(id) ?? 0) + n);
  const base = new Map<string, number>();
  const extras = new Map<string, number>();
  const lastUse = new Map<string, number>();
  for (const meal of week.meals) {
    if (meal.leftoverOf) continue;
    const portions = meal.portions + (meal.leftovers?.portions ?? 0);
    const need = new Map<string, number>();
    for (const ri of recipes.get(meal.recipeId)!.ingredients) add(need, ri.ingredientId, ri.amount * portions);
    for (const [id, amount] of need) {
      const stock = meal.fromStock?.find((s) => s.ingredientId === id)?.amount ?? 0;
      const covered = Math.min(stock, amount);
      add(base, id, amount - covered);
      if (stock > 0 && covered >= amount - 1e-9) continue;
      lastUse.set(id, Math.max(lastUse.get(id) ?? 0, meal.day - week.startDay));
    }
    for (const e of meal.extras) add(extras, e.ingredientId, e.amount);
  }
  const items = new Map<string, { needed: number; fromPantry: number; packs: number; leftover: number; durable: boolean; spoils: boolean }>();
  const unused = new Map<string, number>();
  const end = new Map<string, number>();
  for (const [id, needed] of base) {
    if (needed <= 1e-9) continue;
    const i = ingredients.get(id)!;
    const total = needed + (extras.get(id) ?? 0);
    const have = pantry.get(id) ?? 0;
    const toBuy = total - Math.min(have, total);
    const packs = Math.ceil(toBuy / i.packSize - 1e-9);
    const leftover = packs * i.packSize - toBuy;
    const durable = keepsAfterPlan(i, week.days);
    items.set(id, { needed, fromPantry: Math.min(have, needed), packs, leftover, durable, spoils: packs > 0 && lastUse.get(id)! >= i.shelfLifeDays });
    if (durable && leftover > 0.05) add(end, id, leftover);
  }
  for (const [id, have] of pantry) {
    const left = have - (base.get(id) ?? 0) - (extras.get(id) ?? 0);
    if (left > 0.05) {
      unused.set(id, left);
      add(end, id, left);
    }
  }
  return { items, unused, end };
}

function assertSameAmounts(actual: { ingredientId: string; amount: number }[], expected: Map<string, number>, what: string) {
  const got = new Map(actual.filter((p) => p.amount > 0.05).map((p) => [p.ingredientId, p.amount]));
  assert.deepEqual([...got.keys()].sort(), [...expected.keys()].sort(), what);
  for (const [id, amount] of expected) assert.ok(Math.abs(got.get(id)! - amount) <= TOLERANCE, `${what}, ${id}: ${got.get(id)} statt ${amount}`);
}

/** Jede Woche passt zu ihren Gerichten und zum Vorrat, mit dem sie beginnt (Woche 1: `startPantry`, danach der Rest der Vorwoche). */
function assertConsistent(plan: MonthPlan, startPantry: StockItem[], recipes = catalogRecipes, ingredients = catalogIngredients) {
  let pantry = new Map(aggregatePantry(startPantry).map((p) => [p.ingredientId, p.amount]));
  plan.weeks.forEach((week, w) => {
    const label = `Woche ${w + 1}`;
    const expected = recompute(week, pantry, recipes, ingredients);
    assert.deepEqual(week.shoppingList.map((i) => i.ingredientId), [...expected.items.keys()].sort((a, b) => a.localeCompare(b)), `${label}: Zutaten`);
    for (const item of week.shoppingList) {
      const e = expected.items.get(item.ingredientId)!;
      const i = ingredients.get(item.ingredientId)!;
      const what = `${label}, ${item.ingredientId}`;
      assert.equal(item.packs, e.packs, `${what}: Packungen`);
      assert.ok(Math.abs(item.needed - e.needed) <= TOLERANCE, `${what}: braucht ${item.needed} statt ${e.needed}`);
      assert.ok(Math.abs(item.fromPantry - e.fromPantry) <= TOLERANCE, `${what}: aus dem Vorrat ${item.fromPantry} statt ${e.fromPantry}`);
      assert.ok(Math.abs(item.leftover - e.leftover) <= TOLERANCE, `${what}: Rest ${item.leftover} statt ${e.leftover}`);
      assert.equal(item.durable, e.durable, `${what}: haltbar`);
      assert.deepEqual([item.unit, item.packSize, item.price], [i.unit, i.packSize, round2(item.packs * i.packPrice)], `${what}: Packung und Preis`);
      assert.equal(week.spoilageWarnings.some((s) => s.ingredientId === item.ingredientId), e.spoils, `${what}: Hinweis „verdirbt“`);
    }
    assert.equal(week.totalPrice, round2(week.shoppingList.reduce((s, i) => s + i.price, 0)), `${label}: Preis`);
    assertSameAmounts(week.unusedPantry, expected.unused, `${label}: ungenutzter Vorrat`);
    assertSameAmounts(week.endPantry, expected.end, `${label}: Vorrat danach`);
    for (let day = week.startDay; day < week.startDay + week.days; day++) {
      const kcal = week.meals.filter((m) => m.day === day).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0);
      assert.ok(Math.abs(week.dailyKcalPerPerson[day - week.startDay]! - kcal) <= 2, `${label}, Tag ${day}: ${week.dailyKcalPerPerson[day - week.startDay]} kcal statt ${kcal}`);
    }
    pantry = new Map(week.endPantry.map((p) => [p.ingredientId, p.amount]));
  });
}

/**
 * Einkaufen nach den Listen und Kochen in der Reihenfolge der Tage: Für jedes Gericht ist alles da – ein doppelt
 * gekochtes (V5.3) kocht seine Reste mit, die Reste selbst brauchen nichts.
 */
function assertCookable(plan: MonthPlan, startPantry: StockItem[], recipes = catalogRecipes) {
  let stock = startPantry;
  for (const week of plan.weeks) {
    stock = addToPantry(
      stock,
      week.shoppingList.filter((i) => i.packs > 0).map((i) => ({ ingredientId: i.ingredientId, amount: i.packs * i.packSize })),
    );
    for (const meal of [...week.meals].sort((a, b) => a.day - b.day)) {
      const r = recipes.get(meal.recipeId)!;
      const portions = meal.leftoverOf ? 0 : meal.portions + (meal.leftovers?.portions ?? 0);
      const needs = new Map<string, number>();
      for (const ri of r.ingredients) needs.set(ri.ingredientId, (needs.get(ri.ingredientId) ?? 0) + ri.amount * portions);
      for (const e of meal.extras) needs.set(e.ingredientId, (needs.get(e.ingredientId) ?? 0) + e.amount);
      for (const [id, need] of needs) {
        const have = totalOf(stock, id);
        assert.ok(have >= need - TOLERANCE * 2, `Tag ${meal.day} (${meal.recipeId}): braucht ${need} ${id}, im Vorrat ${have}`);
      }
      stock = consumeMeal(stock, meal, r);
    }
  }
}

/** Alles außer den Tagen `days` ist wie vorher. */
function assertOtherDaysUnchanged(before: MonthPlan, after: MonthPlan, ...days: number[]) {
  assert.equal(after.startDate, before.startDate);
  assert.deepEqual(
    allMeals(after).filter((m) => !days.includes(m.day)),
    allMeals(before).filter((m) => !days.includes(m.day)),
  );
  after.weeks.forEach((week, w) => {
    const old = before.weeks[w]!;
    assert.deepEqual([week.startDay, week.days], [old.startDay, old.days]);
    week.dailyKcalPerPerson.forEach((kcal, i) => {
      if (!days.includes(week.startDay + i)) assert.equal(kcal, old.dailyKcalPerPerson[i], `Woche ${w + 1}, Tag ${week.startDay + i}`);
    });
  });
}

/**
 * Reste (V5.3) hängen an ihrem Gericht und umgekehrt: dasselbe Rezept, dieselben Kalorien und dieselbe Portion je Person,
 * die Menge der Reste steht beim Gericht, höchstens LEFTOVER_MAX_DAYS Tage später. Beide sind fixiert, verwerten keine
 * Reste von Packungen, und Reste haben selbst keine Reste.
 */
function assertLeftoversLinked(plan: MonthPlan, people = 2) {
  const perPerson = (m: PlannedMeal) => m.portions / (plan.slotPeople?.[mealKey(m)] ?? people);
  for (const meal of allMeals(plan)) {
    const label = mealKey(meal);
    if (meal.leftovers) {
      const rest = at(plan, meal.leftovers.day, meal.leftovers.mealType);
      assert.ok(rest?.leftoverOf, `${label}: keine Reste an ${meal.leftovers.day}:${meal.leftovers.mealType}`);
      assert.deepEqual(rest.leftoverOf, { day: meal.day, mealType: meal.mealType }, `${label}: Reste von einem anderen Gericht`);
      assert.deepEqual([rest.recipeId, rest.recipeName, rest.nutrientsPerPortion], [meal.recipeId, meal.recipeName, meal.nutrientsPerPortion], `${label}: Rezept`);
      assert.ok(Math.abs(rest.portions - meal.leftovers.portions) < 1e-9, `${label}: ${meal.leftovers.portions} statt ${rest.portions} Portionen Reste`);
      assert.ok(Math.abs(perPerson(rest) - perPerson(meal)) < 1e-3, `${label}: Portion je Person`);
      assert.ok(leftoverFits(meal, rest), `${label}: Reste an ${mealKey(rest)} passen nicht`);
      assert.deepEqual([meal.locked, meal.extras], [true, []], `${label}: fixiert, ohne Resteverwertung`);
    }
    if (meal.leftoverOf && meal.leftoverOf.day < 0) {
      // Das Gericht liegt vor dem Plan (V5.3 Teil 5): gekocht ist es schon, die Reste haben ihre Portionen selbst.
      assert.ok(leftoverFits(meal.leftoverOf, meal) && meal.portions > 0, `${label}: Reste von vor dem Plan passen nicht`);
      assert.deepEqual([meal.extras, meal.leftovers, meal.fromStock], [[], undefined, undefined], `${label}: Reste`);
    } else if (meal.leftoverOf) {
      const source = at(plan, meal.leftoverOf.day, meal.leftoverOf.mealType);
      assert.deepEqual(
        source?.leftovers && { day: source.leftovers.day, mealType: source.leftovers.mealType },
        { day: meal.day, mealType: meal.mealType },
        `${label}: Reste ohne Gericht`,
      );
      assert.deepEqual([meal.locked, meal.extras, meal.leftovers, meal.fromStock], [true, [], undefined, undefined], `${label}: Reste`);
    }
  }
}

/** Kleiner deterministischer Zufall für die Serien von Änderungen. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Gerichte einzelner Tage ändern (V4.2 Teil 1)", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  it("die Nachrechnung stimmt für den Plan des Planers (Grundlage der übrigen Tests)", () => {
    assertConsistent(plan, []);
    assertCookable(plan, []);
  });

  it("Ersetzen: das gewählte Rezept steht am Platz, fixiert, mit etwa den Kalorien des alten Gerichts", () => {
    const old = at(plan, 3, "dinner")!;
    const choice = RECIPES.find((r) => r.mealTypes.includes("dinner") && !allMeals(plan).some((m) => m.recipeId === r.id))!;
    const next = edited(replaceMeal(plan, { day: 3, mealType: "dinner" }, choice, context()));
    const meal = at(next, 3, "dinner")!;
    const factor = Math.round(Math.min(1.5, Math.max(0.7, old.nutrientsPerPortion.kcal / recipeKcal(choice))) * 20) / 20;
    assert.deepEqual(
      { ...meal, nutrientsPerPortion: undefined },
      { day: 3, mealType: "dinner", recipeId: choice.id, recipeName: choice.name, portions: factor * 2, locked: true, extras: [], nutrientsPerPortion: undefined },
    );
    assert.equal(meal.nutrientsPerPortion.kcal, Math.round(recipeKcal(choice) * factor));
    assertOtherDaysUnchanged(plan, next, 3);
    assertConsistent(next, []);
    assertCookable(next, []);
    // Kalorien des Tages: die drei Gerichte des Tages.
    const kcal = allMeals(next).filter((m) => m.day === 3).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0);
    assert.ok(Math.abs(next.weeks[0]!.dailyKcalPerPerson[3]! - kcal) <= 1);
  });

  it("Ersetzen: Zeilen der Einkaufsliste, die das Gericht nicht betrifft, bleiben genau, wie sie waren", () => {
    const old = at(plan, 2, "lunch")!;
    const oldIds = new Set(catalogRecipes.get(old.recipeId)!.ingredients.map((ri) => ri.ingredientId));
    const choice = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== old.recipeId)!;
    const touched = new Set([...oldIds, ...choice.ingredients.map((ri) => ri.ingredientId), ...old.extras.map((e) => e.ingredientId)]);
    const next = edited(replaceMeal(plan, { day: 2, mealType: "lunch" }, choice, context()));
    const untouched = (list: WeekPlan["shoppingList"]) => list.filter((i) => !touched.has(i.ingredientId));
    assert.ok(untouched(plan.weeks[0]!.shoppingList).length > 0);
    assert.deepEqual(untouched(next.weeks[0]!.shoppingList), untouched(plan.weeks[0]!.shoppingList));
    // Spätere Wochen ändern sich höchstens, wo sich der Vorrat nach der ersten Woche geändert hat.
    const changed = new Set(
      [...next.weeks[0]!.endPantry, ...plan.weeks[0]!.endPantry]
        .map((p) => p.ingredientId)
        .filter((id) => next.weeks[0]!.endPantry.find((p) => p.ingredientId === id)?.amount !== plan.weeks[0]!.endPantry.find((p) => p.ingredientId === id)?.amount),
    );
    const notCarried = (list: WeekPlan["shoppingList"]) => list.filter((i) => !changed.has(i.ingredientId));
    assert.deepEqual(notCarried(next.weeks[1]!.shoppingList), notCarried(plan.weeks[1]!.shoppingList));
  });

  it("Ersetzen ändert auch die folgenden Wochen, wenn sich ändert, was von der Woche übrig bleibt", () => {
    // Ein Gericht der ersten Woche so ersetzen, dass Woche 2 mit dem neuen Rest der ersten Woche anders einkaufen muss
    // (nachgerechnet mit `recompute`). Ohne Anpassung stünde in Woche 2 noch die alte Liste.
    const oldWeek2 = new Map(plan.weeks[1]!.shoppingList.map((i) => [i.ingredientId, i]));
    let found: MonthPlan | undefined;
    for (const slot of plan.weeks[0]!.meals) {
      for (const choice of RECIPES.filter((r) => r.mealTypes.includes(slot.mealType))) {
        const next = replaceMeal(plan, slot, choice, context());
        if ("refused" in next) continue;
        const rest = new Map(next.plan.weeks[0]!.endPantry.map((p) => [p.ingredientId, p.amount]));
        const week2 = recompute(plan.weeks[1]!, rest, catalogRecipes, catalogIngredients);
        const differs = [...week2.items].some(([id, e]) => e.packs !== oldWeek2.get(id)!.packs || Math.abs(e.fromPantry - oldWeek2.get(id)!.fromPantry) > TOLERANCE);
        if (differs) {
          found = next.plan;
          break;
        }
      }
      if (found) break;
    }
    assert.ok(found, "kein passendes Beispiel im Katalog");
    assert.notDeepEqual(found.weeks[1]!.shoppingList, plan.weeks[1]!.shoppingList);
    assertConsistent(found, []);
    assertCookable(found, []);
  });

  it("Entfernen: die Mahlzeit fällt weg, merkt sich das und kauft dafür nichts mehr ein", () => {
    const old = at(plan, 4, "lunch")!;
    const next = edited(removeMeal(plan, { day: 4, mealType: "lunch" }, context()));
    assert.equal(at(next, 4, "lunch"), undefined);
    assert.deepEqual(next.skipped, ["4:lunch"]);
    assertOtherDaysUnchanged(plan, next, 4);
    assert.deepEqual(
      allMeals(next).filter((m) => m.day === 4),
      allMeals(plan).filter((m) => m.day === 4 && m.mealType !== "lunch"),
    );
    assertConsistent(next, []);
    assertCookable(next, []);
    // Was nur dieses Gericht brauchte, steht nicht mehr auf der Liste.
    const others = new Set(next.weeks[0]!.meals.flatMap((m) => catalogRecipes.get(m.recipeId)!.ingredients.map((ri) => ri.ingredientId)));
    for (const ri of catalogRecipes.get(old.recipeId)!.ingredients) {
      if (!others.has(ri.ingredientId)) assert.ok(!next.weeks[0]!.shoppingList.some((i) => i.ingredientId === ri.ingredientId), ri.ingredientId);
    }
    const kcal = allMeals(next).filter((m) => m.day === 4).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0);
    assert.ok(Math.abs(next.weeks[0]!.dailyKcalPerPerson[4]! - kcal) <= 1);
  });

  it("Hinzufügen: eine entfernte Mahlzeit kommt mit einem neuen Rezept zurück, die Portion wie beim Rest des Tages", () => {
    const removed = edited(removeMeal(plan, { day: 9, mealType: "breakfast" }, context()));
    const choice = RECIPES.find((r) => r.mealTypes.includes("breakfast") && r.id !== at(plan, 9, "breakfast")!.recipeId)!;
    const next = edited(addMeal(removed, { day: 9, mealType: "breakfast" }, choice, context()));
    assert.ok(!("skipped" in next), "nichts mehr entfernt");
    const meal = at(next, 9, "breakfast")!;
    const lunch = at(next, 9, "lunch")!;
    const dinner = at(next, 9, "dinner")!;
    const factor = Math.round(((lunch.portions + dinner.portions) / 2 / 2) * 20) / 20;
    assert.deepEqual([meal.recipeId, meal.portions, meal.locked, meal.extras], [choice.id, factor * 2, true, []]);
    // In der Reihenfolge der Mahlzeiten: Frühstück vor Mittag- und Abendessen.
    assert.deepEqual(
      next.weeks[1]!.meals.filter((m) => m.day === 9).map((m) => m.mealType),
      ["breakfast", "lunch", "dinner"],
    );
    assertOtherDaysUnchanged(plan, next, 9);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("Hinzufügen: eine Mahlzeit, die sonst nicht geplant wird (z. B. Frühstück für Gäste)", () => {
    const twoMeals = planFor(settings({ people: 2, mealTypes: ["lunch", "dinner"] }));
    const choice = RECIPES.find((r) => r.mealTypes.includes("breakfast"))!;
    const next = edited(addMeal(twoMeals, { day: 12, mealType: "breakfast" }, choice, context()));
    assert.equal(at(next, 12, "breakfast")?.recipeId, choice.id);
    assert.ok(!("skipped" in next), "nichts entfernt");
    assertOtherDaysUnchanged(twoMeals, next, 12);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("mit Vorrat zu Beginn: was aus dem Vorrat kommt, rechnet die Änderung mit", () => {
    const pantry = addToPantry([], [
      { ingredientId: "kartoffeln", amount: 2000 },
      { ingredientId: "reis", amount: 500 },
      { ingredientId: "haferflocken", amount: 500 },
    ], "2026-11-22");
    const withPantry = planFor(answers, pantry);
    assertConsistent(withPantry, pantry);
    const rnd = random(7);
    let next = withPantry;
    // Jedes Gericht der ersten Woche, das Kartoffeln, Reis oder Haferflocken braucht, durch ein anderes ersetzen.
    for (const slot of withPantry.weeks[0]!.meals) {
      const uses = catalogRecipes.get(slot.recipeId)!.ingredients.some((ri) => ["kartoffeln", "reis", "haferflocken"].includes(ri.ingredientId));
      if (!uses) continue;
      const choices = RECIPES.filter((r) => r.mealTypes.includes(slot.mealType) && r.id !== slot.recipeId);
      next = edited(replaceMeal(next, slot, choices[Math.floor(rnd() * choices.length)]!, context()));
      assertConsistent(next, pantry);
    }
    assert.notDeepEqual(next, withPantry);
    assertCookable(next, pantry);
  });

  it("eine Serie von Änderungen an vielen Tagen: jede Woche passt danach zu ihren Gerichten und ist kochbar", () => {
    const pantry = addToPantry([], [{ ingredientId: "kartoffeln", amount: 1500 }], "2026-11-22");
    const start = planFor(answers, pantry);
    const rnd = random(42);
    let next = start;
    let changes = 0;
    for (let step = 0; step < 40; step++) {
      const day = Math.floor(rnd() * 30);
      const mealType = (["breakfast", "lunch", "dinner"] as const)[Math.floor(rnd() * 3)]!;
      const choices = RECIPES.filter((r) => r.mealTypes.includes(mealType));
      const choice = choices[Math.floor(rnd() * choices.length)]!;
      const slot = { day, mealType };
      const action = rnd();
      const result = at(next, day, mealType)
        ? action < 0.7
          ? replaceMeal(next, slot, choice, context())
          : removeMeal(next, slot, context())
        : addMeal(next, slot, choice, context());
      next = edited(result);
      changes++;
      assertConsistent(next, pantry);
    }
    assert.equal(changes, 40);
    assertCookable(next, pantry);
  });
});

describe("Was beim Ändern eines Tages nicht geht", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;
  const anyLunch = () => RECIPES.find((r) => r.mealTypes.includes("lunch"))!;

  before(() => {
    plan = planFor(answers);
  });

  it("Gegessenes bleibt, wie es war", () => {
    const ctx = context({ eaten: ["5:lunch"] });
    assert.deepEqual(replaceMeal(plan, { day: 5, mealType: "lunch" }, anyLunch(), ctx), { refused: "eaten" });
    assert.deepEqual(removeMeal(plan, { day: 5, mealType: "lunch" }, ctx), { refused: "eaten" });
    // Die anderen Mahlzeiten des Tages lassen sich ändern.
    assert.ok("plan" in removeMeal(plan, { day: 5, mealType: "dinner" }, ctx));
  });

  it("vergangene Tage bleiben, wie sie waren; heute lässt sich ändern", () => {
    const ctx = context({ todayIndex: 3 });
    assert.deepEqual(replaceMeal(plan, { day: 2, mealType: "lunch" }, anyLunch(), ctx), { refused: "past" });
    assert.deepEqual(removeMeal(plan, { day: 0, mealType: "lunch" }, ctx), { refused: "past" });
    assert.deepEqual(addMeal(edited(removeMeal(plan, { day: 1, mealType: "lunch" }, context())), { day: 1, mealType: "lunch" }, anyLunch(), ctx), {
      refused: "past",
    });
    assert.ok("plan" in replaceMeal(plan, { day: 3, mealType: "lunch" }, anyLunch(), ctx));
  });

  it("Tage außerhalb des Plans, belegte und leere Plätze", () => {
    const ctx = context();
    const days = MONTH_WEEKS.reduce((a, b) => a + b, 0);
    assert.deepEqual(replaceMeal(plan, { day: days, mealType: "lunch" }, anyLunch(), ctx), { refused: "outside" });
    assert.deepEqual(removeMeal(plan, { day: -1, mealType: "lunch" }, ctx), { refused: "outside" });
    assert.deepEqual(addMeal(plan, { day: 6, mealType: "lunch" }, anyLunch(), ctx), { refused: "occupied" });
    const removed = edited(removeMeal(plan, { day: 6, mealType: "lunch" }, ctx));
    assert.deepEqual(removeMeal(removed, { day: 6, mealType: "lunch" }, ctx), { refused: "missing" });
    assert.deepEqual(replaceMeal(removed, { day: 6, mealType: "lunch" }, anyLunch(), ctx), { refused: "missing" });
  });

  it("ändert den Plan nicht, den es bekommt", () => {
    const copy = structuredClone(plan);
    edited(replaceMeal(plan, { day: 8, mealType: "dinner" }, RECIPES.find((r) => r.mealTypes.includes("dinner"))!, context()));
    edited(removeMeal(plan, { day: 8, mealType: "lunch" }, context()));
    assert.deepEqual(plan, copy);
  });
});

describe("Tag ändern, wenn es ein Rezept der Woche nicht mehr gibt", () => {
  // Eigene Rezepte: „a“ und „b“ brauchen dieselbe Zutat; „b“ ist inzwischen gelöscht, steht aber noch im Plan.
  const zutat = ingredient({ id: "zutat", packSize: 1000, shelfLifeDays: 30 });
  const andere = ingredient({ id: "andere", packSize: 500, shelfLifeDays: 30 });
  const ingredients = new Map([zutat, andere].map((i) => [i.id, i]));
  const a = recipe({ id: "a", ingredients: [{ ingredientId: "zutat", amount: 120 }] });
  const b = recipe({ id: "b", ingredients: [{ ingredientId: "zutat", amount: 150 }] });
  const c = recipe({ id: "c", ingredients: [{ ingredientId: "zutat", amount: 80 }, { ingredientId: "andere", amount: 100 }] });

  it("behält in der Einkaufsliste, was das gelöschte Rezept braucht", () => {
    const answers = settings({ people: 1, mealTypes: ["lunch"] });
    const plan = planMonth({ request: requestFor(answers, []), recipes: [a, b], ingredients, startDate: START });
    const week = plan.weeks[0]!;
    const slot = week.meals.find((m) => m.recipeId === "a");
    assert.ok(slot && week.meals.some((m) => m.recipeId === "b"), "Woche mit beiden Rezepten");
    const lookup = new Map([a, c].map((r) => [r.id, r]));
    const next = edited(replaceMeal(plan, slot, c, context({ people: 1, ingredients, recipe: (id) => lookup.get(id) })));
    const before = week.shoppingList.find((i) => i.ingredientId === "zutat")!;
    const after = next.weeks[0]!.shoppingList.find((i) => i.ingredientId === "zutat")!;
    const meal = at(next, slot.day, slot.mealType)!;
    const expected = before.needed - 120 * slot.portions + 80 * meal.portions;
    assert.ok(Math.abs(after.needed - expected) <= TOLERANCE, `${after.needed} statt ${expected}`);
    assert.ok(next.weeks[0]!.shoppingList.some((i) => i.ingredientId === "andere"));
  });
});

describe("Kalorien des ersetzten Gerichts", () => {
  const leicht = ingredient({ id: "leicht", nutrients: { kcal: 50, protein: 1, carbs: 10, fat: 0 } });
  const ingredients = new Map([leicht].map((i) => [i.id, i]));
  const lookup = new Map<string, Recipe>();
  const ctx = context({ people: 3, ingredients, recipe: (id) => lookup.get(id) });
  const plan = (kcal: number): MonthPlan => ({
    startDate: START,
    weeks: [
      {
        startDay: 0,
        days: 7,
        meals: [
          { day: 0, mealType: "lunch", recipeId: "alt", recipeName: "alt", portions: 3, nutrientsPerPortion: { kcal, protein: 0, carbs: 0, fat: 0 }, locked: false, extras: [] },
        ],
        shoppingList: [],
        totalPrice: 0,
        wasteRatio: 0,
        unusedPantry: [],
        dailyKcalPerPerson: [kcal, 0, 0, 0, 0, 0, 0],
        spoilageWarnings: [],
        endPantry: [],
      },
    ],
  });

  it("nimmt so viele Portionen, dass es etwa so viel liefert wie das alte – zwischen 0,7 und 1,5 Portionen je Person", () => {
    // 400 g „leicht“ = 200 kcal je Portion.
    const r = recipe({ id: "neu", ingredients: [{ ingredientId: "leicht", amount: 400 }] });
    const portions = (kcal: number) => at(edited(replaceMeal(plan(kcal), { day: 0, mealType: "lunch" }, r, ctx)), 0, "lunch")!.portions;
    assert.equal(portions(200), 3);
    assert.equal(portions(250), 3.75);
    assert.equal(portions(1000), 1.5 * 3);
    assert.equal(portions(50), 0.7 * 3);
    const meal = at(edited(replaceMeal(plan(250), { day: 0, mealType: "lunch" }, r, ctx)), 0, "lunch")!;
    assert.deepEqual(meal.nutrientsPerPortion, { kcal: 250, protein: 5, carbs: 50, fat: 0 });
  });
});

// V4.2 Teil 3b: „Rest der Woche neu berechnen“ im Tagesdialog. Der Planer plant nur die Woche des Tages neu – um die
// Änderungen herum; Vergangenes, Gegessenes und Fixiertes bleibt. Die Wochen davor bleiben ganz, die danach behalten
// ihre Gerichte und rechnen nur nach, was sich am Vorrat zu ihrem Beginn ändert.

describe("Vorrat zu Beginn der ersten Woche aus dem Plan (V4.2 Teil 3b)", () => {
  // Haltbares (Kartoffeln, Reis, Haferflocken) und Verderbliches (Milch, Zucchini, Sahne), das der Planer teils
  // aufbraucht, teils über die Resteverwertung verteilt und teils übrig lässt.
  const answers = settings({ people: 2 });
  const pantry = addToPantry([], [
    { ingredientId: "kartoffeln", amount: 2000 },
    { ingredientId: "reis", amount: 500 },
    { ingredientId: "haferflocken", amount: 500 },
    { ingredientId: "milch", amount: 600 },
    { ingredientId: "zucchini", amount: 1 },
    { ingredientId: "sahne", amount: 150 },
  ], "2026-11-22");
  const start = new Map(aggregatePantry(pantry).map((p) => [p.ingredientId, p.amount]));

  it("ergibt den Vorrat, mit dem der Planer die Woche geplant hat – den speichert der Plan nicht", () => {
    assertSameAmounts(weekStartPantry(planFor(answers, pantry).weeks[0]!), start, "Vorrat zu Beginn");
    assertSameAmounts(weekStartPantry(planFor(answers).weeks[0]!), new Map(), "ohne Vorrat");
  });

  it("auch nach Änderungen einzelner Tage der Woche", () => {
    let plan = planFor(answers, pantry);
    const rnd = random(3);
    for (const slot of plan.weeks[0]!.meals.slice(0, 10)) {
      const choices = RECIPES.filter((r) => r.mealTypes.includes(slot.mealType) && r.id !== slot.recipeId);
      const choice = choices[Math.floor(rnd() * choices.length)]!;
      plan = edited(rnd() < 0.7 ? replaceMeal(plan, slot, choice, context()) : removeMeal(plan, slot, context()));
      assertSameAmounts(weekStartPantry(plan.weeks[0]!), start, `Vorrat zu Beginn nach Änderung an ${mealKey(slot)}`);
    }
  });
});

describe("Rest der Woche neu berechnen (V4.2 Teil 3b)", () => {
  const answers = settings({ people: 2 });
  const pantry = addToPantry([], [
    { ingredientId: "kartoffeln", amount: 1500 },
    { ingredientId: "milch", amount: 600 },
  ], "2026-11-22");
  const lookup = (id: string) => catalogRecipes.get(id);
  /** Wie der Plan-Tab: der Fragebogen und – fürs Planen ab heute – der Vorrat, wie er heute ist. */
  const weekReplan = (plan: MonthPlan, day: number, todayIndex: number, eaten: string[] = [], current: StockItem[] = pantry) =>
    replanWeek({
      plan,
      day,
      request: requestFor(answers, current),
      recipes: RECIPES,
      ingredients: catalogIngredients,
      today: addDays(START, todayIndex),
      eaten,
      recipe: lookup,
    });
  const portionsOf = (plan: MonthPlan, day: number) => [...new Set(allMeals(plan).filter((m) => m.day === day).map((m) => m.portions))];
  let plan: MonthPlan;
  /** Tag 3: Abendessen ersetzt (mit eigenen Portionen, wie im Tagesdialog), Mittagessen entfernt; heute ist Tag 2. */
  let changed: MonthPlan;

  before(() => {
    plan = planFor(answers, pantry);
    const ctx = context({ todayIndex: 2 });
    // Ein Abendessen, dessen Portionen sich von denen des Planers für Tag 3 unterscheiden – so zeigt sich, ob der Planer
    // den Tag wirklich neu rechnet (er gibt allen Gerichten eines Tages dieselbe Portion).
    const dinner = RECIPES.filter((r) => r.mealTypes.includes("dinner") && !allMeals(plan).some((m) => m.recipeId === r.id))
      .map((r) => edited(replaceMeal(plan, { day: 3, mealType: "dinner" }, r, ctx)))
      .find((next) => portionsOf(next, 3).length > 1);
    assert.ok(dinner, "kein passendes Abendessen im Katalog");
    changed = edited(removeMeal(dinner, { day: 3, mealType: "lunch" }, ctx));
  });

  it("plant die Woche des Tages um die Änderungen herum neu, die anderen Wochen behalten ihre Gerichte", () => {
    const result = weekReplan(changed, 3, 2, ["2:breakfast"]);
    assert.equal(result.startDate, START);
    // Die Änderungen des Tages bleiben: das ersetzte Abendessen fixiert, das Mittagessen entfällt.
    const dinner = at(changed, 3, "dinner")!;
    assert.deepEqual([at(result, 3, "dinner")?.recipeId, at(result, 3, "dinner")?.locked], [dinner.recipeId, true]);
    assert.equal(at(result, 3, "lunch"), undefined);
    assert.deepEqual(result.skipped, ["3:lunch"]);
    // Neu gerechnet: Alle Gerichte des Tages haben wieder die Portion des Planers.
    assert.equal(portionsOf(result, 3).length, 1, `Portionen an Tag 3: ${portionsOf(result, 3).join(", ")}`);
    // Vergangenes (Tag 0 und 1) und Gegessenes bleibt, ohne 🔒. Die Portionen vergangener Tage bleiben gleich; Gegessenes
    // von heute bekommt wie beim Tauschen die Portion, die der Planer dem Tag gibt.
    for (const m of allMeals(changed).filter((m) => m.day < 2 || mealKey(m) === "2:breakfast")) {
      const now = at(result, m.day, m.mealType);
      assert.deepEqual([now?.recipeId, now?.locked], [m.recipeId, false], mealKey(m));
      if (m.day < 2) assert.equal(now?.portions, m.portions, mealKey(m));
    }
    // Die Wochen danach: dieselben Gerichte mit denselben Portionen und Resten.
    assert.deepEqual(result.weeks.slice(1).map((w) => w.meals), changed.weeks.slice(1).map((w) => w.meals));
    assert.deepEqual(result.mealTypes, answers.mealTypes);
    // Jede Woche passt zu ihren Gerichten und ist kochbar – mit dem Vorrat, mit dem der Plan begann.
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("Zeilen der folgenden Wochen, deren Vorrat zu Beginn gleich bleibt, bleiben genau, wie sie waren", () => {
    const result = weekReplan(changed, 3, 2);
    const amounts = (items: { ingredientId: string; amount: number }[]) => new Map(items.map((p) => [p.ingredientId, p.amount]));
    for (let w = 1; w < result.weeks.length; w++) {
      const before = amounts(changed.weeks[w - 1]!.endPantry);
      const after = amounts(result.weeks[w - 1]!.endPantry);
      const carried = new Set([...before.keys(), ...after.keys()].filter((id) => before.get(id) !== after.get(id)));
      const untouched = (list: WeekPlan["shoppingList"]) => list.filter((i) => !carried.has(i.ingredientId));
      assert.deepEqual(untouched(result.weeks[w]!.shoppingList), untouched(changed.weeks[w]!.shoppingList), `Woche ${w + 1}`);
    }
  });

  it("in einer späteren Woche: die Wochen davor bleiben ganz", () => {
    const ctx = context({ todayIndex: 8 });
    const lunch = RECIPES.filter((r) => r.mealTypes.includes("lunch") && r.id !== at(changed, 9, "lunch")!.recipeId).find(
      (r) => portionsOf(edited(replaceMeal(changed, { day: 9, mealType: "lunch" }, r, ctx)), 9).length > 1,
    )!;
    const later = edited(replaceMeal(changed, { day: 9, mealType: "lunch" }, lunch, ctx));
    const result = weekReplan(later, 9, 8);
    assert.equal(result.startDate, START);
    assert.deepEqual(result.weeks[0], later.weeks[0]);
    assert.deepEqual([at(result, 9, "lunch")?.recipeId, at(result, 9, "lunch")?.locked], [lunch.id, true]);
    assert.equal(portionsOf(result, 9).length, 1, `Portionen an Tag 9: ${portionsOf(result, 9).join(", ")}`);
    const dish = (m: PlannedMeal) => [mealKey(m), m.recipeId, m.portions, m.locked];
    assert.deepEqual(allMeals(result).filter((m) => m.day === 7).map(dish), allMeals(later).filter((m) => m.day === 7).map(dish), "Tag 7 ist vorbei");
    assert.deepEqual(result.weeks.slice(2).map((w) => w.meals), later.weeks.slice(2).map((w) => w.meals));
    assert.deepEqual(result.skipped, ["3:lunch"]);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("die erste Woche beginnt mit dem Vorrat des Plans, nicht mit dem von heute", () => {
    // Was seit dem Planen gekocht, gekauft und gebucht wurde, steckt im heutigen Vorrat; die Woche kauft aber zu ihrem
    // Beginn ein. Mit dem heutigen Vorrat stünden die vergangenen Tage ein zweites Mal auf der Liste.
    const result = weekReplan(changed, 3, 2, [], addToPantry([], [{ ingredientId: "reis", amount: 1000 }], "2026-11-25"));
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("ändert den Plan nicht, den es bekommt", () => {
    const copy = structuredClone(changed);
    weekReplan(changed, 3, 2);
    assert.deepEqual(changed, copy);
  });
});

// V4.3 Teil 1: Gäste einladen – für eine Mahlzeit oder einen ganzen Tag mehr (oder weniger) Personen als in den
// Einstellungen. Jede Person bekommt dieselbe Portion: Portionen und Einkaufsliste wachsen mit, die Kalorien je Person
// (und damit, was beim Abhaken ins Tagebuch kommt) bleiben.

describe("Gäste: Personen je Mahlzeit bzw. Tag (V4.3 Teil 1)", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  /** Ein Gericht ab Tag `from` ohne Resteverwertung (seine Kalorien je Person bleiben dann genau gleich). */
  const plainMeal = (p: MonthPlan, from: number) => allMeals(p).find((m) => m.day >= from && m.extras.length === 0)!;
  const near = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} statt ${expected}`);
  const neededOf = (week: WeekPlan, id: string) => week.shoppingList.find((i) => i.ingredientId === id)?.needed ?? 0;
  const weekOf = (p: MonthPlan, day: number) => p.weeks.findIndex((w) => day >= w.startDay && day < w.startDay + w.days);

  it("eine Mahlzeit für sechs statt zwei Personen: dieselbe Portion je Person, die Einkaufsliste kauft für alle ein", () => {
    const old = plainMeal(plan, 5);
    const slot = { day: old.day, mealType: old.mealType };
    const next = edited(setMealPeople(plan, slot, 6, context()));
    const meal = at(next, slot.day, slot.mealType)!;
    near(meal.portions, old.portions * 3, "Portionen");
    // Alles andere am Gericht bleibt – auch die Kalorien je Person, die beim Abhaken ins Tagebuch kommen.
    assert.deepEqual({ ...meal, portions: 0 }, { ...old, portions: 0 });
    assert.deepEqual(next.slotPeople, { [mealKey(slot)]: 6 });
    assertOtherDaysUnchanged(plan, next, slot.day);
    const sameDayOthers = (p: MonthPlan) => allMeals(p).filter((m) => m.day === slot.day && m.mealType !== slot.mealType);
    assert.deepEqual(sameDayOthers(next), sameDayOthers(plan));
    const w = weekOf(plan, slot.day);
    assert.deepEqual(next.weeks[w]!.dailyKcalPerPerson, plan.weeks[w]!.dailyKcalPerPerson, "Kalorien je Person");
    for (const ri of catalogRecipes.get(old.recipeId)!.ingredients) {
      const more = neededOf(next.weeks[w]!, ri.ingredientId) - neededOf(plan.weeks[w]!, ri.ingredientId);
      assert.ok(Math.abs(more - ri.amount * old.portions * 2) <= TOLERANCE, `${ri.ingredientId}: ${more} mehr`);
    }
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("zurück auf die Zahl aus den Einstellungen: Gericht und Einkaufsliste sind wieder wie vorher", () => {
    const old = plainMeal(plan, 5);
    const slot = { day: old.day, mealType: old.mealType };
    const back = edited(setMealPeople(edited(setMealPeople(plan, slot, 6, context())), slot, 2, context()));
    assert.ok(!("slotPeople" in back), "keine Personen je Platz mehr");
    assert.deepEqual(at(back, slot.day, slot.mealType), old);
    back.weeks.forEach((week, w) => {
      const before = plan.weeks[w]!;
      const packs = (list: WeekPlan["shoppingList"]) => list.map((i) => [i.ingredientId, i.packs]);
      assert.deepEqual(packs(week.shoppingList), packs(before.shoppingList), `Woche ${w + 1}`);
      for (const item of week.shoppingList) {
        assert.ok(Math.abs(item.needed - neededOf(before, item.ingredientId)) <= TOLERANCE, `Woche ${w + 1}, ${item.ingredientId}`);
      }
    });
    assertConsistent(back, []);
  });

  it("weniger Personen (nur ich): kleinere Menge für den Tisch, die Liste braucht weniger", () => {
    const old = plainMeal(plan, 6);
    const slot = { day: old.day, mealType: old.mealType };
    const next = edited(setMealPeople(plan, slot, 1, context()));
    near(at(next, slot.day, slot.mealType)!.portions, old.portions / 2, "Portionen");
    assert.deepEqual(next.slotPeople, { [mealKey(slot)]: 1 });
    const w = weekOf(plan, slot.day);
    for (const ri of catalogRecipes.get(old.recipeId)!.ingredients) {
      const less = neededOf(plan.weeks[w]!, ri.ingredientId) - neededOf(next.weeks[w]!, ri.ingredientId);
      assert.ok(Math.abs(less - (ri.amount * old.portions) / 2) <= TOLERANCE, `${ri.ingredientId}: ${less} weniger`);
    }
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("mit Resteverwertung: das Gericht verwertet dann keine Reste mehr – die Liste kauft nichts nur dafür –, Kalorien je Person ohne die Reste", () => {
    const old = allMeals(plan).find((m) => m.day >= 1 && m.extras.length > 0);
    assert.ok(old, "kein Gericht mit Resteverwertung im Plan");
    const slot = { day: old.day, mealType: old.mealType };
    const next = edited(setMealPeople(plan, slot, 4, context()));
    const meal = at(next, slot.day, slot.mealType)!;
    near(meal.portions, old.portions * 2, "Portionen");
    assert.deepEqual(meal.extras, []);
    assert.equal(meal.nutrientsPerPortion.kcal, Math.round(recipeKcal(catalogRecipes.get(old.recipeId)!) * (old.portions / 2)));
    const w = weekOf(plan, slot.day);
    const kcal = allMeals(next).filter((m) => m.day === slot.day).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0);
    assert.ok(Math.abs(next.weeks[w]!.dailyKcalPerPerson[slot.day - next.weeks[w]!.startDay]! - kcal) <= 1, "Kalorien des Tages");
    assertOtherDaysUnchanged(plan, next, slot.day);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("ein ganzer Tag für Gäste: alle Mahlzeiten des Tages, Gegessenes bleibt, wie es war", () => {
    const next = edited(setDayPeople(plan, 7, 5, context({ eaten: ["7:breakfast"] })));
    assert.deepEqual(next.slotPeople, { "7:lunch": 5, "7:dinner": 5 });
    assert.deepEqual(at(next, 7, "breakfast"), at(plan, 7, "breakfast"));
    for (const mealType of ["lunch", "dinner"] as const) near(at(next, 7, mealType)!.portions, at(plan, 7, mealType)!.portions * 2.5, mealType);
    assertOtherDaysUnchanged(plan, next, 7);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("ein ganzer Tag merkt sich die Personen auch für Mahlzeiten, die erst dazukommen (z. B. Frühstück für Gäste)", () => {
    const twoMeals = planFor(settings({ people: 2, mealTypes: ["lunch", "dinner"] }));
    const guests = edited(setDayPeople(twoMeals, 12, 6, context()));
    assert.deepEqual(guests.slotPeople, { "12:breakfast": 6, "12:lunch": 6, "12:dinner": 6 });
    const choice = RECIPES.find((r) => r.mealTypes.includes("breakfast"))!;
    const next = edited(addMeal(guests, { day: 12, mealType: "breakfast" }, choice, context()));
    const perPerson = Math.round(((at(twoMeals, 12, "lunch")!.portions + at(twoMeals, 12, "dinner")!.portions) / 2 / 2) * 20) / 20;
    near(at(next, 12, "breakfast")!.portions, perPerson * 6, "Portionen des Frühstücks");
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("Ersetzen an einem Platz mit Gästen: das neue Gericht ist auch für alle; Entfernen merkt sich die Zahl fürs Hinzufügen", () => {
    const old = plainMeal(plan, 3);
    const slot = { day: old.day, mealType: old.mealType };
    const key = mealKey(slot);
    const guests = edited(setMealPeople(plan, slot, 6, context()));
    const choice = RECIPES.find((r) => r.mealTypes.includes(slot.mealType) && r.id !== old.recipeId)!;
    const replaced = edited(replaceMeal(guests, slot, choice, context()));
    const factor = Math.round(Math.min(1.5, Math.max(0.7, old.nutrientsPerPortion.kcal / recipeKcal(choice))) * 20) / 20;
    near(at(replaced, slot.day, slot.mealType)!.portions, factor * 6, "Portionen nach dem Ersetzen");
    assert.equal(at(replaced, slot.day, slot.mealType)!.nutrientsPerPortion.kcal, Math.round(recipeKcal(choice) * factor));
    assert.deepEqual(replaced.slotPeople, { [key]: 6 });
    assertConsistent(replaced, []);
    assertCookable(replaced, []);
    const removed = edited(removeMeal(guests, slot, context()));
    assert.deepEqual([removed.skipped, removed.slotPeople], [[key], { [key]: 6 }]);
    const added = edited(addMeal(removed, slot, choice, context()));
    const others = allMeals(removed).filter((m) => m.day === slot.day);
    const perPerson = Math.round((others.reduce((s, m) => s + m.portions / 2, 0) / others.length) * 20) / 20;
    near(at(added, slot.day, slot.mealType)!.portions, perPerson * 6, "Portionen nach dem Hinzufügen");
    assertConsistent(added, []);
    assertCookable(added, []);
  });

  it("Hinzufügen an einem Tag mit Gästen: die Portion je Person wie bei den übrigen Gerichten des Tages", () => {
    const guests = edited(setDayPeople(plan, 10, 6, context()));
    const removed = edited(removeMeal(guests, { day: 10, mealType: "lunch" }, context()));
    const choice = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== at(plan, 10, "lunch")!.recipeId)!;
    const added = edited(addMeal(removed, { day: 10, mealType: "lunch" }, choice, context()));
    const others = allMeals(removed).filter((m) => m.day === 10);
    const perPerson = Math.round((others.reduce((s, m) => s + m.portions / 6, 0) / others.length) * 20) / 20;
    near(at(added, 10, "lunch")!.portions, perPerson * 6, "Portionen");
    assertConsistent(added, []);
  });

  it("eine Serie von Änderungen mit Gästen: jede Woche passt danach zu ihren Gerichten und ist kochbar", () => {
    const pantry = addToPantry([], [{ ingredientId: "kartoffeln", amount: 1500 }], "2026-11-22");
    let next = planFor(answers, pantry);
    const rnd = random(11);
    let guestChanges = 0;
    for (let step = 0; step < 40; step++) {
      const day = Math.floor(rnd() * 30);
      const mealType = MEAL_TYPES[Math.floor(rnd() * 3)]!;
      const people = 1 + Math.floor(rnd() * 8);
      const choices = RECIPES.filter((r) => r.mealTypes.includes(mealType));
      const choice = choices[Math.floor(rnd() * choices.length)]!;
      const slot = { day, mealType };
      const action = rnd();
      let result: DayEditResult;
      if (action < 0.3) result = setMealPeople(next, slot, people, context());
      else if (action < 0.45) result = setDayPeople(next, day, people, context());
      else if (at(next, day, mealType)) result = action < 0.8 ? replaceMeal(next, slot, choice, context()) : removeMeal(next, slot, context());
      else result = addMeal(next, slot, choice, context());
      if (action < 0.45) guestChanges++;
      next = edited(result);
      assertConsistent(next, pantry);
      // Jedes Gericht hat eine Portion je Person, wie sie der Planer gibt – gerechnet mit den Personen seines Platzes.
      for (const m of allMeals(next)) {
        const perPerson = m.portions / (next.slotPeople?.[mealKey(m)] ?? 2);
        assert.ok(perPerson >= 0.7 - 1e-9 && perPerson <= 1.5 + 1e-9, `Schritt ${step}, ${mealKey(m)}: ${perPerson} Portionen je Person`);
      }
      for (const [key, n] of Object.entries(next.slotPeople ?? {})) {
        assert.ok(Number.isInteger(n) && n >= 1 && n <= MAX_MEAL_PEOPLE && n !== 2, `Schritt ${step}, ${key}: ${n} Personen`);
      }
    }
    assert.ok(guestChanges >= 10, `nur ${guestChanges} Änderungen der Personen`);
    assert.ok(Object.keys(next.slotPeople ?? {}).length > 0, "am Ende Plätze mit Gästen");
    assertCookable(next, pantry);
  });
});

describe("Was beim Ändern der Personen nicht geht (V4.3 Teil 1)", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  it("vergangene Tage, Gegessenes, Tage außerhalb des Plans und ungültige Zahlen", () => {
    const ctx = context({ todayIndex: 3, eaten: ["5:lunch"] });
    assert.deepEqual(setMealPeople(plan, { day: 2, mealType: "lunch" }, 6, ctx), { refused: "past" });
    assert.deepEqual(setDayPeople(plan, 2, 6, ctx), { refused: "past" });
    assert.deepEqual(setMealPeople(plan, { day: 5, mealType: "lunch" }, 6, ctx), { refused: "eaten" });
    const days = MONTH_WEEKS.reduce((a, b) => a + b, 0);
    assert.deepEqual(setMealPeople(plan, { day: days, mealType: "lunch" }, 6, ctx), { refused: "outside" });
    assert.deepEqual(setDayPeople(plan, -1, 6, ctx), { refused: "outside" });
    assert.deepEqual(setDayPeople(plan, 4.5, 6, ctx), { refused: "outside" });
    for (const n of [0, -2, 2.5, MAX_MEAL_PEOPLE + 1, Number.NaN]) {
      assert.deepEqual(setMealPeople(plan, { day: 4, mealType: "lunch" }, n, ctx), { refused: "invalid" }, String(n));
      assert.deepEqual(setDayPeople(plan, 4, n, ctx), { refused: "invalid" }, String(n));
    }
    // Heute geht, die übrigen Mahlzeiten eines Tages mit Gegessenem auch – bis zur Höchstzahl.
    assert.ok("plan" in setMealPeople(plan, { day: 3, mealType: "lunch" }, MAX_MEAL_PEOPLE, ctx));
    assert.ok("plan" in setMealPeople(plan, { day: 5, mealType: "dinner" }, 6, ctx));
  });

  it("dieselbe Zahl wie bisher ändert nichts", () => {
    assert.deepEqual(setMealPeople(plan, { day: 4, mealType: "lunch" }, 2, context()), { plan });
    const guests = edited(setMealPeople(plan, { day: 4, mealType: "lunch" }, 6, context()));
    assert.deepEqual(setMealPeople(guests, { day: 4, mealType: "lunch" }, 6, context()), { plan: guests });
  });

  it("ein Gericht, dessen Rezept es nicht mehr gibt, behält seine Personen – die Liste ließe sich nicht nachrechnen", () => {
    const old = at(plan, 6, "dinner")!;
    const ctx = context({ recipe: (id) => (id === old.recipeId ? undefined : catalogRecipes.get(id)) });
    assert.deepEqual(setMealPeople(plan, { day: 6, mealType: "dinner" }, 6, ctx), { refused: "unknown" });
    // Für den ganzen Tag: die übrigen Mahlzeiten schon.
    const next = edited(setDayPeople(plan, 6, 6, ctx));
    assert.deepEqual(at(next, 6, "dinner"), old);
    assert.deepEqual(next.slotPeople, { "6:breakfast": 6, "6:lunch": 6 });
  });

  it("ändert den Plan nicht, den es bekommt", () => {
    const copy = structuredClone(plan);
    edited(setMealPeople(plan, { day: 8, mealType: "dinner" }, 6, context()));
    edited(setDayPeople(plan, 9, 4, context()));
    assert.deepEqual(plan, copy);
  });

  it("geht wie die übrigen Änderungen über den Tagesdialog (applyDayEdit)", () => {
    const slot = { day: 8, mealType: "lunch" as const };
    assert.deepEqual(applyDayEdit(plan, { kind: "people", slot, people: 6 }, context()), setMealPeople(plan, slot, 6, context()));
    assert.deepEqual(applyDayEdit(plan, { kind: "dayPeople", day: 8, people: 6 }, context()), setDayPeople(plan, 8, 6, context()));
  });
});

// V4.3 Teil 2: Der Planer kennt die Gäste – „Neu planen“, Tauschen und „Rest der Woche neu berechnen“ behalten sie und
// planen ihre Plätze für ihre Personen, mit derselben Portion je Person wie die übrigen Gerichte des Tages.

describe("Gäste beim Neuplanen (V4.3 Teil 2)", () => {
  const answers = settings({ people: 2 });
  const near = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} statt ${expected}`);
  /** Portion je Person: die Portionen des Gerichts durch die Personen seines Platzes. */
  const perPerson = (p: MonthPlan, m: PlannedMeal) => m.portions / (p.slotPeople?.[mealKey(m)] ?? answers.people);
  /** So plant der Planer: Alle Gerichte eines Tages haben dieselbe Portion je Person. */
  const assertSamePortion = (p: MonthPlan, day: number) => {
    const meals = allMeals(p).filter((m) => m.day === day);
    for (const m of meals) near(perPerson(p, m), perPerson(p, meals[0]!), `Tag ${day}, ${m.mealType}`);
  };
  let plan: MonthPlan;
  /** Gäste an Tag 1 mittags (6), an Tag 3 abends (6) und den ganzen Tag 12 (5 Personen). */
  let guests: MonthPlan;

  before(() => {
    plan = planFor(answers);
    const ctx = context();
    const lunch = edited(setMealPeople(plan, { day: 1, mealType: "lunch" }, 6, ctx));
    guests = edited(setDayPeople(edited(setMealPeople(lunch, { day: 3, mealType: "dinner" }, 6, ctx)), 12, 5, ctx));
  });

  it("„Rest der Woche neu berechnen“: Die Gäste bleiben, ihre Plätze plant der Planer für ihre Personen", () => {
    // Heute ist Tag 2: Tag 1 ist vorbei, Tag 12 liegt in Woche 2, die ihre Gerichte behält.
    const result = replanWeek({
      plan: guests,
      day: 3,
      request: requestFor(answers, []),
      recipes: RECIPES,
      ingredients: catalogIngredients,
      today: addDays(START, 2),
      eaten: [],
      recipe: (id) => catalogRecipes.get(id),
    });
    assert.deepEqual(result.slotPeople, guests.slotPeople);
    for (let day = 0; day < 7; day++) assertSamePortion(result, day);
    // Vergangenes bleibt mit seinen Portionen – auch das Mittagessen für die Gäste.
    near(at(result, 1, "lunch")!.portions, at(guests, 1, "lunch")!.portions, "Tag 1 mittags");
    assert.deepEqual(result.weeks.slice(1).map((w) => w.meals), guests.weeks.slice(1).map((w) => w.meals));
    assertConsistent(result, []);
    assertCookable(result, []);
  });

  it("„Neu planen“ zwei Tage später wie im Plan-Tab: Die Gäste kommen mit an ihren Kalendertag", () => {
    const replan = prepareReplan({ plan: guests, fromWeek: 0, mealTypes: answers.mealTypes, today: addDays(START, 2), eaten: [], hasRecipe: (id) => catalogRecipes.has(id) });
    const request = { ...requestFor(answers, []), locked: replan.locked, skipped: replan.skipped, slotPeople: replan.slotPeople };
    const month = finishReplan(
      planMonth({ request, recipes: RECIPES, ingredients: catalogIngredients, startDate: replan.startDate, keepWeeks: replan.keepWeeks }),
      replan,
    );
    // Der neue Plan beginnt heute: Tag 3 ist jetzt Tag 1, Tag 12 ist Tag 10; das Mittagessen an Tag 1 ist vorbei.
    assert.deepEqual(month.slotPeople, { "1:dinner": 6, "10:breakfast": 5, "10:lunch": 5, "10:dinner": 5 });
    for (const day of [1, 10]) assertSamePortion(month, day);
    // Am Tag nur mit Gästen ist jede Portion je Person eine, wie sie der Planer gibt (0,7 bis 1,5) – für fünf Personen.
    for (const m of allMeals(month).filter((m) => m.day === 10)) {
      assert.ok(perPerson(month, m) >= 0.7 - 1e-9 && perPerson(month, m) <= 1.5 + 1e-9, `Tag 10, ${m.mealType}: ${perPerson(month, m)} je Person`);
    }
    assertConsistent(month, []);
    assertCookable(month, []);
  });
});

// V4.3 Teil 3a: Der Plan merkt sich je Woche, für wie viele Personen sie geplant ist (`WeekPlan.people`). Steht danach
// eine andere Zahl im Fragebogen, ohne dass neu geplant wurde, rechnen Gäste, Ersetzen und Zurücksetzen weiter mit der
// Zahl der Woche – vorher teilten sie die Portionen durch die neue Zahl.
describe("Personen je Woche (V4.3 Teil 3a)", () => {
  const answers = settings({ people: 2 });
  /** Im Fragebogen stehen jetzt drei Personen, der Plan ist noch für zwei. */
  const changed = () => context({ people: 3 });
  const near = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} statt ${expected}`);
  const plainMeal = (p: MonthPlan, from: number) => allMeals(p).find((m) => m.day >= from && m.extras.length === 0)!;
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  it("der Plan kennt je Woche die Personen, für die er geplant ist", () => {
    assert.deepEqual(
      plan.weeks.map((w) => w.people),
      plan.weeks.map(() => 2),
    );
  });

  it("Gäste: dieselbe Portion je Person wie in der Woche geplant, auch wenn im Fragebogen inzwischen eine andere Zahl steht", () => {
    const old = plainMeal(plan, 5);
    const slot = { day: old.day, mealType: old.mealType };
    const six = edited(setMealPeople(plan, slot, 6, changed()));
    near(at(six, slot.day, slot.mealType)!.portions, old.portions * 3, "Portionen für sechs");
    assert.deepEqual(six.slotPeople, { [mealKey(slot)]: 6 });
    // Drei ist hier ein Gast (die Woche ist für zwei); zwei setzt zurück.
    const three = edited(setMealPeople(plan, slot, 3, changed()));
    near(at(three, slot.day, slot.mealType)!.portions, old.portions * 1.5, "Portionen für drei");
    assert.deepEqual(three.slotPeople, { [mealKey(slot)]: 3 });
    const back = edited(setMealPeople(six, slot, 2, changed()));
    assert.ok(!("slotPeople" in back), "zurück auf die Zahl der Woche");
    assert.deepEqual(at(back, slot.day, slot.mealType), old);
    assertConsistent(six, []);
    assertCookable(six, []);
  });

  it("Ersetzen rechnet mit der Zahl der Woche", () => {
    const old = plainMeal(plan, 4);
    const slot = { day: old.day, mealType: old.mealType };
    const choice = RECIPES.find((r) => r.mealTypes.includes(slot.mealType) && r.id !== old.recipeId)!;
    const replaced = edited(replaceMeal(plan, slot, choice, changed()));
    const factor = Math.round(Math.min(1.5, Math.max(0.7, old.nutrientsPerPortion.kcal / recipeKcal(choice))) * 20) / 20;
    near(at(replaced, slot.day, slot.mealType)!.portions, factor * 2, "Portionen");
    assert.ok(!("slotPeople" in replaced));
    assertConsistent(replaced, []);
  });

  it("Pläne von vor dem 25.12.2026 ohne die Angabe: wie bisher die Zahl aus den Einstellungen", () => {
    const old = { ...plan, weeks: plan.weeks.map(({ people: _, ...w }) => w) };
    const meal = plainMeal(old, 5);
    const slot = { day: meal.day, mealType: meal.mealType };
    const next = edited(setMealPeople(old, slot, 6, context({ people: 2 })));
    near(at(next, slot.day, slot.mealType)!.portions, meal.portions * 3, "Portionen");
    assert.ok(!("slotPeople" in edited(setMealPeople(next, slot, 2, context({ people: 2 })))));
  });

  it("„Rest der Woche neu berechnen“ mit einer neuen Zahl im Fragebogen: die Woche ist für die neue, die Wochen danach behalten ihre Zahl und ihre Gäste", () => {
    // Gäste in Woche 3: drei statt zwei – derselbe Wert, der jetzt im Fragebogen steht.
    const guests = edited(setMealPeople(plan, { day: 20, mealType: "dinner" }, 3, context()));
    const result = replanWeek({
      plan: guests,
      day: 3,
      request: requestFor(settings({ people: 3 }), []),
      recipes: RECIPES,
      ingredients: catalogIngredients,
      today: START,
      eaten: [],
      recipe: (id) => catalogRecipes.get(id),
    });
    assert.deepEqual(
      result.weeks.map((w) => w.people),
      [3, ...guests.weeks.slice(1).map(() => 2)],
    );
    assert.deepEqual(result.slotPeople, { "20:dinner": 3 });
    assert.deepEqual(
      result.weeks.slice(1).map((w) => w.meals),
      guests.weeks.slice(1).map((w) => w.meals),
    );
    assertConsistent(result, []);
    assertCookable(result, []);
  });
});

describe("Vorrat, den der Plan nicht kennt (V5.2 Teil 3b)", () => {
  // Ein Plan nur für Mittag- und Abendessen ohne Feta (Abneigung im Fragebogen); danach kamen 200 g Feta in den Vorrat,
  // die der Plan nicht kennt. Das Omelett mit Gemüse (30 g Feta je Portion) kommt morgens dazu, das Ofengemüse mit Feta
  // (100 g je Portion) ersetzt ein Abendessen. Fixierte Gerichte darf der Planer auch gegen den Fragebogen behalten.
  const answers = settings({ people: 2, mealTypes: ["lunch", "dinner"], excludeIngredients: ["feta"] });
  const omelett = catalogRecipes.get("omelett_gemuese")!;
  const ofen = catalogRecipes.get("ofengemuese_feta")!;
  const feta = (amount: number) => [{ ingredientId: "feta", amount }];
  /** Was physisch im Vorrat liegt: der Feta, der nach dem Planen dazukam. */
  const later = (amount = 200): StockItem[] => addToPantry([], feta(amount), "2026-11-25");
  const fetaItem = (plan: MonthPlan, w = 0) => plan.weeks[w]!.shoppingList.find((i) => i.ingredientId === "feta");
  const breakfast = { day: 1, mealType: "breakfast" as const };
  const ceil1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;
  const lookup = (id: string) => catalogRecipes.get(id);
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
    assert.equal(fetaItem(plan), undefined, "der Plan braucht keinen Feta");
  });

  it("Hinzufügen: das Gericht merkt sich, was es daraus nimmt – höchstens seinen Bedarf –, die Einkaufsliste kauft dafür nichts", () => {
    // Ohne die Angabe wie bisher (V5.2 Teil 3a): eine Packung Feta.
    assert.equal(fetaItem(edited(addMeal(plan, breakfast, omelett, context())))?.packs, 1);
    const next = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const meal = at(next, 1, "breakfast")!;
    assert.deepEqual(meal.fromStock, feta(ceil1(30 * meal.portions)));
    assert.equal(fetaItem(next), undefined);
    assertConsistent(next, []);
    assertCookable(next, later());
  });

  it("reicht er nicht, kauft die Liste nur den Rest", () => {
    const next = edited(addMeal(plan, breakfast, omelett, context(), feta(20)));
    const meal = at(next, 1, "breakfast")!;
    assert.deepEqual(meal.fromStock, feta(20));
    assert.ok(Math.abs(fetaItem(next)!.needed - (30 * meal.portions - 20)) <= TOLERANCE, `braucht ${fetaItem(next)!.needed}`);
    assert.equal(fetaItem(next)!.packs, 1);
    assertConsistent(next, []);
    assertCookable(next, later(20));
  });

  it("Ersetzen nimmt ihn genauso; ersetzt man das Gericht später ohne Vorrat, kauft die Liste wieder ein", () => {
    const dinner = { day: 3, mealType: "dinner" as const };
    const next = edited(replaceMeal(plan, dinner, ofen, context(), feta(200)));
    const meal = at(next, 3, "dinner")!;
    const need = 100 * meal.portions;
    assert.deepEqual(meal.fromStock, feta(need > 200 ? 200 : ceil1(need)));
    assert.equal(fetaItem(next)?.packs ?? 0, Math.ceil(Math.max(0, need - 200) / 200 - 1e-9));
    assertConsistent(next, []);
    assertCookable(next, later());
    const again = edited(replaceMeal(next, dinner, omelett, context()));
    assert.equal(at(again, 3, "dinner")!.fromStock, undefined);
    assert.equal(fetaItem(again)?.packs, 1);
    assertConsistent(again, []);
  });

  it("geht über den Tagesdialog bzw. „Einplanen“ (applyDayEdit) wie über addMeal und replaceMeal", () => {
    assert.deepEqual(
      edited(applyDayEdit(plan, { kind: "add", slot: breakfast, recipe: omelett, fromStock: feta(200) }, context())),
      edited(addMeal(plan, breakfast, omelett, context(), feta(200))),
    );
    const dinner = { day: 4, mealType: "dinner" as const };
    assert.deepEqual(
      edited(applyDayEdit(plan, { kind: "replace", slot: dinner, recipe: ofen, fromStock: feta(150) }, context())),
      edited(replaceMeal(plan, dinner, ofen, context(), feta(150))),
    );
  });

  it("nur Zutaten des Rezepts und nur, was da ist: andere Angaben zählen nicht", () => {
    const next = edited(addMeal(plan, breakfast, omelett, context(), [{ ingredientId: "reis", amount: 500 }, { ingredientId: "feta", amount: 0 }]));
    assert.equal(at(next, 1, "breakfast")!.fromStock, undefined);
    assert.deepEqual(next, edited(addMeal(plan, breakfast, omelett, context())));
  });

  it("spätere Änderungen anderer Tage rechnen mit dem Vorrat des Gerichts weiter", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const next = edited(replaceMeal(added, { day: 2, mealType: "lunch" }, ofen, context()));
    assert.deepEqual(at(next, 1, "breakfast"), at(added, 1, "breakfast"));
    const ofenNeed = 100 * at(next, 2, "lunch")!.portions;
    assert.ok(Math.abs(fetaItem(next)!.needed - ofenNeed) <= TOLERANCE, `braucht ${fetaItem(next)!.needed} statt ${ofenNeed}`);
    assertConsistent(next, []);
    assertCookable(next, later());
  });

  it("Entfernen: mit dem Gericht fällt sein Vorrat weg, die Liste ist wie vorher", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const removed = edited(removeMeal(added, breakfast, context()));
    const packs = (p: MonthPlan) => p.weeks.map((w) => Object.fromEntries(w.shoppingList.map((i) => [i.ingredientId, i.packs])));
    assert.deepEqual(packs(removed), packs(plan));
    assertConsistent(removed, []);
  });

  it("Gäste: weniger Personen kürzen den Vorrat des Gerichts auf seinen Bedarf, mehr kaufen nur den Rest", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const one = edited(setMealPeople(added, breakfast, 1, context()));
    const alone = at(one, 1, "breakfast")!;
    assert.deepEqual(alone.fromStock, feta(ceil1(30 * alone.portions)));
    assert.equal(fetaItem(one), undefined);
    assertConsistent(one, []);
    const many = edited(setMealPeople(one, breakfast, 12, context()));
    const party = at(many, 1, "breakfast")!;
    assert.deepEqual(party.fromStock, alone.fromStock);
    const rest = 30 * party.portions - alone.fromStock![0]!.amount;
    assert.ok(Math.abs(fetaItem(many)!.needed - rest) <= TOLERANCE, `braucht ${fetaItem(many)!.needed} statt ${rest}`);
    assert.equal(fetaItem(many)!.packs, Math.ceil(rest / 200 - 1e-9));
    assertConsistent(many, []);
    assertCookable(many, later(alone.fromStock![0]!.amount));
  });

  // V5.3 Teil 3b: „🍳 Doppelt kochen“ nach dem Einplanen bzw. im Tagesdialog – das Gericht kocht für die Reste mit. Was
  // es dafür braucht, darf es aus dem Vorrat nehmen, der danach noch frei ist (lib/planRecipe.ts `unknownStock` mit dem
  // Plan, in dem das Gericht schon steht), zusätzlich zu dem, was es sich schon gemerkt hat – höchstens seinen Bedarf.
  const lunchAfter = { day: 2, mealType: "lunch" as const };

  it("Doppelt kochen mit dem Vorrat, der noch frei ist: das Gericht nimmt auch für die Reste daraus, die Liste kauft keinen Feta", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const own = at(added, 1, "breakfast")!.fromStock![0]!.amount;
    const next = edited(cookDouble(added, breakfast, lunchAfter, context(), feta(200 - own)));
    const dish = at(next, 1, "breakfast")!;
    const need = 30 * (dish.portions + dish.leftovers!.portions);
    assert.ok(need > own && need <= 200, `braucht ${need} g, hatte ${own} g`);
    assert.deepEqual(dish.fromStock, feta(ceil1(need)));
    assert.equal(fetaItem(next), undefined);
    assertConsistent(next, []);
    assertCookable(next, later());
    assertLeftoversLinked(next);
  });

  it("Doppelt kochen ohne die Angabe: das Gericht behält seinen Vorrat, für die Reste kauft die Liste den Rest", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const next = edited(cookDouble(added, breakfast, lunchAfter, context()));
    const dish = at(next, 1, "breakfast")!;
    assert.deepEqual(dish.fromStock, at(added, 1, "breakfast")!.fromStock);
    assert.equal(fetaItem(next)?.packs, 1);
    assertConsistent(next, []);
    assertCookable(next, later(dish.fromStock![0]!.amount));
  });

  it("Doppelt kochen: reicht der freie Vorrat nicht, kauft die Liste nur den Rest; andere Zutaten zählen nicht", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const own = at(added, 1, "breakfast")!.fromStock![0]!.amount;
    const next = edited(cookDouble(added, breakfast, lunchAfter, context(), [{ ingredientId: "reis", amount: 500 }, ...feta(10)]));
    const dish = at(next, 1, "breakfast")!;
    assert.deepEqual(
      dish.fromStock?.map((s) => s.ingredientId),
      ["feta"],
    );
    assert.ok(Math.abs(dish.fromStock![0]!.amount - (own + 10)) < 1e-9, `${dish.fromStock![0]!.amount} statt ${own + 10}`);
    const rest = 30 * (dish.portions + dish.leftovers!.portions) - (own + 10);
    assert.ok(Math.abs(fetaItem(next)!.needed - rest) <= TOLERANCE, `braucht ${fetaItem(next)!.needed} statt ${rest}`);
    assertConsistent(next, []);
    assertCookable(next, later(own + 10));
  });

  it("Doppelt kochen mit Vorrat geht über den Tagesdialog bzw. „Einplanen“ (applyDayEdit) wie über cookDouble", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const withStock = edited(applyDayEdit(added, { kind: "leftovers", slot: breakfast, target: lunchAfter, fromStock: feta(150) }, context()));
    assert.deepEqual(withStock, edited(cookDouble(added, breakfast, lunchAfter, context(), feta(150))));
    assert.notDeepEqual(withStock, edited(applyDayEdit(added, { kind: "leftovers", slot: breakfast, target: lunchAfter }, context())));
  });

  it("„Rest der Woche neu berechnen“: das fixierte Gericht behält seinen Vorrat, die Liste kauft dafür weiter nichts", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const result = replanWeek({
      plan: added,
      day: 1,
      request: requestFor(answers, []),
      recipes: RECIPES,
      ingredients: catalogIngredients,
      today: START,
      eaten: [],
      recipe: lookup,
    });
    const meal = at(result, 1, "breakfast")!;
    assert.equal(meal.recipeId, omelett.id);
    assert.deepEqual(meal.fromStock, feta(ceil1(30 * meal.portions)));
    assert.equal(fetaItem(result), undefined);
    assertConsistent(result, []);
    assertCookable(result, later());
  });

  it("Tauschen in einer späteren Woche (wie im Plan-Tab): die Gerichte ab dort behalten ihren Vorrat", () => {
    const added = edited(addMeal(plan, { day: 9, mealType: "breakfast" }, omelett, context(), feta(200)));
    const target = at(added, 10, "dinner")!;
    const choice = RECIPES.find((r) => r.mealTypes.includes("dinner") && r.id !== target.recipeId && !r.ingredients.some((ri) => ri.ingredientId === "feta"))!;
    const replan = prepareReplan({
      plan: added,
      fromWeek: 1,
      swapped: { day: 10, mealType: "dinner", recipeId: choice.id },
      fromStock: true,
      mealTypes: answers.mealTypes,
      today: START,
      eaten: [],
      hasRecipe: (id) => catalogRecipes.has(id),
    });
    const month = finishReplan(
      planMonth({
        request: { ...requestFor(answers, []), locked: replan.locked, skipped: replan.skipped, slotPeople: replan.slotPeople },
        recipes: RECIPES,
        ingredients: catalogIngredients,
        startDate: replan.startDate,
        keepWeeks: replan.keepWeeks,
      }),
      replan,
    );
    const meal = at(month, 9, "breakfast")!;
    assert.deepEqual([meal.recipeId, at(month, 10, "dinner")!.recipeId], [omelett.id, choice.id]);
    assert.deepEqual(meal.fromStock, feta(ceil1(30 * meal.portions)));
    assert.equal(fetaItem(month, 1), undefined);
    assertConsistent(month, []);
    assertCookable(month, later());
  });

  it("Neu planen mit dem Vorrat von heute: den kennt der Planer schon – das Gericht braucht keine eigene Angabe", () => {
    const added = edited(addMeal(plan, breakfast, omelett, context(), feta(200)));
    const replan = prepareReplan({
      plan: added,
      fromWeek: 0,
      swapped: { day: 3, mealType: "dinner", recipeId: at(added, 3, "dinner")!.recipeId === ofen.id ? omelett.id : ofen.id },
      mealTypes: answers.mealTypes,
      today: START,
      eaten: [],
      hasRecipe: (id) => catalogRecipes.has(id),
    });
    assert.ok(replan.locked.every((l) => !("fromStock" in l)), "ohne fromStock: true keine Angabe");
    const month = planMonth({
      request: { ...requestFor(answers, later()), locked: replan.locked, skipped: replan.skipped, slotPeople: replan.slotPeople },
      recipes: RECIPES,
      ingredients: catalogIngredients,
      startDate: replan.startDate,
      keepWeeks: replan.keepWeeks,
    });
    assert.equal(at(month, 1, "breakfast")!.fromStock, undefined);
    const item = fetaItem(month)!;
    assert.ok(item.fromPantry > 0, "Feta kommt aus dem Vorrat von heute");
    assertConsistent(month, later());
    assertCookable(month, later());
  });

  it("eine Serie von Änderungen mit Vorrat: jede Woche passt danach zu ihren Gerichten und ist mit dem Vorrat kochbar", () => {
    const rnd = random(11);
    let next = plan;
    let doubledSteps = 0;
    for (let step = 0; step < 40; step++) {
      const day = Math.floor(rnd() * 30);
      const mealType = MEAL_TYPES[Math.floor(rnd() * 3)]!;
      const slot = { day, mealType };
      const choices = RECIPES.filter((r) => r.mealTypes.includes(mealType));
      const choice = choices[Math.floor(rnd() * choices.length)]!;
      // Vorrat für eine zufällige Zutat des Rezepts, mal mehr, mal weniger als nötig.
      const ri = choice.ingredients[Math.floor(rnd() * choice.ingredients.length)]!;
      const stock = [{ ingredientId: ri.ingredientId, amount: Math.round(ri.amount * 4 * rnd() * 10) / 10 }];
      const action = rnd();
      const result = at(next, day, mealType)
        ? action < 0.5
          ? replaceMeal(next, slot, choice, context(), stock)
          : action < 0.7
            ? removeMeal(next, slot, context())
            : setMealPeople(next, slot, 1 + Math.floor(rnd() * 6), context())
        : addMeal(next, slot, choice, context(), stock);
      next = edited(result);
      assertConsistent(next, []);
      // Ab und zu doppelt kochen, mit Vorrat für die Reste (V5.3 Teil 3b) – wenn es an dem Platz geht.
      if (rnd() < 0.4 && at(next, day, mealType)) {
        const target = { day: day + 1 + Math.floor(rnd() * LEFTOVER_MAX_DAYS), mealType: MEAL_TYPES[Math.floor(rnd() * 3)]! };
        const result = cookDouble(next, slot, target, context(), stock);
        if ("plan" in result) {
          next = result.plan;
          doubledSteps++;
          assertConsistent(next, []);
          assertLeftoversLinked(next);
        }
      }
    }
    assert.ok(doubledSteps > 3, `nur ${doubledSteps}× doppelt gekocht`);
    // Physisch braucht es genau den Vorrat, den die Gerichte sich gemerkt haben.
    const claimed = allMeals(next).flatMap((m) => m.fromStock ?? []);
    assert.ok(claimed.length > 5, `nur ${claimed.length} Angaben`);
    assertCookable(next, addToPantry([], claimed, "2026-11-23"));
  });
});

// V5.3 Teil 1: Vorkochen und Reste – ein Gericht wird doppelt gekocht, die zweite Portion steht als „Reste von …“ an
// einem späteren Platz (Standard: Mittagessen am nächsten Tag). Eingekauft und gekocht wird beim Gericht, die Reste
// kaufen nichts ein; ändert sich eines von beiden, passt sich das andere an.

describe("Doppelt kochen: Reste für später (V5.3 Teil 1)", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  const near = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} statt ${expected}`);
  const neededOf = (week: WeekPlan, id: string) => week.shoppingList.find((i) => i.ingredientId === id)?.needed ?? 0;
  const weekOf = (p: MonthPlan, day: number) => p.weeks.findIndex((w) => day >= w.startDay && day < w.startDay + w.days);
  /** Was ein Gericht von einer Zutat braucht: Rezeptmenge × Portionen. */
  const needOf = (meal: PlannedMeal, id: string, portions = meal.portions) =>
    catalogRecipes.get(meal.recipeId)!.ingredients.reduce((sum, ri) => (ri.ingredientId === id ? sum + ri.amount * portions : sum), 0);
  const dayKcal = (p: MonthPlan, day: number) => {
    const week = p.weeks[weekOf(p, day)]!;
    return week.dailyKcalPerPerson[day - week.startDay]!;
  };
  const sumKcal = (p: MonthPlan, day: number) => allMeals(p).filter((m) => m.day === day).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0);
  /** Ein Abendessen ohne Resteverwertung, dessen Mittagessen am nächsten Tag in derselben Woche liegt. */
  const plainDinner = (p: MonthPlan) =>
    allMeals(p).find((m) => m.day >= 2 && m.mealType === "dinner" && m.extras.length === 0 && at(p, m.day + 1, "lunch") && weekOf(p, m.day) === weekOf(p, m.day + 1))!;
  /** Das Abendessen von `plainDinner`, doppelt gekocht für das Mittagessen am nächsten Tag. */
  function doubled() {
    const source = plainDinner(plan);
    const slot: MealSlot = { day: source.day, mealType: "dinner" };
    const target: MealSlot = { day: source.day + 1, mealType: "lunch" };
    return { source, slot, target, plan: edited(cookDouble(plan, slot, target, context())) };
  }

  it("das Gericht kocht für die Reste mit; sie stehen am nächsten Tag zu Mittag und kaufen nichts ein", () => {
    const { source, slot, target, plan: next } = doubled();
    const lunch = at(plan, target.day, "lunch")!;
    assert.deepEqual(at(next, slot.day, "dinner"), { ...source, locked: true, leftovers: { ...target, portions: source.portions } });
    assert.deepEqual(at(next, target.day, "lunch"), {
      day: target.day,
      mealType: "lunch",
      recipeId: source.recipeId,
      recipeName: source.recipeName,
      portions: source.portions,
      nutrientsPerPortion: source.nutrientsPerPortion,
      locked: true,
      extras: [],
      leftoverOf: slot,
    });
    assertOtherDaysUnchanged(plan, next, slot.day, target.day);
    const others = (p: MonthPlan) => allMeals(p).filter((m) => m.day === slot.day && m.mealType !== "dinner");
    assert.deepEqual(others(next), others(plan));
    assert.equal(dayKcal(next, slot.day), dayKcal(plan, slot.day), "Kalorien am Tag des Gerichts");
    assert.ok(Math.abs(dayKcal(next, target.day) - sumKcal(next, target.day)) <= 1, "Kalorien am Tag der Reste");
    // Die Einkaufsliste kauft das Gericht ein zweites Mal ein, das Mittagessen, an dessen Platz die Reste stehen, nicht mehr.
    const w = weekOf(plan, slot.day);
    const ids = new Set([...catalogRecipes.get(source.recipeId)!.ingredients, ...catalogRecipes.get(lunch.recipeId)!.ingredients].map((ri) => ri.ingredientId));
    for (const id of ids) {
      const expected = neededOf(plan.weeks[w]!, id) + needOf(source, id) - needOf(lunch, id);
      assert.ok(Math.abs(neededOf(next.weeks[w]!, id) - expected) <= TOLERANCE, `${id}: braucht ${neededOf(next.weeks[w]!, id)} statt ${expected}`);
    }
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("über die Wochengrenze: eingekauft wird in der Woche, in der gekocht wird – die Reste in der nächsten kaufen nichts", () => {
    const day = plan.weeks[0]!.days - 1;
    const source = at(plan, day, "dinner")!;
    const lunch = at(plan, day + 1, "lunch")!;
    const next = edited(cookDouble(plan, { day, mealType: "dinner" }, { day: day + 1, mealType: "lunch" }, context()));
    assert.equal(at(next, day + 1, "lunch")!.leftoverOf?.day, day);
    for (const ri of catalogRecipes.get(source.recipeId)!.ingredients) {
      const more = neededOf(next.weeks[0]!, ri.ingredientId) - neededOf(plan.weeks[0]!, ri.ingredientId);
      assert.ok(Math.abs(more - needOf(source, ri.ingredientId)) <= TOLERANCE, `Woche 1, ${ri.ingredientId}: ${more} mehr`);
    }
    for (const ri of catalogRecipes.get(lunch.recipeId)!.ingredients) {
      const less = neededOf(plan.weeks[1]!, ri.ingredientId) - neededOf(next.weeks[1]!, ri.ingredientId);
      assert.ok(Math.abs(less - needOf(lunch, ri.ingredientId)) <= TOLERANCE, `Woche 2, ${ri.ingredientId}: ${less} weniger`);
    }
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("Gäste bei den Resten: das Gericht kocht für sie mit, die Portion je Person bleibt; Gäste beim Gericht ändern die Reste nicht", () => {
    const { source, slot, target, plan: two } = doubled();
    const perPerson = source.portions / 2;
    const w = weekOf(plan, slot.day);
    const guests = edited(setMealPeople(two, target, 5, context()));
    near(at(guests, target.day, "lunch")!.portions, perPerson * 5, "Portionen der Reste");
    near(at(guests, slot.day, "dinner")!.leftovers!.portions, perPerson * 5, "Reste beim Gericht");
    assert.equal(at(guests, slot.day, "dinner")!.portions, source.portions);
    assert.deepEqual(at(guests, target.day, "lunch")!.nutrientsPerPortion, source.nutrientsPerPortion);
    assert.deepEqual(guests.slotPeople, { [mealKey(target)]: 5 });
    for (const ri of catalogRecipes.get(source.recipeId)!.ingredients) {
      const more = neededOf(guests.weeks[w]!, ri.ingredientId) - neededOf(two.weeks[w]!, ri.ingredientId);
      assert.ok(Math.abs(more - needOf(source, ri.ingredientId, perPerson * 3)) <= TOLERANCE, `${ri.ingredientId}: ${more} mehr`);
    }
    assertLeftoversLinked(guests);
    assertConsistent(guests, []);
    assertCookable(guests, []);

    const atSource = edited(setMealPeople(two, slot, 4, context()));
    near(at(atSource, slot.day, "dinner")!.portions, perPerson * 4, "Portionen beim Gericht");
    assert.deepEqual(at(atSource, slot.day, "dinner")!.leftovers, { ...target, portions: source.portions });
    assert.deepEqual(at(atSource, target.day, "lunch"), at(two, target.day, "lunch"));
    assertLeftoversLinked(atSource);
    assertConsistent(atSource, []);
    assertCookable(atSource, []);
  });

  it("die Reste entfernen: das Gericht kocht wieder nur für seinen Platz, die Mahlzeit der Reste entfällt", () => {
    const { source, slot, target, plan: two } = doubled();
    const next = edited(removeMeal(two, target, context()));
    assert.equal(at(next, target.day, "lunch"), undefined);
    assert.deepEqual(next.skipped, [mealKey(target)]);
    assert.deepEqual(at(next, slot.day, "dinner"), { ...source, locked: true });
    // Die Einkaufsliste ist wie nach dem Entfernen des Mittagessens im ursprünglichen Plan.
    const direct = edited(removeMeal(plan, target, context()));
    next.weeks.forEach((week, w) => {
      const packs = (list: WeekPlan["shoppingList"]) => list.map((i) => [i.ingredientId, i.packs]);
      assert.deepEqual(packs(week.shoppingList), packs(direct.weeks[w]!.shoppingList), `Woche ${w + 1}`);
      for (const item of week.shoppingList) {
        assert.ok(Math.abs(item.needed - neededOf(direct.weeks[w]!, item.ingredientId)) <= TOLERANCE, `Woche ${w + 1}, ${item.ingredientId}`);
      }
      assert.deepEqual(week.dailyKcalPerPerson, direct.weeks[w]!.dailyKcalPerPerson, `Woche ${w + 1}: Kalorien`);
    });
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("das Gericht entfernen: seine Reste entfallen mit, beide Plätze merken sich das", () => {
    const { slot, target, plan: two } = doubled();
    const next = edited(removeMeal(two, slot, context()));
    assert.equal(at(next, slot.day, "dinner"), undefined);
    assert.equal(at(next, target.day, "lunch"), undefined);
    assert.deepEqual(next.skipped, [mealKey(slot), mealKey(target)]);
    assertOtherDaysUnchanged(plan, next, slot.day, target.day);
    for (const day of [slot.day, target.day]) assert.ok(Math.abs(dayKcal(next, day) - sumKcal(next, day)) <= 1, `Kalorien am Tag ${day}`);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("das Gericht ersetzen: das neue wird doppelt gekocht, die Reste sind dann von ihm", () => {
    const { source, slot, target, plan: two } = doubled();
    const choice = RECIPES.find((r) => r.mealTypes.includes("dinner") && r.id !== source.recipeId)!;
    const next = edited(replaceMeal(two, slot, choice, context()));
    const factor = Math.round(Math.min(1.5, Math.max(0.7, source.nutrientsPerPortion.kcal / recipeKcal(choice))) * 20) / 20;
    const meal = at(next, slot.day, "dinner")!;
    assert.deepEqual([meal.recipeId, meal.locked, meal.extras], [choice.id, true, []]);
    near(meal.portions, factor * 2, "Portionen");
    assert.deepEqual([meal.leftovers?.day, meal.leftovers?.mealType], [target.day, target.mealType]);
    near(meal.leftovers!.portions, factor * 2, "Portionen der Reste");
    assert.deepEqual(at(next, target.day, "lunch"), {
      day: target.day,
      mealType: "lunch",
      recipeId: choice.id,
      recipeName: choice.name,
      portions: meal.leftovers!.portions,
      nutrientsPerPortion: meal.nutrientsPerPortion,
      locked: true,
      extras: [],
      leftoverOf: slot,
    });
    for (const day of [slot.day, target.day]) assert.ok(Math.abs(dayKcal(next, day) - sumKcal(next, day)) <= 1, `Kalorien am Tag ${day}`);
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("die Reste ersetzen: dort steht ein eigenes Gericht, das erste kocht nicht mehr mit", () => {
    const { source, slot, target, plan: two } = doubled();
    const choice = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== source.recipeId)!;
    const next = edited(replaceMeal(two, target, choice, context()));
    const lunch = at(next, target.day, "lunch")!;
    assert.deepEqual([lunch.recipeId, lunch.leftoverOf], [choice.id, undefined]);
    assert.deepEqual(at(next, slot.day, "dinner"), { ...source, locked: true });
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("die Reste verschieben: noch einmal doppelt kochen, für einen anderen Platz", () => {
    const { source, slot, target, plan: two } = doubled();
    const later: MealSlot = { day: slot.day + 2, mealType: "dinner" };
    const next = edited(cookDouble(two, slot, later, context()));
    assert.equal(at(next, target.day, "lunch"), undefined);
    assert.deepEqual(next.skipped, [mealKey(target)]);
    assert.deepEqual(at(next, later.day, "dinner")!.leftoverOf, slot);
    assert.deepEqual(at(next, slot.day, "dinner")!.leftovers, { ...later, portions: source.portions });
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("mit Resteverwertung: das doppelt gekochte Gericht verwertet keine Reste von Packungen mehr – Kalorien je Person ohne sie", () => {
    const source = allMeals(plan).find((m) => m.mealType !== "breakfast" && m.extras.length > 0 && at(plan, m.day + 1, "lunch"));
    assert.ok(source, "kein Gericht mit Resteverwertung im Plan");
    const slot: MealSlot = { day: source.day, mealType: source.mealType };
    const target: MealSlot = { day: source.day + 1, mealType: "lunch" };
    const next = edited(cookDouble(plan, slot, target, context()));
    const meal = at(next, slot.day, slot.mealType)!;
    assert.deepEqual(meal.extras, []);
    assert.equal(meal.nutrientsPerPortion.kcal, Math.round(recipeKcal(catalogRecipes.get(source.recipeId)!) * (source.portions / 2)));
    assert.deepEqual(at(next, target.day, "lunch")!.nutrientsPerPortion, meal.nutrientsPerPortion);
    for (const day of [slot.day, target.day]) assert.ok(Math.abs(dayKcal(next, day) - sumKcal(next, day)) <= 1, `Kalorien am Tag ${day}`);
    assertLeftoversLinked(next);
    assertConsistent(next, []);
    assertCookable(next, []);
  });

  it("dasselbe noch einmal ändert nichts; geht wie die übrigen Änderungen über den Tagesdialog (applyDayEdit)", () => {
    const { slot, target, plan: two } = doubled();
    assert.deepEqual(cookDouble(two, slot, target, context()), { plan: two });
    assert.deepEqual(applyDayEdit(plan, { kind: "leftovers", slot, target }, context()), cookDouble(plan, slot, target, context()));
  });
});

describe("Was beim Doppelt-Kochen nicht geht (V5.3 Teil 1)", () => {
  const answers = settings({ people: 2 });
  let plan: MonthPlan;

  before(() => {
    plan = planFor(answers);
  });

  const dinner = (day: number): MealSlot => ({ day, mealType: "dinner" });
  const lunch = (day: number): MealSlot => ({ day, mealType: "lunch" });

  it("vergangene Tage, Gegessenes, leere Plätze und gelöschte Rezepte – und Reste lassen sich nicht noch einmal doppelt kochen", () => {
    const ctx = context({ todayIndex: 3, eaten: ["5:dinner", "7:lunch"] });
    assert.deepEqual(cookDouble(plan, dinner(2), lunch(3), ctx), { refused: "past" });
    assert.deepEqual(cookDouble(plan, dinner(5), lunch(6), ctx), { refused: "eaten" });
    assert.deepEqual(cookDouble(plan, dinner(6), lunch(7), ctx), { refused: "eaten" });
    const removed = edited(removeMeal(plan, dinner(8), ctx));
    assert.deepEqual(cookDouble(removed, dinner(8), lunch(9), ctx), { refused: "missing" });
    const old = at(plan, 9, "dinner")!;
    const gone = context({ recipe: (id) => (id === old.recipeId ? undefined : catalogRecipes.get(id)) });
    assert.deepEqual(cookDouble(plan, dinner(9), lunch(10), gone), { refused: "unknown" });
    const two = edited(cookDouble(plan, dinner(10), lunch(11), context()));
    assert.deepEqual(cookDouble(two, lunch(11), dinner(11), context()), { refused: "invalid" });
    // Heute geht.
    assert.ok("plan" in cookDouble(plan, dinner(3), lunch(4), ctx));
  });

  it("Reste nur später als das Gericht und höchstens drei Tage danach, an einem Platz im Plan", () => {
    assert.equal(LEFTOVER_MAX_DAYS, 3);
    for (const target of [dinner(4), lunch(4), dinner(2), lunch(8)]) {
      assert.deepEqual(cookDouble(plan, dinner(4), target, context()), { refused: "invalid" }, mealKey(target));
    }
    assert.deepEqual(cookDouble(plan, dinner(4), { day: 4.5, mealType: "lunch" }, context()), { refused: "outside" });
    assert.deepEqual(cookDouble(plan, dinner(29), lunch(30), context()), { refused: "outside" });
    // Später am selben Tag und genau drei Tage danach geht es.
    assert.ok("plan" in cookDouble(plan, lunch(4), dinner(4), context()));
    assert.ok("plan" in cookDouble(plan, dinner(4), dinner(7), context()));
  });

  it("nicht an einen Platz mit Resten und nicht an einen mit einem Gericht, das selbst Reste hat", () => {
    const two = edited(cookDouble(plan, dinner(10), lunch(11), context()));
    assert.deepEqual(cookDouble(two, dinner(9), lunch(11), context()), { refused: "occupied" });
    assert.deepEqual(cookDouble(two, lunch(9), dinner(10), context()), { refused: "occupied" });
  });

  it("sind die Reste schon gegessen, bleibt das Gericht, wie es war – nur seine Personen lassen sich ändern", () => {
    const two = edited(cookDouble(plan, dinner(10), lunch(11), context()));
    const ctx = context({ eaten: ["11:lunch"] });
    assert.deepEqual(removeMeal(two, dinner(10), ctx), { refused: "eaten" });
    const choice = RECIPES.find((r) => r.mealTypes.includes("dinner") && r.id !== at(plan, 10, "dinner")!.recipeId)!;
    assert.deepEqual(replaceMeal(two, dinner(10), choice, ctx), { refused: "eaten" });
    assert.deepEqual(cookDouble(two, dinner(10), lunch(12), ctx), { refused: "eaten" });
    assert.ok("plan" in setMealPeople(two, dinner(10), 4, ctx));
  });

  it("ändert den Plan nicht, den es bekommt", () => {
    const copy = structuredClone(plan);
    const two = edited(cookDouble(plan, dinner(10), lunch(11), context()));
    assert.deepEqual(plan, copy);
    const twoCopy = structuredClone(two);
    edited(removeMeal(two, dinner(10), context()));
    edited(removeMeal(two, lunch(11), context()));
    edited(replaceMeal(two, dinner(10), RECIPES.find((r) => r.mealTypes.includes("dinner"))!, context()));
    edited(setMealPeople(two, lunch(11), 5, context()));
    edited(cookDouble(two, dinner(10), dinner(12), context()));
    assert.deepEqual(two, twoCopy);
  });
});

describe("Eine Serie von Änderungen mit Resten (V5.3 Teil 1)", () => {
  it("jede Woche passt danach zu ihren Gerichten, Reste hängen an ihrem Gericht, und alles ist kochbar", () => {
    const pantry = addToPantry([], [{ ingredientId: "kartoffeln", amount: 1500 }], "2026-11-22");
    let next = planFor(settings({ people: 2 }), pantry);
    const rnd = random(5);
    let doubles = 0;
    for (let step = 0; step < 60; step++) {
      const day = Math.floor(rnd() * 30);
      const mealType = MEAL_TYPES[Math.floor(rnd() * 3)]!;
      const slot = { day, mealType };
      const action = rnd();
      if (action < 0.4) {
        const target = { day: day + Math.floor(rnd() * (LEFTOVER_MAX_DAYS + 1)), mealType: MEAL_TYPES[Math.floor(rnd() * 3)]! };
        const result = cookDouble(next, slot, target, context());
        if ("refused" in result) {
          assert.ok(["missing", "invalid", "occupied", "outside"].includes(result.refused), `Schritt ${step}: ${result.refused}`);
          continue;
        }
        next = result.plan;
        doubles++;
      } else {
        const choices = RECIPES.filter((r) => r.mealTypes.includes(mealType));
        const choice = choices[Math.floor(rnd() * choices.length)]!;
        const result = at(next, day, mealType)
          ? action < 0.65
            ? replaceMeal(next, slot, choice, context())
            : action < 0.8
              ? removeMeal(next, slot, context())
              : setMealPeople(next, slot, 1 + Math.floor(rnd() * 6), context())
          : addMeal(next, slot, choice, context());
        next = edited(result);
      }
      assertConsistent(next, pantry);
      assertLeftoversLinked(next);
    }
    assert.ok(doubles >= 8, `nur ${doubles}-mal doppelt gekocht`);
    assert.ok(allMeals(next).some((m) => m.leftoverOf), "am Ende Reste im Plan");
    assertCookable(next, pantry);
  });
});

// V5.3 Teil 2: Neuplanen mit Resten. „Neu planen“, Tauschen und „Rest der Woche neu berechnen“ behalten Gericht und Reste
// als Paar (lib/replan.ts, der Planer kauft beim Gericht für beide ein); `linkLeftovers` hält danach auch Wochen stimmig,
// die dabei blieben: Die Reste bekommen, was ihr Gericht jetzt für sie kocht, und zeigt eines ins Leere, ist es ein eigenes
// Gericht – die Einkaufsliste rechnet nach.
describe("Neuplanen mit Resten (V5.3 Teil 2)", () => {
  const answers = settings({ people: 2 });
  const pantry = addToPantry([], [{ ingredientId: "kartoffeln", amount: 1500 }], "2026-11-22");
  const lookup = (id: string) => catalogRecipes.get(id);
  const link = { people: 2, ingredients: catalogIngredients, recipe: lookup };
  const SUN: MealSlot = { day: 6, mealType: "dinner" };
  const MON: MealSlot = { day: 7, mealType: "lunch" };
  let doubled: MonthPlan;

  before(() => {
    // Tag 2 abends doppelt gekocht für Tag 3 mittags, Tag 6 abends für Tag 7 mittags (über die Wochengrenze).
    const plan = planFor(answers, pantry);
    const once = edited(cookDouble(plan, { day: 2, mealType: "dinner" }, { day: 3, mealType: "lunch" }, context()));
    doubled = edited(cookDouble(once, SUN, MON, context()));
  });

  /** Wie „Neu planen“ bzw. Tauschen im Plan-Tab: Woche für Woche ab `fromWeek`, danach `linkLeftovers`. */
  function replanMonth(plan: MonthPlan, fromWeek: number, todayIndex: number, swapped?: { day: number; mealType: MealType; recipeId: string }, request = requestFor(answers, pantry)) {
    const replan = prepareReplan({
      plan,
      fromWeek,
      swapped,
      fromStock: fromWeek > 0,
      mealTypes: request.mealTypes,
      today: addDays(START, todayIndex),
      eaten: [],
      hasRecipe: (id) => catalogRecipes.has(id),
    });
    let month: MonthPlan = { startDate: replan.startDate, weeks: replan.keepWeeks };
    for (let week = replan.keepWeeks.length; week < MONTH_WEEKS.length; week++) {
      month = planMonth({
        request: { ...request, locked: replan.locked, skipped: replan.skipped, slotPeople: replan.slotPeople },
        recipes: RECIPES,
        ingredients: catalogIngredients,
        startDate: replan.startDate,
        keepWeeks: month.weeks,
        untilWeek: week + 1,
      });
    }
    return linkLeftovers(finishReplan(month, replan), link);
  }
  const weekReplan = (plan: MonthPlan, day: number, todayIndex: number, s = answers) =>
    replanWeek({
      plan,
      day,
      request: requestFor(s, pantry),
      recipes: RECIPES,
      ingredients: catalogIngredients,
      today: addDays(START, todayIndex),
      eaten: [],
      recipe: lookup,
    });
  const pairs = (plan: MonthPlan) => allMeals(plan).flatMap((m) => (m.leftovers ? [`${mealKey(m)}→${mealKey(m.leftovers)}`] : []));

  it("„Neu planen“ am Starttag: Gericht und Reste bleiben Paare, auch über die Wochengrenze; jede Woche passt", () => {
    const result = replanMonth(doubled, 0, 0);
    assert.deepEqual(pairs(result), ["2:dinner→3:lunch", "6:dinner→7:lunch"]);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("„Neu planen“ zwei Tage später: Die Paare wandern mit ihren Kalendertagen", () => {
    const result = replanMonth(doubled, 0, 2);
    assert.equal(result.startDate, addDays(START, 2));
    assert.deepEqual(pairs(result), ["0:dinner→1:lunch", "4:dinner→5:lunch"]);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
  });

  it("Tauschen der Reste ab Woche 2: Das Gericht in der behaltenen Woche kocht nur noch für sich, ihre Liste rechnet nach", () => {
    const other = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== at(doubled, 7, "lunch")!.recipeId)!;
    const result = replanMonth(doubled, 1, 5, { ...MON, recipeId: other.id });
    const source = at(result, 6, "dinner")!;
    assert.equal(source.leftovers, undefined);
    assert.equal(source.recipeId, at(doubled, 6, "dinner")!.recipeId);
    assert.deepEqual([at(result, 7, "lunch")?.recipeId, at(result, 7, "lunch")?.leftoverOf], [other.id, undefined]);
    assert.deepEqual(pairs(result), ["2:dinner→3:lunch"]);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("„Rest der Woche neu berechnen“ in Woche 1: Die Reste in Woche 2 bekommen, was das neu geplante Gericht für sie kocht", () => {
    // Das schwerste Mittagessen am Sonntag: Neu gerechnet bekommt der Tag kleinere Portionen – auch das doppelt gekochte
    // Abendessen und damit seine Reste am Montag.
    const heaviest = RECIPES.filter((r) => r.mealTypes.includes("lunch")).sort((a, b) => recipeKcal(b) - recipeKcal(a))[0]!;
    const result = weekReplan(edited(replaceMeal(doubled, { day: 6, mealType: "lunch" }, heaviest, context())), 1, 1);
    assert.ok(at(result, 6, "dinner")!.portions < at(doubled, 6, "dinner")!.portions, "kleinere Portionen am Sonntag");
    assert.deepEqual(pairs(result), ["2:dinner→3:lunch", "6:dinner→7:lunch"]);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
    // In Woche 2 ändert sich sonst nichts.
    const others = (plan: MonthPlan) => plan.weeks[1]!.meals.filter((m) => mealKey(m) !== "7:lunch");
    assert.deepEqual(others(result), others(doubled));
  });

  it("… ohne Abendessen im Fragebogen: Reste in der behaltenen Woche, deren Gericht wegfällt, kaufen selbst ein", () => {
    const result = weekReplan(doubled, 1, 1, settings({ people: 2, mealTypes: ["breakfast", "lunch"] }));
    assert.equal(at(result, 6, "dinner"), undefined);
    const rest = at(result, 7, "lunch")!;
    assert.deepEqual([rest.recipeId, rest.leftoverOf], [at(doubled, 7, "lunch")!.recipeId, undefined]);
    assert.deepEqual(pairs(result), []);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
  });

  it("… mit mehr Personen im Fragebogen: Das Gericht kocht für so viele, wie bei den Resten in der behaltenen Woche essen", () => {
    const result = weekReplan(doubled, 1, 1, settings({ people: 3, mealTypes: answers.mealTypes }));
    const source = at(result, 6, "dinner")!;
    const rest = at(result, 7, "lunch")!;
    // Woche 1 ist jetzt für drei geplant, Woche 2 bleibt für zwei.
    assert.deepEqual(result.weeks.map((w) => w.people), [3, 2, 2, 2]);
    near(source.leftovers!.portions / 2, source.portions / 3, "Portion je Person der Reste");
    near(rest.portions, source.leftovers!.portions, "Portionen der Reste");
    assert.deepEqual(rest.nutrientsPerPortion, source.nutrientsPerPortion);
    assert.equal(result.slotPeople, undefined, "die Personen der Reste sind keine Gäste");
  });

  it("„Neu planen“ am Tag nach dem Doppelt-Kochen (V5.3 Teil 5): Die Reste bleiben und kaufen nichts, jede Woche passt", () => {
    // Tag 2 abends doppelt gekocht, „Neu planen“ an Tag 3: Der neue Plan beginnt mit den Resten zu Mittag.
    const result = replanMonth(doubled, 0, 3);
    const source = at(doubled, 2, "dinner")!;
    const rest = at(result, 0, "lunch")!;
    assert.equal(result.startDate, addDays(START, 3));
    assert.deepEqual([rest.recipeId, rest.leftoverOf, rest.portions, rest.locked], [source.recipeId, { day: -1, mealType: "dinner" }, source.leftovers!.portions, true]);
    assert.deepEqual(rest.nutrientsPerPortion, source.nutrientsPerPortion);
    assert.deepEqual(pairs(result), ["3:dinner→4:lunch"]);
    assertLeftoversLinked(result);
    assertConsistent(result, pantry);
    assertCookable(result, pantry);
    // „Rest der Woche neu berechnen“ im neuen Plan und noch einmal „Neu planen“ am selben Tag lassen sie, wie sie sind.
    const week = replanWeek({ plan: result, day: 1, request: requestFor(answers, pantry), recipes: RECIPES, ingredients: catalogIngredients, today: result.startDate, eaten: [], recipe: lookup });
    const again = replanMonth(result, 0, 3);
    for (const next of [week, again]) {
      const kept = at(next, 0, "lunch")!;
      assert.deepEqual([kept.recipeId, kept.leftoverOf, kept.portions, kept.nutrientsPerPortion], [rest.recipeId, rest.leftoverOf, rest.portions, rest.nutrientsPerPortion]);
      assertLeftoversLinked(next);
      assertConsistent(next, pantry);
    }
  });

  it("Reste von vor dem Plan im Tagesdialog: Gäste teilen sich, was gekocht ist; Entfernen und Ersetzen kaufen nichts für sie", () => {
    const result = replanMonth(doubled, 0, 3);
    const slot: MealSlot = { day: 0, mealType: "lunch" };
    const rest = at(result, 0, "lunch")!;
    const recipeOf = catalogRecipes.get(rest.recipeId)!;
    // Vier statt zwei Personen: Es bleiben die Portionen, die das Gericht gekocht hat – je Person die Hälfte.
    const guests = edited(setMealPeople(result, slot, 4, context()));
    const shared = at(guests, 0, "lunch")!;
    assert.deepEqual([shared.portions, shared.leftoverOf], [rest.portions, rest.leftoverOf]);
    assert.ok(Math.abs(shared.nutrientsPerPortion.kcal - (recipeKcal(recipeOf) * rest.portions) / 4) <= 1, `${shared.nutrientsPerPortion.kcal} kcal je Person`);
    assert.deepEqual(guests.slotPeople, { "0:lunch": 4 });
    assert.deepEqual(guests.weeks.map((w) => w.shoppingList), result.weeks.map((w) => w.shoppingList), "die Liste bleibt");
    assertConsistent(guests, pantry);
    // Zurück auf zwei: wieder die Portion je Person von vorher.
    assert.ok(Math.abs(at(edited(setMealPeople(guests, slot, 2, context())), 0, "lunch")!.nutrientsPerPortion.kcal - rest.nutrientsPerPortion.kcal) <= 1);
    // Entfernen: Die Liste bleibt; Ersetzen: Sie kauft für das neue Gericht ein.
    const removed = edited(removeMeal(result, slot, context()));
    assert.deepEqual(removed.weeks.map((w) => w.shoppingList), result.weeks.map((w) => w.shoppingList));
    const other = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== rest.recipeId)!;
    const replaced = edited(replaceMeal(result, slot, other, context()));
    assert.equal(at(replaced, 0, "lunch")!.leftoverOf, undefined);
    assertConsistent(replaced, pantry);
  });

  it("Reste von vor dem Plan, die nicht passen, sind ein eigenes Gericht: Die Einkaufsliste kauft für sie ein", () => {
    const result = replanMonth(doubled, 0, 3);
    const rest = at(result, 0, "lunch")!;
    assert.equal(linkLeftovers(result, link), result, "passende Reste bleiben, wie sie sind");
    const odd: MonthPlan = { ...result, weeks: result.weeks.map((w, i) => (i > 0 ? w : { ...w, meals: w.meals.map((m) => (m === rest ? { ...m, leftoverOf: { day: -4, mealType: "dinner" as const } } : m)) })) };
    const fixed = linkLeftovers(odd, link);
    assert.equal(at(fixed, 0, "lunch")!.leftoverOf, undefined);
    assertConsistent(fixed, pantry);
    const ingredient = catalogRecipes.get(rest.recipeId)!.ingredients[0]!.ingredientId;
    const bought = (p: MonthPlan) => p.weeks[0]!.shoppingList.find((i) => i.ingredientId === ingredient)?.needed ?? 0;
    assert.ok(bought(fixed) > bought(result), "die Liste kauft jetzt für die Reste");
  });

  it("ohne etwas zu verbinden derselbe Plan", () => {
    assert.equal(linkLeftovers(doubled, link), doubled);
    const plain = planFor(answers, pantry);
    assert.equal(linkLeftovers(plain, link), plain);
  });

  it("eine Serie aus Doppelt-Kochen und Neuplanen: jede Woche passt, Reste hängen an ihrem Gericht, alles ist kochbar", () => {
    let next = planFor(answers, pantry);
    const rnd = random(11);
    let replans = 0;
    for (let step = 0; step < 24; step++) {
      const day = Math.floor(rnd() * 28);
      const mealType = MEAL_TYPES[Math.floor(rnd() * 3)]!;
      const action = rnd();
      if (action < 0.55) {
        const target = { day: day + 1 + Math.floor(rnd() * LEFTOVER_MAX_DAYS), mealType: MEAL_TYPES[Math.floor(rnd() * 3)]! };
        const result = cookDouble(next, { day, mealType }, target, context());
        if (!("refused" in result)) next = result.plan;
        continue;
      }
      const choices = RECIPES.filter((r) => r.mealTypes.includes(mealType));
      next =
        action < 0.75
          ? weekReplan(next, day, 0)
          : replanMonth(next, weekOf(next, day), 0, action < 0.9 ? { day, mealType, recipeId: choices[Math.floor(rnd() * choices.length)]!.id } : undefined);
      replans++;
      assertLeftoversLinked(next);
      assertConsistent(next, pantry);
    }
    assert.ok(replans >= 6, `nur ${replans}-mal neu geplant`);
    assert.ok(allMeals(next).some((m) => m.leftoverOf), "am Ende Reste im Plan");
    assertCookable(next, pantry);
  });

  const near = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual} statt ${expected}`);
  const weekOf = (p: MonthPlan, day: number) => p.weeks.findIndex((w) => day >= w.startDay && day < w.startDay + w.days);
});
