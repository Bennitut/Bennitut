import { addDays, daysBetween } from "./dates";
import { leftoverLink, peopleAt } from "./dayEdit";
import { cookedPortions } from "./leftovers";
import { MEAL_TYPES, type MealType, type MonthPlan, type PlannedMeal, type Recipe } from "./types";

/*
 * Mengen im Rezept, wenn man es aus dem Plan öffnet (Backlog V4.3 Teil 3b): Der Link nennt den Platz im Plan, das Rezept
 * zeigt die Zutaten für alle, die dort essen – Gäste eingeschlossen –, samt Resteverwertung, umschaltbar auf eine
 * Portion. Steht an dem Platz inzwischen ein anderes Gericht, zeigt es wie bisher die Mengen je Portion.
 */

/**
 * Platz im Plan, wie ihn der Link zum Rezept nennt: Kalendertag und Mahlzeit („2026-12-27:dinner“). Der Kalendertag
 * statt des Tags ab Planbeginn, weil „Neu planen“ den Plan an einem anderen Tag beginnen lässt – im Browser bleibt der
 * Link aber in der Adresse und im Verlauf.
 */
export interface PlanSlotRef {
  date: string;
  mealType: MealType;
}

/** Eine Zeile der Zutatenliste: Menge in der Einheit der Zutat, davon `extra` aus der Resteverwertung. */
export interface AmountLine {
  ingredientId: string;
  amount: number;
  extra: number;
}

export interface PlannedAmounts {
  date: string;
  /** Tag ab Planbeginn. */
  day: number;
  mealType: MealType;
  /** Für so viele wird dort gekocht (Gäste bzw. die Zahl der Woche). */
  people: number;
  /** Portionen des Rezepts für alle zusammen, wie im Plan – bei einem doppelt gekochten Gericht samt den Resten. */
  portions: number;
  lines: AmountLine[];
  /**
   * Doppelt gekocht bzw. Reste (Backlog V5.3 Teil 3): Kalendertag und Mahlzeit der Reste samt den Portionen, die das
   * Gericht für sie mitkocht, bzw. des Gerichts, von dem die Reste sind.
   */
  link?: { kind: "leftovers"; date: string; mealType: MealType; portions: number } | { kind: "leftoverOf"; date: string; mealType: MealType };
}

/** Wert für `?slot=` im Link zum Rezept. */
export const slotParam = (date: string, mealType: MealType): string => `${date}:${mealType}`;

/** Liest `?slot=`; null bei allem, was kein gültiger Kalendertag mit Mahlzeit ist. */
export function parseSlotParam(value: string | string[] | undefined): PlanSlotRef | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = /^(\d{4}-\d{2}-\d{2}):([a-z]+)$/.exec(raw ?? "");
  if (!match) return null;
  const [, date, mealType] = match as unknown as [string, string, string];
  // Ungültige Tage wie der 30. Februar rollen beim Rechnen weiter und kämen anders zurück.
  if (addDays(date, 0) !== date || !(MEAL_TYPES as string[]).includes(mealType)) return null;
  return { date, mealType: mealType as MealType };
}

/** Link vom Gericht im Plan zum Rezept, mit seinem Platz. */
export function plannedRecipeHref(startDate: string, meal: Pick<PlannedMeal, "recipeId" | "day" | "mealType">): string {
  return `/recipe/${encodeURIComponent(meal.recipeId)}?slot=${encodeURIComponent(slotParam(addDays(startDate, meal.day), meal.mealType))}`;
}

/**
 * Zutaten für alle am Platz: Rezeptmengen × Portionen des Plans plus die Resteverwertung dort – genau das, was
 * „Gegessen“ aus dem Vorrat bucht (lib/pantry.ts). Ein doppelt gekochtes Gericht kocht für seine Reste mit (Backlog V5.3):
 * Mengen und Portionen sind für beide Mahlzeiten; die Reste zeigen ihre eigenen, gekocht werden sie nicht. `people` aus
 * den Einstellungen gilt nur für Pläne, die ihre Zahl nicht kennen. null, wenn es den Platz nicht gibt oder dort ein
 * anderes Gericht steht – dann wie bisher je Portion.
 */
export function plannedAmounts(plan: MonthPlan | null, ref: PlanSlotRef | null, recipe: Recipe, people: number): PlannedAmounts | null {
  const meal = plannedMealAt(plan, ref, recipe.id);
  if (!plan || !ref || !meal) return null;
  const { day } = meal;
  const portions = meal.leftoverOf ? meal.portions : cookedPortions(meal);

  const extras = new Map<string, number>();
  for (const e of meal.extras) extras.set(e.ingredientId, (extras.get(e.ingredientId) ?? 0) + e.amount);
  const lines: AmountLine[] = recipe.ingredients.map((ri) => {
    const extra = extras.get(ri.ingredientId) ?? 0;
    extras.delete(ri.ingredientId);
    return { ingredientId: ri.ingredientId, amount: round1(ri.amount * portions + extra), extra: round1(extra) };
  });
  // Reste einer Zutat, die das Rezept seit dem Planen nicht mehr hat (eigenes Rezept geändert), bleiben sichtbar.
  for (const [ingredientId, extra] of extras) lines.push({ ingredientId, amount: round1(extra), extra: round1(extra) });

  const linked = leftoverLink(plan, meal);
  const at = linked ? addDays(plan.startDate, linked.day) : "";
  const link: PlannedAmounts["link"] = !linked
    ? undefined
    : linked.kind === "leftovers"
      ? { kind: "leftovers", date: at, mealType: linked.mealType, portions: linked.portions }
      : { kind: "leftoverOf", date: at, mealType: linked.mealType };
  return { date: ref.date, day, mealType: ref.mealType, people: peopleAt(plan, { day, mealType: ref.mealType }, people), portions, lines, ...(link ? { link } : {}) };
}

/**
 * Das Gericht am Platz, wenn dort dieses Rezept mit Portionen steht – für die Mengen oben und für „Als gegessen abhaken“
 * im Kochmodus (V5.1 Teil 4). null, wenn es den Platz nicht gibt oder dort inzwischen ein anderes Gericht steht.
 */
export function plannedMealAt(plan: MonthPlan | null, ref: PlanSlotRef | null, recipeId: string): PlannedMeal | null {
  if (!plan || !ref) return null;
  const day = daysBetween(plan.startDate, ref.date);
  const week = plan.weeks.find((w) => day >= w.startDay && day < w.startDay + w.days);
  const meal = week?.meals.find((m) => m.day === day && m.mealType === ref.mealType);
  return meal && meal.recipeId === recipeId && meal.portions > 0 ? meal : null;
}

/** Eine Portion: die Mengen des Rezepts. */
export function portionAmounts(recipe: Recipe): AmountLine[] {
  return recipe.ingredients.map((ri) => ({ ingredientId: ri.ingredientId, amount: ri.amount, extra: 0 }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
