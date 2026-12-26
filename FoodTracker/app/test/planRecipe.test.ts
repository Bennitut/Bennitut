import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyDayEdit, type DayEdit, type DayEditContext } from "../src/lib/dayEdit";
import {
  cookDoubleEdit,
  droppedMeals,
  parseDayParam,
  planDayParams,
  planDays,
  plannedDish,
  recipeSlotEdit,
  recipeSlots,
  shoppingChanges,
  spoilsBefore,
  unknownStock,
} from "../src/lib/planRecipe";
import type { MonthPlan, PlannedMeal, ShoppingItem, WeekPlan } from "../src/lib/types";
import { ingredient, meal, recipe } from "./fixtures";

// V5.2 Teil 3: Einen Vorschlag aus „Was kann ich damit kochen?“ mit einem Tipp für einen Tag einplanen – Tag und
// Mahlzeit wählen, das Rezept kommt wie im Tagesdialog (V4.2: Hinzufügen bzw. Ersetzen) in den Plan, die Einkaufsliste
// rechnet nach. Die Bestätigung sagt, was sich auf der Einkaufsliste geändert hat.

/** Der Plan beginnt am 23.12.2026: zwei Wochen zu 7 Tagen (Tag 0–13, bis 5.1.2027). */
const START = "2026-12-23";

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

const item = (ingredientId: string, packs: number, packSize = 500, unit: ShoppingItem["unit"] = "g"): ShoppingItem => ({
  ingredientId,
  unit,
  needed: packs * packSize,
  fromPantry: 0,
  packs,
  packSize,
  price: packs,
  leftover: 0,
  durable: false,
});

/** Tag 2 (25.12.): Mittagessen Linsen-Dal, Abendessen Spinat-Nudeln. Tag 3: Frühstück entfernt, Mittag- und Abendessen geplant. */
function samplePlan(): MonthPlan {
  return {
    startDate: START,
    weeks: [
      week([
        meal({ recipeId: "porridge", day: 1, mealType: "breakfast", portions: 2 }),
        meal({ recipeId: "linsen", day: 2, mealType: "lunch", portions: 2 }),
        meal({ recipeId: "spinatNudeln", day: 2, mealType: "dinner", portions: 2 }),
        meal({ recipeId: "linsen", day: 3, mealType: "lunch", portions: 2 }),
        meal({ recipeId: "curry", day: 3, mealType: "dinner", portions: 2 }),
      ]),
      week([meal({ recipeId: "curry", day: 9, mealType: "dinner", portions: 2 })], { startDay: 7 }),
    ],
    skipped: ["3:breakfast"],
  };
}

describe("Einplanen: welche Tage", () => {
  it("nennt die Tage ab heute bis zum Planende, mit Datum und Abstand zu heute", () => {
    const days = planDays(samplePlan(), "2026-12-25");
    assert.equal(days.length, 12);
    assert.deepEqual(days[0], { day: 2, date: "2026-12-25", offset: 0 });
    assert.deepEqual(days[1], { day: 3, date: "2026-12-26", offset: 1 });
    // Über den Jahreswechsel und in die zweite Woche.
    assert.deepEqual(days[11], { day: 13, date: "2027-01-05", offset: 11 });
  });

  it("beginnt der Plan erst später, ab seinem ersten Tag", () => {
    const days = planDays(samplePlan(), "2026-12-21");
    assert.equal(days.length, 14);
    assert.deepEqual(days[0], { day: 0, date: "2026-12-23", offset: 2 });
  });

  it("am letzten Tag nur noch heute, danach keiner mehr", () => {
    assert.deepEqual(planDays(samplePlan(), "2027-01-05"), [{ day: 13, date: "2027-01-05", offset: 0 }]);
    assert.deepEqual(planDays(samplePlan(), "2027-01-06"), []);
  });
});

describe("Einplanen: welche Mahlzeit", () => {
  const ctx = { todayIndex: 2, eaten: [] as string[] };

  it("freie Mahlzeiten bekommen das Rezept dazu, geplante tauschen es aus, wo es schon steht, ändert sich nichts", () => {
    const slots = recipeSlots(samplePlan(), 2, "spinatNudeln", ctx);
    assert.deepEqual(
      slots.map((s) => [s.mealType, s.meal?.recipeId ?? null, s.skipped, s.action, s.blocked ?? null]),
      [
        ["breakfast", null, false, "add", null],
        ["lunch", "linsen", false, "replace", null],
        ["dinner", "spinatNudeln", false, null, "same"],
      ],
    );
  });

  it("eine entfernte Mahlzeit lässt sich wieder füllen, Gegessenes bleibt", () => {
    const slots = recipeSlots(samplePlan(), 3, "spinatNudeln", { todayIndex: 2, eaten: ["3:lunch"] });
    assert.deepEqual(
      slots.map((s) => [s.mealType, s.meal?.recipeId ?? null, s.skipped, s.action, s.blocked ?? null]),
      [
        ["breakfast", null, true, "add", null],
        ["lunch", "linsen", false, null, "eaten"],
        ["dinner", "curry", false, "replace", null],
      ],
    );
  });

  it("an einem vergangenen Tag geht nichts mehr – auch nicht an freien Plätzen", () => {
    const slots = recipeSlots(samplePlan(), 1, "spinatNudeln", ctx);
    assert.deepEqual(
      slots.map((s) => [s.mealType, s.action, s.blocked ?? null]),
      [
        ["breakfast", null, "past"],
        ["lunch", null, "past"],
        ["dinner", null, "past"],
      ],
    );
  });

  it("außerhalb des Plans gibt es keine Plätze", () => {
    assert.deepEqual(recipeSlots(samplePlan(), 14, "spinatNudeln", ctx), []);
  });

  it("aus dem gewählten Platz wird die Änderung für den Tagesdialog: Hinzufügen bzw. Ersetzen", () => {
    const r = recipe({ id: "spinatNudeln", ingredients: [] });
    const [breakfast, lunch, dinner] = recipeSlots(samplePlan(), 2, "spinatNudeln", ctx);
    assert.deepEqual(recipeSlotEdit(2, breakfast!, r), { kind: "add", slot: { day: 2, mealType: "breakfast" }, recipe: r });
    assert.deepEqual(recipeSlotEdit(2, lunch!, r), { kind: "replace", slot: { day: 2, mealType: "lunch" }, recipe: r });
    assert.equal(recipeSlotEdit(2, dinner!, r), null);
  });

  it("die Änderung setzt das Rezept an den Platz, die übrigen Gerichte bleiben", () => {
    const ingredients = new Map([ingredient({ id: "nudeln", packSize: 500 }), ingredient({ id: "linsen", packSize: 500 })].map((i) => [i.id, i]));
    const recipes = new Map(
      [
        recipe({ id: "spinatNudeln", ingredients: [{ ingredientId: "nudeln", amount: 120 }] }),
        recipe({ id: "linsen", ingredients: [{ ingredientId: "linsen", amount: 80 }] }),
        recipe({ id: "porridge", ingredients: [] }),
        recipe({ id: "curry", ingredients: [] }),
      ].map((r) => [r.id, r]),
    );
    const dayCtx: DayEditContext = { todayIndex: 2, eaten: [], people: 2, ingredients, recipe: (id) => recipes.get(id) };
    const plan = samplePlan();
    // Das Linsen-Dal hat so viele kcal je Portion wie eine Portion Nudeln (120 g zu 100 kcal je 100 g): Das neue Gericht
    // bekommt deshalb dieselben zwei Portionen.
    plan.weeks[0]!.meals[1]!.nutrientsPerPortion = { kcal: 120, protein: 0, carbs: 0, fat: 0 };
    const lunch = recipeSlots(plan, 2, "spinatNudeln", ctx)[1]!;
    const result = applyDayEdit(plan, recipeSlotEdit(2, lunch, recipes.get("spinatNudeln")!)!, dayCtx);
    if ("refused" in result) assert.fail(`abgelehnt: ${result.refused}`);
    const meals = result.plan.weeks.flatMap((w) => w.meals).map((m) => `${m.day}:${m.mealType}:${m.recipeId}`);
    assert.deepEqual(meals, ["1:breakfast:porridge", "2:lunch:spinatNudeln", "2:dinner:spinatNudeln", "3:lunch:linsen", "3:dinner:curry", "9:dinner:curry"]);
    // Die Einkaufsliste rechnet nach: Nudeln für Mittag- und Abendessen (je 2 × 120 g), Linsen nur noch am 26.12.
    const shopping = new Map(result.plan.weeks[0]!.shoppingList.map((i) => [i.ingredientId, i.needed]));
    assert.equal(shopping.get("nudeln"), 480);
    assert.equal(shopping.get("linsen"), 160);
  });
});

describe("Einplanen: was sich auf der Einkaufsliste ändert", () => {
  const withLists = (lists: ShoppingItem[][]): MonthPlan => ({
    startDate: START,
    weeks: lists.map((shoppingList, w) => week([], { shoppingList, startDay: w * 7 })),
  });

  it("nichts, wenn alle Packungen gleich bleiben", () => {
    const before = withLists([[item("nudeln", 1), item("salz", 0)], [item("reis", 2)]]);
    // Andere Mengen ohne andere Packungen (z. B. mehr aus dem Vorrat) zählen nicht.
    const after = withLists([[{ ...item("nudeln", 1), needed: 380 }, item("salz", 0)], [item("reis", 2)]]);
    assert.deepEqual(shoppingChanges(before, after), []);
  });

  it("je Woche, was dazukommt und was nicht mehr nötig ist – in ganzen Packungen", () => {
    const before = withLists([[item("nudeln", 1), item("spinat", 1, 250)], [item("reis", 2, 1000), item("tofu", 1, 200)]]);
    const after = withLists([[item("feta", 1, 200), item("nudeln", 1), item("spinat", 2, 250)], [item("reis", 1, 1000), item("tofu", 0, 200)]]);
    assert.deepEqual(shoppingChanges(before, after), [
      { week: 0, ingredientId: "feta", packs: 1, packSize: 200, unit: "g" },
      { week: 0, ingredientId: "spinat", packs: 1, packSize: 250, unit: "g" },
      { week: 1, ingredientId: "reis", packs: -1, packSize: 1000, unit: "g" },
      { week: 1, ingredientId: "tofu", packs: -1, packSize: 200, unit: "g" },
    ]);
  });

  it("eine Zeile, die ganz wegfällt, zählt mit ihren Packungen", () => {
    const before = withLists([[item("eier", 1, 10, "stk"), item("nudeln", 1)]]);
    const after = withLists([[item("nudeln", 1)]]);
    assert.deepEqual(shoppingChanges(before, after), [{ week: 0, ingredientId: "eier", packs: -1, packSize: 10, unit: "stk" }]);
  });
});

describe("Einplanen: was bis zum gewählten Tag abläuft", () => {
  const soon = [
    { ingredientId: "tomate", daysLeft: -1 },
    { ingredientId: "feta", daysLeft: 0 },
    { ingredientId: "spinat", daysLeft: 1 },
    { ingredientId: "joghurt", daysLeft: 2 },
  ];

  it("heute hält alles, was nicht schon überfällig ist – Überfälliges zeigt die Liste ohnehin", () => {
    assert.deepEqual(spoilsBefore(soon, 0), []);
  });

  it("morgen ist, was heute verbraucht werden muss, nicht mehr gut, übermorgen auch, was noch einen Tag hält", () => {
    assert.deepEqual(spoilsBefore(soon, 1), [{ ingredientId: "feta", daysLeft: 0 }]);
    assert.deepEqual(spoilsBefore(soon, 2), [
      { ingredientId: "feta", daysLeft: 0 },
      { ingredientId: "spinat", daysLeft: 1 },
    ]);
    assert.equal(spoilsBefore(soon, 7).length, 3);
  });
});

describe("Einplanen: „Im Plan ansehen“", () => {
  it("öffnet den Plan mit dem Kalendertag – „Neu planen“ kann den Planbeginn verschieben", () => {
    const params = planDayParams(samplePlan(), 4, "1735100000000");
    assert.deepEqual(params, { date: "2026-12-27", open: "1735100000000" });
    // Beginnt der Plan nach „Neu planen“ zwei Tage später, ist es dort Tag 2 – derselbe Kalendertag.
    assert.equal(parseDayParam(params.date, { ...samplePlan(), startDate: "2026-12-25" }), 2);
  });

  it("liest den Kalendertag als Tag ab Planbeginn", () => {
    const plan = samplePlan();
    assert.equal(parseDayParam("2026-12-27", plan), 4);
    assert.equal(parseDayParam(["2027-01-05", "2026-12-23"], plan), 13);
    assert.equal(parseDayParam("2026-12-23", { ...plan, startDate: "2026-12-20" }), 3);
  });

  it("nimmt nur gültige Tage innerhalb des Plans", () => {
    const plan = samplePlan();
    for (const bad of [undefined, "", "4", "2026-12-22", "2027-01-06", "2026-02-30", "27.12.2026", "2026-12-27:dinner", []]) {
      assert.equal(parseDayParam(bad, plan), null, JSON.stringify(bad));
    }
    assert.equal(parseDayParam("2026-12-27", null), null);
  });
});

describe("Einplanen: Vorrat, den der Plan nicht kennt (V5.2 Teil 3b)", () => {
  // Woche 1 (23.–29.12.): am 26.12. eine Reispfanne für zwei (200 g Reis, 100 g Spinat), eingekauft je eine Packung; ein
  // halbes Dutzend Eier lag beim Planen schon da und bleibt ungenutzt – auch in Woche 2, mit dem Rest des Reises. Woche 2
  // (30.12.–5.1.): am 1.1. ein Salat für zwei (150 g Feta), eingekauft eine Packung zu 200 g – 50 g bleiben übrig.
  const ingredients = new Map(
    [
      ingredient({ id: "feta", packSize: 200, shelfLifeDays: 7 }),
      ingredient({ id: "reis", packSize: 1000, shelfLifeDays: 365 }),
      ingredient({ id: "spinat", packSize: 250, shelfLifeDays: 3 }),
      ingredient({ id: "eier", unit: "stk", packSize: 10, shelfLifeDays: 28 }),
    ].map((i) => [i.id, i]),
  );
  const recipes = new Map(
    [
      recipe({ id: "omelett", ingredients: [{ ingredientId: "eier", amount: 3 }, { ingredientId: "feta", amount: 30 }, { ingredientId: "spinat", amount: 40 }] }),
      recipe({ id: "reispfanne", ingredients: [{ ingredientId: "reis", amount: 100 }, { ingredientId: "spinat", amount: 50 }] }),
      recipe({ id: "salat", ingredients: [{ ingredientId: "feta", amount: 75 }] }),
    ].map((r) => [r.id, r]),
  );
  const omelett = recipes.get("omelett")!;
  const plan: MonthPlan = {
    startDate: START,
    weeks: [
      week([meal({ recipeId: "reispfanne", day: 3, mealType: "lunch", portions: 2 })], {
        shoppingList: [
          { ...item("reis", 1, 1000), needed: 200, leftover: 800, durable: true },
          { ...item("spinat", 1, 250), needed: 100, leftover: 150 },
        ],
        unusedPantry: [{ ingredientId: "eier", amount: 6 }],
        endPantry: [
          { ingredientId: "eier", amount: 6 },
          { ingredientId: "reis", amount: 800 },
        ],
      }),
      week([meal({ recipeId: "salat", day: 9, mealType: "dinner", portions: 2 })], {
        startDay: 7,
        shoppingList: [{ ...item("feta", 1, 200), needed: 150, leftover: 50 }],
        unusedPantry: [
          { ingredientId: "eier", amount: 6 },
          { ingredientId: "reis", amount: 800 },
        ],
      }),
    ],
  };
  const ctx = (today: string) => ({ today, eaten: [] as string[], recipe: (id: string) => recipes.get(id), ingredients });
  const lot = (ingredientId: string, amount: number, addedAt: string) => ({ ingredientId, amount, addedAt });

  it("was nach dem Planen dazukam und bis zu dem Tag hält, ist ganz da", () => {
    // Der Feta von gestern wird für den Salat am 1.1. nicht mehr gut – er gehört ihm nicht.
    const stock = [lot("feta", 200, "2026-12-24")];
    assert.deepEqual(unknownStock(plan, 3, omelett, stock, ctx("2026-12-25")), [{ ingredientId: "feta", amount: 200 }]);
  });

  it("was der Plan in der Woche ohnehin übrig hat, zählt nicht: ungenutzter Vorrat und der Rest der Packungen", () => {
    // Eier: 6 kannte der Plan (ungenutzt), 10 kamen dazu. Feta in Woche 2: die Packung für den Salat ist gekauft (50 g
    // bleiben übrig), 100 g kamen dazu – frei sind 150 g, davon kennt der Plan 50 g.
    const stock = [lot("eier", 6, "2026-12-20"), lot("eier", 10, "2026-12-30"), lot("feta", 200, "2026-12-30"), lot("feta", 100, "2026-12-31")];
    assert.deepEqual(unknownStock(plan, 10, omelett, stock, ctx("2026-12-31")), [
      { ingredientId: "eier", amount: 10 },
      { ingredientId: "feta", amount: 100 },
    ]);
  });

  it("nur, was bis zu dem Tag hält – für heute zählt alles, auch Überfälliges", () => {
    const stock = [lot("feta", 100, "2026-12-19"), lot("feta", 50, "2026-12-15")];
    // Heute (25.12.): beide; übermorgen der vom 19.12. noch (7 Tage), am Tag danach keiner mehr.
    assert.deepEqual(unknownStock(plan, 2, omelett, stock, ctx("2026-12-25")), [{ ingredientId: "feta", amount: 150 }]);
    assert.deepEqual(unknownStock(plan, 3, omelett, stock, ctx("2026-12-25")), [{ ingredientId: "feta", amount: 100 }]);
    assert.deepEqual(unknownStock(plan, 4, omelett, stock, ctx("2026-12-25")), []);
  });

  it("was der Plan ab heute noch braucht, bleibt verplant", () => {
    // 130 g Spinat, die Reispfanne am 26.12. nimmt 100 g (das Älteste zuerst): Frei sind 30 g – weniger, als der Plan von
    // der Packung für die Reispfanne übrig hat (150 g). Dass die noch nicht gekauft ist, weiß die App nicht.
    const stock = [lot("spinat", 100, "2026-12-25"), lot("spinat", 30, "2026-12-24")];
    assert.deepEqual(unknownStock(plan, 2, omelett, stock, ctx("2026-12-25")), []);
    const more = [...stock, lot("spinat", 120, "2026-12-25")];
    assert.deepEqual(unknownStock(plan, 2, omelett, more, ctx("2026-12-25")), []);
    // Erst was über den Rest der Packung hinaus frei ist, kennt der Plan nicht.
    const plenty = [...more, lot("spinat", 70, "2026-12-25")];
    assert.deepEqual(unknownStock(plan, 2, omelett, plenty, ctx("2026-12-25")), [{ ingredientId: "spinat", amount: 70 }]);
  });

  it("nur Zutaten des Rezepts; außerhalb des Plans nichts", () => {
    const stock = [lot("reis", 500, "2026-12-24"), lot("feta", 200, "2026-12-24")];
    assert.deepEqual(unknownStock(plan, 3, omelett, stock, ctx("2026-12-25")), [{ ingredientId: "feta", amount: 200 }]);
    assert.deepEqual(unknownStock(plan, 14, omelett, stock, ctx("2026-12-25")), []);
  });

  it("geht mit der Änderung an den Tagesdialog (`fromStock`)", () => {
    const r = recipe({ id: "spinatNudeln", ingredients: [] });
    const [breakfast, lunch] = recipeSlots(samplePlan(), 2, "spinatNudeln", { todayIndex: 2, eaten: [] });
    const stock = [{ ingredientId: "feta", amount: 200 }];
    assert.deepEqual(recipeSlotEdit(2, breakfast!, r, stock), { kind: "add", slot: { day: 2, mealType: "breakfast" }, recipe: r, fromStock: stock });
    assert.deepEqual(recipeSlotEdit(2, lunch!, r, []), { kind: "replace", slot: { day: 2, mealType: "lunch" }, recipe: r });
  });

  it("„🍳 Doppelt kochen“ nach dem Einplanen (V5.3 Teil 3b): was danach noch frei ist, nimmt das Gericht für die Reste dazu", () => {
    // 300 g Feta von gestern: Das Omelett am 26.12. zum Frühstück nimmt, was es braucht; doppelt gekocht für das
    // Mittagessen am 27.12. nimmt es auch dafür – die Einkaufsliste kauft keinen Feta.
    const stock = [lot("feta", 300, "2026-12-24")];
    const today = ctx("2026-12-25");
    const dayCtx: DayEditContext = { todayIndex: 2, eaten: [], people: 2, ingredients, recipe: (id) => recipes.get(id) };
    const slot = { day: 3, mealType: "breakfast" as const };
    const apply = (p: MonthPlan, edit: DayEdit) => {
      const result = applyDayEdit(p, edit, dayCtx);
      if ("refused" in result) assert.fail(`abgelehnt: ${result.refused}`);
      return result.plan;
    };
    const fetaOf = (p: MonthPlan) => p.weeks[0]!.meals.find((m) => m.day === 3 && m.mealType === "breakfast")!.fromStock?.find((s) => s.ingredientId === "feta")?.amount;
    const added = apply(plan, { kind: "add", slot, recipe: omelett, fromStock: unknownStock(plan, 3, omelett, stock, today) });
    const own = added.weeks[0]!.meals.find((m) => m.day === 3 && m.mealType === "breakfast")!;
    assert.equal(fetaOf(added), 30 * own.portions);
    // Frei ist danach, was das Gericht nicht schon nimmt.
    const free = unknownStock(added, 3, omelett, stock, today);
    assert.deepEqual(free, [{ ingredientId: "feta", amount: 300 - 30 * own.portions }]);
    const doubled = apply(added, { kind: "leftovers", slot, target: { day: 4, mealType: "lunch" }, fromStock: free });
    const dish = doubled.weeks[0]!.meals.find((m) => m.day === 3 && m.mealType === "breakfast")!;
    assert.deepEqual(dish.leftovers, { day: 4, mealType: "lunch", portions: own.portions });
    assert.equal(fetaOf(doubled), 30 * (dish.portions + dish.leftovers!.portions));
    assert.equal(doubled.weeks[0]!.shoppingList.find((i) => i.ingredientId === "feta"), undefined);
    // Danach ist für ein weiteres Gericht nur noch der Rest frei.
    assert.deepEqual(unknownStock(doubled, 3, omelett, stock, today), [{ ingredientId: "feta", amount: 300 - fetaOf(doubled)! }]);
  });

  it("die Änderung für „🍳 Doppelt kochen“ bringt diesen Vorrat mit – im Tagesdialog wie nach dem Einplanen", () => {
    const stock = [lot("feta", 300, "2026-12-24")];
    const today = ctx("2026-12-25");
    const dayCtx: DayEditContext = { todayIndex: 2, eaten: [], people: 2, ingredients, recipe: (id) => recipes.get(id) };
    const slot = { day: 3, mealType: "breakfast" as const };
    const target = { day: 4, mealType: "lunch" as const };
    const added = applyDayEdit(plan, { kind: "add", slot, recipe: omelett }, dayCtx);
    if ("refused" in added) assert.fail(added.refused);
    assert.deepEqual(cookDoubleEdit(added.plan, slot, target, stock, today), {
      kind: "leftovers",
      slot,
      target,
      fromStock: unknownStock(added.plan, 3, omelett, stock, today),
    });
    // Ohne passenden Vorrat, an einem leeren Platz oder bei einem gelöschten Rezept ohne die Angabe.
    assert.deepEqual(cookDoubleEdit(added.plan, slot, target, [lot("reis", 500, "2026-12-24")], today), { kind: "leftovers", slot, target });
    assert.deepEqual(cookDoubleEdit(plan, slot, target, stock, today), { kind: "leftovers", slot, target });
    assert.deepEqual(cookDoubleEdit(added.plan, slot, target, stock, { ...today, recipe: () => undefined }), { kind: "leftovers", slot, target });
  });
});

describe("Einplanen: die Bestätigung mit „🍳 Doppelt kochen“ (V5.3 Teil 3b)", () => {
  // Heute ist der 25.12. (Tag 2). Rezepte wie im Test „die Änderung setzt das Rezept an den Platz“.
  const ingredients = new Map([ingredient({ id: "nudeln", packSize: 500 }), ingredient({ id: "linsen", packSize: 500 })].map((i) => [i.id, i]));
  const recipes = new Map(
    [
      recipe({ id: "spinatNudeln", ingredients: [{ ingredientId: "nudeln", amount: 120 }] }),
      recipe({ id: "linsen", ingredients: [{ ingredientId: "linsen", amount: 80 }] }),
      recipe({ id: "porridge", ingredients: [] }),
      recipe({ id: "curry", ingredients: [] }),
    ].map((r) => [r.id, r]),
  );
  const dayCtx: DayEditContext = { todayIndex: 2, eaten: [], people: 2, ingredients, recipe: (id) => recipes.get(id) };
  const ctx = { todayIndex: 2, eaten: [] as string[] };
  const apply = (p: MonthPlan, edit: DayEdit, c: DayEditContext = dayCtx) => {
    const result = applyDayEdit(p, edit, c);
    if ("refused" in result) assert.fail(`abgelehnt: ${result.refused}`);
    return result.plan;
  };
  const nudeln = recipes.get("spinatNudeln")!;
  const breakfast = { day: 2, mealType: "breakfast" as const };
  /** Spinat-Nudeln heute zum Frühstück eingeplant (Hinzufügen). */
  const planned = () => apply(samplePlan(), { kind: "add", slot: breakfast, recipe: nudeln });
  const slots = (meals: { day: number; mealType: string; recipeId: string }[]) => meals.map((m) => `${m.day}:${m.mealType}:${m.recipeId}`);

  it("nach dem Einplanen lässt sich das Gericht doppelt kochen; Reste hat es noch keine", () => {
    assert.deepEqual(plannedDish(planned(), breakfast, "spinatNudeln", ctx), { cookDouble: true });
  });

  it("doppelt gekocht nennt es, wo die Reste stehen – „🍳 Doppelt kochen“ bleibt, um sie umziehen zu lassen", () => {
    const doubled = apply(planned(), { kind: "leftovers", slot: breakfast, target: { day: 3, mealType: "lunch" } });
    const dish = plannedDish(doubled, breakfast, "spinatNudeln", ctx);
    assert.deepEqual(dish, { cookDouble: true, link: { kind: "leftovers", day: 3, mealType: "lunch", portions: dish!.link!.portions } });
    assert.ok(dish!.link!.portions > 0);
  });

  it("sind die Reste schon gegessen, nennt es sie, doppelt kochen geht nicht mehr", () => {
    const doubled = apply(planned(), { kind: "leftovers", slot: breakfast, target: { day: 2, mealType: "lunch" } });
    const dish = plannedDish(doubled, breakfast, "spinatNudeln", { todayIndex: 2, eaten: ["2:lunch"] });
    assert.equal(dish?.cookDouble, false);
    assert.equal(dish?.link?.day, 2);
  });

  it("am letzten Abend des Plans gibt es keinen späteren Platz für Reste", () => {
    const last = { day: 13, mealType: "dinner" as const };
    const atEnd = apply(samplePlan(), { kind: "add", slot: last, recipe: nudeln });
    assert.deepEqual(plannedDish(atEnd, last, "spinatNudeln", ctx), { cookDouble: false });
  });

  it("steht dort inzwischen ein anderes Rezept, gibt es nichts mehr dazu zu sagen", () => {
    assert.equal(plannedDish(planned(), breakfast, "linsen", ctx), null);
    assert.equal(plannedDish(samplePlan(), breakfast, "spinatNudeln", ctx), null);
  });

  it("was wegfällt: nur Einplanen – nichts außer dem Platz selbst (dort steht „Statt …“)", () => {
    const before = samplePlan();
    const replaced = apply(before, { kind: "replace", slot: { day: 2, mealType: "lunch" }, recipe: nudeln });
    assert.deepEqual(droppedMeals(before, replaced, { day: 2, mealType: "lunch" }), []);
    assert.deepEqual(droppedMeals(before, planned(), breakfast), []);
  });

  it("was wegfällt: das Gericht am Platz der Reste, ziehen sie um, auch das an ihrem ersten Platz", () => {
    const before = samplePlan();
    const doubled = apply(planned(), { kind: "leftovers", slot: breakfast, target: { day: 3, mealType: "lunch" } });
    assert.deepEqual(slots(droppedMeals(before, doubled, breakfast)), ["3:lunch:linsen"]);
    const moved = apply(doubled, { kind: "leftovers", slot: breakfast, target: { day: 3, mealType: "dinner" } });
    assert.deepEqual(slots(droppedMeals(before, moved, breakfast)), ["3:lunch:linsen", "3:dinner:curry"]);
    // An einem freien Platz fällt nichts weg (Frühstück am 26.12. war entfernt).
    const free = apply(planned(), { kind: "leftovers", slot: breakfast, target: { day: 3, mealType: "breakfast" } });
    assert.deepEqual(droppedMeals(before, free, breakfast), []);
  });

  it("was wegfällt: ersetzt das Rezept ein doppelt gekochtes Gericht, gehören dessen Reste jetzt zum neuen – sie zählen nicht", () => {
    const before = apply(samplePlan(), { kind: "leftovers", slot: { day: 2, mealType: "lunch" }, target: { day: 3, mealType: "dinner" } });
    const replaced = apply(before, { kind: "replace", slot: { day: 2, mealType: "lunch" }, recipe: nudeln });
    assert.equal(plannedDish(replaced, { day: 2, mealType: "lunch" }, "spinatNudeln", ctx)?.link?.day, 3);
    assert.deepEqual(droppedMeals(before, replaced, { day: 2, mealType: "lunch" }), []);
  });
});
