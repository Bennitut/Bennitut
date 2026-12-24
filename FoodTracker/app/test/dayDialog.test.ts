import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INGREDIENTS, RECIPES, matchesPreferences, planMonth, type PlanRequest } from "../src/lib/catalog";
import { dayOverview, peopleRange, preferenceConflicts, recipeChoices, type PreferenceOptions } from "../src/lib/dayDialog";
import {
  addMeal,
  applyDayEdit,
  removeMeal,
  replaceMeal,
  setDayPeople,
  setMealPeople,
  type DayEditContext,
  type DayEditResult,
  type MealSlot,
} from "../src/lib/dayEdit";
import { planOptions } from "../src/lib/profile";
import type { MealType, MonthPlan, Recipe, Settings } from "../src/lib/types";
import { ingredient, recipe, settings } from "./fixtures";

// V4.2 Teil 2: Tagesdialog im Plan – was er je Mahlzeit zeigt, welche Rezepte er zur Auswahl anbietet (Favoriten zuerst,
// mit Suche) und wann er auf Ernährungsweise, Allergien, Abneigungen oder Halal/koscher hinweist.

const catalogIngredients = new Map(INGREDIENTS.map((i) => [i.id, i]));
const catalogRecipes = new Map(RECIPES.map((r) => [r.id, r]));
const START = "2026-11-24";

function planFor(s: Settings): MonthPlan {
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
  return planMonth({ request, recipes: RECIPES, ingredients: catalogIngredients, startDate: START });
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

const at = (plan: MonthPlan, day: number, mealType: MealType) => plan.weeks.flatMap((w) => w.meals).find((m) => m.day === day && m.mealType === mealType);

describe("Tagesdialog: Mahlzeiten eines Tages", () => {
  const plan = planFor(settings({ mealTypes: ["lunch", "dinner"], people: 2 }));
  const lunch = at(plan, 2, "lunch")!;
  const dinner = at(plan, 2, "dinner")!;

  it("zeigt alle drei Mahlzeiten: geplante mit Gericht, nicht geplante zum Hinzufügen; Kalorien des Tages je Person", () => {
    const view = dayOverview(plan, 2, { todayIndex: 0, eaten: [], people: 2 });
    assert.ok(view);
    assert.equal(view.past, false);
    assert.deepEqual(
      view.slots.map((s) => [s.mealType, s.meal?.recipeId ?? null, s.skipped, s.eaten, s.editable]),
      [
        ["breakfast", null, false, false, true],
        ["lunch", lunch.recipeId, false, false, true],
        ["dinner", dinner.recipeId, false, false, true],
      ],
    );
    assert.equal(view.kcal, lunch.nutrientsPerPortion.kcal + dinner.nutrientsPerPortion.kcal);
  });

  it("eine entfernte Mahlzeit „entfällt“ und lässt sich wieder hinzufügen; die Kalorien zählen sie nicht mehr", () => {
    const ctx = context();
    const removed = edited(removeMeal(plan, { day: 2, mealType: "lunch" }, ctx));
    const view = dayOverview(removed, 2, { todayIndex: 0, eaten: [], people: 2 })!;
    const slot = view.slots.find((s) => s.mealType === "lunch")!;
    assert.equal(slot.meal, undefined);
    assert.equal(slot.skipped, true);
    assert.equal(slot.editable, true);
    assert.equal(view.kcal, dinner.nutrientsPerPortion.kcal);
    // Andere Tage zeigen nichts als entfallen.
    assert.ok(dayOverview(removed, 3, { todayIndex: 0, eaten: [], people: 2 })!.slots.every((s) => !s.skipped));

    const back = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== lunch.recipeId)!;
    const added = edited(addMeal(removed, { day: 2, mealType: "lunch" }, back, ctx));
    const again = dayOverview(added, 2, { todayIndex: 0, eaten: [], people: 2 })!.slots.find((s) => s.mealType === "lunch")!;
    assert.equal(again.skipped, false);
    assert.equal(again.meal?.recipeId, back.id);
  });

  it("vergangene Tage nur ansehen, heute lässt sich ändern", () => {
    const past = dayOverview(plan, 2, { todayIndex: 3, eaten: [], people: 2 })!;
    assert.equal(past.past, true);
    assert.ok(past.slots.every((s) => !s.editable));
    const today = dayOverview(plan, 2, { todayIndex: 2, eaten: [], people: 2 })!;
    assert.equal(today.past, false);
    assert.ok(today.slots.every((s) => s.editable));
  });

  it("Gegessenes nur ansehen, die anderen Mahlzeiten des Tages bleiben änderbar", () => {
    const view = dayOverview(plan, 2, { todayIndex: 0, eaten: ["2:lunch"], people: 2 })!;
    const [breakfast, eatenLunch, open] = view.slots;
    assert.deepEqual([eatenLunch!.eaten, eatenLunch!.editable], [true, false]);
    assert.deepEqual([open!.eaten, open!.editable], [false, true]);
    assert.equal(breakfast!.editable, true);
  });

  it("Tage außerhalb des Plans haben keinen Dialog", () => {
    assert.equal(dayOverview(plan, -1, { todayIndex: 0, eaten: [], people: 2 }), null);
    const days = plan.weeks.reduce((n, w) => n + w.days, 0);
    assert.equal(dayOverview(plan, days, { todayIndex: 0, eaten: [], people: 2 }), null);
    assert.ok(dayOverview(plan, days - 1, { todayIndex: 0, eaten: [], people: 2 }));
  });
});

// V4.3 Teil 3a: Gäste im Tagesdialog – je Mahlzeit die Personen, dazu die Zahl, für die die Woche geplant ist.
describe("Tagesdialog: Gäste (V4.3 Teil 3a)", () => {
  const plan = planFor(settings({ mealTypes: ["lunch", "dinner"], people: 2 }));
  const lunch = at(plan, 2, "lunch")!;
  const dinner = at(plan, 2, "dinner")!;
  const guests = edited(setMealPeople(plan, { day: 2, mealType: "lunch" }, 6, context()));

  it("zeigt je Mahlzeit die Personen und die Zahl, für die die Woche geplant ist – auch wenn im Fragebogen eine andere steht", () => {
    const view = dayOverview(guests, 2, { todayIndex: 0, eaten: [], people: 3 })!;
    assert.equal(view.people, 2);
    assert.deepEqual(
      view.slots.map((s) => [s.mealType, s.people, s.peopleEditable]),
      [
        ["breakfast", 2, true],
        ["lunch", 6, true],
        ["dinner", 2, true],
      ],
    );
    assert.deepEqual(peopleRange(view), { min: 2, max: 6 });
    assert.deepEqual(peopleRange(dayOverview(plan, 2, { todayIndex: 0, eaten: [], people: 2 })!), { min: 2, max: 2 });
  });

  it("ein ganzer Tag für Gäste: überall dieselbe Zahl, auch an der Mahlzeit, die noch nicht geplant ist", () => {
    const view = dayOverview(edited(setDayPeople(plan, 2, 5, context())), 2, { todayIndex: 0, eaten: [], people: 2 })!;
    assert.deepEqual(
      view.slots.map((s) => s.people),
      [5, 5, 5],
    );
    assert.deepEqual(peopleRange(view), { min: 5, max: 5 });
  });

  it("die Spanne zählt nur geplante Gerichte; ohne Gericht die Zahl der Woche", () => {
    // Beide Gerichte für sechs, das Frühstück ist nicht geplant und hat keine eigene Zahl.
    const both = edited(setMealPeople(guests, { day: 2, mealType: "dinner" }, 6, context()));
    assert.deepEqual(peopleRange(dayOverview(both, 2, { todayIndex: 0, eaten: [], people: 2 })!), { min: 6, max: 6 });
    const empty = edited(removeMeal(edited(removeMeal(plan, { day: 2, mealType: "lunch" }, context())), { day: 2, mealType: "dinner" }, context()));
    assert.deepEqual(peopleRange(dayOverview(empty, 2, { todayIndex: 0, eaten: [], people: 2 })!), { min: 2, max: 2 });
  });

  it("die Personen ändern geht nicht bei Gegessenem, vergangenen Tagen und Gerichten, deren Rezept es nicht mehr gibt", () => {
    const eaten = dayOverview(guests, 2, { todayIndex: 0, eaten: ["2:lunch"], people: 2 })!;
    assert.deepEqual(
      eaten.slots.map((s) => s.peopleEditable),
      [true, false, true],
    );
    const deleted = dayOverview(guests, 2, { todayIndex: 0, eaten: [], people: 2, hasRecipe: (id) => id !== dinner.recipeId })!;
    assert.deepEqual(
      deleted.slots.map((s) => s.peopleEditable),
      [true, lunch.recipeId !== dinner.recipeId, false],
    );
    const past = dayOverview(guests, 2, { todayIndex: 3, eaten: [], people: 2 })!;
    assert.ok(past.slots.every((s) => !s.peopleEditable));
    assert.equal(past.slots[1]!.people, 6);
  });

  it("ältere Pläne ohne Personen je Woche: die Zahl aus den Einstellungen", () => {
    const old = { ...guests, weeks: guests.weeks.map(({ people: _, ...w }) => w) };
    const view = dayOverview(old, 2, { todayIndex: 0, eaten: [], people: 3 })!;
    assert.equal(view.people, 3);
    assert.deepEqual(
      view.slots.map((s) => s.people),
      [3, 6, 3],
    );
  });
});

describe("Tagesdialog: Änderungen anwenden", () => {
  const plan = planFor(settings({ mealTypes: ["lunch", "dinner"], people: 2 }));
  const slot: MealSlot = { day: 2, mealType: "lunch" };
  const other = RECIPES.find((r) => r.mealTypes.includes("lunch") && r.id !== at(plan, 2, "lunch")!.recipeId)!;
  const ctx = context();

  it("Ersetzen, Entfernen und Hinzufügen rechnen wie lib/dayEdit.ts", () => {
    assert.deepEqual(applyDayEdit(plan, { kind: "replace", slot, recipe: other }, ctx), replaceMeal(plan, slot, other, ctx));
    assert.deepEqual(applyDayEdit(plan, { kind: "remove", slot }, ctx), removeMeal(plan, slot, ctx));
    const removed = edited(removeMeal(plan, slot, ctx));
    assert.deepEqual(applyDayEdit(removed, { kind: "add", slot, recipe: other }, ctx), addMeal(removed, slot, other, ctx));
  });

  it("lehnt ab, was nicht geht (z. B. Gegessenes)", () => {
    assert.deepEqual(applyDayEdit(plan, { kind: "remove", slot }, context({ eaten: ["2:lunch"] })), { refused: "eaten" });
  });
});

describe("Tagesdialog: Hinweis, wenn ein Rezept nicht zu den Angaben passt", () => {
  const items = [
    ingredient({ id: "tofu", diet: "vegan", allergens: ["soja"] }),
    ingredient({ id: "pasta", diet: "vegan", allergens: ["gluten"] }),
    ingredient({ id: "kaese", diet: "vegetarisch", allergens: ["laktose"] }),
    ingredient({ id: "rind", diet: "fleisch" }),
    ingredient({ id: "speck", diet: "fleisch", pork: true }),
    ingredient({ id: "garnelen", diet: "fisch", allergens: ["krebstiere"] }),
    ingredient({ id: "pilze", diet: "vegan" }),
  ];
  const ingredients = new Map(items.map((i) => [i.id, i]));
  const dish = (...ids: string[]) => recipe({ id: ids.join("+"), ingredients: ids.map((ingredientId) => ({ ingredientId, amount: 100 })) });
  const options = (patch: Partial<PreferenceOptions> = {}): PreferenceOptions => ({ diet: "alles", allergens: [], excludeIngredients: [], rules: [], ...patch });

  it("nichts, wenn das Rezept passt", () => {
    assert.equal(preferenceConflicts(dish("tofu", "pilze"), options({ diet: "vegan", allergens: ["gluten"], rules: ["halal", "koscher"] }), ingredients), null);
  });

  it("Ernährungsweise: Käse ist nicht vegan, Rind nicht vegetarisch, Garnelen gehen pescetarisch", () => {
    assert.deepEqual(preferenceConflicts(dish("pasta", "kaese"), options({ diet: "vegan" }), ingredients), { diet: true, allergens: [], dislikes: [], rules: [] });
    assert.equal(preferenceConflicts(dish("rind"), options({ diet: "vegetarisch" }), ingredients)?.diet, true);
    assert.equal(preferenceConflicts(dish("garnelen"), options({ diet: "pescetarisch" }), ingredients), null);
  });

  it("Allergien und Abneigungen: nur die, die im Rezept stecken", () => {
    assert.deepEqual(preferenceConflicts(dish("pasta", "tofu", "pilze"), options({ allergens: ["laktose", "soja", "gluten"], excludeIngredients: ["pilze", "rind"] }), ingredients), {
      diet: false,
      allergens: ["soja", "gluten"],
      dislikes: ["pilze"],
      rules: [],
    });
  });

  it("Halal und koscher: kein Schwein; koscher auch keine Krebstiere und kein Fleisch mit Milch", () => {
    assert.deepEqual(preferenceConflicts(dish("speck"), options({ rules: ["halal"] }), ingredients)?.rules, ["halal"]);
    assert.deepEqual(preferenceConflicts(dish("speck"), options({ rules: ["halal", "koscher"] }), ingredients)?.rules, ["halal", "koscher"]);
    assert.deepEqual(preferenceConflicts(dish("rind", "kaese"), options({ rules: ["koscher"] }), ingredients)?.rules, ["koscher"]);
    assert.deepEqual(preferenceConflicts(dish("garnelen"), options({ rules: ["koscher"] }), ingredients)?.rules, ["koscher"]);
    assert.equal(preferenceConflicts(dish("rind", "kaese"), options({ rules: ["halal"] }), ingredients), null);
  });

  it("eine unbekannte Zutat ist kein Grund für einen Hinweis zur Ernährungsweise", () => {
    assert.equal(preferenceConflicts(dish("unbekannt", "pilze"), options({ diet: "vegan", rules: ["halal"] }), ingredients), null);
    assert.deepEqual(preferenceConflicts(dish("unbekannt", "pasta"), options({ diet: "vegan", allergens: ["gluten"] }), ingredients)?.allergens, ["gluten"]);
  });

  it("passt bei allen Katalogrezepten genau zum Planer: kein Hinweis heißt, der Planer würde das Rezept nehmen", () => {
    const disliked = RECIPES[0]!.ingredients[0]!.ingredientId;
    const sets: PreferenceOptions[] = [
      options({ diet: "vegetarisch" }),
      options({ diet: "vegan", allergens: ["gluten", "soja"] }),
      options({ diet: "pescetarisch", rules: ["koscher"], allergens: ["laktose"] }),
      options({ rules: ["halal"], excludeIngredients: [disliked] }),
      options({ allergens: ["nuesse", "erdnuss", "ei", "fisch", "krebstiere", "sellerie", "sesam"] }),
    ];
    for (const set of sets) {
      let flagged = 0;
      for (const r of RECIPES) {
        const conflicts = preferenceConflicts(r, set, catalogIngredients);
        if (conflicts) flagged++;
        assert.equal(conflicts === null, matchesPreferences(r, { ...set, maxCookMinutes: 0 }, catalogIngredients), `${r.id} bei ${JSON.stringify(set)}`);
      }
      assert.ok(flagged > 0 && flagged < RECIPES.length, `${flagged} von ${RECIPES.length} Rezepten bei ${JSON.stringify(set)}`);
    }
  });
});

describe("Tagesdialog: Rezepte zur Auswahl", () => {
  const list: Recipe[] = [
    recipe({ id: "suppe", name: "Kürbissuppe", mealTypes: ["lunch", "dinner"], ingredients: [] }),
    recipe({ id: "porridge", name: "Porridge", mealTypes: ["breakfast"], ingredients: [] }),
    recipe({ id: "muesli", name: "Müsli", mealTypes: ["breakfast"], ingredients: [] }),
    recipe({ id: "creme", name: "Crème brûlée", mealTypes: ["dinner"], ingredients: [] }),
    recipe({ id: "burger", name: "Burger", mealTypes: ["dinner"], ingredients: [] }),
    recipe({ id: "pasta", name: "Pasta mit Pesto", mealTypes: ["dinner"], ingredients: [] }),
  ];
  const choose = (patch: Partial<Parameters<typeof recipeChoices>[1]> = {}) =>
    recipeChoices(list, { mealType: "dinner", favorites: ["muesli"], query: "", name: (r) => r.name, fits: (r) => r.id !== "burger", ...patch }).map((r) => r.id);

  it("Favoriten zuerst, dann passende Rezepte dieser Mahlzeit, dann unpassende, zuletzt andere Mahlzeiten", () => {
    assert.deepEqual(choose(), ["muesli", "suppe", "creme", "pasta", "burger", "porridge"]);
  });

  it("ohne das Gericht, das gerade dort steht", () => {
    assert.deepEqual(choose({ exclude: "suppe" }), ["muesli", "creme", "pasta", "burger", "porridge"]);
  });

  it("Suche: Groß- und Kleinschreibung, Akzente und Reihenfolge der Wörter egal", () => {
    assert.deepEqual(choose({ query: "CREME" }), ["creme"]);
    assert.deepEqual(choose({ query: "  pesto pasta " }), ["pasta"]);
    assert.deepEqual(choose({ query: "MÜSLI" }), ["muesli"]);
    assert.deepEqual(choose({ query: "xyz" }), []);
  });

  it("Suche findet den Namen in der gewählten Sprache und den Originalnamen", () => {
    const english = (r: Recipe) => (r.id === "suppe" ? "Pumpkin soup" : r.name);
    assert.deepEqual(choose({ query: "pumpkin", name: english }), ["suppe"]);
    assert.deepEqual(choose({ query: "kürbis", name: english }), ["suppe"]);
  });
});
