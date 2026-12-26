import { addDays, daysBetween } from "./dates";
import { dayOverview } from "./dayDialog";
import { linkedLeftover, type DayEdit, type LeftoverLink, type MealSlot } from "./dayEdit";
import type { StockItem } from "./pantry";
import { splitStock, type PantryRecipe, type SplitContext } from "./pantryRecipes";
import { MEAL_TYPES, type MealType, type MonthPlan, type PantryItem, type PlannedMeal, type Recipe, type ShoppingItem } from "./types";

/*
 * Einen Vorschlag aus „Was kann ich damit kochen?“ einplanen (Backlog V5.2 Teil 3): Tag und Mahlzeit wählen, das Rezept
 * kommt wie im Tagesdialog in den Plan – an einen freien Platz dazu, an einem geplanten statt des Gerichts dort
 * (lib/dayEdit.ts: Hinzufügen bzw. Ersetzen) –, die anderen Tage bleiben, die Einkaufsliste rechnet nach. Danach sagt
 * die App, was sich auf der Einkaufsliste geändert hat, und bietet „🍳 Doppelt kochen“ an (Backlog V5.3 Teil 3b):
 * dieselbe Auswahl wie im Tagesdialog; danach nennt die Bestätigung die Reste und was für sie weggefallen ist.
 */

/** Ein Tag, für den sich ein Rezept einplanen lässt. */
export interface PlanDay {
  /** Tag ab Planbeginn. */
  day: number;
  /** Kalendertag (YYYY-MM-DD). */
  date: string;
  /** Tage ab heute: 0 heute, 1 morgen. */
  offset: number;
}

/** Die Tage ab heute bis zum Ende des Plans – beginnt er erst später, ab seinem ersten Tag. */
export function planDays(plan: MonthPlan, today: string): PlanDay[] {
  const length = plan.weeks.reduce((sum, w) => Math.max(sum, w.startDay + w.days), 0);
  const todayIndex = daysBetween(plan.startDate, today);
  const days: PlanDay[] = [];
  for (let day = Math.max(0, todayIndex); day < length; day++) days.push({ day, date: addDays(plan.startDate, day), offset: day - todayIndex });
  return days;
}

/** Eine Mahlzeit des gewählten Tages und was ein Tipp darauf tut. */
export interface RecipeSlot {
  mealType: MealType;
  /** Das Gericht dort; fehlt bei entfernten und nicht geplanten Mahlzeiten. */
  meal?: PlannedMeal;
  /** Im Tagesdialog entfernt („… entfällt“). */
  skipped: boolean;
  /** Hinzufügen an einem freien Platz, Ersetzen eines anderen Gerichts – oder nichts (`blocked`). */
  action: "add" | "replace" | null;
  /** Warum nichts geht: Das Rezept steht schon dort, das Gericht ist gegessen oder der Tag vorbei. */
  blocked?: "same" | "eaten" | "past";
}

/**
 * Frühstück, Mittag- und Abendessen eines Tages zum Einplanen eines Rezepts – wie im Tagesdialog (lib/dayDialog.ts):
 * Vergangenes und Gegessenes bleibt; wo das Rezept schon steht, ändert ein Tipp nichts. Leer, wenn der Tag nicht im Plan
 * liegt.
 */
export function recipeSlots(plan: MonthPlan, day: number, recipeId: string, ctx: { todayIndex: number; eaten: readonly string[] }): RecipeSlot[] {
  const view = dayOverview(plan, day, { ...ctx, people: 1 });
  if (!view) return [];
  return view.slots.map(({ mealType, meal, skipped, eaten }): RecipeSlot => {
    const base = { mealType, ...(meal ? { meal } : {}), skipped };
    if (view.past) return { ...base, action: null, blocked: "past" };
    if (eaten) return { ...base, action: null, blocked: "eaten" };
    if (meal?.recipeId === recipeId) return { ...base, action: null, blocked: "same" };
    return { ...base, action: meal ? "replace" : "add" };
  });
}

/**
 * Die Änderung für lib/dayEdit.ts (`applyDayEdit`, im Store `editPlanDay`); null, wenn der Platz nichts zulässt.
 * `fromStock`: Vorrat, den der Plan nicht kennt (`unknownStock`) – den kauft die Einkaufsliste nicht noch einmal.
 */
export function recipeSlotEdit(day: number, slot: RecipeSlot, recipe: Recipe, fromStock: PantryItem[] = []): DayEdit | null {
  if (!slot.action) return null;
  return { kind: slot.action, slot: { day, mealType: slot.mealType }, recipe, ...(fromStock.length > 0 ? { fromStock } : {}) };
}

/**
 * Vorrat, den der Plan nicht kennt (Backlog V5.2 Teil 3b): Was nach dem Planen in den Vorrat kam – von Hand, über den
 * Kassenbon, Reste eines früheren Plans –, kauft die Einkaufsliste beim Einplanen sonst noch einmal; sie rechnet mit dem
 * Vorrat, den der Plan beim Planen kannte. Je Zutat des Rezepts: was im freien Vorrat liegt (`splitStock` – was der Plan
 * ab heute noch braucht, bleibt verplant) und bis zum Tag `day` hält (für heute alles), ohne das, was der Plan in der
 * Woche des Tages ohnehin übrig hat (ungenutzter Vorrat, Rest der Packungen). Weiß die App nicht, ob schon eingekauft
 * ist, zählt sie den Rest der Packungen trotzdem ab – lieber einmal zu viel einkaufen als ohne Zutat dastehen. Davon
 * nimmt das Gericht höchstens, was es braucht (lib/dayEdit.ts, `PlannedMeal.fromStock`).
 */
export function unknownStock(plan: MonthPlan, day: number, recipe: Recipe, stock: readonly StockItem[], ctx: SplitContext): PantryItem[] {
  const week = plan.weeks.find((w) => day >= w.startDay && day < w.startDay + w.days);
  if (!week) return [];
  const date = addDays(plan.startDate, day);
  const { free } = splitStock(stock, plan, ctx);
  const result: PantryItem[] = [];
  for (const id of new Set(recipe.ingredients.map((ri) => ri.ingredientId))) {
    const shelfLife = ctx.ingredients.get(id)?.shelfLifeDays ?? Infinity;
    const keeps = free.filter((s) => s.ingredientId === id && (date === ctx.today || daysBetween(s.addedAt, date) <= shelfLife));
    const have = keeps.reduce((sum, s) => sum + s.amount, 0);
    const spare =
      week.unusedPantry.filter((p) => p.ingredientId === id).reduce((sum, p) => sum + p.amount, 0) +
      (week.shoppingList.find((i) => i.ingredientId === id)?.leftover ?? 0);
    const amount = Math.round((have - spare) * 10) / 10;
    if (amount > 0) result.push({ ingredientId: id, amount });
  }
  return result;
}

/**
 * „🍳 Doppelt kochen“ als Änderung für lib/dayEdit.ts (Backlog V5.3 Teil 3b) – im Tagesdialog wie nach dem Einplanen:
 * mit dem Vorrat, den der Plan nicht kennt und der noch frei ist (`unknownStock` für das Rezept des Gerichts an `slot`;
 * was das Gericht schon daraus nimmt, ist verplant). Davon nimmt das Gericht auch für die Reste (`cookDouble`).
 */
export function cookDoubleEdit(plan: MonthPlan, slot: MealSlot, target: MealSlot, stock: readonly StockItem[], ctx: SplitContext): DayEdit {
  const meal = plan.weeks.flatMap((w) => w.meals).find((m) => m.day === slot.day && m.mealType === slot.mealType);
  const recipe = meal ? ctx.recipe(meal.recipeId) : undefined;
  const fromStock = recipe ? unknownStock(plan, slot.day, recipe, stock, ctx) : [];
  return { kind: "leftovers", slot, target, ...(fromStock.length > 0 ? { fromStock } : {}) };
}

/** Eine Zeile der Einkaufsliste, die sich geändert hat: mehr (positiv) oder weniger Packungen in einer Woche. */
export interface ShoppingChange {
  /** Woche des Plans (ab 0). */
  week: number;
  ingredientId: string;
  packs: number;
  packSize: number;
  unit: ShoppingItem["unit"];
}

/**
 * Was sich auf den Einkaufslisten geändert hat – je Woche und Zutat die Packungen, die dazukommen bzw. nicht mehr nötig
 * sind. Andere Mengen bei gleichen Packungen (z. B. mehr aus dem Vorrat) zählen nicht. Nach Woche und Zutat.
 */
export function shoppingChanges(before: MonthPlan, after: MonthPlan): ShoppingChange[] {
  const changes: ShoppingChange[] = [];
  const weeks = Math.max(before.weeks.length, after.weeks.length);
  for (let week = 0; week < weeks; week++) {
    const old = new Map((before.weeks[week]?.shoppingList ?? []).map((i) => [i.ingredientId, i]));
    const now = new Map((after.weeks[week]?.shoppingList ?? []).map((i) => [i.ingredientId, i]));
    for (const ingredientId of [...new Set([...old.keys(), ...now.keys()])].sort((a, b) => a.localeCompare(b))) {
      const item = (now.get(ingredientId) ?? old.get(ingredientId))!;
      const packs = (now.get(ingredientId)?.packs ?? 0) - (old.get(ingredientId)?.packs ?? 0);
      if (packs !== 0) changes.push({ week, ingredientId, packs, packSize: item.packSize, unit: item.unit });
    }
  }
  return changes;
}

/** Das eingeplante Gericht in der Bestätigung (Backlog V5.3 Teil 3b). */
export interface PlannedDish {
  /** „🍳 Doppelt kochen“ geht – wie im Tagesdialog (`DaySlot.cookDouble`); bei doppelt gekochten ziehen die Reste um. */
  cookDouble: boolean;
  /** Doppelt gekocht: wo die Reste stehen. */
  link?: Extract<LeftoverLink, { kind: "leftovers" }>;
}

/**
 * Was die Bestätigung nach dem Einplanen zum Gericht an `slot` sagt: ob es sich doppelt kochen lässt und wo seine Reste
 * stehen. null, wenn dort inzwischen ein anderes Rezept steht (z. B. nach einem Abgleich).
 */
export function plannedDish(plan: MonthPlan, slot: MealSlot, recipeId: string, ctx: { todayIndex: number; eaten: readonly string[] }): PlannedDish | null {
  const view = dayOverview(plan, slot.day, { ...ctx, people: 1 });
  const at = view?.slots.find((s) => s.mealType === slot.mealType);
  if (!at?.meal || at.meal.recipeId !== recipeId) return null;
  return { cookDouble: at.cookDouble, ...(at.link?.kind === "leftovers" ? { link: at.link } : {}) };
}

/**
 * Was beim Einplanen samt „🍳 Doppelt kochen“ weggefallen ist: Gerichte aus dem Plan davor (`before`), an deren Platz
 * jetzt nichts oder ein anderes Rezept steht – am Platz der Reste und, wenn sie umgezogen sind, an ihrem früheren. Nicht
 * dabei: der eingeplante Platz selbst (dort sagt die Bestätigung „Statt …“) und die Reste des Gerichts, das dort stand –
 * sie gehören jetzt zum neuen Gericht. Nach Tag und Mahlzeit.
 */
export function droppedMeals(before: MonthPlan, after: MonthPlan, planned: MealSlot): PlannedMeal[] {
  const meals = (plan: MonthPlan) => plan.weeks.flatMap((w) => w.meals);
  const same = (a: MealSlot, b: MealSlot) => a.day === b.day && a.mealType === b.mealType;
  const old = meals(before).find((m) => same(m, planned));
  const oldRest = old ? linkedLeftover(before, old) : undefined;
  return meals(before)
    .filter((m) => !same(m, planned) && !(oldRest && same(m, oldRest)))
    .filter((m) => meals(after).find((n) => same(n, m))?.recipeId !== m.recipeId)
    .sort((a, b) => a.day - b.day || MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType));
}

/**
 * Was vom bald Ablaufenden eines Vorschlags (`PantryRecipe.soon`) bis zum gewählten Tag nicht mehr gut ist: `offset`
 * Tage ab heute. Überfälliges nennt der Vorschlag schon selbst („Haltbarkeit prüfen“).
 */
export function spoilsBefore(soon: PantryRecipe["soon"], offset: number): PantryRecipe["soon"] {
  return soon.filter((s) => s.daysLeft >= 0 && s.daysLeft < offset);
}

/**
 * „Im Plan ansehen“: Angaben für den Plan-Tab – der Tag als Kalendertag, weil „Neu planen“ den Planbeginn verschieben
 * kann; `open` ist bei jedem Tipp ein anderer Wert, damit der Plan denselben Tag auch ein zweites Mal öffnet.
 */
export function planDayParams(plan: MonthPlan, day: number, open: string): { date: string; open: string } {
  return { date: addDays(plan.startDate, day), open };
}

/** Liest `?date=` im Plan als Tag ab Planbeginn; null bei allem, was kein gültiger Kalendertag im Plan ist. */
export function parseDayParam(value: string | string[] | undefined, plan: MonthPlan | null): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!plan || !raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  // Ungültige Tage wie der 30. Februar rollen beim Rechnen weiter und kämen anders zurück.
  if (addDays(raw, 0) !== raw) return null;
  const day = daysBetween(plan.startDate, raw);
  const length = plan.weeks.reduce((sum, w) => Math.max(sum, w.startDay + w.days), 0);
  return day >= 0 && day < length ? day : null;
}
