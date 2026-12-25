import { MAX_PORTION, MIN_PORTION, keepsAfterPlan, planMonth, weekOfDay, type PlanRequest } from "./catalog";
import { recipeNutrients } from "./nutrition";
import { finishReplan, mealKey, prepareReplan } from "./replan";
import {
  MAX_MEAL_PEOPLE,
  MEAL_TYPES,
  type Ingredient,
  type MealType,
  type MonthPlan,
  type Nutrients,
  type PantryItem,
  type PlannedMeal,
  type Recipe,
  type ShoppingItem,
  type WeekPlan,
} from "./types";

/*
 * Gerichte einzelner Tage ändern (Backlog V4.2): ersetzen, entfernen, hinzufügen – ohne dass sich andere Tage ändern.
 *
 * Anders als „Tauschen“ plant hier nicht der Planer neu: Die übrigen Gerichte bleiben, wie sie sind. Nachgerechnet wird
 * nur, was die Änderung betrifft – die Einkaufsliste der Woche bei den Zutaten des alten und des neuen Gerichts und, wo
 * sich dadurch ändert, was nach der Woche im Vorrat bleibt, dieselben Zutaten in den folgenden Wochen (sonst stünde dort
 * z. B. noch Reis „aus dem Vorrat“, den jetzt schon die erste Woche verbraucht). Zeilen, die die Änderung nicht betrifft,
 * bleiben genau, wie sie waren – auch abgehakte.
 *
 * Gerechnet wird wie im Planer (server/src/planner/zeroWastePlanner.ts): Rezeptmengen × Portionen plus Resteverwertung
 * der übrigen Gerichte, zuerst aus dem Vorrat zu Beginn der Woche, der Rest in ganzen Packungen. Den Vorrat zu Beginn
 * der ersten Woche speichert der Plan nicht; er folgt aus der alten Liste (aus dem Vorrat, ungenutzter Vorrat).
 */

export interface MealSlot {
  /** Tag ab Planbeginn. */
  day: number;
  mealType: MealType;
}

export interface DayEditContext {
  /** Heute als Tag ab Planbeginn: Frühere Tage bleiben, wie sie waren. */
  todayIndex: number;
  /** Gegessenes (`mealKey`, wie `eatenMeals` im Store): bleibt, wie es war. */
  eaten: readonly string[];
  /**
   * Personen aus den Einstellungen (`settings.people`) – nur für Wochen, die nicht wissen, für wie viele sie geplant
   * sind (`WeekPlan.people` fehlt bei Plänen von vor dem 25.12.2026), und Plätze ohne andere Zahl (Gäste).
   */
  people: number;
  ingredients: Map<string, Ingredient>;
  /** Rezept nach ID (Katalog, eigene und KI-Rezepte); gelöschte fehlen. */
  recipe: (id: string) => Recipe | undefined;
}

/**
 * Warum eine Änderung nicht geht: Tag nicht im Plan, Tag vorbei, schon gegessen, Platz leer bzw. belegt, keine gültige
 * Zahl von Personen, das Rezept des Gerichts gibt es nicht mehr.
 */
export type DayEditRefusal = "outside" | "past" | "eaten" | "missing" | "occupied" | "invalid" | "unknown";
export type DayEditResult = { plan: MonthPlan } | { refused: DayEditRefusal };

/**
 * Für wie viele Personen die Woche eines Tages geplant ist (`WeekPlan.people`, Backlog V4.3 Teil 3a) – ohne die Angabe
 * (Pläne von vor dem 25.12.2026) die aus den Einstellungen. Wer davon abweicht, ist Gast.
 */
export function basePeople(plan: MonthPlan, day: number, people: number): number {
  const w = weekIndex(plan, day);
  return (w >= 0 ? plan.weeks[w]!.people : undefined) ?? people;
}

/**
 * Für wie viele Personen an einem Platz gekocht wird: die Zahl, die der Plan für den Platz hat (Gäste,
 * `MonthPlan.slotPeople`), sonst die seiner Woche (`basePeople`).
 */
export function peopleAt(plan: MonthPlan, slot: MealSlot, people: number): number {
  return plan.slotPeople?.[mealKey(slot)] ?? basePeople(plan, slot.day, people);
}

/**
 * Ersetzt das Gericht an einem Platz. Das neue bekommt so viele Portionen, dass es etwa die Kalorien des alten liefert
 * (wie im Planer zwischen 0,7 und 1,5 Portionen je Person); der Tag bleibt so nah am Kalorienziel. Es ist fixiert (🔒),
 * damit es ein späteres Neuplanen nicht wieder austauscht.
 *
 * `stock`: Vorrat, den der Plan nicht kennt (Backlog V5.2 Teil 3b, lib/planRecipe.ts `unknownStock`) – davon nimmt das
 * Gericht je Zutat höchstens, was es braucht (`PlannedMeal.fromStock`), und die Einkaufsliste kauft dafür nichts ein.
 */
export function replaceMeal(plan: MonthPlan, slot: MealSlot, recipe: Recipe, ctx: DayEditContext, stock?: readonly PantryItem[]): DayEditResult {
  return editDay(plan, slot, recipe, ctx, false, stock);
}

/** Entfernt das Gericht an einem Platz; der Plan merkt sich das unter `skipped`. */
export function removeMeal(plan: MonthPlan, slot: MealSlot, ctx: DayEditContext): DayEditResult {
  return editDay(plan, slot, null, ctx);
}

/**
 * Setzt ein Rezept an einen leeren Platz – eine entfernte Mahlzeit oder eine, die sonst nicht geplant wird (z. B.
 * Frühstück für Gäste). Die Portionen je Person wie bei den übrigen Gerichten des Tages; fixiert wie beim Ersetzen,
 * `stock` wie dort.
 */
export function addMeal(plan: MonthPlan, slot: MealSlot, recipe: Recipe, ctx: DayEditContext, stock?: readonly PantryItem[]): DayEditResult {
  return editDay(plan, slot, recipe, ctx, true, stock);
}

/**
 * Für wie viele Personen an einem Platz gekocht wird (Gäste, Backlog V4.3). Jede Person bekommt dieselbe Portion wie
 * bisher: Die Portionen des Gerichts wachsen bzw. schrumpfen mit, die Kalorien je Person – und damit, was beim Abhaken
 * ins Tagebuch kommt – bleiben. Die Einkaufsliste rechnet die Zutaten des Gerichts nach wie nach einer Änderung im
 * Tagesdialog. Die Resteverwertung des Gerichts entfällt dabei: Sie war für die bisherige Menge gerechnet und könnte mit
 * der neuen eine Packung nur für die Reste kaufen lassen. Ohne Gericht am Platz (entfernt oder nicht geplant) merkt sich
 * der Plan die Zahl für eines, das dort hinzukommt. Die Zahl, für die die Woche geplant ist (`basePeople`), nimmt den
 * Platz wieder heraus. Was das Gericht aus Vorrat nimmt, den der Plan nicht kennt (`fromStock`), bleibt höchstens sein
 * neuer Bedarf – mit mehr Personen kauft die Liste den Rest.
 */
export function setMealPeople(plan: MonthPlan, slot: MealSlot, people: number, ctx: DayEditContext): DayEditResult {
  const w = weekIndex(plan, slot.day);
  if (w < 0) return { refused: "outside" };
  if (slot.day < ctx.todayIndex) return { refused: "past" };
  if (!Number.isInteger(people) || people < 1 || people > MAX_MEAL_PEOPLE) return { refused: "invalid" };
  const week = plan.weeks[w]!;
  const index = week.meals.findIndex((m) => m.day === slot.day && m.mealType === slot.mealType);
  const old = index >= 0 ? week.meals[index] : undefined;
  const key = mealKey(slot);
  if (old && ctx.eaten.includes(key)) return { refused: "eaten" };
  const recipe = old ? ctx.recipe(old.recipeId) : undefined;
  if (old && !recipe) return { refused: "unknown" };

  let weeks = plan.weeks;
  const current = peopleAt(plan, slot, ctx.people);
  if (old && recipe && people !== current) {
    const factor = old.portions / current;
    const meals = [...week.meals];
    const portions = round3(factor * people);
    const { fromStock: _, ...meal } = old;
    const fromStock = stockFor(recipe, portions, old.fromStock);
    meals[index] = {
      ...meal,
      portions,
      // Ohne Resteverwertung bleiben die Kalorien je Person genau; sonst die des Rezepts ohne die Reste.
      ...(old.extras.length > 0 ? { extras: [], nutrientsPerPortion: roundNutrients(recipeNutrients(recipe, ctx.ingredients), factor) } : {}),
      ...(fromStock.length > 0 ? { fromStock } : {}),
    };
    const dirty = new Set([...recipe.ingredients.map((ri) => ri.ingredientId), ...old.extras.map((e) => e.ingredientId)]);
    weeks = [...plan.weeks];
    const start = w > 0 ? new Map(weeks[w - 1]!.endPantry.map((p) => [p.ingredientId, p.amount])) : null;
    weeks[w] = recomputeWeek(week, meals, dirty, start, ctx.recipe, ctx.ingredients, old.extras.length > 0 ? slot.day : null);
    carryForward(weeks, w, week.endPantry, ctx.recipe, ctx.ingredients);
  }

  const slotPeople = { ...plan.slotPeople };
  if (people === basePeople(plan, slot.day, ctx.people)) delete slotPeople[key];
  else slotPeople[key] = people;
  const { slotPeople: _, ...rest } = plan;
  const keys = Object.keys(slotPeople).sort(bySlot);
  return { plan: keys.length > 0 ? { ...rest, weeks, slotPeople: Object.fromEntries(keys.map((k) => [k, slotPeople[k]!])) } : { ...rest, weeks } };
}

/**
 * Wie `setMealPeople` für alle Mahlzeiten eines Tages – auch für die, die erst dazukommen (z. B. ein Frühstück für die
 * Gäste). Gegessenes bleibt, wie es war, ebenso ein Gericht, dessen Rezept es nicht mehr gibt.
 */
export function setDayPeople(plan: MonthPlan, day: number, people: number, ctx: DayEditContext): DayEditResult {
  if (weekIndex(plan, day) < 0) return { refused: "outside" };
  if (day < ctx.todayIndex) return { refused: "past" };
  if (!Number.isInteger(people) || people < 1 || people > MAX_MEAL_PEOPLE) return { refused: "invalid" };
  let next = plan;
  for (const mealType of MEAL_TYPES) {
    const result = setMealPeople(next, { day, mealType }, people, ctx);
    if ("plan" in result) next = result.plan;
  }
  return { plan: next };
}

/**
 * Eine Änderung aus dem Tagesdialog im Plan (V4.2 Teil 2, Personen V4.3). Ersetzen und Hinzufügen können Vorrat
 * mitbringen, den der Plan nicht kennt (`fromStock`, V5.2 Teil 3b: „📅 Einplanen“).
 */
export type DayEdit =
  | { kind: "replace"; slot: MealSlot; recipe: Recipe; fromStock?: PantryItem[] }
  | { kind: "remove"; slot: MealSlot }
  | { kind: "add"; slot: MealSlot; recipe: Recipe; fromStock?: PantryItem[] }
  | { kind: "people"; slot: MealSlot; people: number }
  | { kind: "dayPeople"; day: number; people: number };

/** Wendet eine Änderung aus dem Tagesdialog an (Ersetzen, Entfernen, Hinzufügen oder Personen). */
export function applyDayEdit(plan: MonthPlan, edit: DayEdit, ctx: DayEditContext): DayEditResult {
  switch (edit.kind) {
    case "replace":
      return replaceMeal(plan, edit.slot, edit.recipe, ctx, edit.fromStock);
    case "remove":
      return removeMeal(plan, edit.slot, ctx);
    case "add":
      return addMeal(plan, edit.slot, edit.recipe, ctx, edit.fromStock);
    case "people":
      return setMealPeople(plan, edit.slot, edit.people, ctx);
    case "dayPeople":
      return setDayPeople(plan, edit.day, edit.people, ctx);
  }
}

/** Woche, in der ein Tag (ab Planbeginn) liegt; -1, wenn er nicht im Plan liegt. */
function weekIndex(plan: MonthPlan, day: number): number {
  if (!Number.isInteger(day)) return -1;
  return plan.weeks.findIndex((week) => day >= week.startDay && day < week.startDay + week.days);
}

function editDay(plan: MonthPlan, slot: MealSlot, recipe: Recipe | null, ctx: DayEditContext, add = false, stock?: readonly PantryItem[]): DayEditResult {
  const w = weekIndex(plan, slot.day);
  if (w < 0) return { refused: "outside" };
  if (slot.day < ctx.todayIndex) return { refused: "past" };
  const week = plan.weeks[w]!;
  const index = week.meals.findIndex((m) => m.day === slot.day && m.mealType === slot.mealType);
  const old = index >= 0 ? week.meals[index] : undefined;
  if (add && old) return { refused: "occupied" };
  if (!add && !old) return { refused: "missing" };
  const key = mealKey(slot);
  if (old && ctx.eaten.includes(key)) return { refused: "eaten" };

  const lookup = (id: string) => (recipe && id === recipe.id ? recipe : ctx.recipe(id));
  const meals = [...week.meals];
  let added: PlannedMeal | undefined;
  if (recipe) {
    const kcal = recipeNutrients(recipe, ctx.ingredients).kcal;
    const sameDay = week.meals.filter((m) => m.day === slot.day);
    // Portion je Person: Gäste (`MonthPlan.slotPeople`) bekommen dieselbe wie alle anderen.
    const factor = old
      ? portionFactor(old.nutrientsPerPortion.kcal / Math.max(kcal, 1))
      : portionFactor(sameDay.length > 0 ? sameDay.reduce((sum, m) => sum + m.portions / peopleAt(plan, m, ctx.people), 0) / sameDay.length : 1);
    const portions = factor * peopleAt(plan, slot, ctx.people);
    const fromStock = stockFor(recipe, portions, stock);
    added = {
      day: slot.day,
      mealType: slot.mealType,
      recipeId: recipe.id,
      recipeName: recipe.name,
      portions,
      nutrientsPerPortion: roundNutrients(recipeNutrients(recipe, ctx.ingredients), factor),
      locked: true,
      extras: [],
      ...(fromStock.length > 0 ? { fromStock } : {}),
    };
    if (old) meals[index] = added;
    else {
      const order = (m: MealSlot) => m.day * MEAL_TYPES.length + MEAL_TYPES.indexOf(m.mealType);
      const at = meals.findIndex((m) => order(m) > order(slot));
      meals.splice(at < 0 ? meals.length : at, 0, added);
    }
  } else {
    meals.splice(index, 1);
  }

  // Betroffen sind die Zutaten des alten und des neuen Gerichts; ist das alte Rezept gelöscht, alle der Woche.
  const dirty = new Set<string>();
  if (old) {
    const oldRecipe = lookup(old.recipeId);
    for (const id of oldRecipe ? oldRecipe.ingredients.map((ri) => ri.ingredientId) : week.shoppingList.map((i) => i.ingredientId)) dirty.add(id);
    for (const extra of old.extras) dirty.add(extra.ingredientId);
  }
  for (const ri of recipe?.ingredients ?? []) dirty.add(ri.ingredientId);

  const weeks = [...plan.weeks];
  const start = w > 0 ? new Map(weeks[w - 1]!.endPantry.map((p) => [p.ingredientId, p.amount])) : null;
  weeks[w] = recomputeWeek(week, meals, dirty, start, lookup, ctx.ingredients, slot.day);
  carryForward(weeks, w, week.endPantry, lookup, ctx.ingredients);

  const skipped = new Set(plan.skipped ?? []);
  if (recipe) skipped.delete(key);
  else skipped.add(key);
  const { skipped: _, ...rest } = plan;
  return { plan: skipped.size > 0 ? { ...rest, weeks, skipped: [...skipped].sort(bySlot) } : { ...rest, weeks } };
}

/**
 * Rechnet die Zeilen `dirty` einer Woche mit ihren (neuen) Gerichten nach; alles andere bleibt. `pantry`: Vorrat zu
 * Beginn der Woche – für die erste Woche (null) aus der alten Liste. `editedDay`: Tag, dessen Kalorien sich ändern.
 */
function recomputeWeek(
  old: WeekPlan,
  meals: PlannedMeal[],
  dirty: Set<string>,
  pantry: Map<string, number> | null,
  lookup: (id: string) => Recipe | undefined,
  ingredients: Map<string, Ingredient>,
  editedDay: number | null,
): WeekPlan {
  const items = new Map(old.shoppingList.map((i) => [i.ingredientId, i]));
  const unused = new Map(old.unusedPantry.map((p) => [p.ingredientId, p.amount]));
  const end = new Map(old.endPantry.map((p) => [p.ingredientId, p.amount]));
  const warnings = new Map(old.spoilageWarnings.map((s) => [s.ingredientId, s]));
  // Gerichte mit gelöschtem Rezept: Was sie brauchen, steht nur noch in der bisherigen Liste (`needed`). Ersetzt man
  // das einzige solche Gericht, rechnet die Woche wieder genau.
  const unknownBefore = old.meals.some((m) => !lookup(m.recipeId));
  const unknownNow = meals.some((m) => !lookup(m.recipeId));

  for (const id of dirty) {
    const ingredient = ingredients.get(id);
    if (!ingredient) continue;
    const before = needs(old.meals, id, lookup, old.startDay);
    const now = needs(meals, id, lookup, old.startDay);
    const item = items.get(id);
    let unknownShare = unknownBefore ? (item?.needed ?? 0) - before.base : 0;
    if (unknownShare <= 0.05) unknownShare = 0;
    const base = now.base + (unknownNow ? unknownShare : 0);
    let lastUse = now.lastUse;
    const warning = warnings.get(id);
    if (unknownNow && unknownShare > 0 && warning) lastUse = Math.max(lastUse, warning.day - old.startDay);

    const have = pantry ? (pantry.get(id) ?? 0) : startAmount(item, unused.get(id), before.base + unknownShare + before.extras);
    const total = base + now.extras;
    const toBuy = total - Math.min(have, total);
    const packs = Math.ceil(toBuy / ingredient.packSize - 1e-9);
    const leftover = packs * ingredient.packSize - toBuy;
    const durable = keepsAfterPlan(ingredient, old.days);
    let next: ShoppingItem | undefined;
    if (base > 1e-9) {
      next = {
        ingredientId: id,
        unit: ingredient.unit,
        needed: round1(base),
        fromPantry: round1(Math.min(have, base)),
        packs,
        packSize: ingredient.packSize,
        price: round2(packs * ingredient.packPrice),
        leftover: round1(leftover),
        durable,
      };
      items.set(id, next);
    } else {
      items.delete(id);
    }
    const left = have - total;
    if (left > 1e-6) unused.set(id, round1(left));
    else unused.delete(id);
    // Wie `remainingPantry` im Planer: ungenutzter Vorrat und haltbare Reste der Einkäufe.
    let carried: number | undefined = unused.get(id);
    if (next?.durable && next.leftover > 0) carried = (carried ?? 0) + next.leftover;
    if (carried !== undefined) end.set(id, round1(carried));
    else end.delete(id);
    if (next && next.packs > 0 && lastUse >= ingredient.shelfLifeDays) {
      warnings.set(id, { ingredientId: id, shelfLifeDays: ingredient.shelfLifeDays, day: lastUse + old.startDay });
    } else {
      warnings.delete(id);
    }
  }

  const shoppingList = [...items.values()].sort((a, b) => a.ingredientId.localeCompare(b.ingredientId));
  let bought = 0;
  let wasted = 0;
  for (const item of shoppingList) {
    if (item.durable) continue;
    bought += item.packs * item.packSize;
    wasted += Math.max(0, item.leftover);
  }
  const dailyKcalPerPerson = [...old.dailyKcalPerPerson];
  if (editedDay !== null) {
    dailyKcalPerPerson[editedDay - old.startDay] = Math.round(meals.filter((m) => m.day === editedDay).reduce((sum, m) => sum + m.nutrientsPerPortion.kcal, 0));
  }
  return {
    ...old,
    meals,
    shoppingList,
    totalPrice: round2(shoppingList.reduce((sum, i) => sum + i.price, 0)),
    wasteRatio: bought > 0 ? Math.round((wasted / bought) * 1000) / 1000 : 0,
    unusedPantry: [...unused].map(([ingredientId, amount]) => ({ ingredientId, amount })),
    endPantry: [...end].map(([ingredientId, amount]) => ({ ingredientId, amount })),
    spoilageWarnings: [...warnings.values()].sort((a, b) => a.ingredientId.localeCompare(b.ingredientId)),
    dailyKcalPerPerson,
  };
}

/**
 * Was die Gerichte einer Woche von einer Zutat einkaufen bzw. aus dem Vorrat des Plans nehmen: Rezeptmengen × Portionen
 * ohne das, was ein Gericht aus Vorrat nimmt, den der Plan nicht kennt (`fromStock`, höchstens sein Bedarf), dazu die
 * Resteverwertung und der letzte Tag – wie im Planer zählt ein Gericht, das die Zutat ganz aus diesem Vorrat nimmt, dafür
 * nicht.
 */
function needs(meals: PlannedMeal[], id: string, lookup: (id: string) => Recipe | undefined, startDay: number) {
  let base = 0;
  let extras = 0;
  let lastUse = -1;
  for (const meal of meals) {
    let need = 0;
    let uses = false;
    for (const ri of lookup(meal.recipeId)?.ingredients ?? []) {
      if (ri.ingredientId !== id) continue;
      need += ri.amount * meal.portions;
      uses = true;
    }
    if (uses) {
      const stock = meal.fromStock?.find((s) => s.ingredientId === id)?.amount ?? 0;
      const covered = Math.min(stock, need);
      base += need - covered;
      if (!(stock > 0 && need > 0 && covered >= need - 1e-9)) lastUse = Math.max(lastUse, meal.day - startDay);
    }
    for (const extra of meal.extras) if (extra.ingredientId === id) extras += extra.amount;
  }
  return { base, extras, lastUse };
}

/**
 * Was ein Gericht aus Vorrat, den der Plan nicht kennt, nimmt (`PlannedMeal.fromStock`): je Zutat des Rezepts höchstens
 * ihr Bedarf (Rezeptmenge × Portionen, auf eine Nachkommastelle aufgerundet – so bleibt er ganz gedeckt), in der
 * Reihenfolge des Rezepts; andere Zutaten und leere Angaben zählen nicht.
 */
function stockFor(recipe: Recipe, portions: number, stock: readonly PantryItem[] | undefined): PantryItem[] {
  const result: PantryItem[] = [];
  for (const ri of recipe.ingredients) {
    if (result.some((s) => s.ingredientId === ri.ingredientId)) continue;
    const amount = stock?.find((s) => s.ingredientId === ri.ingredientId)?.amount ?? 0;
    const need = recipe.ingredients.reduce((sum, r) => (r.ingredientId === ri.ingredientId ? sum + r.amount * portions : sum), 0);
    if (!(amount > 0) || !(need > 0)) continue;
    result.push({ ingredientId: ri.ingredientId, amount: amount < need ? amount : ceil1(need) });
  }
  return result;
}

/**
 * Vorrat einer Zutat zu Beginn der ersten Woche, aus der Liste vor der Änderung: Wurde eingekauft, kam alles aus dem
 * Vorrat, was es gab („aus dem Vorrat“); sonst reichte er für alles (`total`, mit Resteverwertung), und der Rest steht
 * unter „ungenutzt“.
 */
function startAmount(item: ShoppingItem | undefined, unused: number | undefined, total: number): number {
  if (!item) return unused ?? 0;
  if (item.packs > 0) return item.fromPantry;
  return (unused ?? 0) + total;
}

export interface WeekReplanInput {
  plan: MonthPlan;
  /** Tag ab Planbeginn, dessen Tagesdialog offen ist: Neu geplant wird seine Woche. */
  day: number;
  /** Wie beim Planen im Plan-Tab (Fragebogen, Favoriten, Bewertungen); fixierte und entfernte Plätze und Gäste kommen aus dem Plan. */
  request: Omit<PlanRequest, "days" | "locked" | "skipped" | "slotPeople">;
  /** Rezepte für den Planer (Katalog, eigene und KI-Rezepte). */
  recipes: Recipe[];
  ingredients: Map<string, Ingredient>;
  /** Heutiges Datum (YYYY-MM-DD). */
  today: string;
  /** Gegessenes (`mealKey`, wie `eatenMeals` im Store). */
  eaten: readonly string[];
  /** Rezept nach ID (Katalog, eigene und KI-Rezepte); gelöschte fehlen. */
  recipe: (id: string) => Recipe | undefined;
}

/**
 * „Rest der Woche neu berechnen“ im Tagesdialog (Backlog V4.2 Teil 3b): Der Planer plant die Woche des Tages neu, um die
 * Änderungen herum – ersetzte und hinzugefügte Gerichte sind fixiert, entfernte Mahlzeiten bleiben frei, Vergangenes und
 * Gegessenes bleibt (lib/replan.ts, wie beim Tauschen; das Startdatum auch in der ersten Woche), Plätze mit Gästen plant
 * er für deren Personen (V4.3). Die Wochen davor bleiben ganz, die danach behalten ihre Gerichte (`keepLaterWeeks`) und
 * mit dem Plan ihre Gäste.
 *
 * Die erste Woche kauft zu ihrem Beginn ein: Sie startet mit dem Vorrat, mit dem sie geplant wurde (`weekStartPantry`),
 * nicht mit dem von heute – darin fehlt schon, was an den vergangenen Tagen gekocht wurde, und der Planer würde es ein
 * zweites Mal einkaufen. Spätere Wochen beginnen wie beim Planen mit dem Rest der Vorwoche.
 */
export function replanWeek({ plan, day, request, recipes, ingredients, today, eaten, recipe }: WeekReplanInput): MonthPlan {
  const fromWeek = weekOfDay(day);
  const replan = prepareReplan({
    plan,
    fromWeek,
    keepStart: true,
    // Der Planer rechnet mit dem Vorrat des Plans: Was Gerichte aus anderem Vorrat nehmen, kauft er weiter nicht.
    fromStock: true,
    mealTypes: request.mealTypes,
    today,
    eaten,
    hasRecipe: (id) => recipe(id) !== undefined,
  });
  const month = planMonth({
    request: {
      ...request,
      ...(fromWeek === 0 && plan.weeks[0] ? { pantry: weekStartPantry(plan.weeks[0]) } : {}),
      locked: replan.locked,
      skipped: replan.skipped,
      slotPeople: replan.slotPeople,
    },
    recipes,
    ingredients,
    startDate: replan.startDate,
    keepWeeks: replan.keepWeeks,
    untilWeek: fromWeek + 1,
  });
  return finishReplan(keepLaterWeeks(month, plan, { ingredients, recipe }), replan);
}

/**
 * Hängt an die (neu) geplanten Wochen von `month` die folgenden Wochen des bisherigen Plans an: Gerichte und Portionen
 * bleiben, nachgerechnet werden wie nach einer Änderung im Tagesdialog nur die Zutaten, deren Vorrat zu Beginn einer
 * Woche sich dadurch ändert. Die Gäste dieser Wochen kommen mit aus dem bisherigen Plan – der Planer hat sie gegen die
 * Zahl im Fragebogen geprüft, die Wochen sind aber für ihre eigene Zahl geplant (`WeekPlan.people`). Beide Pläne
 * beginnen am selben Tag.
 */
export function keepLaterWeeks(month: MonthPlan, before: MonthPlan, ctx: Pick<DayEditContext, "ingredients" | "recipe">): MonthPlan {
  const last = month.weeks.length - 1;
  if (last < 0 || last + 1 >= before.weeks.length) return month;
  const weeks = [...month.weeks, ...before.weeks.slice(last + 1)];
  carryForward(weeks, last, before.weeks[last]!.endPantry, ctx.recipe, ctx.ingredients);
  const later = weeks[last + 1]!.startDay;
  const day = (key: string) => Number(key.split(":")[0]);
  const guests = [
    ...Object.entries(month.slotPeople ?? {}).filter(([key]) => day(key) < later),
    ...Object.entries(before.slotPeople ?? {}).filter(([key]) => day(key) >= later),
  ].sort(([a], [b]) => bySlot(a, b));
  const { slotPeople: _, ...rest } = month;
  return guests.length > 0 ? { ...rest, weeks, slotPeople: Object.fromEntries(guests) } : { ...rest, weeks };
}

/**
 * Was nach Woche `w` im Vorrat bleibt, ist der Vorrat zu Beginn der nächsten: Wo er sich gegenüber `oldEnd` geändert hat,
 * rechnen die folgenden Wochen dieselben Zutaten nach (sonst stünde dort z. B. noch Reis „aus dem Vorrat“, den jetzt
 * schon die Woche davor verbraucht). Ändert `weeks` ab Woche `w + 1`.
 */
function carryForward(
  weeks: WeekPlan[],
  w: number,
  oldEnd: PantryItem[],
  lookup: (id: string) => Recipe | undefined,
  ingredients: Map<string, Ingredient>,
): void {
  let carried = changedAmounts(oldEnd, weeks[w]!.endPantry);
  for (let k = w + 1; k < weeks.length && carried.size > 0; k++) {
    const before = weeks[k]!;
    const pantry = new Map(weeks[k - 1]!.endPantry.map((p) => [p.ingredientId, p.amount]));
    weeks[k] = recomputeWeek(before, before.meals, carried, pantry, lookup, ingredients, null);
    carried = changedAmounts(before.endPantry, weeks[k]!.endPantry);
  }
}

/**
 * Vorrat zu Beginn einer Woche, wie ihn der Planer bekommen hat – der Plan speichert ihn nur für die Wochen danach
 * (`endPantry` der Vorwoche). Aus der Liste wie bei `startAmount`: Wurde eingekauft, kam alles aus dem Vorrat, was es gab;
 * sonst reichte er für alles samt Resteverwertung, und der Rest steht unter „ungenutzt“.
 */
export function weekStartPantry(week: WeekPlan): PantryItem[] {
  const extras = new Map<string, number>();
  for (const meal of week.meals) for (const e of meal.extras) extras.set(e.ingredientId, (extras.get(e.ingredientId) ?? 0) + e.amount);
  const unused = new Map(week.unusedPantry.map((p) => [p.ingredientId, p.amount]));
  const items = new Map(week.shoppingList.map((i) => [i.ingredientId, i]));
  const start: PantryItem[] = [];
  for (const id of new Set([...items.keys(), ...unused.keys(), ...extras.keys()])) {
    const item = items.get(id);
    const amount = item && item.packs > 0 ? item.fromPantry : (unused.get(id) ?? 0) + (item?.needed ?? 0) + (extras.get(id) ?? 0);
    if (amount > 1e-6) start.push({ ingredientId: id, amount: round1(amount) });
  }
  return start;
}

/** Zutaten, deren Menge sich geändert hat (oder die dazugekommen bzw. weggefallen sind). */
function changedAmounts(before: { ingredientId: string; amount: number }[], after: { ingredientId: string; amount: number }[]): Set<string> {
  const old = new Map(before.map((p) => [p.ingredientId, p.amount]));
  const next = new Map(after.map((p) => [p.ingredientId, p.amount]));
  return new Set([...old.keys(), ...next.keys()].filter((id) => old.get(id) !== next.get(id)));
}

/** Portion je Person wie im Planer: zwischen 0,7 und 1,5, in Schritten von 0,05. */
function portionFactor(wanted: number): number {
  return Math.round(Math.min(MAX_PORTION, Math.max(MIN_PORTION, wanted)) * 20) / 20;
}

function roundNutrients(n: Nutrients, factor: number): Nutrients {
  return {
    kcal: Math.round(n.kcal * factor),
    protein: round1(n.protein * factor),
    carbs: round1(n.carbs * factor),
    fat: round1(n.fat * factor),
  };
}

/** Plätze („Tag:Mahlzeit“) nach Tag und Mahlzeit. */
function bySlot(a: string, b: string): number {
  const [dayA = "", mealA = ""] = a.split(":");
  const [dayB = "", mealB = ""] = b.split(":");
  return Number(dayA) - Number(dayB) || MEAL_TYPES.indexOf(mealA as MealType) - MEAL_TYPES.indexOf(mealB as MealType);
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Auf eine Nachkommastelle aufgerundet, ohne Rechenrauschen (wie im Planer). */
const ceil1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;
