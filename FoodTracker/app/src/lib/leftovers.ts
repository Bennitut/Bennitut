import { leftoverFits } from "../../../server/src/planner/leftovers";
import type { PlannedMeal } from "./types";

/*
 * Vorkochen und Reste (Backlog V5.3): Ein Gericht wird doppelt gekocht – für seinen Platz und für einen späteren, an dem
 * es als „Reste von …“ steht (`PlannedMeal.leftovers` bzw. `leftoverOf`; ändern lässt sich das in lib/dayEdit.ts).
 * Eingekauft, aus dem Vorrat genommen und gekocht wird alles beim Gericht; die Reste selbst brauchen nichts. Wann Reste
 * passen, gilt für App und Planer gleich (server/src/planner/leftovers.ts).
 */
export { LEFTOVER_MAX_DAYS, leftoverFits } from "../../../server/src/planner/leftovers";

/**
 * Reste, deren Gericht vor dem Plan liegt (Backlog V5.3 Teil 5): `leftoverOf.day` < 0 – etwa gestern doppelt gekocht,
 * und „Neu planen“ begann heute. Das Gericht steht nicht im Plan und ist schon gekocht; die Reste haben die Portionen, die
 * es für sie gekocht hat, und kaufen nichts ein. Nur, wenn sie dorthin passen (höchstens LEFTOVER_MAX_DAYS Tage danach),
 * Portionen haben und nicht selbst doppelt gekocht sind – sonst sind sie ein eigenes Gericht.
 */
export function leftoversBeforePlan(meal: Pick<PlannedMeal, "day" | "mealType" | "portions" | "leftovers" | "leftoverOf">): boolean {
  const source = meal.leftoverOf;
  return source !== undefined && source.day < 0 && meal.leftovers === undefined && meal.portions > 0 && leftoverFits(source, meal);
}

/**
 * Portionen, die an einem Platz gekocht werden: das Gericht samt den Resten für später. Reste werden nicht gekocht (0) –
 * danach richten sich Einkaufsliste, Vorrat und die Mengen im Rezept.
 */
export function cookedPortions(meal: Pick<PlannedMeal, "portions" | "leftovers" | "leftoverOf">): number {
  if (meal.leftoverOf) return 0;
  return meal.portions + (meal.leftovers?.portions ?? 0);
}
