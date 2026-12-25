import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StockItem } from "../src/lib/pantry";
import {
  ENOUGH_SHARE,
  MOST_SHARE,
  SOON_DAYS,
  pantryRecipes,
  pantrySections,
  reservedMissing,
  splitStock,
  type PantryRecipesInput,
} from "../src/lib/pantryRecipes";
import type { Ingredient, MonthPlan, PlannedMeal, Recipe, WeekPlan } from "../src/lib/types";
import { ingredient, meal, recipe } from "./fixtures";

// V5.2 „Reste verwerten“, Teil 1: Was kann ich mit dem Vorrat kochen? Rezepte nach dem Anteil ihrer Zutaten im Vorrat,
// bald Ablaufendes zuerst; Ernährungsweise, Allergien und die übrigen Essgewohnheiten gelten weiter. Was der Plan an
// den kommenden Tagen noch braucht, ist verplant und zählt nicht – Reste sind, was übrig bleibt.

const TODAY = "2026-12-25";
/** Mittag, damit die Tage in jeder Zeitzone stimmen. */
const NOW = new Date(2026, 11, 25, 12);
/** Der Plan beginnt am 23.12. – heute ist Tag 2. */
const START = "2026-12-23";

const INGREDIENTS: Ingredient[] = [
  ingredient({ id: "spinat", shelfLifeDays: 4, packSize: 250, packPrice: 1.49 }),
  ingredient({ id: "nudeln", category: "getreide", shelfLifeDays: 365, packSize: 500, packPrice: 1.19, allergens: ["gluten"] }),
  ingredient({ id: "feta", category: "milch_ei", shelfLifeDays: 14, packSize: 200, packPrice: 1.99, diet: "vegetarisch", allergens: ["laktose"] }),
  ingredient({ id: "eier", category: "milch_ei", unit: "stk", shelfLifeDays: 28, packSize: 10, packPrice: 2.99, diet: "vegetarisch", allergens: ["ei"] }),
  ingredient({ id: "lachs", category: "fisch", shelfLifeDays: 3, packSize: 250, packPrice: 5.99, diet: "fisch", allergens: ["fisch"] }),
  ingredient({ id: "speck", category: "fleisch", shelfLifeDays: 21, packSize: 100, packPrice: 1.79, diet: "fleisch", pork: true }),
  ingredient({ id: "zwiebel", unit: "stk", shelfLifeDays: 30, packSize: 3, packPrice: 0.99 }),
];
const ingredients = new Map(INGREDIENTS.map((i) => [i.id, i]));

const spinatNudeln = recipe({
  id: "spinatNudeln",
  ingredients: [
    { ingredientId: "spinat", amount: 100 },
    { ingredientId: "nudeln", amount: 120 },
    { ingredientId: "feta", amount: 50 },
  ],
});
const omelett = recipe({
  id: "omelett",
  mealTypes: ["breakfast"],
  cookMinutes: 10,
  ingredients: [
    { ingredientId: "eier", amount: 2 },
    { ingredientId: "spinat", amount: 50 },
  ],
});
const lachsNudeln = recipe({
  id: "lachsNudeln",
  ingredients: [
    { ingredientId: "lachs", amount: 125 },
    { ingredientId: "nudeln", amount: 120 },
  ],
});
const speckNudeln = recipe({
  id: "speckNudeln",
  ingredients: [
    { ingredientId: "speck", amount: 40 },
    { ingredientId: "nudeln", amount: 120 },
  ],
});
const veganNudeln = recipe({
  id: "veganNudeln",
  ingredients: [
    { ingredientId: "nudeln", amount: 120 },
    { ingredientId: "spinat", amount: 100 },
  ],
});
const RECIPES = [spinatNudeln, omelett, lachsNudeln, speckNudeln];
const lookup = (id: string) => RECIPES.find((r) => r.id === id);

/** Vorrat in Kurzform: [Zutat, Menge, Einkaufstag]. */
const stock = (...items: [string, number, string][]): StockItem[] =>
  items.map(([ingredientId, amount, addedAt]) => ({ ingredientId, amount, addedAt }));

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

const plan = (...weeks: WeekPlan[]): MonthPlan => ({ startDate: START, weeks });

const split = (s: StockItem[], p: MonthPlan | null, eaten: string[] = []) =>
  splitStock(s, p, { today: TODAY, eaten, recipe: lookup, ingredients });

const ALLES: PantryRecipesInput["preferences"] = { diet: "alles", allergens: [], excludeIngredients: [], maxCookMinutes: 0, rules: [] };

const suggest = (free: StockItem[], patch: Partial<PantryRecipesInput> = {}) =>
  pantryRecipes({ free, recipes: RECIPES, ingredients, preferences: ALLES, portions: 1, now: NOW, ...patch });

const ids = (list: { recipe: Recipe }[]) => list.map((s) => s.recipe.id);

describe("Reste verwerten: was der Plan noch braucht", () => {
  it("ohne Plan ist der ganze Vorrat frei – leere Posten zählen nicht", () => {
    const s = stock(["spinat", 150, "2026-12-24"], ["nudeln", 0, "2026-12-01"], ["nudeln", 600, "2026-12-01"]);
    assert.deepEqual(split(s, null), { free: stock(["spinat", 150, "2026-12-24"], ["nudeln", 600, "2026-12-01"]), reserved: [] });
  });

  it("verplant, was die kommenden Gerichte brauchen – Portionen und Resteverwertung –, der Rest ist frei", () => {
    const s = stock(["spinat", 400, "2026-12-24"], ["nudeln", 1000, "2026-12-01"]);
    const p = plan(
      week([
        meal({ recipeId: "spinatNudeln", day: 2, mealType: "dinner", portions: 2, extras: [{ ingredientId: "spinat", unit: "g", amount: 20 }] }),
        meal({ recipeId: "omelett", day: 3, mealType: "breakfast", portions: 2 }),
      ]),
    );
    // Spinat: 2 × 100 g + 20 g Reste + 2 × 50 g; Nudeln: 2 × 120 g. Feta und Eier sind nicht im Vorrat.
    assert.deepEqual(split(s, p), {
      free: stock(["spinat", 80, "2026-12-24"], ["nudeln", 760, "2026-12-01"]),
      reserved: [
        { ingredientId: "nudeln", amount: 240 },
        { ingredientId: "spinat", amount: 320 },
      ],
    });
  });

  it("rechnet mit allen Wochen des Plans", () => {
    const s = stock(["nudeln", 1000, "2026-12-01"]);
    const p = plan(
      week([meal({ recipeId: "lachsNudeln", day: 4, mealType: "dinner", portions: 2 })]),
      week([meal({ recipeId: "speckNudeln", day: 9, mealType: "lunch", portions: 3 })], { startDay: 7 }),
    );
    assert.deepEqual(split(s, p).reserved, [{ ingredientId: "nudeln", amount: 600 }]);
  });

  it("Gegessenes und vergangene Tage verplanen nichts", () => {
    const s = stock(["nudeln", 1000, "2026-12-01"]);
    const p = plan(
      week([
        meal({ recipeId: "spinatNudeln", day: 1, mealType: "dinner", portions: 1 }),
        meal({ recipeId: "lachsNudeln", day: 2, mealType: "lunch", portions: 1 }),
        meal({ recipeId: "speckNudeln", day: 2, mealType: "dinner", portions: 1 }),
      ]),
    );
    assert.deepEqual(split(s, p, ["2:lunch"]).reserved, [{ ingredientId: "nudeln", amount: 120 }]);
  });

  it("verplant die ältesten Posten zuerst, wie beim Kochen – frei bleibt das Frischeste", () => {
    const s = stock(["spinat", 250, "2026-12-25"], ["spinat", 100, "2026-12-22"]);
    const p = plan(week([meal({ recipeId: "omelett", day: 2, mealType: "dinner", portions: 4 })]));
    assert.deepEqual(split(s, p).free, stock(["spinat", 150, "2026-12-25"]));
  });

  it("verplant nichts, was bis zum Tag des Gerichts verdirbt – heute kocht man mit dem, was da ist", () => {
    // Der Posten vom 20.12. hält 4 Tage, ist also seit gestern drüber; der vom 23.12. hält bis 27.12.
    const s = stock(["spinat", 150, "2026-12-20"], ["spinat", 300, "2026-12-23"]);
    const p = plan(
      week([
        meal({ recipeId: "omelett", day: 2, mealType: "lunch", portions: 1 }), // heute: 50 g, auch vom überfälligen Posten
        meal({ recipeId: "spinatNudeln", day: 4, mealType: "dinner", portions: 1 }), // 27.12.: 100 g vom frischeren
        meal({ recipeId: "spinatNudeln", day: 6, mealType: "dinner", portions: 1 }), // 29.12.: hält keiner, der Plan kauft neu
      ]),
    );
    assert.deepEqual(split(s, p), {
      free: stock(["spinat", 100, "2026-12-20"], ["spinat", 200, "2026-12-23"]),
      reserved: [{ ingredientId: "spinat", amount: 150 }],
    });
  });

  it("ein gelöschtes Rezept verplant nur seine Resteverwertung", () => {
    const s = stock(["spinat", 100, "2026-12-24"], ["nudeln", 500, "2026-12-01"]);
    const p = plan(week([meal({ recipeId: "weg", day: 3, mealType: "lunch", portions: 2, extras: [{ ingredientId: "spinat", unit: "g", amount: 30 }] })]));
    assert.deepEqual(split(s, p).reserved, [{ ingredientId: "spinat", amount: 30 }]);
  });

  it("ändert den Vorrat nicht", () => {
    const s = stock(["spinat", 400, "2026-12-24"], ["nudeln", 1000, "2026-12-01"]);
    const copy = structuredClone(s);
    split(s, plan(week([meal({ recipeId: "spinatNudeln", day: 2, mealType: "dinner", portions: 2 })])));
    assert.deepEqual(s, copy);
  });
});

describe("Reste verwerten: Was kann ich damit kochen?", () => {
  it("schlägt Rezepte vor, für die etwas im freien Vorrat ist – mit den Mengen für alle Portionen", () => {
    const list = suggest(stock(["spinat", 150, "2026-12-24"], ["nudeln", 600, "2026-12-01"]), { portions: 2 });
    // Spinat-Nudeln: Spinat 150 von 200 g, Nudeln ganz, Feta fehlt → 7/12; die übrigen haben je eine von zwei Zutaten.
    assert.deepEqual(ids(list), ["spinatNudeln", "omelett", "lachsNudeln", "speckNudeln"]);
    const [first] = list;
    assert.deepEqual(first!.lines, [
      { ingredientId: "spinat", needed: 200, inStock: 150, planned: 0, daysLeft: 3 },
      { ingredientId: "nudeln", needed: 240, inStock: 240, planned: 0, daysLeft: 341 },
      { ingredientId: "feta", needed: 100, inStock: 0, planned: 0, daysLeft: null },
    ]);
    assert.equal(first!.have, 1);
    assert.equal(first!.total, 3);
    assert.ok(Math.abs(first!.coverage - 7 / 12) < 1e-9, `Anteil ${first!.coverage}`);
    assert.deepEqual(first!.soon, []);
  });

  it("ohne etwas im freien Vorrat kein Vorschlag", () => {
    assert.deepEqual(suggest([]), []);
    assert.deepEqual(ids(suggest(stock(["feta", 200, "2026-12-20"]))), ["spinatNudeln"]);
  });

  it("zählt eine Zutat als da, wenn mindestens 90 % der Menge im Vorrat sind – Mengen im Rezept sind Richtwerte", () => {
    assert.equal(ENOUGH_SHARE, 0.9);
    const [near] = suggest(stock(["nudeln", 110, "2026-12-01"]), { recipes: [lachsNudeln] }); // 110 von 120 g
    assert.equal(near!.have, 1);
    assert.equal(near!.coverage, 0.5);
    assert.deepEqual(
      near!.missing.map((m) => m.ingredientId),
      ["lachs"],
    );
    const [short] = suggest(stock(["nudeln", 100, "2026-12-01"]), { recipes: [lachsNudeln] }); // 100 von 120 g
    assert.equal(short!.have, 0);
    assert.ok(Math.abs(short!.coverage - 100 / 120 / 2) < 1e-9, `Anteil ${short!.coverage}`);
    assert.deepEqual(short!.missing[1], { ingredientId: "nudeln", amount: 20, packs: 1, packSize: 500, price: 1.19 });
  });

  it("nennt, was fehlt – mit ganzen Packungen und Richtpreis", () => {
    const [two] = suggest(stock(["spinat", 150, "2026-12-24"]), { recipes: [spinatNudeln], portions: 2 });
    assert.deepEqual(two!.missing, [
      { ingredientId: "spinat", amount: 50, packs: 1, packSize: 250, price: 1.49 },
      { ingredientId: "nudeln", amount: 240, packs: 1, packSize: 500, price: 1.19 },
      { ingredientId: "feta", amount: 100, packs: 1, packSize: 200, price: 1.99 },
    ]);
    const [six] = suggest(stock(["spinat", 150, "2026-12-24"]), { recipes: [spinatNudeln], portions: 6 });
    assert.deepEqual(six!.missing, [
      { ingredientId: "spinat", amount: 450, packs: 2, packSize: 250, price: 2.98 },
      { ingredientId: "nudeln", amount: 720, packs: 2, packSize: 500, price: 2.38 },
      { ingredientId: "feta", amount: 300, packs: 2, packSize: 200, price: 3.98 },
    ]);
  });

  describe("Essgewohnheiten gelten weiter", () => {
    const free = stock(["nudeln", 1000, "2026-12-01"], ["spinat", 500, "2026-12-24"], ["eier", 10, "2026-12-20"]);
    const recipes = [spinatNudeln, omelett, lachsNudeln, speckNudeln, veganNudeln];
    const only = (patch: Partial<PantryRecipesInput["preferences"]>) =>
      ids(suggest(free, { recipes, preferences: { ...ALLES, ...patch } })).sort();

    it("Ernährungsweise, Allergien und Abneigungen", () => {
      assert.deepEqual(only({}), ["lachsNudeln", "omelett", "speckNudeln", "spinatNudeln", "veganNudeln"]);
      assert.deepEqual(only({ diet: "vegan" }), ["veganNudeln"]);
      assert.deepEqual(only({ diet: "vegetarisch" }), ["omelett", "spinatNudeln", "veganNudeln"]);
      assert.deepEqual(only({ diet: "pescetarisch" }), ["lachsNudeln", "omelett", "spinatNudeln", "veganNudeln"]);
      assert.deepEqual(only({ allergens: ["ei", "laktose"] }), ["lachsNudeln", "speckNudeln", "veganNudeln"]);
      assert.deepEqual(only({ excludeIngredients: ["spinat"] }), ["lachsNudeln", "speckNudeln"]);
    });

    it("Speiseregeln und Kochzeit", () => {
      assert.deepEqual(only({ rules: ["halal"] }), ["lachsNudeln", "omelett", "spinatNudeln", "veganNudeln"]);
      assert.deepEqual(only({ maxCookMinutes: 15 }), ["omelett"]);
    });
  });

  it("stellt Rezepte mit bald Ablaufendem nach vorn – darin nach Anteil, dann wie viel davon sie verbrauchen", () => {
    assert.equal(SOON_DAYS, 2);
    const nudelnFeta = recipe({ id: "nudelnFeta", ingredients: [{ ingredientId: "nudeln", amount: 120 }, { ingredientId: "feta", amount: 50 }] });
    const spinatSuppe = recipe({ id: "spinatSuppe", ingredients: [{ ingredientId: "spinat", amount: 100 }, { ingredientId: "zwiebel", amount: 1 }] });
    const lachsSpinat = recipe({ id: "lachsSpinat", ingredients: [{ ingredientId: "lachs", amount: 125 }, { ingredientId: "spinat", amount: 100 }] });
    const free = stock(
      ["spinat", 100, "2026-12-23"], // hält noch 2 Tage
      ["lachs", 250, "2026-12-24"], // hält noch 2 Tage
      ["nudeln", 1000, "2026-12-01"],
      ["feta", 200, "2026-12-20"], // hält noch 9 Tage
    );
    const list = suggest(free, { recipes: [nudelnFeta, spinatSuppe, lachsNudeln, lachsSpinat] });
    assert.deepEqual(ids(list), ["lachsSpinat", "lachsNudeln", "spinatSuppe", "nudelnFeta"]);
    assert.deepEqual(list[0]!.soon, [
      { ingredientId: "lachs", daysLeft: 2 },
      { ingredientId: "spinat", daysLeft: 2 },
    ]);
    assert.deepEqual(list[3]!.soon, []);
  });

  it("Überfälliges zählt als bald – bei Gleichstand zuerst das Dringendste", () => {
    const free = stock(["spinat", 100, "2026-12-20"], ["lachs", 250, "2026-12-24"], ["nudeln", 1000, "2026-12-01"]);
    const list = suggest(free, { recipes: [lachsNudeln, veganNudeln] });
    assert.deepEqual(ids(list), ["veganNudeln", "lachsNudeln"]);
    assert.deepEqual(list[0]!.soon, [{ ingredientId: "spinat", daysLeft: -1 }]);
  });

  it("zeigt Verplantes, zählt es aber nicht", () => {
    const reserved = [
      { ingredientId: "nudeln", amount: 500 },
      { ingredientId: "spinat", amount: 300 },
    ];
    const list = suggest(stock(["spinat", 50, "2026-12-24"]), { recipes: [omelett, lachsNudeln], reserved, portions: 2 });
    // Für die Lachs-Nudeln gäbe es nur verplante Nudeln: kein Vorschlag.
    assert.deepEqual(ids(list), ["omelett"]);
    assert.deepEqual(list[0]!.lines[1], { ingredientId: "spinat", needed: 100, inStock: 50, planned: 300, daysLeft: 3 });
    assert.equal(list[0]!.coverage, 0.25);
  });

  it("fasst doppelte Zutaten eines Rezepts zusammen und übergeht Rezepte ohne Zutaten", () => {
    const doppelt = recipe({
      id: "doppelt",
      ingredients: [
        { ingredientId: "spinat", amount: 50 },
        { ingredientId: "nudeln", amount: 100 },
        { ingredientId: "spinat", amount: 50 },
      ],
    });
    const leer = recipe({ id: "leer", ingredients: [] });
    const list = suggest(stock(["spinat", 100, "2026-12-24"]), { recipes: [doppelt, leer] });
    assert.deepEqual(ids(list), ["doppelt"]);
    assert.deepEqual(
      list[0]!.lines.map((l) => [l.ingredientId, l.needed]),
      [
        ["spinat", 100],
        ["nudeln", 100],
      ],
    );
    assert.equal(list[0]!.total, 2);
  });

  it("nach dem Einkauf für den Plan bleiben die Reste der Packungen – nicht die geplanten Gerichte", () => {
    // Eingekauft und gebucht: je eine Packung; heute Abend gibt es Spinat-Nudeln für zwei.
    const s = stock(["spinat", 250, "2026-12-25"], ["nudeln", 500, "2026-12-25"], ["feta", 200, "2026-12-25"]);
    const p = plan(week([meal({ recipeId: "spinatNudeln", day: 2, mealType: "dinner", portions: 2 })]));
    const withoutPlan = suggest(split(s, null).free, { portions: 2 });
    assert.equal(withoutPlan[0]!.recipe.id, "spinatNudeln");
    assert.equal(withoutPlan[0]!.coverage, 1);
    const { free, reserved } = split(s, p);
    assert.deepEqual(free, stock(["spinat", 50, "2026-12-25"], ["nudeln", 260, "2026-12-25"], ["feta", 100, "2026-12-25"]));
    const withPlan = suggest(free, { reserved, portions: 2 });
    assert.equal(withPlan[0]!.recipe.id, "spinatNudeln");
    assert.equal(withPlan[0]!.coverage, 0.75);
    assert.equal(withPlan[0]!.lines[0]!.planned, 200);
  });
});

// V5.2 Teil 2: Der Bildschirm „Was kann ich damit kochen?“ zeigt oben „⏳ Verbraucht, was bald abläuft“ und darunter
// „🧺 Das meiste ist schon da“ – getrennt, damit ein Rezept, für das alles da ist, nicht hinter vielen mit einer einzigen
// bald ablaufenden Zutat verschwindet.
describe("Reste verwerten: die Abschnitte des Bildschirms", () => {
  const spinatLachs = recipe({
    id: "spinatLachs",
    ingredients: [
      { ingredientId: "lachs", amount: 125 },
      { ingredientId: "spinat", amount: 100 },
      { ingredientId: "feta", amount: 50 },
      { ingredientId: "eier", amount: 2 },
    ],
  });
  const nudelnFetaEier = recipe({
    id: "nudelnFetaEier",
    ingredients: [
      { ingredientId: "nudeln", amount: 120 },
      { ingredientId: "feta", amount: 50 },
      { ingredientId: "eier", amount: 2 },
    ],
  });
  const free = stock(
    ["spinat", 100, "2026-12-22"], // hält noch 1 Tag
    ["nudeln", 1000, "2026-12-01"],
    ["speck", 100, "2026-12-20"],
  );
  const list = suggest(free, { recipes: [spinatNudeln, omelett, lachsNudeln, speckNudeln, spinatLachs, nudelnFetaEier] });

  it("oben, was bald Ablaufendes verbraucht – egal, wie viel sonst da ist –, in der Reihenfolge der Vorschläge", () => {
    // Spinat-Nudeln 2/3, Omelett 1/2, Spinat-Lachs nur 1/4: Sie alle verbrauchen den Spinat.
    assert.deepEqual(ids(pantrySections(list).soon), ["spinatNudeln", "omelett", "spinatLachs"]);
  });

  it("darunter die übrigen, für die mindestens die Hälfte da ist – nach Anteil", () => {
    assert.equal(MOST_SHARE, 0.5);
    // Speck-Nudeln ganz, Lachs-Nudeln genau zur Hälfte; Nudeln mit Feta und Eiern (1/3) nicht.
    assert.deepEqual(ids(pantrySections(list).most), ["speckNudeln", "lachsNudeln"]);
  });

  it("ohne Vorschläge zwei leere Abschnitte", () => {
    assert.deepEqual(pantrySections([]), { soon: [], most: [] });
  });
});

describe("Reste verwerten: Hinweis auf Verplantes", () => {
  const reserved = [
    { ingredientId: "nudeln", amount: 500 },
    { ingredientId: "spinat", amount: 300 },
  ];
  const notes = (free: StockItem[]) => reservedMissing(suggest(free, { recipes: [spinatNudeln], reserved })[0]!);

  it("nennt, was fehlt, obwohl es im Vorrat liegt – es ist für den Plan verplant, mit der verplanten Menge", () => {
    // Spinat ist frei genug da (300 g verplant stören nicht), die Nudeln liegen nur verplant im Vorrat, Feta gar nicht.
    assert.deepEqual(notes(stock(["spinat", 500, "2026-12-24"])), [{ ingredientId: "nudeln", amount: 500 }]);
  });

  it("auch, wenn nur ein Teil fehlt", () => {
    assert.deepEqual(notes(stock(["spinat", 500, "2026-12-24"], ["nudeln", 60, "2026-12-01"])), [{ ingredientId: "nudeln", amount: 500 }]);
  });

  it("ohne Verplantes kein Hinweis", () => {
    const [entry] = suggest(stock(["spinat", 500, "2026-12-24"]), { recipes: [spinatNudeln] });
    assert.deepEqual(reservedMissing(entry!), []);
  });
});
