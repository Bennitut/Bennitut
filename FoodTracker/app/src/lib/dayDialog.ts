import { matchesPreferences, type PlanRequest } from "./catalog";
import { basePeople, leftoverLink, linkedLeftover, peopleAt, type LeftoverLink, type MealSlot } from "./dayEdit";
import { LEFTOVER_MAX_DAYS, leftoverFits } from "./leftovers";
import { mealKey } from "./replan";
import { MEAL_TYPES, type Allergen, type FoodRule, type Ingredient, type MealType, type MonthPlan, type PlannedMeal, type Recipe } from "./types";

/*
 * Tagesdialog im Plan (Backlog V4.2 Teil 2): was er je Mahlzeit eines Tages zeigt, welche Rezepte er zum Ersetzen bzw.
 * Hinzufügen anbietet und wann er darauf hinweist, dass ein Rezept nicht zu den Angaben im Fragebogen passt. Die
 * Änderungen selbst rechnet lib/dayEdit.ts. „🍳 Doppelt kochen“ (Backlog V5.3 Teil 3): wohin die Reste eines Gerichts
 * können (`leftoverChoices`) und welcher Platz vorgewählt ist (`defaultLeftoverChoice`).
 */

export interface DaySlot {
  mealType: MealType;
  /** Das geplante Gericht; fehlt bei entfernten und nicht geplanten Mahlzeiten. */
  meal?: PlannedMeal;
  /** Entfernt („… entfällt“, `MonthPlan.skipped`). */
  skipped: boolean;
  eaten: boolean;
  /** Ersetzen und Entfernen bzw. Hinzufügen gehen: Der Tag ist nicht vorbei, das Gericht nicht gegessen. */
  editable: boolean;
  /** Für so viele Personen wird hier gekocht: Gäste (`MonthPlan.slotPeople`) oder die Zahl der Woche (V4.3). */
  people: number;
  /**
   * Die Personen lassen sich ändern: wie `editable` und das Rezept des Gerichts gibt es noch – sonst ließe sich die
   * Einkaufsliste nicht nachrechnen (lib/dayEdit.ts lehnt mit `unknown` ab).
   */
  peopleEditable: boolean;
  /** Doppelt gekocht bzw. Reste (Backlog V5.3): wo die Reste stehen bzw. von welchem Gericht sie sind. */
  link?: LeftoverLink;
  /**
   * „🍳 Doppelt kochen“ geht: wie `peopleEditable`, und es gibt einen Platz für die Reste (`leftoverChoices`) – nicht bei
   * Resten selbst, nicht, wenn die Reste schon gegessen sind, und nicht am Ende des Plans.
   */
  cookDouble: boolean;
}

export interface DayOverview {
  /** Vorbei: nur ansehen. */
  past: boolean;
  /** Frühstück, Mittag- und Abendessen – auch nicht geplante, damit man sie hinzufügen kann. */
  slots: DaySlot[];
  /** Kalorien des Tages je Person: die Gerichte des Tages, wie sie im Plan stehen. */
  kcal: number;
  /**
   * Für so viele Personen ist die Woche des Tages geplant (`WeekPlan.people`, bei älteren Plänen die aus den
   * Einstellungen): Wer davon abweicht, ist Gast; diese Zahl setzt zurück.
   */
  people: number;
}

/**
 * Mahlzeiten eines Tages (ab Planbeginn) für den Tagesdialog; null, wenn der Tag nicht im Plan liegt. `people` aus den
 * Einstellungen gilt nur für Pläne, die ihre Zahl nicht kennen; `hasRecipe` sagt, ob es ein Rezept noch gibt.
 */
export function dayOverview(
  plan: MonthPlan,
  day: number,
  ctx: { todayIndex: number; eaten: readonly string[]; people: number; hasRecipe?: (recipeId: string) => boolean },
): DayOverview | null {
  const week = plan.weeks.find((w) => day >= w.startDay && day < w.startDay + w.days);
  if (!week || !Number.isInteger(day)) return null;
  const past = day < ctx.todayIndex;
  const skipped = new Set(plan.skipped ?? []);
  const meals = week.meals.filter((m) => m.day === day);
  const slots = MEAL_TYPES.map((mealType): DaySlot => {
    const key = mealKey({ day, mealType });
    const meal = meals.find((m) => m.mealType === mealType);
    const eaten = !!meal && ctx.eaten.includes(key);
    const editable = !past && !eaten;
    const known = !meal || (ctx.hasRecipe?.(meal.recipeId) ?? true);
    const link = meal ? leftoverLink(plan, meal) : null;
    const cookDouble = editable && known && !!meal && leftoverChoices(plan, { day, mealType }, ctx).some((c) => !c.blocked);
    return {
      mealType,
      meal,
      skipped: !meal && skipped.has(key),
      eaten,
      editable,
      people: peopleAt(plan, { day, mealType }, ctx.people),
      peopleEditable: editable && known,
      ...(link ? { link } : {}),
      cookDouble,
    };
  });
  return { past, slots, kcal: Math.round(meals.reduce((sum, m) => sum + m.nutrientsPerPortion.kcal, 0)), people: basePeople(plan, day, ctx.people) };
}

/** Ein Platz, an dem die Reste eines doppelt gekochten Gerichts stehen können („🍳 Doppelt kochen“, Backlog V5.3 Teil 3). */
export interface LeftoverChoice extends MealSlot {
  /** Was dort steht und dafür wegfällt; fehlt an einem freien Platz (nicht geplant oder entfernt). */
  meal?: PlannedMeal;
  /** Die Reste stehen schon dort. */
  current: boolean;
  /**
   * Warum die Reste nicht dorthin können: Dort ist schon gegessen, oder dort stehen schon Reste bzw. ein doppelt
   * gekochtes Gericht – wie lib/dayEdit.ts (`cookDouble`) ablehnt.
   */
  blocked?: "eaten" | "occupied";
}

/**
 * Wohin die Reste des Gerichts an `slot` können: später am selben Tag und bis LEFTOVER_MAX_DAYS Tage danach (im
 * Kühlschrank halten sie allgemein 2–3 Tage), soweit der Plan reicht – auch über eine Wochengrenze –, je Tag Frühstück,
 * Mittag- und Abendessen. Auch Plätze, die nicht gehen, mit dem Grund. Leer, wenn sich das Gericht nicht doppelt kochen
 * lässt: kein Gericht, vergangen, gegessen, selbst Reste oder seine Reste schon gegessen. Ob es das Rezept noch gibt,
 * weiß nur der Tagesdialog (`DaySlot.cookDouble`).
 */
export function leftoverChoices(plan: MonthPlan, slot: MealSlot, ctx: { todayIndex: number; eaten: readonly string[] }): LeftoverChoice[] {
  const source = mealIn(plan, slot);
  if (!source || slot.day < ctx.todayIndex || ctx.eaten.includes(mealKey(slot)) || source.leftoverOf) return [];
  const before = linkedLeftover(plan, source);
  if (before && ctx.eaten.includes(mealKey(before))) return [];
  const choices: LeftoverChoice[] = [];
  for (let day = slot.day; day <= slot.day + LEFTOVER_MAX_DAYS; day++) {
    if (!inPlan(plan, day)) continue;
    for (const mealType of MEAL_TYPES) {
      const target = { day, mealType };
      if (!leftoverFits(slot, target)) continue;
      const meal = mealIn(plan, target);
      const current = before !== undefined && before.day === day && before.mealType === mealType;
      const blocked = ctx.eaten.includes(mealKey(target)) ? "eaten" : !current && (meal?.leftovers || meal?.leftoverOf) ? "occupied" : undefined;
      choices.push({ day, mealType, ...(meal ? { meal } : {}), current, ...(blocked ? { blocked } : {}) });
    }
  }
  return choices;
}

/**
 * Vorgewählter Platz für die Reste: wo sie schon stehen, sonst das Mittagessen am nächsten Tag, sonst der erste Platz,
 * der geht; null, wenn keiner geht.
 */
export function defaultLeftoverChoice(choices: readonly LeftoverChoice[], slot: MealSlot): MealSlot | null {
  const open = choices.filter((c) => !c.blocked);
  const pick = open.find((c) => c.current) ?? open.find((c) => c.day === slot.day + 1 && c.mealType === "lunch") ?? open[0];
  return pick ? { day: pick.day, mealType: pick.mealType } : null;
}

/**
 * Ein anderer Tag für die Reste: dieselbe Mahlzeit, sonst das Mittagessen, sonst die erste, die geht – geht keine, die
 * erste des Tages, damit der Dialog sagt, warum. null, wenn der Tag nicht zur Wahl steht.
 */
export function leftoverDayChoice(choices: readonly LeftoverChoice[], day: number, mealType: MealType): MealSlot | null {
  const ofDay = choices.filter((c) => c.day === day);
  const pick =
    ofDay.find((c) => c.mealType === mealType && !c.blocked) ?? ofDay.find((c) => c.mealType === "lunch" && !c.blocked) ?? ofDay.find((c) => !c.blocked) ?? ofDay[0];
  return pick ? { day: pick.day, mealType: pick.mealType } : null;
}

/** Ob ein Tag (ab Planbeginn) im Plan liegt. */
function inPlan(plan: MonthPlan, day: number): boolean {
  return Number.isInteger(day) && plan.weeks.some((w) => day >= w.startDay && day < w.startDay + w.days);
}

/** Das Gericht an einem Platz, falls dort eines steht (in der Woche des Tages, wie lib/dayEdit.ts). */
function mealIn(plan: MonthPlan, slot: MealSlot): PlannedMeal | undefined {
  const week = plan.weeks.find((w) => slot.day >= w.startDay && slot.day < w.startDay + w.days);
  return week?.meals.find((m) => m.day === slot.day && m.mealType === slot.mealType);
}

/**
 * Für wie viele Personen an einem Tag gekocht wird – die kleinste und größte Zahl der geplanten Gerichte (für „👥 2–6“);
 * ohne Gericht die Zahl der Woche bzw. die der leeren Plätze.
 */
export function peopleRange(view: DayOverview): { min: number; max: number } {
  const planned = view.slots.filter((s) => s.meal);
  const counts = (planned.length > 0 ? planned : view.slots).map((s) => s.people);
  return { min: Math.min(...counts), max: Math.max(...counts) };
}

export type PreferenceOptions = Pick<PlanRequest, "diet" | "allergens" | "excludeIngredients" | "rules">;

export interface PreferenceConflicts {
  /** Passt nicht zur Ernährungsweise (z. B. Käse, wenn man vegan isst). */
  diet: boolean;
  /** Allergene aus den Angaben, die im Rezept stecken. */
  allergens: Allergen[];
  /** Zutaten, die man nicht mag (Abneigungen), als ID. */
  dislikes: string[];
  /** Halal bzw. koscher, wozu das Rezept nicht passt. */
  rules: FoodRule[];
}

/**
 * Warum ein Rezept nicht zu den Angaben passt; null, wenn es passt. Genau dann null, wenn der Planer das Rezept nehmen
 * würde (`matchesPreferences`, ohne die Kochzeit – die steht ohnehin bei jedem Rezept). Ernährungsweise und Regeln
 * prüft dieselbe Funktion wie im Planer; eine Zutat, die die App nicht kennt, ist dafür kein Grund.
 */
export function preferenceConflicts(recipe: Recipe, options: PreferenceOptions, ingredients: Map<string, Ingredient>): PreferenceConflicts | null {
  const used = recipe.ingredients.map((ri) => ingredients.get(ri.ingredientId)).filter((i): i is Ingredient => i !== undefined);
  const known = used.length === recipe.ingredients.length;
  const only = (patch: Partial<PreferenceOptions>) =>
    matchesPreferences(recipe, { diet: "alles", allergens: [], excludeIngredients: [], rules: [], maxCookMinutes: 0, ...patch }, ingredients);
  const conflicts: PreferenceConflicts = {
    diet: known && !only({ diet: options.diet }),
    allergens: options.allergens.filter((a) => used.some((i) => i.allergens.includes(a))),
    dislikes: options.excludeIngredients.filter((id) => used.some((i) => i.id === id)),
    rules: known ? (options.rules ?? []).filter((rule) => !only({ rules: [rule] })) : [],
  };
  const any = conflicts.diet || conflicts.allergens.length > 0 || conflicts.dislikes.length > 0 || conflicts.rules.length > 0;
  return any ? conflicts : null;
}

export interface ChoiceInput {
  /** Mahlzeit des Platzes: Rezepte dafür kommen vor den übrigen. */
  mealType: MealType;
  favorites: readonly string[];
  /** Suche; leer zeigt alles. */
  query: string;
  /** Name in der gewählten Sprache (`i18n.recipe(recipe).name`). */
  name: (recipe: Recipe) => string;
  /** Passt zu den Angaben (kein Hinweis): kommt vor dem, was nicht passt. */
  fits: (recipe: Recipe) => boolean;
  /** Rezept, das gerade dort steht – nicht noch einmal anbieten. */
  exclude?: string;
}

/**
 * Rezepte zum Ersetzen bzw. Hinzufügen: alle (Katalog, eigene, importierte), Favoriten zuerst, dann die für diese
 * Mahlzeit, die zu den Angaben passen, dann die unpassenden, zuletzt die anderer Mahlzeiten – sonst in der bisherigen
 * Reihenfolge. Die Suche findet jedes Wort im Namen in der gewählten Sprache oder im Originalnamen, ohne auf Groß- und
 * Kleinschreibung oder Akzente zu achten.
 */
export function recipeChoices(recipes: Iterable<Recipe>, input: ChoiceInput): Recipe[] {
  const words = fold(input.query).split(/\s+/).filter(Boolean);
  const matches = (recipe: Recipe) => {
    if (words.length === 0) return true;
    const names = [fold(input.name(recipe)), fold(recipe.name)];
    return names.some((name) => words.every((word) => name.includes(word)));
  };
  const rank = (recipe: Recipe) =>
    (input.favorites.includes(recipe.id) ? 0 : 4) + (recipe.mealTypes.includes(input.mealType) ? 0 : 2) + (input.fits(recipe) ? 0 : 1);
  return [...recipes]
    .filter((recipe) => recipe.id !== input.exclude && matches(recipe))
    .map((recipe, index) => ({ recipe, index, rank: rank(recipe) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ recipe }) => recipe);
}

/** Für die Suche: klein, ohne Akzente („Crème“ → „creme“). */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
