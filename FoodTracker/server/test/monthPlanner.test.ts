import { describe, expect, it } from "vitest";
import { RECIPES, ingredientById } from "../src/data/catalog.js";
import { RECIPE_VIDEOS, VIDEO_LANGUAGES } from "../src/data/recipeVideos.js";
import { MONTH_DAYS, planMonth, weekOfDay } from "../src/planner/monthPlanner.js";
import { nutrientsFor, recipeNutrients } from "../src/planner/nutrition.js";
import { matchesPreferences, recipeDiet } from "../src/planner/zeroWastePlanner.js";
import type { MonthPlan, PlanRequest } from "../src/types.js";

const request: Omit<PlanRequest, "days"> = {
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
  maxRepeats: 2,
};

const month = (overrides: Partial<typeof request> = {}) =>
  planMonth({ request: { ...request, ...overrides }, recipes: RECIPES, ingredients: ingredientById, startDate: "2026-11-01" });

describe("planMonth", () => {
  const plan = month();

  it("plant 30 Tage in vier Wochen mit eigener Einkaufsliste", () => {
    expect(plan.weeks).toHaveLength(4);
    const days = plan.weeks.flatMap((w) => w.meals.map((m) => m.day));
    expect(new Set(days).size).toBe(MONTH_DAYS);
    expect(Math.min(...days)).toBe(0);
    expect(Math.max(...days)).toBe(MONTH_DAYS - 1);
    for (const week of plan.weeks) expect(week.shoppingList.length).toBeGreaterThan(0);
  });

  it("hält Reste über den ganzen Monat gering", () => {
    const avg = plan.weeks.reduce((s, w) => s + w.wasteRatio, 0) / plan.weeks.length;
    expect(avg).toBeLessThan(0.05);
  });

  it("übernimmt Reste einer Woche in den Vorrat der nächsten", () => {
    const usedCarryOver = plan.weeks.slice(1).some((w) => w.shoppingList.some((s) => s.fromPantry > 0));
    expect(usedCarryOver).toBe(true);
  });

  it("sorgt für Abwechslung zwischen den Wochen", () => {
    const distinct = new Set(plan.weeks.flatMap((w) => w.meals.map((m) => m.recipeId)));
    expect(distinct.size).toBeGreaterThan(35);
  });

  it("behält fixierte Gerichte an ihrem Tag im Monat", () => {
    const result = month({ locked: [{ day: 20, mealType: "dinner", recipeId: "kaesespaetzle" }] });
    const meal = result.weeks[weekOfDay(20)]!.meals.find((m) => m.day === 20 && m.mealType === "dinner")!;
    expect(meal.recipeId).toBe("kaesespaetzle");
    expect(meal.locked).toBe(true);
  });

  it("plant ab einer Woche neu und lässt frühere Wochen unverändert", () => {
    const again = planMonth({ request, recipes: RECIPES, ingredients: ingredientById, startDate: "2026-11-01", keepWeeks: plan.weeks.slice(0, 2) });
    expect(again.weeks[0]).toEqual(plan.weeks[0]);
    expect(again.weeks[1]).toEqual(plan.weeks[1]);
    expect(again.weeks).toHaveLength(4);
  });

  it("bevorzugt gewählte Küchen", () => {
    const count = (p: ReturnType<typeof month>) =>
      p.weeks.flatMap((w) => w.meals).filter((m) => RECIPES.find((r) => r.id === m.recipeId)!.tags.includes("asiatisch")).length;
    expect(count(month({ preferredTags: ["asiatisch"] }))).toBeGreaterThan(count(plan));
  });

  it("hält halal- und koscher-Regeln ein", () => {
    for (const rules of [["halal"], ["koscher"]] as const) {
      const result = month({ rules: [...rules] });
      for (const meal of result.weeks.flatMap((w) => w.meals)) {
        const recipe = RECIPES.find((r) => r.id === meal.recipeId)!;
        const used = recipe.ingredients.map((ri) => ingredientById.get(ri.ingredientId)!);
        expect(used.some((i) => i.pork), meal.recipeId).toBe(false);
        expect(matchesPreferences(recipe, { ...request, rules: [...rules] }, ingredientById)).toBe(true);
      }
    }
    // Zwei Monatspläne mit dem ganzen Katalog brauchen bei parallelen Tests länger als 5 s.
  }, 30_000);

  it("schließt bei koscher Fleisch mit Milchprodukten aus", () => {
    const geschnetzeltes = RECIPES.find((r) => r.id === "zuercher_geschnetzeltes")!;
    expect(matchesPreferences(geschnetzeltes, { ...request, rules: ["koscher"] }, ingredientById)).toBe(false);
    expect(matchesPreferences(geschnetzeltes, { ...request, rules: ["halal"] }, ingredientById)).toBe(true);
  });
});

// Backlog V4.2 Teil 3: Was im Tagesdialog entfernt (`skipped`) oder hinzugefügt wurde (fixiert, auch Mahlzeiten, die der
// Fragebogen nicht plant), plant der Planer mit – je Tag die Mahlzeiten des Fragebogens plus fixierte, minus entfernte.
describe("Tagesänderungen beim Planen", () => {
  const breakfast = "porridge_beeren";
  const mealsOf = (p: MonthPlan) => p.weeks.flatMap((w) => w.meals);
  const at = (p: MonthPlan, day: number) => mealsOf(p).filter((m) => m.day === day);
  const kcalOf = (p: MonthPlan, day: number) => {
    const week = p.weeks[weekOfDay(day)]!;
    return week.dailyKcalPerPerson[day - week.startDay]!;
  };
  const plain = month();
  const skipped = ["3:lunch", "10:dinner", "12:dinner", "25:breakfast"];
  const withSkipped = month({ skipped });
  const withAdded = month({ mealTypes: ["lunch", "dinner"], locked: [{ day: 5, mealType: "breakfast", recipeId: breakfast }] });

  it("plant entfernte Plätze nicht und gibt sie mit dem Plan zurück", () => {
    expect(withSkipped.skipped).toEqual(skipped);
    expect(mealsOf(withSkipped)).toHaveLength(MONTH_DAYS * 3 - skipped.length);
    const keys = mealsOf(withSkipped).map((m) => `${m.day}:${m.mealType}`);
    for (const key of skipped) expect(keys, key).not.toContain(key);
    expect(at(withSkipped, 3).map((m) => m.mealType)).toEqual(["breakfast", "dinner"]);
    expect(plain.skipped).toBeUndefined();
  });

  it("plant hinzugefügte Gerichte an ihrem Tag mit, auch Mahlzeiten, die der Fragebogen nicht plant", () => {
    expect(mealsOf(withAdded)).toHaveLength(MONTH_DAYS * 2 + 1);
    expect(at(withAdded, 5).map((m) => m.mealType)).toEqual(["breakfast", "lunch", "dinner"]);
    expect(at(withAdded, 5)[0]).toMatchObject({ recipeId: breakfast, locked: true });
    expect(mealsOf(withAdded).filter((m) => m.mealType === "breakfast")).toHaveLength(1);
    // Damit die App beim nächsten Neuplanen erkennt, was hinzugefügt war.
    expect(withAdded.mealTypes).toEqual(["lunch", "dinner"]);
    expect(plain.mealTypes).toEqual(["breakfast", "lunch", "dinner"]);
  });

  it("Ein fixiertes Gericht auf einem entfernten Platz bleibt", () => {
    const result = month({ skipped: ["4:lunch"], locked: [{ day: 4, mealType: "lunch", recipeId: "kaesespaetzle" }] });
    expect(at(result, 4).find((m) => m.mealType === "lunch")?.recipeId).toBe("kaesespaetzle");
    expect(result.skipped).toBeUndefined();
  });

  it("Tage ohne Änderungen plant er wie bisher", () => {
    expect(month({ skipped: [] })).toEqual(plain);
    // Änderungen nur in der letzten Woche: Die Wochen davor sind genau dieselben wie ohne Änderungen.
    const late = month({ skipped: ["24:lunch"], locked: [{ day: 26, mealType: "dinner", recipeId: "kaesespaetzle" }] });
    expect(late.weeks.slice(0, 3)).toEqual(plain.weeks.slice(0, 3));
  }, 30_000);

  it("Mahlzeit entfernt: Die übrigen Gerichte des Tages bekommen dafür keine größeren Portionen", () => {
    // Zwei von drei Mahlzeiten: etwa zwei Drittel des Tagesziels, nicht das ganze (wie beim Entfernen im Tagesdialog).
    for (const day of [3, 10, 12, 25]) {
      expect(kcalOf(withSkipped, day), `Tag ${day}`).toBeGreaterThan(((2000 * 2) / 3) * 0.85);
      expect(kcalOf(withSkipped, day), `Tag ${day}`).toBeLessThanOrEqual(((2000 * 2) / 3) * 1.15 + 1);
    }
  });

  it("Mahlzeit hinzugefügt: kommt obendrauf, die übrigen Gerichte behalten ihre Portion", () => {
    const [added, ...others] = at(withAdded, 5);
    const othersKcal = others.reduce((sum, m) => sum + m.nutrientsPerPortion.kcal, 0);
    expect(othersKcal).toBeGreaterThan(1700);
    expect(othersKcal).toBeLessThanOrEqual(2000 * 1.15 + 1);
    expect(added!.portions).toBe(others[0]!.portions);
    // Der Tag zählt das hinzugefügte Gericht mit (je Gericht gerundet, deshalb ±2 kcal).
    expect(Math.abs(kcalOf(withAdded, 5) - (othersKcal + added!.nutrientsPerPortion.kcal))).toBeLessThanOrEqual(2);
  });

  it("Tag ohne Mahlzeiten des Fragebogens: kein Fehler, Hinzugefügtes mit normaler Portion", () => {
    const result = month({
      mealTypes: ["lunch", "dinner"],
      skipped: ["8:lunch", "8:dinner", "9:lunch", "9:dinner"],
      locked: [{ day: 9, mealType: "breakfast", recipeId: breakfast }],
    });
    expect(at(result, 8)).toEqual([]);
    expect(kcalOf(result, 8)).toBe(0);
    expect(at(result, 9).map((m) => [m.mealType, m.portions])).toEqual([["breakfast", request.people]]);
    expect(result.skipped).toEqual(["8:lunch", "8:dinner", "9:lunch", "9:dinner"]);
  });
});

// V4.3 Teil 2: Gäste – an einzelnen Plätzen mehr (oder weniger) Personen als im Fragebogen. Jede Person bekommt dieselbe
// Portion wie die übrigen Gerichte des Tages, die Einkaufsliste kauft für alle ein, die Kalorien je Person bleiben.
describe("Gäste beim Planen", () => {
  const mealsOf = (p: MonthPlan) => p.weeks.flatMap((w) => w.meals);
  const at = (p: MonthPlan, day: number, mealType: string) => mealsOf(p).find((m) => m.day === day && m.mealType === mealType);
  const recipeById = new Map(RECIPES.map((r) => [r.id, r]));
  const peopleAt = (p: MonthPlan, day: number, mealType: string) => p.slotPeople?.[`${day}:${mealType}`] ?? request.people;
  const plain = month();
  const guests = { "3:dinner": 6, "10:lunch": 1, "17:breakfast": 4 };
  const withGuests = month({ slotPeople: guests });

  it("plant Plätze mit Gästen für deren Personen: dieselbe Portion je Person wie die übrigen Gerichte des Tages", () => {
    expect(withGuests.slotPeople).toEqual(guests);
    for (const [key, people] of Object.entries(guests)) {
      const [day, mealType] = [Number(key.split(":")[0]), key.split(":")[1]!];
      const perPerson = at(withGuests, day, mealType)!.portions / people;
      expect(perPerson, key).toBeGreaterThanOrEqual(0.7);
      expect(perPerson, key).toBeLessThanOrEqual(1.5);
      for (const other of mealsOf(withGuests).filter((m) => m.day === day && m.mealType !== mealType)) {
        expect(other.portions / request.people, `${key} und ${other.mealType}`).toBeCloseTo(perPerson, 9);
      }
    }
  });

  it("die Einkaufsliste kauft für alle ein: jede Woche braucht, was ihre Gerichte für ihre Personen brauchen", () => {
    for (const [w, week] of withGuests.weeks.entries()) {
      const needed = new Map<string, number>();
      for (const m of week.meals) {
        for (const ri of recipeById.get(m.recipeId)!.ingredients) needed.set(ri.ingredientId, (needed.get(ri.ingredientId) ?? 0) + ri.amount * m.portions);
      }
      expect(week.shoppingList.map((i) => i.ingredientId).sort(), `Woche ${w + 1}`).toEqual([...needed.keys()].sort());
      for (const item of week.shoppingList) {
        expect(Math.abs(item.needed - needed.get(item.ingredientId)!), `Woche ${w + 1}, ${item.ingredientId}`).toBeLessThanOrEqual(0.15);
      }
    }
  });

  it("Resteverwertung an Plätzen mit Gästen verteilt sich auf alle: die Kalorien je Person stimmen", () => {
    // Jeden Abend Gäste, damit die Resteverwertung auch dort landet.
    const result = month({ slotPeople: Object.fromEntries(Array.from({ length: MONTH_DAYS }, (_, day) => [`${day}:dinner`, 6])) });
    expect(mealsOf(result).filter((m) => m.mealType === "dinner" && m.extras.length > 0).length).toBeGreaterThan(0);
    for (const m of mealsOf(result)) {
      const people = peopleAt(result, m.day, m.mealType);
      const extras = m.extras.reduce((sum, e) => sum + nutrientsFor(ingredientById.get(e.ingredientId)!, e.amount).kcal, 0);
      const kcal = (recipeNutrients(recipeById.get(m.recipeId)!, ingredientById).kcal * m.portions + extras) / people;
      expect(Math.abs(m.nutrientsPerPortion.kcal - kcal), `${m.day}:${m.mealType}`).toBeLessThanOrEqual(1);
    }
  });

  it("gibt die Personen mit dem Plan zurück, auch für entfernte und hinzugefügte Mahlzeiten – nach Tag und Mahlzeit", () => {
    const result = month({
      mealTypes: ["lunch", "dinner"],
      skipped: ["4:lunch"],
      locked: [{ day: 12, mealType: "breakfast", recipeId: "porridge_beeren" }],
      slotPeople: { "12:dinner": 6, "4:lunch": 3, "12:breakfast": 6, "12:lunch": 6, "29:lunch": 5 },
    });
    expect(Object.entries(result.slotPeople ?? {})).toEqual([
      ["4:lunch", 3],
      ["12:breakfast", 6],
      ["12:lunch", 6],
      ["12:dinner", 6],
      ["29:lunch", 5],
    ]);
    expect(at(result, 4, "lunch")).toBeUndefined();
    // Das hinzugefügte Frühstück ist auch für die Gäste – alle Gerichte des Tages mit derselben Portion je Person.
    const day12 = mealsOf(result).filter((m) => m.day === 12);
    expect(day12.map((m) => m.mealType)).toEqual(["breakfast", "lunch", "dinner"]);
    expect(new Set(day12.map((m) => m.portions)).size).toBe(1);
    expect(day12[0]!.portions / 6).toBeGreaterThanOrEqual(0.7);
  });

  it("ohne Gäste plant er genau wie bisher; Gäste in der letzten Woche ändern die Wochen davor nicht", () => {
    expect(month({ slotPeople: {} })).toEqual(plain);
    // Die Zahl aus dem Fragebogen ist kein Gast: kein Unterschied, nichts im Plan.
    expect(month({ slotPeople: { "5:lunch": request.people } })).toEqual(plain);
    const late = month({ slotPeople: { "25:dinner": 8 } });
    expect(late.weeks.slice(0, 3)).toEqual(plain.weeks.slice(0, 3));
    expect(late.slotPeople).toEqual({ "25:dinner": 8 });
  }, 30_000);
});

// V4.3 Teil 3a: Jede Woche merkt sich, für wie viele Personen sie geplant ist. Ändert sich die Zahl im Fragebogen und
// plant man nur einen Teil des Monats neu (Tauschen, „Rest der Woche neu berechnen“), bleiben die übrigen Wochen für
// ihre Zahl; Gäste gelten je Woche gegen deren Zahl.
describe("Personen je Woche", () => {
  it("merkt sich je Woche die Personen, für die sie geplant ist", () => {
    expect(month().weeks.map((w) => w.people)).toEqual([2, 2, 2, 2]);
    expect(month({ people: 3 }).weeks.map((w) => w.people)).toEqual([3, 3, 3, 3]);
  }, 30_000);

  it("behaltene Wochen bleiben für ihre Zahl; ein Gast zählt gegen die Zahl seiner Woche, nicht gegen die des Fragebogens", () => {
    // Geplant für zwei, mittags an Tag 4 für drei; danach stehen drei Personen im Fragebogen, ab Woche 3 neu geplant.
    const before = month({ slotPeople: { "3:dinner": 6, "4:lunch": 3 } });
    const result = planMonth({
      request: { ...request, people: 3, slotPeople: { ...before.slotPeople, "5:lunch": 2, "20:dinner": 2, "25:lunch": 3 } },
      recipes: RECIPES,
      ingredients: ingredientById,
      startDate: "2026-11-01",
      keepWeeks: before.weeks.slice(0, 2),
    });
    expect(result.weeks.map((w) => w.people)).toEqual([2, 2, 3, 3]);
    expect(result.weeks.slice(0, 2)).toEqual(before.weeks.slice(0, 2));
    // „4:lunch“ ist in Woche 1 ein Gast (drei statt zwei), auch wenn jetzt drei im Fragebogen stehen; „5:lunch“ mit
    // zwei ist dort keiner, „20:dinner“ mit zwei in Woche 3 schon, „25:lunch“ mit drei nicht.
    expect(result.slotPeople).toEqual({ "3:dinner": 6, "4:lunch": 3, "20:dinner": 2 });
  }, 30_000);
});

describe("Katalog-Medien", () => {
  it("hat zu jedem Rezept eine Küche und gültige Links zu Foto und Video", () => {
    for (const r of RECIPES) {
      expect(r.tags.length, r.id).toBeGreaterThan(0);
      const image = r.media?.image;
      if (image) {
        expect(image.uri, r.id).toMatch(/^https:\/\/(upload\.wikimedia\.org|live\.staticflickr\.com)\//);
        // Frei lizenziert: Urheber und Lizenz müssen angezeigt werden.
        expect(image.credit, r.id).toMatch(/CC0|Public Domain|CC BY/);
        // CC BY verlangt die Nennung des Urhebers.
        if (/CC BY/.test(image.credit ?? "")) expect(image.credit, r.id).not.toMatch(/^unbekannt/);
      }
      for (const video of r.media?.videos ?? []) expect(video.url, r.id).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    }
    // 24.11.2026: Fotos mit Fleisch oder Fisch bei vegetarischen Rezepten entfernt (siehe recipeImages.ts), jetzt 177.
    expect(RECIPES.filter((r) => r.media?.image).length).toBeGreaterThanOrEqual(175);
    expect(RECIPES.filter((r) => r.media?.videos?.length).length).toBeGreaterThanOrEqual(180);
  });

  it("verlinkt bei vegetarischen und veganen Rezepten keine Videos mit Fleisch oder Fisch im Titel (fünf Sprachen)", () => {
    // Auch zusammengesetzte Wörter („Zitronenhähnchen“, „Hackfleich“), aber nicht „ohne Hack“, „Palatschinken“,
    // „Chili sin carne“, „sans viande“, „meat-free“, „lamb's lettuce“ (Feldsalat) oder „repollo“ (spanisch Kohl).
    const meatOrFish = new RegExp(
      [
        // Deutsch
        "hähnchen|hühnchen|\\bhuhn\\b|hühner|hendl|garnele|krabben|hackfleis?ch|(?<!ohne )\\bhack\\b|\\bspeck\\b|(?<!palat)schinken|wurst|würstchen|lachs|thunfisch|\\bfisch|rindfleisch|rinder|schweine?fleisch|\\bkalb|\\blamm|\\bpute|meeresfrüchte|sardellen",
        // Englisch
        "chicken|shrimp|prawn|\\bbeef\\b|\\bpork\\b|bacon|\\bham\\b|sausage|\\bfish\\b|salmon|\\btuna\\b|anchov|seafood|\\bcrab\\b|\\bduck\\b|\\blamb\\b(?!'s lettuce)|(?<!(no|without|vegan|fake|plant-based) )\\bmeat\\b(?![- ]?(free|less|substitute|alternative))",
        // Französisch
        "poulet|\\bporc\\b|b(œ|oe)uf|\\bveau\\b|agneau|jambon|lardons?|saucisse|poisson|saumon|\\bthon\\b|crevette|fruits de mer|canard|(?<!sans )viande",
        // Italienisch (pollo und carne auch Spanisch)
        "(?<!re)pollo|manzo|maiale|vitello|agnello|prosciutto|pancetta|guanciale|salsiccia|\\bpesce|salmone|tonno|gamber|acciugh|frutti di mare|(?<!(senza|sin|sans) )\\bcarne\\b",
        // Spanisch
        "cerdo|ternera|jam(ó|o)n|tocino|chorizo|pescado|salm(ó|o)n|at(ú|u)n|camarones|gambas|langostino|mariscos|anchoa",
      ].join("|"),
      "i",
    );
    let checked = 0;
    for (const r of RECIPES) {
      const diet = recipeDiet(r, ingredientById);
      if (diet !== "vegetarisch" && diet !== "vegan") continue;
      for (const video of r.media?.videos ?? []) {
        expect(video.title ?? "", `${r.id} (${video.language})`).not.toMatch(meatOrFish);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    // Gegenprobe: Die früher verlinkten Titel und typische Titel in den anderen Sprachen wären aufgefallen …
    for (const title of [
      "Zitronenhähnchen auf Erbsen-Risotto",
      "Gefüllte Zucchini - mit Hackfleich Paprika und Feta",
      "Chicken Biryani",
      "Lentil soup with bacon",
      "Classic meat lasagna",
      "Poulet basquaise",
      "Quiche lorraine aux lardons",
      "Spaghetti alla carbonara con guanciale",
      "Ragù di carne",
      "Tacos de pescado",
      "Lentejas con chorizo",
    ]) {
      expect(title).toMatch(meatOrFish);
    }
    // … diese hier nicht.
    for (const title of ["Veganes Chili sin Carne", "Palatschinken mit Marmelade", "Lentil bolognese (meat-free)", "Lamb's lettuce salad", "Bolognaise sans viande", "Ragù senza carne"]) {
      expect(title).not.toMatch(meatOrFish);
    }
  });

  it("ordnet jedes Video genau einer der fünf Sprachen zu, höchstens eines je Sprache und Rezept", () => {
    const recipeIds = new Set(RECIPES.map((r) => r.id));
    const youtubeIds = new Set<string>();
    for (const language of VIDEO_LANGUAGES) {
      for (const [recipeId, video] of Object.entries(RECIPE_VIDEOS[language])) {
        // Nur Rezepte aus dem Katalog (sonst ein Tippfehler in der Rezept-ID).
        expect(recipeIds.has(recipeId), `${language}/${recipeId}`).toBe(true);
        expect(video.youtubeId, `${language}/${recipeId}`).toMatch(/^[\w-]{11}$/);
        expect(video.title.trim(), `${language}/${recipeId}`).not.toBe("");
        expect(video.channel.trim(), `${language}/${recipeId}`).not.toBe("");
        // Ein Video gehört zu einem Rezept und einer Sprache.
        expect(youtubeIds.has(video.youtubeId), `${language}/${recipeId} doppelt`).toBe(false);
        youtubeIds.add(video.youtubeId);
      }
    }
    for (const r of RECIPES) {
      const languages = (r.media?.videos ?? []).map((v) => v.language);
      for (const language of languages) expect(VIDEO_LANGUAGES as readonly (string | undefined)[], r.id).toContain(language);
      expect(new Set(languages).size, r.id).toBe(languages.length);
    }
    // Stand 18.12.2026, 5 Uhr: 232 deutsche Videos (Congee bis Picadillo nachgetragen, Deutsch damit fertig) – Untergrenze,
    // damit beim Eintragen neuer Etappen keins verloren geht.
    expect(Object.keys(RECIPE_VIDEOS.de).length).toBeGreaterThanOrEqual(232);
    // Stand 05.12.2026: 231 englische Videos – Untergrenze, damit beim Eintragen neuer Etappen keins verloren geht.
    expect(Object.keys(RECIPE_VIDEOS.en).length).toBeGreaterThanOrEqual(231);
    // Stand 09.12.2026, 11 Uhr: 201 spanische Videos (Katalog einmal ganz durchgesehen).
    expect(Object.keys(RECIPE_VIDEOS.es).length).toBeGreaterThanOrEqual(201);
    // Stand 11.12.2026, 11 Uhr: 200 französische Videos – alle Katalogrezepte durchgesehen (Porridge mit Beeren bis Jerk Chicken).
    expect(Object.keys(RECIPE_VIDEOS.fr).length).toBeGreaterThanOrEqual(200);
    // Stand 12.12.2026, 5 Uhr: 161 italienische Videos (Porridge mit Beeren bis Fischtacos; erster Durchgang
    // durch den Katalog fertig).
    expect(Object.keys(RECIPE_VIDEOS.it).length).toBeGreaterThanOrEqual(161);
  });
});
