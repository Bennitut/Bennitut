import { matchesPreferences, type PlanRequest } from "./catalog";
import { basePeople, peopleAt } from "./dayEdit";
import { mealKey } from "./replan";
import { MEAL_TYPES, type Allergen, type FoodRule, type Ingredient, type MealType, type MonthPlan, type PlannedMeal, type Recipe } from "./types";

/*
 * Tagesdialog im Plan (Backlog V4.2 Teil 2): was er je Mahlzeit eines Tages zeigt, welche Rezepte er zum Ersetzen bzw.
 * Hinzufügen anbietet und wann er darauf hinweist, dass ein Rezept nicht zu den Angaben im Fragebogen passt. Die
 * Änderungen selbst rechnet lib/dayEdit.ts.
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
    return { mealType, meal, skipped: !meal && skipped.has(key), eaten, editable, people: peopleAt(plan, { day, mealType }, ctx.people), peopleEditable: editable && known };
  });
  return { past, slots, kcal: Math.round(meals.reduce((sum, m) => sum + m.nutrientsPerPortion.kcal, 0)), people: basePeople(plan, day, ctx.people) };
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
