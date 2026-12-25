import { MEAL_TYPES, type PlannedMeal } from "./types";

/*
 * Vorkochen und Reste (Backlog V5.3): Ein Gericht wird doppelt gekocht – für seinen Platz und für einen späteren, an dem
 * es als „Reste von …“ steht (`PlannedMeal.leftovers` bzw. `leftoverOf`; ändern lässt sich das in lib/dayEdit.ts).
 * Eingekauft, aus dem Vorrat genommen und gekocht wird alles beim Gericht; die Reste selbst brauchen nichts.
 */

/** So viele Tage nach dem Kochen lassen sich Reste höchstens einplanen – im Kühlschrank halten sie allgemein 2–3 Tage. */
export const LEFTOVER_MAX_DAYS = 3;

type Slot = Pick<PlannedMeal, "day" | "mealType">;

/**
 * Portionen, die an einem Platz gekocht werden: das Gericht samt den Resten für später. Reste werden nicht gekocht (0) –
 * danach richten sich Einkaufsliste, Vorrat und die Mengen im Rezept.
 */
export function cookedPortions(meal: Pick<PlannedMeal, "portions" | "leftovers" | "leftoverOf">): number {
  if (meal.leftoverOf) return 0;
  return meal.portions + (meal.leftovers?.portions ?? 0);
}

/** Ob Reste des Gerichts an `source` nach `target` passen: später am selben Tag oder höchstens LEFTOVER_MAX_DAYS Tage danach. */
export function leftoverFits(source: Slot, target: Slot): boolean {
  const days = target.day - source.day;
  if (days === 0) return MEAL_TYPES.indexOf(target.mealType) > MEAL_TYPES.indexOf(source.mealType);
  return days > 0 && days <= LEFTOVER_MAX_DAYS;
}
