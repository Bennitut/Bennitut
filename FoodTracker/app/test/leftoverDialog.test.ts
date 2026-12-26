import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayOverview, defaultLeftoverChoice, leftoverChoices, leftoverDayChoice, type LeftoverChoice } from "../src/lib/dayDialog";
import { cookDouble, leftoverLink, type DayEditContext, type MealSlot } from "../src/lib/dayEdit";
import { plannedAmounts } from "../src/lib/recipeAmounts";
import type { MealType, MonthPlan, PlannedMeal, Recipe, WeekPlan } from "../src/lib/types";
import { ingredient, meal, recipe } from "./fixtures";

// V5.3 Teil 3: „🍳 Doppelt kochen“ im Tagesdialog – wohin die Reste können (später am selben Tag und bis drei Tage danach,
// vorgewählt das Mittagessen am nächsten Tag), was dort wegfällt und was nicht geht; dazu, wie Plan, „Heute“, Tagesdialog
// und Rezept Gericht und Reste einander zuordnen.

const START = "2026-12-23";
const ids = ["suppe", "curry", "salat", "eintopf", "lasagne", "pfanne", "risotto", "pizza"];
const recipes = new Map<string, Recipe>(
  ids.map((id) => [id, recipe({ id, mealTypes: ["lunch", "dinner"], ingredients: [{ ingredientId: `zutat_${id}`, amount: 100 }] })]),
);
const ingredients = new Map(ids.map((id) => ingredient({ id: `zutat_${id}` })).map((i) => [i.id, i]));

/** Sonntag, 27.12. (Tag 4): Lasagne zum Abendessen, doppelt gekocht – die Reste am Montag zu Mittag (Tag 5). */
const source = meal({ recipeId: "lasagne", day: 4, mealType: "dinner", portions: 2, locked: true, leftovers: { day: 5, mealType: "lunch", portions: 2 } });
const rest = meal({ recipeId: "lasagne", day: 5, mealType: "lunch", portions: 2, locked: true, leftoverOf: { day: 4, mealType: "dinner" } });

function week(startDay: number, meals: PlannedMeal[]): WeekPlan {
  return {
    meals,
    shoppingList: [],
    totalPrice: 0,
    wasteRatio: 0,
    unusedPantry: [],
    dailyKcalPerPerson: [],
    spoilageWarnings: [],
    startDay,
    days: 7,
    endPantry: [],
    people: 2,
  };
}

/** Zwei Wochen (Tag 0 bis 13); Frühstück ist nirgends geplant. */
function twoWeeks(first: PlannedMeal[] = [source, rest]): MonthPlan {
  return {
    startDate: START,
    weeks: [
      week(0, [
        meal({ recipeId: "suppe", day: 2, mealType: "lunch", portions: 2 }),
        meal({ recipeId: "curry", day: 2, mealType: "dinner", portions: 2 }),
        meal({ recipeId: "salat", day: 3, mealType: "lunch", portions: 2 }),
        meal({ recipeId: "eintopf", day: 3, mealType: "dinner", portions: 2 }),
        ...first,
        meal({ recipeId: "pfanne", day: 6, mealType: "dinner", portions: 2 }),
      ]),
      week(7, [meal({ recipeId: "risotto", day: 7, mealType: "lunch", portions: 2 }), meal({ recipeId: "pizza", day: 13, mealType: "dinner", portions: 2 })]),
    ],
  };
}

const plan = twoWeeks();
const open = { todayIndex: 0, eaten: [] as string[] };
const keys = (choices: LeftoverChoice[]) => choices.map((c) => `${c.day}:${c.mealType}`);
const choiceAt = (choices: LeftoverChoice[], key: string) => choices.find((c) => `${c.day}:${c.mealType}` === key);
const slot = (day: number, mealType: MealType): MealSlot => ({ day, mealType });

describe("Doppelt kochen: wohin die Reste können", () => {
  it("später am selben Tag und bis zu drei Tage danach, je Tag Frühstück, Mittag- und Abendessen – mit dem, was dort steht", () => {
    const choices = leftoverChoices(plan, slot(2, "lunch"), open);
    assert.deepEqual(keys(choices), [
      "2:dinner",
      "3:breakfast",
      "3:lunch",
      "3:dinner",
      "4:breakfast",
      "4:lunch",
      "4:dinner",
      "5:breakfast",
      "5:lunch",
      "5:dinner",
    ]);
    assert.equal(choiceAt(choices, "2:dinner")?.meal?.recipeId, "curry");
    assert.equal(choiceAt(choices, "3:lunch")?.meal?.recipeId, "salat");
    // Frühstück ist nicht geplant: Dort ist frei, die Reste können trotzdem hin.
    assert.deepEqual(choiceAt(choices, "3:breakfast"), { day: 3, mealType: "breakfast", current: false });
    assert.ok(choices.every((c) => !c.current));
  });

  it("nicht dorthin, wo schon Reste stehen oder ein doppelt gekochtes Gericht – beide zeigt die Auswahl mit Grund", () => {
    const choices = leftoverChoices(plan, slot(2, "lunch"), open);
    assert.equal(choiceAt(choices, "4:dinner")?.blocked, "occupied");
    assert.equal(choiceAt(choices, "4:dinner")?.meal?.recipeId, "lasagne");
    assert.equal(choiceAt(choices, "5:lunch")?.blocked, "occupied");
    assert.deepEqual(
      choices.filter((c) => c.blocked).map((c) => `${c.day}:${c.mealType}`),
      ["4:dinner", "5:lunch"],
    );
  });

  it("nicht dorthin, wo schon gegessen ist", () => {
    const choices = leftoverChoices(plan, slot(2, "lunch"), { todayIndex: 0, eaten: ["3:lunch"] });
    assert.equal(choiceAt(choices, "3:lunch")?.blocked, "eaten");
    assert.equal(choiceAt(choices, "3:dinner")?.blocked, undefined);
  });

  it("über eine Wochengrenze, aber nicht über das Ende des Plans hinaus", () => {
    assert.deepEqual(keys(leftoverChoices(plan, slot(6, "dinner"), open)), [
      "7:breakfast",
      "7:lunch",
      "7:dinner",
      "8:breakfast",
      "8:lunch",
      "8:dinner",
      "9:breakfast",
      "9:lunch",
      "9:dinner",
    ]);
    assert.deepEqual(keys(leftoverChoices(plan, slot(13, "lunch"), open)), []);
    assert.deepEqual(leftoverChoices(plan, slot(13, "dinner"), open), []);
  });

  it("bei einem doppelt gekochten Gericht stehen die Reste schon an ihrem Platz – die anderen Plätze sind zum Umziehen", () => {
    const choices = leftoverChoices(plan, slot(4, "dinner"), open);
    assert.deepEqual(keys(choices), ["5:breakfast", "5:lunch", "5:dinner", "6:breakfast", "6:lunch", "6:dinner", "7:breakfast", "7:lunch", "7:dinner"]);
    assert.deepEqual(
      choices.filter((c) => c.current).map((c) => `${c.day}:${c.mealType}`),
      ["5:lunch"],
    );
    assert.equal(choiceAt(choices, "5:lunch")?.blocked, undefined);
  });

  it("keine Auswahl bei Resten, Vergangenem, Gegessenem, einem leeren Platz und wenn die Reste schon gegessen sind", () => {
    assert.deepEqual(leftoverChoices(plan, slot(5, "lunch"), open), []);
    assert.deepEqual(leftoverChoices(plan, slot(2, "lunch"), { todayIndex: 3, eaten: [] }), []);
    assert.deepEqual(leftoverChoices(plan, slot(2, "lunch"), { todayIndex: 0, eaten: ["2:lunch"] }), []);
    assert.deepEqual(leftoverChoices(plan, slot(3, "breakfast"), open), []);
    assert.deepEqual(leftoverChoices(plan, slot(4, "dinner"), { todayIndex: 0, eaten: ["5:lunch"] }), []);
    assert.deepEqual(leftoverChoices(plan, slot(20, "lunch"), open), []);
  });

  it("genau die Plätze ohne Grund nimmt „Doppelt kochen“ an (lib/dayEdit.ts), die übrigen lehnt es ab", () => {
    const ctx: DayEditContext = { todayIndex: 0, eaten: ["3:dinner"], people: 2, ingredients, recipe: (id) => recipes.get(id) };
    for (const from of [slot(2, "lunch"), slot(2, "dinner"), slot(4, "dinner"), slot(6, "dinner")]) {
      const choices = leftoverChoices(plan, from, ctx);
      assert.ok(choices.length > 0, `${from.day}:${from.mealType}`);
      for (const choice of choices) {
        const result = cookDouble(plan, from, choice, ctx);
        const label = `${from.day}:${from.mealType} → ${choice.day}:${choice.mealType}`;
        if (choice.blocked) assert.deepEqual(result, { refused: choice.blocked }, label);
        else assert.ok("plan" in result, label);
      }
    }
  });
});

describe("Doppelt kochen: Vorauswahl", () => {
  it("das Mittagessen am nächsten Tag", () => {
    const from = slot(2, "lunch");
    assert.deepEqual(defaultLeftoverChoice(leftoverChoices(plan, from, open), from), { day: 3, mealType: "lunch" });
    const evening = slot(6, "dinner");
    assert.deepEqual(defaultLeftoverChoice(leftoverChoices(plan, evening, open), evening), { day: 7, mealType: "lunch" });
  });

  it("wo die Reste schon stehen", () => {
    const from = slot(4, "dinner");
    const moved = twoWeeks([
      { ...source, leftovers: { day: 6, mealType: "lunch", portions: 2 } },
      { ...rest, day: 6, mealType: "lunch" },
    ]);
    assert.deepEqual(defaultLeftoverChoice(leftoverChoices(moved, from, open), from), { day: 6, mealType: "lunch" });
  });

  it("sonst der erste Platz, der geht", () => {
    const from = slot(2, "lunch");
    const eaten = { todayIndex: 0, eaten: ["3:lunch"] };
    assert.deepEqual(defaultLeftoverChoice(leftoverChoices(plan, from, eaten), from), { day: 2, mealType: "dinner" });
    // Der nächste Tag liegt nicht mehr im Plan: später am selben Tag.
    const last = slot(13, "lunch");
    const plain = twoWeeks();
    plain.weeks[1]!.meals.push(meal({ recipeId: "risotto", day: 13, mealType: "lunch", portions: 2 }));
    assert.deepEqual(defaultLeftoverChoice(leftoverChoices(plain, last, open), last), { day: 13, mealType: "dinner" });
  });

  it("beim Wechsel des Tages dieselbe Mahlzeit, sonst das Mittagessen, sonst die erste, die geht", () => {
    const choices = leftoverChoices(plan, slot(2, "lunch"), { todayIndex: 0, eaten: ["5:breakfast", "5:dinner"] });
    assert.deepEqual(leftoverDayChoice(choices, 3, "dinner"), { day: 3, mealType: "dinner" });
    assert.deepEqual(leftoverDayChoice(choices, 3, "breakfast"), { day: 3, mealType: "breakfast" });
    // Am Sonntag steht abends die doppelt gekochte Lasagne: das Mittagessen.
    assert.deepEqual(leftoverDayChoice(choices, 4, "dinner"), { day: 4, mealType: "lunch" });
    // Am Montag geht nichts (gegessen bzw. Reste): die erste Mahlzeit, damit man sieht, warum.
    assert.deepEqual(leftoverDayChoice(choices, 5, "dinner"), { day: 5, mealType: "breakfast" });
    assert.equal(leftoverDayChoice(choices, 9, "lunch"), null);
    // Später am selben Tag gibt es nur das Abendessen.
    assert.deepEqual(leftoverDayChoice(choices, 2, "lunch"), { day: 2, mealType: "dinner" });
  });

  it("keine, wenn kein Platz geht", () => {
    const choices: LeftoverChoice[] = [
      { day: 3, mealType: "lunch", current: false, blocked: "eaten" },
      { day: 3, mealType: "dinner", current: false, blocked: "occupied" },
    ];
    assert.equal(defaultLeftoverChoice(choices, slot(2, "lunch")), null);
    assert.equal(defaultLeftoverChoice([], slot(2, "lunch")), null);
  });
});

describe("Doppelt kochen: Gericht und Reste anzeigen", () => {
  it("beim Gericht der Platz der Reste, bei den Resten der des Gerichts, sonst nichts", () => {
    assert.deepEqual(leftoverLink(plan, source), { kind: "leftovers", day: 5, mealType: "lunch", portions: 2 });
    assert.deepEqual(leftoverLink(plan, rest), { kind: "leftoverOf", day: 4, mealType: "dinner" });
    assert.equal(leftoverLink(plan, plan.weeks[0]!.meals[0]!), null);
  });

  it("nur bei einem Paar, das aufeinander zeigt", () => {
    const lonely = twoWeeks([source, { ...rest, leftoverOf: undefined }]);
    assert.equal(leftoverLink(lonely, source), null);
    const orphan = twoWeeks([{ ...source, leftovers: undefined }, rest]);
    assert.equal(leftoverLink(orphan, rest), null);
    const other = twoWeeks([source, { ...rest, recipeId: "pizza" }]);
    assert.equal(leftoverLink(other, source), null);
  });

  it("Reste, deren Gericht vor dem Plan liegt (V5.3 Teil 5): zeigen auf dessen Tag vor dem Plan, auch in Tagesdialog und Rezept", () => {
    // „Neu planen“ am Dienstag, 22.12.: Die Lasagne von Montagabend (Tag -1) steht nicht mehr im Plan, ihre Reste heute Mittag schon.
    const today = meal({ recipeId: "lasagne", day: 0, mealType: "lunch", portions: 2.4, leftoverOf: { day: -1, mealType: "dinner" } });
    const replanned = twoWeeks([today]);
    assert.deepEqual(leftoverLink(replanned, today), { kind: "leftoverOf", day: -1, mealType: "dinner" });
    const slot = dayOverview(replanned, 0, { ...open, people: 2, hasRecipe: (id) => recipes.has(id) })!.slots.find((s) => s.mealType === "lunch")!;
    assert.deepEqual([slot.link, slot.cookDouble], [{ kind: "leftoverOf", day: -1, mealType: "dinner" }, false]);
    // Im Rezept: die Mengen der Reste – gekocht hat sie das Gericht am Montag.
    const amounts = plannedAmounts(replanned, { date: START, mealType: "lunch" }, recipes.get("lasagne")!, 2)!;
    assert.deepEqual([amounts.portions, amounts.link], [2.4, { kind: "leftoverOf", date: "2026-12-22", mealType: "dinner" }]);
    // Zu weit zurück, ohne Portionen oder selbst doppelt gekocht: keine Reste.
    for (const odd of [
      { ...today, leftoverOf: { day: -4, mealType: "dinner" as MealType } },
      { ...today, portions: 0 },
      { ...today, leftovers: { day: 1, mealType: "lunch" as MealType, portions: 2 } },
    ]) {
      assert.equal(leftoverLink(twoWeeks([odd]), odd), null, JSON.stringify(odd));
    }
  });

  it("der Tagesdialog kennt beide und bietet „Doppelt kochen“ nur, wo es geht", () => {
    const sunday = dayOverview(plan, 4, { ...open, people: 2, hasRecipe: (id) => recipes.has(id) })!;
    const dinner = sunday.slots.find((s) => s.mealType === "dinner")!;
    assert.deepEqual(dinner.link, { kind: "leftovers", day: 5, mealType: "lunch", portions: 2 });
    assert.equal(dinner.cookDouble, true);
    const monday = dayOverview(plan, 5, { ...open, people: 2, hasRecipe: (id) => recipes.has(id) })!;
    const lunch = monday.slots.find((s) => s.mealType === "lunch")!;
    assert.deepEqual(lunch.link, { kind: "leftoverOf", day: 4, mealType: "dinner" });
    assert.equal(lunch.cookDouble, false);
    // Ein gewöhnliches Gericht ohne Reste; leere Plätze, gelöschte Rezepte und das Ende des Plans ohne „Doppelt kochen“.
    const wednesday = dayOverview(plan, 2, { ...open, people: 2, hasRecipe: (id) => recipes.has(id) })!;
    assert.deepEqual(
      wednesday.slots.map((s) => [s.mealType, s.cookDouble, s.link ?? null]),
      [
        ["breakfast", false, null],
        ["lunch", true, null],
        ["dinner", true, null],
      ],
    );
    const deleted = dayOverview(plan, 2, { ...open, people: 2, hasRecipe: (id) => id !== "suppe" })!;
    assert.equal(deleted.slots.find((s) => s.mealType === "lunch")!.cookDouble, false);
    const last = dayOverview(plan, 13, { ...open, people: 2, hasRecipe: (id) => recipes.has(id) })!;
    assert.equal(last.slots.find((s) => s.mealType === "dinner")!.cookDouble, false);
    // Vorbei bzw. gegessen: nur ansehen – die Angaben zu den Resten bleiben sichtbar.
    const past = dayOverview(plan, 4, { todayIndex: 6, eaten: [], people: 2 })!;
    assert.equal(past.slots.find((s) => s.mealType === "dinner")!.cookDouble, false);
    assert.deepEqual(past.slots.find((s) => s.mealType === "dinner")!.link, { kind: "leftovers", day: 5, mealType: "lunch", portions: 2 });
  });

  it("das Rezept aus dem Plan nennt beim Gericht die Reste mit Kalendertag und Portionen, bei den Resten das Gericht", () => {
    const lasagne = recipes.get("lasagne")!;
    const atSource = plannedAmounts(plan, { date: "2026-12-27", mealType: "dinner" }, lasagne, 2)!;
    assert.deepEqual(atSource.link, { kind: "leftovers", date: "2026-12-28", mealType: "lunch", portions: 2 });
    const atRest = plannedAmounts(plan, { date: "2026-12-28", mealType: "lunch" }, lasagne, 2)!;
    assert.deepEqual(atRest.link, { kind: "leftoverOf", date: "2026-12-27", mealType: "dinner" });
    const plain = plannedAmounts(plan, { date: "2026-12-25", mealType: "lunch" }, recipes.get("suppe")!, 2)!;
    assert.equal(plain.link, undefined);
  });
});
