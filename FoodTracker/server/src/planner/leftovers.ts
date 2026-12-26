import type { LockedMeal, MealType } from "../types.js";

/*
 * Vorkochen und Reste (Backlog V5.3): Ein Gericht wird doppelt gekocht – für seinen Platz und für einen späteren, an dem
 * es als Reste steht (`PlannedMeal.leftovers` bzw. `leftoverOf`). Eingekauft, aus dem Vorrat genommen und gekocht wird
 * alles beim Gericht; die Reste selbst brauchen nichts. In der App ändert lib/dayEdit.ts beides, der Planer plant um
 * fixierte Paare herum (`LockedMeal.leftovers` bzw. `leftoverOf`).
 */

/** So viele Tage nach dem Kochen lassen sich Reste höchstens einplanen – im Kühlschrank halten sie allgemein 2–3 Tage. */
export const LEFTOVER_MAX_DAYS = 3;

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner"];

/** Ein Platz im Plan. */
export interface MealSlot {
  day: number;
  mealType: MealType;
}

/** Ein Platz als „Tag:Mahlzeit“, wie in `MonthPlan.skipped`. */
export const slotKey = (slot: MealSlot) => `${slot.day}:${slot.mealType}`;

/** Ob Reste des Gerichts an `source` nach `target` passen: später am selben Tag oder höchstens LEFTOVER_MAX_DAYS Tage danach. */
export function leftoverFits(source: MealSlot, target: MealSlot): boolean {
  const days = target.day - source.day;
  if (days === 0) return MEAL_ORDER.indexOf(target.mealType) > MEAL_ORDER.indexOf(source.mealType);
  return days > 0 && days <= LEFTOVER_MAX_DAYS;
}

/**
 * Gültige Paare aus Gericht und Resten unter fixierten Gerichten: Das Gericht zeigt mit `leftovers` auf den Platz der
 * Reste, die Reste dort mit `leftoverOf` zurück, beide mit demselben Rezept; die Reste passen (`leftoverFits`), und keines
 * ist zugleich Gericht und Reste. Je Platz zählt das erste fixierte Gericht (wie im Planer). Ergebnis: je Platz eines
 * Gerichts („Tag:Mahlzeit“) der Platz seiner Reste.
 */
export function leftoverPairs(locked: readonly LockedMeal[]): Map<string, string> {
  const first = new Map<string, LockedMeal>();
  for (const lock of locked) if (!first.has(slotKey(lock))) first.set(slotKey(lock), lock);
  const pairs = new Map<string, string>();
  for (const [key, source] of first) {
    if (!source.leftovers || source.leftoverOf) continue;
    const target = first.get(slotKey(source.leftovers));
    if (!target?.leftoverOf || target.leftovers || slotKey(target.leftoverOf) !== key || target.recipeId !== source.recipeId) continue;
    if (leftoverFits(source, target)) pairs.set(key, slotKey(target));
  }
  return pairs;
}
