import { addDays, daysBetween } from "./dates";
import { dayOverview } from "./dayDialog";
import type { DayEdit } from "./dayEdit";
import type { PantryRecipe } from "./pantryRecipes";
import type { MealType, MonthPlan, PlannedMeal, Recipe, ShoppingItem } from "./types";

/*
 * Einen Vorschlag aus „Was kann ich damit kochen?“ einplanen (Backlog V5.2 Teil 3): Tag und Mahlzeit wählen, das Rezept
 * kommt wie im Tagesdialog in den Plan – an einen freien Platz dazu, an einem geplanten statt des Gerichts dort
 * (lib/dayEdit.ts: Hinzufügen bzw. Ersetzen) –, die anderen Tage bleiben, die Einkaufsliste rechnet nach. Danach sagt
 * die App, was sich auf der Einkaufsliste geändert hat.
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

/** Die Änderung für lib/dayEdit.ts (`applyDayEdit`, im Store `editPlanDay`); null, wenn der Platz nichts zulässt. */
export function recipeSlotEdit(day: number, slot: RecipeSlot, recipe: Recipe): DayEdit | null {
  if (!slot.action) return null;
  return { kind: slot.action, slot: { day, mealType: slot.mealType }, recipe };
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
