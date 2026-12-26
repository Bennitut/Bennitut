import { MONTH_DAYS } from "./catalog";
import { daysBetween } from "./dates";
import { leftoverFits, leftoversBeforePlan } from "./leftovers";
import { MAX_MEAL_PEOPLE, type LockedMeal, type MealType, type MonthPlan, type PlannedMeal, type WeekPlan } from "./types";

/** Platz eines Gerichts im Plan („Tag:Mahlzeit“, Tag ab Planbeginn) – so stehen Gegessenes und Fixiertes im Store. */
export const mealKey = (meal: Pick<PlannedMeal, "day" | "mealType">) => `${meal.day}:${meal.mealType}`;

/** Womit der Plan-Tab den Monat (neu) plant. */
export interface Replan {
  startDate: string;
  /** Wochen vor `fromWeek`; sie bleiben, wie sie sind. */
  keepWeeks: WeekPlan[];
  /** Fixierte Gerichte für den Planer, Tage ab `startDate` – auch Vergangenes und Gegessenes aus `kept`. */
  locked: LockedMeal[];
  /** Plätze (`mealKey`, Tage ab `startDate`), die nur bleiben, weil sie vergangen oder gegessen sind: ohne 🔒. */
  kept: string[];
  /** Im Tagesdialog entfernte Plätze (`mealKey`, Tage ab `startDate`): Dort plant der Planer nichts (`PlanRequest.skipped`). */
  skipped: string[];
  /** Gäste: Personen je Platz (`mealKey`, Tage ab `startDate`), dort plant der Planer für so viele (`PlanRequest.slotPeople`). */
  slotPeople: Record<string, number>;
}

/**
 * Bereitet das Planen ab Woche `fromWeek` vor (ohne Plan: neuer Monat ab heute).
 *
 * - „Neu planen“ (Woche 0, nichts getauscht) beginnt heute. Fixierte Gerichte bleiben an ihrem Kalendertag,
 *   schon vergangene fallen weg.
 * - Tauschen und Neuplanen ab einer späteren Woche behalten das Startdatum: Das getauschte Gericht kommt genau an
 *   den gewählten Tag und wird fixiert, Gegessenes und Abgehaktes bleiben gültig.
 * - Was schon vorbei oder gegessen ist, plant der Planer nicht um: Es bleibt an seinem Kalendertag wie fixiert, zeigt
 *   danach aber kein 🔒 (`finishReplan`). Der Haken „Gegessen“ hängt am Platz – stünde dort ein anderes Gericht, wäre
 *   es plötzlich als gegessen markiert. Ausnahme ist das getauschte Gericht selbst; gibt es ein Rezept nicht mehr,
 *   plant der Planer den Platz neu, statt „Ein fixiertes Gericht gibt es nicht mehr“ zu melden.
 * - Fixierte Gerichte von Mahlzeiten, die nicht mehr geplant werden (Fragebogen geändert), fallen weg.
 * - Was im Tagesdialog geändert wurde, bleibt (Backlog V4.2 Teil 3): entfernte Mahlzeiten an ihrem Kalendertag, auch
 *   vergangene, damit der Planer sie nicht wieder auffüllt – außer der Fragebogen plant die Mahlzeit nicht mehr –, und
 *   hinzugefügte Gerichte: fixierte einer Mahlzeit, mit der der Plan nicht geplant wurde (`MonthPlan.mealTypes`; ältere
 *   Pläne ohne die Angabe: die des Fragebogens), auch wenn der Fragebogen sie nicht nennt.
 * - „Rest der Woche neu berechnen“ im Tagesdialog (`keepStart`) behält das Startdatum wie das Tauschen, auch in der
 *   ersten Woche: Die übrigen Wochen bleiben dort, wo sie sind (`replanWeek` in lib/dayEdit.ts).
 * - Gäste (`MonthPlan.slotPeople`, Backlog V4.3) bleiben an ihrem Kalendertag, auch an vergangenen Tagen – deren
 *   Gerichte plant der Planer mit, für ihre Personen – und an Plätzen ohne Gericht: Kommt dort eines dazu, ist es für
 *   die Gäste (wie im Tagesdialog).
 * - Was ein Gericht aus Vorrat nimmt, den der Plan nicht kennt (`PlannedMeal.fromStock`, Backlog V5.2 Teil 3b), geht mit
 *   `fromStock` an den Planer – nur, wenn er mit dem Vorrat des Plans rechnet (ab einer späteren Woche mit dem Rest der
 *   Vorwoche, „Rest der Woche neu berechnen“ mit `weekStartPantry`). Plant er ab der ersten Woche mit dem Vorrat von
 *   heute, kennt er diesen Vorrat schon; mitgegeben zählte er doppelt.
 * - Doppelt gekochte Gerichte und ihre Reste (Backlog V5.3) gehen als Paar an den Planer (`LockedMeal.leftovers` bzw.
 *   `leftoverOf`), wenn beide im neuen Plan noch da sind, aufeinander zeigen und eines von beiden bleibt (fixiert, vorbei
 *   oder gegessen) – auch über eine Wochengrenze und an ihren Kalendertagen, wenn der Plan heute beginnt. Paare, die der
 *   Planer mit „Reste einplanen“ selbst bildet (V5.3 Teil 4), haben kein 🔒: Ist das Gericht schon vorbei oder gegessen,
 *   bleiben seine Reste bei ihm (beide ohne 🔒); kommen beide noch, plant er sie neu. Fällt eines von beiden weg
 *   (getauscht, Mahlzeit nicht mehr im Fragebogen), plant der Planer den anderen Platz wie üblich: Das Gericht bleibt
 *   fixiert und kocht nur für sich; Reste waren nur wegen ihres Gerichts fixiert – ihr Platz ist frei, außer er ist vorbei
 *   oder gegessen (dann bleibt das Gericht ohne 🔒).
 * - Beginnt „Neu planen“ heute und liegt das Gericht davor (gestern bzw. bis drei Tage davor, V5.3 Teil 5), ist es
 *   gekocht – mit oder ohne Haken „Gegessen“, wie alles Vergangene im Plan: Seine Reste bleiben Reste, mit den Portionen,
 *   die es für sie gekocht hat (`LockedMeal.leftoverOf.portions`, Tag des Gerichts vor dem Plan), und kaufen nichts ein.
 *   Ebenso Reste, deren Gericht schon vor dem bisherigen Plan lag (lib/leftovers.ts `leftoversBeforePlan`). Ihr 🔒
 *   behalten sie, wie sie es hatten. Wer nicht gekocht hat, ersetzt sie im Tagesdialog oder tauscht sie.
 */
export function prepareReplan({
  plan,
  fromWeek,
  swapped,
  keepStart = false,
  fromStock = false,
  mealTypes,
  today,
  eaten,
  hasRecipe,
}: {
  plan: MonthPlan | null;
  fromWeek: number;
  /** Beim Tauschen: das gewählte Rezept an seinem Platz (Tag ab Beginn des bisherigen Plans). */
  swapped?: LockedMeal;
  /** Das Startdatum bleibt, auch wenn nichts getauscht wird und ab der ersten Woche geplant wird. */
  keepStart?: boolean;
  /** Fixierte Gerichte mit ihrem Vorrat, den der Plan nicht kennt (`LockedMeal.fromStock`); sonst ohne. */
  fromStock?: boolean;
  mealTypes: MealType[];
  /** Heutiges Datum (YYYY-MM-DD). */
  today: string;
  /** Gegessenes im bisherigen Plan (`mealKey`, wie `eatenMeals` im Store). */
  eaten: readonly string[];
  /** Ob es das Rezept noch gibt (Katalog, eigene und KI-Rezepte). */
  hasRecipe: (recipeId: string) => boolean;
}): Replan {
  if (!plan) return { startDate: today, keepWeeks: [], locked: swapped ? [swapped] : [], kept: [], skipped: [], slotPeople: {} };
  const startDate = fromWeek > 0 || swapped || keepStart || plan.startDate === today ? plan.startDate : today;
  const shift = daysBetween(plan.startDate, startDate);
  const todayIndex = daysBetween(plan.startDate, today);
  const keepWeeks = fromWeek > 0 ? plan.weeks.slice(0, fromWeek) : [];
  // Ab hier plant der Planer neu; davor bleiben die Wochen ganz.
  const fromDay = keepWeeks.reduce((sum, w) => sum + w.days, 0);
  const isKept = (m: PlannedMeal) => !m.locked && m.day >= fromDay && (m.day < todayIndex || eaten.includes(mealKey(m))) && hasRecipe(m.recipeId);
  const planned = plan.mealTypes ?? mealTypes;
  const isAdded = (m: PlannedMeal) => m.locked && !planned.includes(m.mealType);
  const inMonth = (day: number) => day >= 0 && day < MONTH_DAYS;
  /** Ein Platz des bisherigen Plans im neuen. */
  const shifted = (slot: Pick<PlannedMeal, "day" | "mealType">) => ({ day: slot.day - shift, mealType: slot.mealType });
  // Was bleiben kann: Die Mahlzeit wird noch geplant (oder war hinzugefügt), ist nicht getauscht und liegt im neuen Monat.
  const candidates = plan.weeks
    .flatMap((w) => w.meals)
    .filter((m) => mealTypes.includes(m.mealType) || isAdded(m))
    .filter((m) => !(swapped && m.day === swapped.day && m.mealType === swapped.mealType))
    .filter((m) => inMonth(m.day - shift));
  const stays = (m: PlannedMeal) => m.locked || isKept(m);
  const bySlot = new Map(candidates.map((m) => [mealKey(m), m]));
  const oldSlots = new Map(plan.weeks.flatMap((w) => w.meals).map((m) => [mealKey(m), m]));
  /**
   * Reste, deren Gericht vor dem neuen Plan liegt (V5.3 Teil 5): die Portionen, die es für sie gekocht hat – aus dem
   * bisherigen Plan nur, wenn es mit demselben Rezept auf sie zeigt und sie dorthin passen. Sonst undefined.
   */
  const cookedBefore = (m: PlannedMeal): number | undefined => {
    const of = m.leftoverOf;
    if (!of || of.day - shift >= 0 || !hasRecipe(m.recipeId)) return undefined;
    if (of.day < 0) return leftoversBeforePlan(m) ? m.portions : undefined;
    const source = oldSlots.get(mealKey(of));
    const target = source?.leftovers;
    if (!source || !target || source.leftoverOf || m.leftovers || source.recipeId !== m.recipeId || mealKey(target) !== mealKey(m)) return undefined;
    return leftoverFits(source, m) && target.portions > 0 ? target.portions : undefined;
  };
  /**
   * Das andere Gericht eines Paars aus Gericht und Resten – nur, wenn beide noch da sind, aufeinander zeigen und eines von
   * beiden bleibt (fixiert, vorbei oder gegessen): Dann bleibt das andere bei ihm. Paare des Planers („Reste einplanen“,
   * V5.3 Teil 4) haben kein 🔒 – kommen beide noch, plant er sie neu.
   */
  const partner = (m: PlannedMeal): PlannedMeal | undefined => {
    const other = m.leftovers ? bySlot.get(mealKey(m.leftovers)) : m.leftoverOf ? bySlot.get(mealKey(m.leftoverOf)) : undefined;
    if (!other || other.recipeId !== m.recipeId || !(stays(m) || stays(other))) return undefined;
    const [source, rest] = m.leftovers ? [m, other] : [other, m];
    const linked =
      !source.leftoverOf && !rest.leftovers && source.leftovers && rest.leftoverOf && mealKey(source.leftovers) === mealKey(rest) && mealKey(rest.leftoverOf) === mealKey(source);
    return linked && leftoverFits(source, rest) ? other : undefined;
  };
  const fixed = candidates.flatMap((m) => {
    const cooked = cookedBefore(m);
    if (cooked !== undefined) {
      const rest: LockedMeal = { ...shifted(m), recipeId: m.recipeId, leftoverOf: { ...shifted(m.leftoverOf!), portions: cooked } };
      return [{ meal: rest, kept: !m.locked }];
    }
    const paired = partner(m) !== undefined;
    // Reste ohne ihr Gericht: wie ein Gericht ohne 🔒 – sie bleiben nur, wenn sie vorbei oder gegessen sind.
    const alone = !paired && m.leftoverOf !== undefined;
    if (!(paired || (alone ? isKept({ ...m, locked: false }) : stays(m)))) return [];
    const link = paired ? (m.leftovers ? { leftovers: shifted(m.leftovers) } : { leftoverOf: shifted(m.leftoverOf!) }) : {};
    const meal: LockedMeal = {
      ...shifted(m),
      recipeId: m.recipeId,
      ...(fromStock && m.fromStock && m.fromStock.length > 0 ? { fromStock: m.fromStock } : {}),
      ...link,
    };
    return [{ meal, kept: alone || !m.locked }];
  });
  const locked = fixed.map(({ meal }) => meal);
  if (swapped) locked.push(swapped);
  /** Ein Platz („Tag:Mahlzeit“) des bisherigen Plans im neuen, sofern er im Monat liegt. */
  const moved = (key: string) => {
    const match = /^(\d+):(breakfast|lunch|dinner)$/.exec(key);
    if (!match) return null;
    const slot = { day: Number(match[1]) - shift, mealType: match[2] as MealType };
    return inMonth(slot.day) ? slot : null;
  };
  const skipped = (plan.skipped ?? []).flatMap((key) => {
    const slot = moved(key);
    return slot && mealTypes.includes(slot.mealType) ? [mealKey(slot)] : [];
  });
  const slotPeople = Object.fromEntries(
    Object.entries(plan.slotPeople ?? {}).flatMap(([key, people]) => {
      const slot = moved(key);
      return slot && Number.isInteger(people) && people >= 1 && people <= MAX_MEAL_PEOPLE ? [[mealKey(slot), people]] : [];
    }),
  );
  return { startDate, keepWeeks, locked, kept: fixed.filter((f) => f.kept).map(({ meal }) => mealKey(meal)), skipped, slotPeople };
}

/** Nach dem Planen: Was nur geblieben ist, weil es vergangen oder gegessen war, zeigt kein 🔒 (der Planer setzt es). */
export function finishReplan(month: MonthPlan, { kept }: Pick<Replan, "kept">): MonthPlan {
  if (kept.length === 0) return month;
  const unlock = new Set(kept);
  return {
    ...month,
    weeks: month.weeks.map((w) => ({ ...w, meals: w.meals.map((m) => (m.locked && unlock.has(mealKey(m)) ? { ...m, locked: false } : m)) })),
  };
}

/**
 * Der Haken „Gegessen“ im neuen Plan: Er bleibt beim Gericht – gleicher Kalendertag, gleiche Mahlzeit, gleiches
 * Rezept –, auch wenn der neue Plan heute beginnt und die Tage deshalb anders zählen. Steht dort ein anderes Gericht
 * oder liegt der Tag vor dem neuen Plan, fällt er weg (was gegessen wurde, steht im Tagebuch).
 */
export function carryEaten(before: MonthPlan | null, after: MonthPlan, eaten: readonly string[]): string[] {
  if (!before) return [];
  const shift = daysBetween(before.startDate, after.startDate);
  const recipes = (plan: MonthPlan) => new Map(plan.weeks.flatMap((w) => w.meals).map((m) => [mealKey(m), m.recipeId]));
  const old = recipes(before);
  const next = recipes(after);
  const carried = new Set<string>();
  for (const key of eaten) {
    const match = /^(\d+):(.+)$/.exec(key);
    const recipeId = old.get(key);
    if (!match || recipeId === undefined) continue;
    const moved = mealKey({ day: Number(match[1]) - shift, mealType: match[2] as MealType });
    if (next.get(moved) === recipeId) carried.add(moved);
  }
  return [...carried];
}
