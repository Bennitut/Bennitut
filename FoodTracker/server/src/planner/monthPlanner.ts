import type { Ingredient, LockedMeal, MealPlan, MealType, MonthPlan, PantryItem, PlanRequest, Recipe, WeekPlan } from "../types.js";
import { planMeals } from "./zeroWastePlanner.js";

/**
 * Ein Monat (30 Tage) wird in Wochenblöcken geplant: Frisches lässt sich nicht einen Monat
 * im Voraus kaufen, deshalb hat jede Woche ihren eigenen Einkauf. Was nach einer Woche übrig
 * bleibt und noch hält, ist der Startvorrat der nächsten Woche – so entstehen auch über den
 * Monat hinweg keine Reste.
 */
export const MONTH_WEEKS = [7, 7, 8, 8];
export const MONTH_DAYS = MONTH_WEEKS.reduce((a, b) => a + b, 0);
/** Höchstens so viele Personen an einer Mahlzeit (Gäste, `PlanRequest.slotPeople`; in der App `MAX_MEAL_PEOPLE`). */
export const MAX_MEAL_PEOPLE = 20;

export interface MonthPlanInput {
  /** Wie PlanRequest, `locked`, `skipped` und `slotPeople` aber mit Tagen ab Monatsbeginn. */
  request: Omit<PlanRequest, "days">;
  recipes: Recipe[];
  ingredients: Map<string, Ingredient>;
  startDate: string;
  /** Wochen, die unverändert bleiben (z. B. beim Neuplanen ab Woche 3). */
  keepWeeks?: WeekPlan[];
  /** Nur bis zu dieser Wochenzahl planen (für schrittweises Planen mit Fortschrittsanzeige). */
  untilWeek?: number;
}

export function planMonth({ request, recipes, ingredients, startDate, keepWeeks = [], untilWeek = MONTH_WEEKS.length }: MonthPlanInput): MonthPlan {
  const weeks: WeekPlan[] = keepWeeks.slice(0, MONTH_WEEKS.length);
  let startDay = weeks.reduce((sum, w) => sum + w.days, 0);
  let pantry = weeks.at(-1)?.endPantry ?? request.pantry;

  for (let index = weeks.length; index < Math.min(untilWeek, MONTH_WEEKS.length); index++) {
    const days = MONTH_WEEKS[index]!;
    const locked: LockedMeal[] = request.locked
      .filter((l) => l.day >= startDay && l.day < startDay + days)
      .map((l) => ({ ...l, day: l.day - startDay }));
    const inWeek = (key: string) => {
      const slot = parseSlot(key);
      return slot && slot.day >= startDay && slot.day < startDay + days ? `${slot.day - startDay}:${slot.mealType}` : null;
    };
    const skipped = (request.skipped ?? []).flatMap((key) => inWeek(key) ?? []);
    const slotPeople = Object.fromEntries(
      Object.entries(request.slotPeople ?? {}).flatMap(([key, people]) => {
        const at = inWeek(key);
        return at ? [[at, people]] : [];
      }),
    );
    const plan = planMeals({
      request: {
        ...request,
        days,
        pantry,
        locked,
        skipped,
        slotPeople,
        // Abwechslung über die Wochen: was letzte Woche dran war, kommt seltener.
        recentRecipeIds: [...(request.recentRecipeIds ?? []), ...(weeks.at(-1)?.meals.map((m) => m.recipeId) ?? [])],
        seed: (request.seed ?? 42) + index,
      },
      recipes,
      ingredients,
    });
    const endPantry = remainingPantry(plan);
    weeks.push({
      ...plan,
      meals: plan.meals.map((m) => ({ ...m, day: m.day + startDay })),
      spoilageWarnings: plan.spoilageWarnings.map((w) => ({ ...w, day: w.day + startDay })),
      startDay,
      days,
      endPantry,
      people: request.people,
    });
    pantry = endPantry;
    startDay += days;
  }
  // Entfernte Plätze bleiben im Plan („… entfällt“), soweit dort kein Gericht steht; dazu die Mahlzeiten des Fragebogens,
  // damit die App beim nächsten Neuplanen erkennt, was im Tagesdialog hinzugefügt war (Backlog V4.2 Teil 3).
  const planned = new Set(weeks.flatMap((w) => w.meals.map((m) => `${m.day}:${m.mealType}`)));
  const inMonth = (key: string) => {
    const slot = parseSlot(key);
    return slot !== null && slot.day < MONTH_DAYS;
  };
  const bySlot = (a: string, b: string) => slotOrder(parseSlot(a)!) - slotOrder(parseSlot(b)!);
  const skipped = [...new Set(request.skipped ?? [])].filter((key) => inMonth(key) && !planned.has(key)).sort(bySlot);
  // Gäste bleiben mit dem Plan, auch an entfernten Plätzen und für Mahlzeiten, die erst dazukommen (Backlog V4.3); die
  // Zahl, für die ihre Woche geplant ist, ist kein Gast – in behaltenen Wochen kann das eine andere sein als die des
  // Fragebogens, in noch nicht geplanten gilt die des Fragebogens.
  const weekPeople = (key: string) => weeks[weekOfDay(parseSlot(key)!.day)]?.people ?? request.people;
  const guests = Object.entries(request.slotPeople ?? {})
    .filter(([key, people]) => inMonth(key) && people !== weekPeople(key))
    .sort(([a], [b]) => bySlot(a, b));
  return {
    startDate,
    weeks,
    mealTypes: request.mealTypes,
    ...(skipped.length > 0 ? { skipped } : {}),
    ...(guests.length > 0 ? { slotPeople: Object.fromEntries(guests) } : {}),
  };
}

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner"];

/** „Tag:Mahlzeit“ wie in `MonthPlan.skipped`. */
function parseSlot(key: string): { day: number; mealType: MealType } | null {
  const match = /^(\d{1,2}):(breakfast|lunch|dinner)$/.exec(key);
  return match ? { day: Number(match[1]), mealType: match[2] as MealType } : null;
}

const slotOrder = (slot: { day: number; mealType: MealType }) => slot.day * MEAL_TYPES.length + MEAL_TYPES.indexOf(slot.mealType);

/** Index der Woche, in der ein Tag (ab Monatsbeginn) liegt. */
export function weekOfDay(day: number): number {
  let start = 0;
  for (let i = 0; i < MONTH_WEEKS.length; i++) {
    start += MONTH_WEEKS[i]!;
    if (day < start) return i;
  }
  return MONTH_WEEKS.length - 1;
}

/** Ungenutzter Vorrat plus haltbare Reste der Einkäufe. */
function remainingPantry(plan: MealPlan): PantryItem[] {
  const amounts = new Map<string, number>();
  const add = (id: string, amount: number) => amounts.set(id, (amounts.get(id) ?? 0) + amount);
  for (const item of plan.unusedPantry) add(item.ingredientId, item.amount);
  for (const item of plan.shoppingList) if (item.durable && item.leftover > 0) add(item.ingredientId, item.leftover);
  return [...amounts].map(([ingredientId, amount]) => ({ ingredientId, amount: Math.round(amount * 10) / 10 }));
}
