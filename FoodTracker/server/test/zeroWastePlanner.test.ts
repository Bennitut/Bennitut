import { describe, expect, it } from "vitest";
import { INGREDIENTS, RECIPES, ingredientById } from "../src/data/catalog.js";
import { PlanError, keepsAfterPlan, planMeals } from "../src/planner/zeroWastePlanner.js";
import type { LockedMeal, MealPlan, MealType, PlanRequest, Recipe } from "../src/types.js";

const baseRequest: PlanRequest = {
  days: 7,
  people: 2,
  kcalPerPersonPerDay: 2000,
  mealTypes: ["breakfast", "lunch", "dinner"],
  pantry: [],
  diet: "alles",
  allergens: [],
  excludeIngredients: [],
  maxCookMinutes: 0,
  favoriteRecipeIds: [],
  locked: [],
  maxRepeats: 3,
};

const plan = (overrides: Partial<PlanRequest> = {}, extraRecipes: Recipe[] = []) =>
  planMeals({ request: { ...baseRequest, ...overrides }, recipes: [...RECIPES, ...extraRecipes], ingredients: ingredientById });

const recipeOf = (id: string, extra: Recipe[] = []) => [...RECIPES, ...extra].find((r) => r.id === id)!;
const ingredientsOf = (id: string, extra: Recipe[] = []) =>
  recipeOf(id, extra).ingredients.map((ri) => ingredientById.get(ri.ingredientId)!);

describe("planMeals", () => {
  it("füllt jede Mahlzeit jedes Tages", () => {
    const result = plan();
    expect(result.meals).toHaveLength(21);
    for (const meal of result.meals) expect(recipeOf(meal.recipeId).mealTypes).toContain(meal.mealType);
  });

  it("hält verderbliche Reste unter 5 %", () => {
    for (const people of [1, 2, 4]) expect(plan({ people }).wasteRatio).toBeLessThan(0.05);
  });

  it("kauft genug ein, um den Plan zu kochen", () => {
    for (const item of plan().shoppingList) {
      expect(item.packs * item.packSize + item.fromPantry).toBeGreaterThanOrEqual(item.needed - 1e-6);
    }
  });

  it("trifft den Kalorienbedarf auch nach der Resteverwertung", () => {
    for (const people of [1, 2, 4]) {
      for (const kcal of plan({ people }).dailyKcalPerPerson) {
        expect(kcal).toBeGreaterThan(1700);
        expect(kcal).toBeLessThanOrEqual(2000 * 1.15 + 1);
      }
    }
  });

  it("plant nichts nach Ablauf der Haltbarkeit", () => {
    const result = plan();
    expect(result.spoilageWarnings).toEqual([]);
    for (const meal of result.meals) {
      for (const ingredient of ingredientsOf(meal.recipeId)) {
        const bought = result.shoppingList.find((s) => s.ingredientId === ingredient.id)!.packs > 0;
        if (bought) expect(meal.day).toBeLessThan(ingredient.shelfLifeDays);
      }
    }
  });

  it("respektiert die Ernährungsform", () => {
    for (const meal of plan({ diet: "vegan" }).meals) {
      expect(ingredientsOf(meal.recipeId).every((i) => i.diet === "vegan")).toBe(true);
    }
    for (const meal of plan({ diet: "vegetarisch" }).meals) {
      expect(ingredientsOf(meal.recipeId).some((i) => i.diet === "fleisch" || i.diet === "fisch")).toBe(false);
    }
  });

  it("lässt Allergene, ungeliebte Zutaten und lange Rezepte weg", () => {
    const result = plan({ allergens: ["gluten", "laktose"], excludeIngredients: ["kartoffeln"], maxCookMinutes: 30 });
    for (const meal of result.meals) {
      const ingredients = ingredientsOf(meal.recipeId);
      expect(ingredients.some((i) => i.allergens.includes("gluten") || i.allergens.includes("laktose"))).toBe(false);
      expect(ingredients.some((i) => i.id === "kartoffeln")).toBe(false);
      expect(recipeOf(meal.recipeId).cookMinutes).toBeLessThanOrEqual(30);
    }
  });

  it("begrenzt Wiederholungen", () => {
    const counts = new Map<string, number>();
    for (const meal of plan().meals) counts.set(meal.recipeId, (counts.get(meal.recipeId) ?? 0) + 1);
    for (const count of counts.values()) expect(count).toBeLessThanOrEqual(3);
  });

  it("plant Lieblingsrezepte ein, ohne die Woche damit zu füllen", () => {
    for (const favorite of ["linsen_bolognese", "polenta_pilze", "thai_curry_garnelen", "rote_bete_salat"]) {
      const result = plan({ favoriteRecipeIds: [favorite] });
      const count = result.meals.filter((m) => m.recipeId === favorite).length;
      expect(count, favorite).toBeGreaterThanOrEqual(1);
      expect(count, favorite).toBeLessThanOrEqual(3);
      expect(result.wasteRatio).toBeLessThan(0.05);
    }
  });

  it("plant gut bewertete Rezepte öfter und schlecht bewertete seltener ein", () => {
    const ids = RECIPES.filter((r) => r.mealTypes.includes("dinner")).map((r) => r.id);
    const loved = ids.slice(0, 15);
    const disliked = ids.slice(15, 30);
    const ratings = Object.fromEntries([...loved.map((id) => [id, 5]), ...disliked.map((id) => [id, 1])]);
    const count = (meals: { recipeId: string }[], set: string[]) => meals.filter((m) => set.includes(m.recipeId)).length;
    const neutral = plan().meals;
    const rated = plan({ recipeRatings: ratings }).meals;
    expect(count(rated, loved)).toBeGreaterThan(count(neutral, loved));
    expect(count(rated, disliked)).toBeLessThanOrEqual(count(neutral, disliked));
  });

  it("behält fixierte Gerichte und plant den Rest drumherum", () => {
    const locked = [
      { day: 0, mealType: "dinner" as const, recipeId: "spaghetti_bolognese" },
      { day: 3, mealType: "breakfast" as const, recipeId: "pancakes" },
    ];
    const result = plan({ locked, diet: "vegetarisch" });
    for (const lock of locked) {
      const meal = result.meals.find((m) => m.day === lock.day && m.mealType === lock.mealType)!;
      expect(meal.recipeId).toBe(lock.recipeId);
      expect(meal.locked).toBe(true);
    }
    expect(result.meals.filter((m) => m.locked)).toHaveLength(2);
  });

  it("verwendet eigene Rezepte", () => {
    const own: Recipe = {
      id: "eigen_test",
      language: "de",
      name: "Omas Kartoffelsalat",
      steps: [],
      otherIngredients: [],
      mealTypes: ["lunch"],
      ingredients: [{ ingredientId: "kartoffeln", amount: 300 }, { ingredientId: "gurke", amount: 0.5 }],
      cookMinutes: 30,
      tags: [],
      source: { kind: "eigen" },
    };
    const result = plan({ favoriteRecipeIds: [own.id] }, [own]);
    expect(result.meals.some((m) => m.recipeId === own.id)).toBe(true);
  });

  it("verbraucht verderbliche Vorräte zuerst", () => {
    const result = plan({ pantry: [{ ingredientId: "spinat", amount: 150 }] });
    expect(result.unusedPantry).toEqual([]);
    expect(result.shoppingList.find((s) => s.ingredientId === "spinat")?.fromPantry).toBeGreaterThan(0);
  });

  it("ist bei gleichem Seed reproduzierbar", () => {
    expect(plan({ seed: 7 })).toEqual(plan({ seed: 7 }));
  });

  it("meldet, wenn für eine Mahlzeit kein Rezept passt", () => {
    expect(() => plan({ diet: "vegan", maxCookMinutes: 1, mealTypes: ["breakfast"] })).toThrow(PlanError);
  });

  it("meldet unbekannte fixierte Rezepte", () => {
    expect(() => plan({ locked: [{ day: 0, mealType: "lunch", recipeId: "gibts_nicht" }] })).toThrow(/unknown_locked_recipe/);
  });
});

describe("Fixierte Gerichte mit Vorrat, den der Plan nicht kennt (V5.2 Teil 3b)", () => {
  // Nur das fixierte Ofengemüse (100 g Feta je Portion) braucht Feta: Die übrigen Plätze schließen ihn aus. Feta gibt
  // es in Packungen zu 200 g.
  const lockedFeta = (fromStock?: { ingredientId: string; amount: number }[], overrides: Partial<PlanRequest> = {}) =>
    plan({
      excludeIngredients: ["feta"],
      locked: [{ day: 1, mealType: "lunch", recipeId: "ofengemuese_feta", ...(fromStock ? { fromStock } : {}) }],
      ...overrides,
    });
  const fetaOf = (result: ReturnType<typeof plan>) => result.shoppingList.find((s) => s.ingredientId === "feta");
  const lunch = (result: ReturnType<typeof plan>) => result.meals.find((m) => m.day === 1 && m.mealType === "lunch")!;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  it("kauft nicht ein, was das Gericht aus diesem Vorrat nimmt; das Gericht merkt sich höchstens seinen Bedarf", () => {
    const without = lockedFeta();
    const need = 100 * lunch(without).portions;
    expect(fetaOf(without)).toMatchObject({ needed: round1(need), packs: Math.ceil(need / 200) });
    expect(lunch(without).fromStock).toBeUndefined();

    const result = lockedFeta([{ ingredientId: "feta", amount: 1000 }]);
    expect(lunch(result).recipeId).toBe("ofengemuese_feta");
    expect(fetaOf(result)).toBeUndefined();
    expect(lunch(result).fromStock).toEqual([{ ingredientId: "feta", amount: round1(100 * lunch(result).portions) }]);
  });

  it("reicht dieser Vorrat nicht, kauft die Liste den Rest", () => {
    const result = lockedFeta([{ ingredientId: "feta", amount: 50 }]);
    const need = 100 * lunch(result).portions;
    expect(lunch(result).fromStock).toEqual([{ ingredientId: "feta", amount: 50 }]);
    expect(fetaOf(result)).toMatchObject({ needed: round1(need - 50), fromPantry: 0, packs: Math.ceil((need - 50) / 200) });
  });

  it("Vorrat, den der Plan kennt, kommt wie bisher dazu", () => {
    const result = lockedFeta([{ ingredientId: "feta", amount: 50 }], { pantry: [{ ingredientId: "feta", amount: 60 }] });
    const need = 100 * lunch(result).portions;
    expect(fetaOf(result)).toMatchObject({ needed: round1(need - 50), fromPantry: 60, packs: Math.ceil((need - 110) / 200) });
    expect(result.unusedPantry.find((p) => p.ingredientId === "feta")).toBeUndefined();
  });

  it("Angaben zu Zutaten, die das Rezept nicht hat, zählen nicht", () => {
    const result = lockedFeta([{ ingredientId: "reis", amount: 500 }]);
    expect(lunch(result).fromStock).toBeUndefined();
    expect(fetaOf(result)?.packs).toBe(Math.ceil((100 * lunch(result).portions) / 200));
  });
});

describe("Doppelt gekochte Gerichte mit Resten (V5.3 Teil 2)", () => {
  // Das Gericht an MON kocht für die Reste an TUE mit (`leftovers`), die Reste zeigen zurück (`leftoverOf`). Nur das
  // fixierte Ofengemüse (100 g Feta je Portion, rund 626 kcal) braucht Feta: Die übrigen Plätze schließen ihn aus.
  type Slot = { day: number; mealType: MealType };
  const MON: Slot = { day: 1, mealType: "dinner" };
  const TUE: Slot = { day: 2, mealType: "lunch" };
  const dish = (slot: Slot, target: Slot, recipeId = "ofengemuese_feta"): LockedMeal => ({ ...slot, recipeId, leftovers: target });
  const rest = (slot: Slot, source: Slot, recipeId = "ofengemuese_feta"): LockedMeal => ({ ...slot, recipeId, leftoverOf: source });
  const doubled = (overrides: Partial<PlanRequest> = {}) => plan({ excludeIngredients: ["feta"], locked: [dish(MON, TUE), rest(TUE, MON)], ...overrides });
  const at = (result: MealPlan, slot: Slot) => result.meals.find((m) => m.day === slot.day && m.mealType === slot.mealType)!;
  const itemOf = (result: MealPlan, id: string) => result.shoppingList.find((s) => s.ingredientId === id);
  const round1 = (n: number) => Math.round(n * 10) / 10;

  it("das Gericht kocht für die Reste mit, mit derselben Portion je Person; die Reste kaufen nichts ein", () => {
    const result = doubled();
    const source = at(result, MON);
    const leftovers = at(result, TUE);
    expect(source).toMatchObject({ recipeId: "ofengemuese_feta", locked: true, extras: [], leftovers: { ...TUE, portions: leftovers.portions } });
    expect(leftovers).toMatchObject({ recipeId: "ofengemuese_feta", locked: true, extras: [], leftoverOf: MON });
    expect(source.leftoverOf).toBeUndefined();
    expect(leftovers.leftovers).toBeUndefined();
    expect(leftovers.portions).toBe(source.portions);
    expect(leftovers.nutrientsPerPortion).toEqual(source.nutrientsPerPortion);
    // Eingekauft wird einmal, für beide Mahlzeiten.
    expect(itemOf(result, "feta")!.needed).toBe(round1(100 * (source.portions + leftovers.portions)));
    for (const kcal of result.dailyKcalPerPerson) expect(kcal).toBeGreaterThan(1600);
  });

  it("die Reste behalten die Portion des Gerichts; die übrigen Gerichte ihres Tages gleichen die Kalorien aus", () => {
    // Montag nur das Gericht (Mittagessen entfernt): Es bekommt die größte Portion (1,5). Dienstag die Reste und
    // Käsespätzle – nur das Abendessen passt sich dem Tagesziel an, die Reste bleiben bei 1,5 Portionen je Person.
    const result = doubled({
      mealTypes: ["lunch", "dinner"],
      skipped: ["1:lunch"],
      locked: [dish(MON, TUE), rest(TUE, MON), { day: 2, mealType: "dinner", recipeId: "kaesespaetzle" }],
    });
    const source = at(result, MON);
    const leftovers = at(result, TUE);
    const dinner = at(result, { day: 2, mealType: "dinner" });
    expect(source.portions / baseRequest.people).toBe(1.5);
    expect(leftovers.portions / baseRequest.people).toBe(1.5);
    expect(dinner.portions / baseRequest.people).toBeLessThan(1.5);
    expect(result.dailyKcalPerPerson[2]).toBeGreaterThan(1700);
    expect(result.dailyKcalPerPerson[2]).toBeLessThanOrEqual(2000 * 1.15 + 1);
  });

  it("verdirbt nichts an den Resten: gekocht wird am Tag des Gerichts", () => {
    // Lachs hält zwei Tage (Tag 0 und 1). Als zwei eigene Gerichte käme er an Tag 2 noch einmal vor.
    const salmon = { excludeIngredients: ["lachs"] };
    const result = plan({ ...salmon, locked: [dish(MON, TUE, "lachs_kartoffeln"), rest(TUE, MON, "lachs_kartoffeln")] });
    expect(result.spoilageWarnings.map((w) => w.ingredientId)).not.toContain("lachs");
    const separate = plan({ ...salmon, locked: [{ ...MON, recipeId: "lachs_kartoffeln" }, { ...TUE, recipeId: "lachs_kartoffeln" }] });
    expect(separate.spoilageWarnings.map((w) => w.ingredientId)).toContain("lachs");
  });

  it("Gäste bei den Resten: Das Gericht kocht für alle mit, jede Person bekommt dieselbe Portion", () => {
    const result = doubled({ slotPeople: { "2:lunch": 6 } });
    const source = at(result, MON);
    const leftovers = at(result, TUE);
    expect(leftovers.portions / 6).toBeCloseTo(source.portions / 2, 9);
    expect(source.leftovers!.portions).toBe(leftovers.portions);
    expect(itemOf(result, "feta")!.needed).toBe(round1(100 * (source.portions + leftovers.portions)));
  });

  it("Reste später am selben Tag: beide mit der Portion des Tages", () => {
    const lunch: Slot = { day: 3, mealType: "lunch" };
    const dinner: Slot = { day: 3, mealType: "dinner" };
    const result = plan({ excludeIngredients: ["feta"], locked: [dish(lunch, dinner), rest(dinner, lunch)] });
    expect(at(result, lunch).leftovers).toEqual({ ...dinner, portions: at(result, dinner).portions });
    expect(at(result, dinner).leftoverOf).toEqual(lunch);
    expect(at(result, dinner).portions).toBe(at(result, lunch).portions);
    expect(at(result, { day: 3, mealType: "breakfast" }).portions).toBe(at(result, lunch).portions);
  });

  it("Vorrat, den der Plan nicht kennt, deckt beim Gericht auch die Reste", () => {
    const result = plan({
      excludeIngredients: ["feta"],
      locked: [{ ...dish(MON, TUE), fromStock: [{ ingredientId: "feta", amount: 2000 }] }, rest(TUE, MON)],
    });
    const source = at(result, MON);
    expect(itemOf(result, "feta")).toBeUndefined();
    expect(source.fromStock).toEqual([{ ingredientId: "feta", amount: round1(100 * (source.portions + source.leftovers!.portions)) }]);
    expect(at(result, TUE).fromStock).toBeUndefined();
  });

  it("die Resteverwertung lässt Gericht und Reste, wie sie sind", () => {
    // Mit drei Gästen bei den Resten bleibt von den 200-g-Packungen Feta fast immer etwas übrig.
    for (const people of [3, 5, 7]) {
      const result = doubled({ slotPeople: { "2:lunch": people } });
      expect(at(result, MON).extras, `${people}`).toEqual([]);
      expect(at(result, TUE).extras, `${people}`).toEqual([]);
    }
  });

  it("Angaben, die kein gültiges Paar ergeben, plant er wie zwei eigene Gerichte", () => {
    const later: Slot = { day: 5, mealType: "lunch" };
    const wed: Slot = { day: 3, mealType: "lunch" };
    for (const [name, locked] of Object.entries<LockedMeal[]>({
      "Gericht ohne Reste": [dish(MON, TUE)],
      "Reste ohne Gericht": [rest(TUE, MON)],
      "anderes Rezept": [dish(MON, TUE), rest(TUE, MON, "kaesespaetzle")],
      "Reste zeigen woandershin": [dish(MON, TUE), rest(TUE, { day: 1, mealType: "lunch" })],
      "mehr als drei Tage danach": [dish(MON, later), rest(later, MON)],
      "Reste vor dem Gericht": [dish(TUE, MON), rest(MON, TUE)],
      "Reste von Resten": [dish(MON, TUE), { ...rest(TUE, MON), leftovers: wed }, rest(wed, TUE)],
    })) {
      const result = plan({ locked });
      for (const lock of locked) {
        const meal = at(result, lock);
        expect(meal.recipeId, name).toBe(lock.recipeId);
        expect(meal.leftovers, name).toBeUndefined();
        expect(meal.leftoverOf, name).toBeUndefined();
      }
    }
  });
});

describe("Reste einplanen (V5.3 Teil 4)", () => {
  // Mit `planLeftovers` kocht der Planer freie Abendessen doppelt für das freie Mittagessen am nächsten Tag derselben
  // Woche – wenn das Rezept auch zum Mittagessen passt.
  const at = (result: MealPlan, day: number, mealType: MealType) => result.meals.find((m) => m.day === day && m.mealType === mealType);
  const fitsLunch = (id: string) => recipeOf(id).mealTypes.includes("lunch");
  /** Tage, deren Abendessen für das Mittagessen am nächsten Tag mitkocht. */
  const pairedDays = (result: MealPlan) => result.meals.filter((m) => m.leftovers).map((m) => m.day);

  it("kocht passende Abendessen doppelt für das Mittagessen am nächsten Tag", () => {
    const result = plan({ planLeftovers: true });
    expect(result.meals).toHaveLength(21);
    for (let day = 0; day < 6; day++) {
      const dinner = at(result, day, "dinner")!;
      const lunch = at(result, day + 1, "lunch")!;
      if (!fitsLunch(dinner.recipeId)) {
        expect(dinner.leftovers, `${day}`).toBeUndefined();
        expect(lunch.leftoverOf, `${day}`).toBeUndefined();
        continue;
      }
      expect(dinner, `${day}`).toMatchObject({ locked: false, extras: [], leftovers: { day: day + 1, mealType: "lunch", portions: lunch.portions } });
      expect(lunch, `${day}`).toMatchObject({ recipeId: dinner.recipeId, locked: false, extras: [], leftoverOf: { day, mealType: "dinner" } });
      expect(lunch.portions).toBe(dinner.portions);
      expect(lunch.nutrientsPerPortion).toEqual(dinner.nutrientsPerPortion);
    }
    // Passende Gerichte gibt es genug: Alle sechs Abendessen vor einem Mittagessen derselben Woche kochen doppelt.
    expect(pairedDays(result)).toEqual([0, 1, 2, 3, 4, 5]);
    // Mittags am ersten Tag gibt es keine Reste, das letzte Abendessen der Woche kocht nur für sich, sonst nichts.
    expect(at(result, 0, "lunch")!.leftoverOf).toBeUndefined();
    expect(at(result, 6, "dinner")!.leftovers).toBeUndefined();
    for (const meal of result.meals) {
      if (meal.mealType !== "dinner") expect(meal.leftovers).toBeUndefined();
      if (meal.mealType !== "lunch") expect(meal.leftoverOf).toBeUndefined();
    }
  });

  it("die Reste kaufen nichts ein: Das Abendessen kauft für beide Mahlzeiten, Kalorien und Haltbarkeit stimmen", () => {
    for (const people of [1, 2, 4]) {
      const result = plan({ planLeftovers: true, people });
      expect(pairedDays(result).length, `${people}`).toBeGreaterThanOrEqual(5);
      const needed = new Map<string, number>();
      for (const meal of result.meals) {
        if (meal.leftoverOf) continue;
        const cooked = meal.portions + (meal.leftovers?.portions ?? 0);
        for (const ri of recipeOf(meal.recipeId).ingredients) needed.set(ri.ingredientId, (needed.get(ri.ingredientId) ?? 0) + ri.amount * cooked);
      }
      expect(result.shoppingList.map((i) => i.ingredientId).sort()).toEqual([...needed.keys()].sort());
      for (const item of result.shoppingList) expect(item.needed, item.ingredientId).toBeCloseTo(needed.get(item.ingredientId)!, 0);
      for (const kcal of result.dailyKcalPerPerson) {
        expect(kcal).toBeGreaterThan(1700);
        expect(kcal).toBeLessThanOrEqual(2000 * 1.15 + 1);
      }
      expect(result.spoilageWarnings).toEqual([]);
      expect(result.wasteRatio).toBeLessThan(0.05);
    }
  });

  it("Gäste beim Mittagessen: Das Abendessen kocht für alle mit, jede Person bekommt dieselbe Portion", () => {
    const result = plan({ planLeftovers: true, slotPeople: { "3:lunch": 5 } });
    const dinner = at(result, 2, "dinner")!;
    const lunch = at(result, 3, "lunch")!;
    expect(lunch.leftoverOf).toEqual({ day: 2, mealType: "dinner" });
    expect(lunch.portions / 5).toBeCloseTo(dinner.portions / 2, 9);
    expect(dinner.leftovers).toEqual({ day: 3, mealType: "lunch", portions: lunch.portions });
  });

  it("fixierte und entfernte Plätze bleiben, wie sie sind; fixierte Paare auch", () => {
    const locked: LockedMeal[] = [
      { day: 1, mealType: "dinner", recipeId: "kaesespaetzle" },
      { day: 4, mealType: "lunch", recipeId: "linsen_bolognese" },
      { day: 5, mealType: "dinner", recipeId: "ofengemuese_feta", leftovers: { day: 6, mealType: "dinner" } },
      { day: 6, mealType: "dinner", recipeId: "ofengemuese_feta", leftoverOf: { day: 5, mealType: "dinner" } },
    ];
    const result = plan({ planLeftovers: true, locked, skipped: ["3:lunch"] });
    // Fixiertes Abendessen: kocht nur für sich. Fixiertes Mittagessen: keine Reste vom Vortag.
    expect(at(result, 1, "dinner")).toMatchObject({ recipeId: "kaesespaetzle", locked: true });
    expect(at(result, 1, "dinner")!.leftovers).toBeUndefined();
    expect(at(result, 2, "lunch")!.leftoverOf).toBeUndefined();
    expect(at(result, 4, "lunch")).toMatchObject({ recipeId: "linsen_bolognese", locked: true });
    expect(at(result, 4, "lunch")!.leftoverOf).toBeUndefined();
    expect(at(result, 3, "dinner")!.leftovers).toBeUndefined();
    // Entferntes Mittagessen: Das Abendessen davor kocht nur für sich.
    expect(at(result, 3, "lunch")).toBeUndefined();
    expect(at(result, 2, "dinner")!.leftovers).toBeUndefined();
    // Das fixierte Paar bleibt (mittags danach keine Reste vom fixierten Abendessen); die freien Abendessen vor einem
    // freien Mittagessen kochen doppelt.
    expect(at(result, 5, "dinner")!.leftovers).toEqual({ day: 6, mealType: "dinner", portions: at(result, 6, "dinner")!.portions });
    expect(at(result, 6, "dinner")!.leftoverOf).toEqual({ day: 5, mealType: "dinner" });
    expect(at(result, 6, "lunch")!.leftoverOf).toBeUndefined();
    expect(pairedDays(result)).toEqual([0, 4, 5]);
    expect(at(result, 1, "lunch")!.leftoverOf).toEqual({ day: 0, mealType: "dinner" });
    expect(at(result, 5, "lunch")!.leftoverOf).toEqual({ day: 4, mealType: "dinner" });
  });

  it("ohne Mittag- oder Abendessen im Fragebogen und ohne die Einstellung plant er genau wie bisher", () => {
    expect(plan({ planLeftovers: false })).toEqual(plan());
    for (const mealTypes of [["breakfast", "dinner"], ["breakfast", "lunch"], ["dinner"]] as MealType[][]) {
      expect(plan({ planLeftovers: true, mealTypes }), mealTypes.join()).toEqual(plan({ mealTypes }));
    }
  });

  it("nur Mittag- und Abendessen: Auch ohne Frühstück kocht jedes Abendessen für das Mittagessen danach", () => {
    const result = plan({ planLeftovers: true, mealTypes: ["lunch", "dinner"] });
    expect(pairedDays(result)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const kcal of result.dailyKcalPerPerson) {
      expect(kcal).toBeGreaterThan(1700);
      expect(kcal).toBeLessThanOrEqual(2000 * 1.15 + 1);
    }
  });

  it("Abwechslung: Die Reste zählen nicht als Wiederholung – auch bei hoher Abwechslung kocht er doppelt", () => {
    const result = plan({ planLeftovers: true, maxRepeats: 1 });
    expect(pairedDays(result)).toEqual([0, 1, 2, 3, 4, 5]);
    const cooked = new Map<string, number>();
    for (const meal of result.meals) if (!meal.leftoverOf) cooked.set(meal.recipeId, (cooked.get(meal.recipeId) ?? 0) + 1);
    for (const [id, count] of cooked) expect(count, id).toBe(1);
  });

  it("Rezepte nur fürs Abendessen kochen nicht doppelt: mittags kommt dann ein eigenes Gericht", () => {
    // Ein eigenes Rezept nur fürs Abendessen, fixiert ist es nicht: Wählt der Planer es, gibt es am Mittag danach keine Reste.
    const own: Recipe = { ...recipeOf("kaesespaetzle"), id: "eigen_abend", mealTypes: ["dinner"], source: { kind: "eigen" } };
    const result = planMeals({
      request: { ...baseRequest, planLeftovers: true, mealTypes: ["lunch", "dinner"], favoriteRecipeIds: ["eigen_abend"] },
      recipes: [...RECIPES, own],
      ingredients: ingredientById,
    });
    const dinners = result.meals.filter((m) => m.recipeId === "eigen_abend");
    expect(dinners.length).toBeGreaterThanOrEqual(1);
    expect(pairedDays(result).length).toBeGreaterThanOrEqual(6 - dinners.length);
    for (const dinner of dinners) {
      expect(dinner.leftovers).toBeUndefined();
      const lunch = at(result, dinner.day + 1, "lunch");
      if (lunch) expect(lunch.leftoverOf).toBeUndefined();
    }
  });
});

describe("Katalog", () => {
  it("hat eindeutige IDs und vollständige Namen in allen Sprachen", () => {
    expect(new Set(INGREDIENTS.map((i) => i.id)).size).toBe(INGREDIENTS.length);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const i of INGREDIENTS) for (const lang of ["de", "en", "fr", "it", "es"] as const) expect(i.name[lang]).toBeTruthy();
    for (const r of RECIPES) {
      expect(r.steps.length).toBeGreaterThan(0);
      expect(r.translations?.en?.steps).toHaveLength(r.steps.length);
      for (const lang of ["en", "fr", "it", "es"]) expect(r.translations?.[lang]?.name).toBeTruthy();
    }
  });

  it("verwendet in Rezepten nur bekannte Zutaten mit plausiblen Mengen", () => {
    for (const r of RECIPES) {
      for (const ri of r.ingredients) {
        const ingredient = ingredientById.get(ri.ingredientId);
        expect(ingredient, `${r.id}/${ri.ingredientId}`).toBeDefined();
        expect(ri.amount).toBeGreaterThan(0);
        expect(ri.amount).toBeLessThanOrEqual(ingredient!.unit === "stk" ? 6 : 500);
      }
    }
  });

  it("hat plausible Nährwerte (Makros passen zu den Kalorien)", () => {
    for (const i of INGREDIENTS) {
      const { kcal, protein, carbs, fat } = i.nutrients;
      const estimate = protein * 4 + carbs * 4 + fat * 9;
      // Ballaststoffe und Rundung erlauben Abweichungen.
      expect(Math.abs(estimate - kcal), i.id).toBeLessThanOrEqual(Math.max(25, kcal * 0.25));
    }
  });

  it("zählt Reste geöffneter Dosen als verderblich, Reis und Karotten als Vorrat", () => {
    expect(keepsAfterPlan(ingredientById.get("kokosmilch")!, 7)).toBe(false);
    expect(keepsAfterPlan(ingredientById.get("milch")!, 7)).toBe(false);
    expect(keepsAfterPlan(ingredientById.get("reis")!, 7)).toBe(true);
    expect(keepsAfterPlan(ingredientById.get("karotten")!, 7)).toBe(true);
    expect(keepsAfterPlan(ingredientById.get("karotten")!, 15)).toBe(false);
  });
});
