import { MAX_PORTION, MIN_PORTION, keepsAfterPlan, planMonth, weekOfDay, type PlanRequest } from "./catalog";
import { cookedPortions, leftoverFits, leftoversBeforePlan } from "./leftovers";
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
 *
 * Doppelt gekocht (Backlog V5.3, `cookDouble`): Ein Gericht kocht für Reste an einem späteren Platz mit und kauft dafür
 * ein, auch wenn die Reste in der nächsten Woche stehen; die Reste kaufen nichts. Ändert sich eines von beiden, passt
 * sich das andere an: Entfernen nimmt die Reste mit, Ersetzen kocht das neue Gericht doppelt, Gäste bei den Resten
 * lassen das Gericht mehr kochen; ersetzte oder entfernte Reste lassen es nur noch für sich kochen. Nach dem Neuplanen
 * hält `linkLeftovers` beide stimmig (V5.3 Teil 2).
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
 * neuer Bedarf – mit mehr Personen kauft die Liste den Rest. Stehen am Platz Reste (Backlog V5.3), kocht das Gericht, von
 * dem sie sind, für die neue Zahl mit; Gäste bei einem doppelt gekochten Gericht ändern seine Reste nicht. Liegt das
 * Gericht vor dem Plan (V5.3 Teil 5), ist es schon gekocht: Alle am Platz teilen sich seine Reste, die Portion je Person
 * ändert sich – wie im Planer.
 */
export function setMealPeople(plan: MonthPlan, slot: MealSlot, people: number, ctx: DayEditContext): DayEditResult {
  const w = weekIndex(plan, slot.day);
  if (w < 0) return { refused: "outside" };
  if (slot.day < ctx.todayIndex) return { refused: "past" };
  if (!Number.isInteger(people) || people < 1 || people > MAX_MEAL_PEOPLE) return { refused: "invalid" };
  const old = mealAt(plan, slot);
  const key = mealKey(slot);
  if (old && ctx.eaten.includes(key)) return { refused: "eaten" };
  const recipe = old ? ctx.recipe(old.recipeId) : undefined;
  if (old && !recipe) return { refused: "unknown" };

  const changes: Changes = new Map();
  const current = peopleAt(plan, slot, ctx.people);
  if (old && recipe && people !== current) {
    const factor = old.portions / current;
    const portions = round3(factor * people);
    if (leftoversBeforePlan(old)) {
      // Das Gericht liegt vor dem Plan und ist gekocht (V5.3 Teil 5): Alle teilen sich, was es für die Reste gekocht hat.
      setSlot(plan, changes, slot, { ...old, nutrientsPerPortion: roundNutrients(recipeNutrients(recipe, ctx.ingredients), old.portions / people) }, ctx.recipe);
    } else if (old.leftoverOf) {
      setSlot(plan, changes, slot, { ...old, portions }, ctx.recipe);
      const source = linkedSource(plan, old);
      if (source?.leftovers) setSlot(plan, changes, source, { ...source, leftovers: { ...source.leftovers, portions } }, ctx.recipe);
    } else {
      const { fromStock: _, ...meal } = old;
      const fromStock = stockFor(recipe, portions + (old.leftovers?.portions ?? 0), old.fromStock);
      const next: PlannedMeal = {
        ...meal,
        portions,
        // Ohne Resteverwertung bleiben die Kalorien je Person genau; sonst die des Rezepts ohne die Reste.
        ...(old.extras.length > 0 ? { extras: [], nutrientsPerPortion: roundNutrients(recipeNutrients(recipe, ctx.ingredients), factor) } : {}),
        ...(fromStock.length > 0 ? { fromStock } : {}),
      };
      setSlot(plan, changes, slot, next, ctx.recipe);
    }
  }
  const weeks = applyChanges(plan, changes, ctx.recipe, ctx.ingredients);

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
 * Doppelt kochen (Backlog V5.3): Das Gericht an `slot` wird zugleich für `target` gekocht. Dort steht es dann als Reste
 * (`PlannedMeal.leftoverOf`) – mit derselben Portion je Person für alle, die dort essen – und kauft nichts ein; das
 * Gericht merkt sich die Portionen der Reste (`leftovers`), und die Einkaufsliste kauft sie bei ihm mit ein, auch über
 * eine Wochengrenze. Ein Gericht am Platz der Reste fällt weg; hatte das Gericht schon Reste an einem anderen Platz,
 * ziehen sie um, und der alte Platz bleibt frei (`skipped`). Beide sind fixiert, damit ein späteres Neuplanen sie nicht
 * austauscht. Die Resteverwertung des Gerichts entfällt wie bei Gästen (`setMealPeople`): Sie war für die bisherige Menge
 * gerechnet. Dieselben Reste noch einmal ändern nichts.
 *
 * Nicht möglich bei einem vergangenen (`past`), gegessenen (`eaten`) oder gelöschten Gericht (`unknown`) und bei Resten
 * selbst (`invalid`), wenn die Reste nicht später oder mehr als LEFTOVER_MAX_DAYS Tage danach kämen (`invalid`,
 * lib/leftovers.ts) oder dort schon gegessen ist (`eaten`), und wenn am Platz der Reste schon Reste stehen oder ein
 * Gericht mit eigenen Resten (`occupied`).
 *
 * `stock` (Backlog V5.3 Teil 3b): Vorrat, den der Plan nicht kennt und der noch frei ist (lib/planRecipe.ts
 * `unknownStock` mit dem Plan, in dem das Gericht steht) – dazu, was das Gericht schon daraus nimmt (`fromStock`). Davon
 * nimmt es für beide Mahlzeiten je Zutat höchstens, was es braucht. Ohne die Angabe behält es seinen Vorrat, und für die
 * Reste kauft die Einkaufsliste den Rest.
 */
export function cookDouble(plan: MonthPlan, slot: MealSlot, target: MealSlot, ctx: DayEditContext, stock?: readonly PantryItem[]): DayEditResult {
  if (weekIndex(plan, slot.day) < 0) return { refused: "outside" };
  if (slot.day < ctx.todayIndex) return { refused: "past" };
  const source = mealAt(plan, slot);
  if (!source) return { refused: "missing" };
  if (ctx.eaten.includes(mealKey(slot))) return { refused: "eaten" };
  if (source.leftoverOf) return { refused: "invalid" };
  const recipe = ctx.recipe(source.recipeId);
  if (!recipe) return { refused: "unknown" };
  if (weekIndex(plan, target.day) < 0) return { refused: "outside" };
  if (!leftoverFits(slot, target)) return { refused: "invalid" };
  if (ctx.eaten.includes(mealKey(target))) return { refused: "eaten" };
  const before = linkedLeftover(plan, source);
  if (before && before.day === target.day && before.mealType === target.mealType) return { plan };
  if (before && ctx.eaten.includes(mealKey(before))) return { refused: "eaten" };
  const occupant = mealAt(plan, target);
  if (occupant?.leftovers || occupant?.leftoverOf) return { refused: "occupied" };

  const people = peopleAt(plan, slot, ctx.people);
  const targetPeople = peopleAt(plan, target, ctx.people);
  const factor = source.portions / people;
  // Bei gleich vielen Personen genau so viel wie beim Gericht, ohne Rundung.
  const portions = targetPeople === people ? source.portions : round3(factor * targetPeople);
  const nutrientsPerPortion = source.extras.length > 0 ? roundNutrients(recipeNutrients(recipe, ctx.ingredients), factor) : source.nutrientsPerPortion;
  const changes: Changes = new Map();
  const skipped = new Set(plan.skipped ?? []);
  if (before) {
    setSlot(plan, changes, before, null, ctx.recipe);
    skipped.add(mealKey(before));
  }
  const leftovers = { day: target.day, mealType: target.mealType, portions };
  const { fromStock: kept, ...dish } = source;
  const fromStock = stock ? stockFor(recipe, source.portions + portions, mergeStock(kept, stock)) : (kept ?? []);
  setSlot(plan, changes, slot, { ...dish, nutrientsPerPortion, locked: true, extras: [], leftovers, ...(fromStock.length > 0 ? { fromStock } : {}) }, ctx.recipe);
  const rest: PlannedMeal = {
    day: target.day,
    mealType: target.mealType,
    recipeId: source.recipeId,
    recipeName: source.recipeName,
    portions,
    nutrientsPerPortion,
    locked: true,
    extras: [],
    leftoverOf: { day: slot.day, mealType: slot.mealType },
  };
  setSlot(plan, changes, target, rest, ctx.recipe);
  skipped.delete(mealKey(target));
  return { plan: withWeeks(plan, applyChanges(plan, changes, ctx.recipe, ctx.ingredients), skipped) };
}

/**
 * Eine Änderung aus dem Tagesdialog im Plan (V4.2 Teil 2, Personen V4.3). Ersetzen und Hinzufügen können Vorrat
 * mitbringen, den der Plan nicht kennt (`fromStock`, V5.2 Teil 3b: „📅 Einplanen“); „Doppelt kochen“ legt Reste an einen
 * späteren Platz (V5.3) und kann Vorrat mitbringen, der noch frei ist (`fromStock`, V5.3 Teil 3b; `cookDouble`).
 */
export type DayEdit =
  | { kind: "replace"; slot: MealSlot; recipe: Recipe; fromStock?: PantryItem[] }
  | { kind: "remove"; slot: MealSlot }
  | { kind: "add"; slot: MealSlot; recipe: Recipe; fromStock?: PantryItem[] }
  | { kind: "people"; slot: MealSlot; people: number }
  | { kind: "dayPeople"; day: number; people: number }
  | { kind: "leftovers"; slot: MealSlot; target: MealSlot; fromStock?: PantryItem[] };

/** Wendet eine Änderung aus dem Tagesdialog an (Ersetzen, Entfernen, Hinzufügen, Personen oder Doppelt kochen). */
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
    case "leftovers":
      return cookDouble(plan, edit.slot, edit.target, ctx, edit.fromStock);
  }
}

/** Woche, in der ein Tag (ab Planbeginn) liegt; -1, wenn er nicht im Plan liegt. */
function weekIndex(plan: MonthPlan, day: number): number {
  if (!Number.isInteger(day)) return -1;
  return plan.weeks.findIndex((week) => day >= week.startDay && day < week.startDay + week.days);
}

/** Das Gericht an einem Platz, falls dort eines steht. */
function mealAt(plan: MonthPlan, slot: MealSlot): PlannedMeal | undefined {
  const w = weekIndex(plan, slot.day);
  return w < 0 ? undefined : plan.weeks[w]!.meals.find((m) => m.day === slot.day && m.mealType === slot.mealType);
}

/** Die Reste eines doppelt gekochten Gerichts (Backlog V5.3) – nur, wenn sie auf das Gericht zurückzeigen. */
export function linkedLeftover(plan: MonthPlan, meal: PlannedMeal): PlannedMeal | undefined {
  const rest = meal.leftovers ? mealAt(plan, meal.leftovers) : undefined;
  return rest?.leftoverOf && rest.leftoverOf.day === meal.day && rest.leftoverOf.mealType === meal.mealType ? rest : undefined;
}

/**
 * Wozu ein Gericht gehört (Backlog V5.3 Teil 3, für Plan, „Heute“, Tagesdialog und Rezept): ein doppelt gekochtes
 * Gericht zu seinen Resten (wann sie kommen und wie viele Portionen es dafür mitkocht), Reste zu ihrem Gericht. Nur bei
 * einem gültigen Paar – beide zeigen aufeinander und haben dasselbe Rezept –, sonst null.
 */
export type LeftoverLink = ({ kind: "leftovers"; portions: number } | { kind: "leftoverOf" }) & MealSlot;

export function leftoverLink(plan: MonthPlan, meal: PlannedMeal): LeftoverLink | null {
  const rest = linkedLeftover(plan, meal);
  if (meal.leftovers && rest?.recipeId === meal.recipeId) {
    return { kind: "leftovers", day: rest.day, mealType: rest.mealType, portions: meal.leftovers.portions };
  }
  const source = linkedSource(plan, meal);
  if (meal.leftoverOf && source?.recipeId === meal.recipeId) return { kind: "leftoverOf", day: source.day, mealType: source.mealType };
  // Das Gericht liegt vor dem Plan (V5.3 Teil 5): Tag vor dem Plan (< 0) und Mahlzeit, gekocht ist es schon.
  if (meal.leftoverOf && leftoversBeforePlan(meal)) return { kind: "leftoverOf", day: meal.leftoverOf.day, mealType: meal.leftoverOf.mealType };
  return null;
}

/** Das Gericht, von dem Reste sind (Backlog V5.3) – nur, wenn es auf sie zeigt. */
function linkedSource(plan: MonthPlan, meal: PlannedMeal): PlannedMeal | undefined {
  const source = meal.leftoverOf ? mealAt(plan, meal.leftoverOf) : undefined;
  return source?.leftovers && source.leftovers.day === meal.day && source.leftovers.mealType === meal.mealType ? source : undefined;
}

function editDay(plan: MonthPlan, slot: MealSlot, recipe: Recipe | null, ctx: DayEditContext, add = false, stock?: readonly PantryItem[]): DayEditResult {
  const w = weekIndex(plan, slot.day);
  if (w < 0) return { refused: "outside" };
  if (slot.day < ctx.todayIndex) return { refused: "past" };
  const old = mealAt(plan, slot);
  if (add && old) return { refused: "occupied" };
  if (!add && !old) return { refused: "missing" };
  const key = mealKey(slot);
  if (old && ctx.eaten.includes(key)) return { refused: "eaten" };
  // Ein doppelt gekochtes Gericht, dessen Reste schon gegessen sind, bleibt, wie es war.
  const leftover = old ? linkedLeftover(plan, old) : undefined;
  if (leftover && ctx.eaten.includes(mealKey(leftover))) return { refused: "eaten" };

  const lookup = (id: string) => (recipe && id === recipe.id ? recipe : ctx.recipe(id));
  const changes: Changes = new Map();
  const skipped = new Set(plan.skipped ?? []);
  if (recipe) {
    const kcal = recipeNutrients(recipe, ctx.ingredients).kcal;
    const sameDay = plan.weeks[w]!.meals.filter((m) => m.day === slot.day);
    // Portion je Person: Gäste (`MonthPlan.slotPeople`) bekommen dieselbe wie alle anderen.
    const factor = old
      ? portionFactor(old.nutrientsPerPortion.kcal / Math.max(kcal, 1))
      : portionFactor(sameDay.length > 0 ? sameDay.reduce((sum, m) => sum + m.portions / peopleAt(plan, m, ctx.people), 0) / sameDay.length : 1);
    const portions = factor * peopleAt(plan, slot, ctx.people);
    const nutrientsPerPortion = roundNutrients(recipeNutrients(recipe, ctx.ingredients), factor);
    // Die Reste des alten Gerichts sind jetzt vom neuen: Es kocht für sie mit.
    const leftovers = leftover && { day: leftover.day, mealType: leftover.mealType, portions: factor * peopleAt(plan, leftover, ctx.people) };
    const fromStock = stockFor(recipe, portions + (leftovers ? leftovers.portions : 0), stock);
    const added: PlannedMeal = {
      day: slot.day,
      mealType: slot.mealType,
      recipeId: recipe.id,
      recipeName: recipe.name,
      portions,
      nutrientsPerPortion,
      locked: true,
      extras: [],
      ...(leftovers ? { leftovers } : {}),
      ...(fromStock.length > 0 ? { fromStock } : {}),
    };
    setSlot(plan, changes, slot, added, lookup);
    if (leftover && leftovers) {
      setSlot(plan, changes, leftover, { ...leftover, recipeId: recipe.id, recipeName: recipe.name, portions: leftovers.portions, nutrientsPerPortion }, lookup);
    }
    skipped.delete(key);
  } else {
    setSlot(plan, changes, slot, null, lookup);
    skipped.add(key);
    // Mit dem Gericht entfallen seine Reste.
    if (leftover) {
      setSlot(plan, changes, leftover, null, lookup);
      skipped.add(mealKey(leftover));
    }
  }
  // Standen hier Reste, kocht das Gericht, von dem sie sind, nicht mehr für sie mit.
  const source = old ? linkedSource(plan, old) : undefined;
  if (source) {
    const { leftovers: _, ...rest } = source;
    setSlot(plan, changes, source, rest, lookup);
  }
  return { plan: withWeeks(plan, applyChanges(plan, changes, lookup, ctx.ingredients), skipped) };
}

/**
 * Hält Gericht und Reste (Backlog V5.3) nach dem Neuplanen stimmig – auch in Wochen, die dabei blieben (`keepWeeks`,
 * `keepLaterWeeks`): Zeigen beide aufeinander, bekommen die Reste, was ihr Gericht jetzt für sie kocht (Portionen und
 * Kalorien je Person wie beim Gericht). Zeigt eines ins Leere – sein Gegenstück ist getauscht, vorbei oder fällt mit
 * seiner Mahlzeit weg –, ist es ein eigenes Gericht: Das Gericht kocht nur noch für sich, die Reste kaufen selbst ein. Die
 * Einkaufsliste rechnet nach wie nach einer Änderung im Tagesdialog. Ohne solche Fälle derselbe Plan. Reste, deren
 * Gericht vor dem Plan liegt (V5.3 Teil 5, lib/leftovers.ts `leftoversBeforePlan`), bleiben, wie sie sind: Gekocht ist
 * es schon.
 */
export function linkLeftovers(plan: MonthPlan, ctx: Pick<DayEditContext, "ingredients" | "recipe">): MonthPlan {
  const changes: Changes = new Map();
  for (const meal of plan.weeks.flatMap((w) => w.meals)) {
    if (leftoversBeforePlan(meal)) continue;
    if (meal.leftovers) {
      const rest = linkedLeftover(plan, meal);
      if (!rest || rest.recipeId !== meal.recipeId) {
        const { leftovers: _, ...own } = meal;
        setSlot(plan, changes, meal, own, ctx.recipe);
      } else if (rest.portions !== meal.leftovers.portions || rest.recipeName !== meal.recipeName || !sameNutrients(rest.nutrientsPerPortion, meal.nutrientsPerPortion)) {
        const { portions } = meal.leftovers;
        setSlot(plan, changes, rest, { ...rest, recipeName: meal.recipeName, portions, nutrientsPerPortion: meal.nutrientsPerPortion }, ctx.recipe);
      }
    } else if (meal.leftoverOf) {
      const source = linkedSource(plan, meal);
      if (!source || source.recipeId !== meal.recipeId) {
        const { leftoverOf: _, ...own } = meal;
        setSlot(plan, changes, meal, own, ctx.recipe);
      }
    }
  }
  return changes.size === 0 ? plan : { ...plan, weeks: applyChanges(plan, changes, ctx.recipe, ctx.ingredients) };
}

const sameNutrients = (a: Nutrients, b: Nutrients) => a.kcal === b.kcal && a.protein === b.protein && a.carbs === b.carbs && a.fat === b.fat;

/** Der Plan mit neuen Wochen und den entfernten Plätzen `skipped` (ohne welche fällt die Angabe weg). */
function withWeeks(plan: MonthPlan, weeks: WeekPlan[], skipped: ReadonlySet<string>): MonthPlan {
  const { skipped: _, ...rest } = plan;
  return skipped.size > 0 ? { ...rest, weeks, skipped: [...skipped].sort(bySlot) } : { ...rest, weeks };
}

/** Die geänderten Gerichte einer Woche: welche Zeilen der Einkaufsliste nachzurechnen sind und welche Tage (Kalorien). */
interface WeekChange {
  meals: PlannedMeal[];
  dirty: Set<string>;
  days: Set<number>;
}

/** Gesammelte Änderungen je Woche (Index in `MonthPlan.weeks`); `applyChanges` rechnet sie in einem Durchgang nach. */
type Changes = Map<number, WeekChange>;

/**
 * Setzt das Gericht an einem Platz (null: entfernt) und merkt sich, was nachzurechnen ist: die Zutaten des alten und des
 * neuen Gerichts, soweit dort gekocht wird – Reste kaufen nichts ein; ist das alte Rezept gelöscht, alle der Woche –,
 * samt Resteverwertung, und den Tag, wenn sich seine Kalorien ändern könnten.
 */
function setSlot(plan: MonthPlan, changes: Changes, slot: MealSlot, next: PlannedMeal | null, lookup: (id: string) => Recipe | undefined): void {
  const w = weekIndex(plan, slot.day);
  const week = plan.weeks[w]!;
  let change = changes.get(w);
  if (!change) {
    change = { meals: [...week.meals], dirty: new Set(), days: new Set() };
    changes.set(w, change);
  }
  const index = change.meals.findIndex((m) => m.day === slot.day && m.mealType === slot.mealType);
  const old = index >= 0 ? change.meals[index] : undefined;
  for (const meal of [old, next]) {
    if (!meal || meal.leftoverOf) continue;
    const recipe = lookup(meal.recipeId);
    for (const id of recipe ? recipe.ingredients.map((ri) => ri.ingredientId) : week.shoppingList.map((i) => i.ingredientId)) change.dirty.add(id);
    for (const extra of meal.extras) change.dirty.add(extra.ingredientId);
  }
  if (!old || !next || old.recipeId !== next.recipeId || old.nutrientsPerPortion.kcal !== next.nutrientsPerPortion.kcal) change.days.add(slot.day);
  if (next && old) change.meals[index] = next;
  else if (next) {
    const order = (m: MealSlot) => m.day * MEAL_TYPES.length + MEAL_TYPES.indexOf(m.mealType);
    const at = change.meals.findIndex((m) => order(m) > order(slot));
    change.meals.splice(at < 0 ? change.meals.length : at, 0, next);
  } else if (old) change.meals.splice(index, 1);
}

/**
 * Rechnet die gesammelten Änderungen nach, Woche für Woche ab der ersten geänderten: je Woche ihre Zeilen `dirty` und,
 * wo sich der Vorrat zu Beginn der Woche dadurch geändert hat, auch diese (wie `carryForward`).
 */
function applyChanges(plan: MonthPlan, changes: Changes, lookup: (id: string) => Recipe | undefined, ingredients: Map<string, Ingredient>): WeekPlan[] {
  const weeks = [...plan.weeks];
  if (changes.size === 0) return weeks;
  let carried = new Set<string>();
  for (let k = Math.min(...changes.keys()); k < weeks.length; k++) {
    const change = changes.get(k);
    if (!change && carried.size === 0) continue;
    const before = weeks[k]!;
    const pantry = k > 0 ? new Map(weeks[k - 1]!.endPantry.map((p) => [p.ingredientId, p.amount])) : null;
    const dirty = new Set([...carried, ...(change?.dirty ?? [])]);
    weeks[k] = recomputeWeek(before, change?.meals ?? before.meals, dirty, pantry, lookup, ingredients, change?.days ?? NO_DAYS);
    carried = changedAmounts(before.endPantry, weeks[k]!.endPantry);
  }
  return weeks;
}

const NO_DAYS: ReadonlySet<number> = new Set();

/**
 * Rechnet die Zeilen `dirty` einer Woche mit ihren (neuen) Gerichten nach; alles andere bleibt. `pantry`: Vorrat zu
 * Beginn der Woche – für die erste Woche (null) aus der alten Liste. `editedDays`: Tage, deren Kalorien sich ändern.
 */
function recomputeWeek(
  old: WeekPlan,
  meals: PlannedMeal[],
  dirty: Set<string>,
  pantry: Map<string, number> | null,
  lookup: (id: string) => Recipe | undefined,
  ingredients: Map<string, Ingredient>,
  editedDays: ReadonlySet<number>,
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
  for (const day of editedDays) {
    dailyKcalPerPerson[day - old.startDay] = Math.round(meals.filter((m) => m.day === day).reduce((sum, m) => sum + m.nutrientsPerPortion.kcal, 0));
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
 * nicht. Ein doppelt gekochtes Gericht kocht für seine Reste mit; die Reste selbst brauchen nichts, und ihr Tag zählt
 * nicht – gekocht wird am Tag des Gerichts (lib/leftovers.ts).
 */
function needs(meals: PlannedMeal[], id: string, lookup: (id: string) => Recipe | undefined, startDay: number) {
  let base = 0;
  let extras = 0;
  let lastUse = -1;
  for (const meal of meals) {
    if (meal.leftoverOf) continue;
    const portions = cookedPortions(meal);
    let need = 0;
    let uses = false;
    for (const ri of lookup(meal.recipeId)?.ingredients ?? []) {
      if (ri.ingredientId !== id) continue;
      need += ri.amount * portions;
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

/** Zwei Angaben zu Vorrat, den der Plan nicht kennt, zusammen: je Zutat die Summe, in der Reihenfolge des ersten Auftretens. */
function mergeStock(a: readonly PantryItem[] | undefined, b: readonly PantryItem[]): PantryItem[] {
  const sum = new Map<string, number>();
  for (const s of [...(a ?? []), ...b]) if (s.amount > 0) sum.set(s.ingredientId, (sum.get(s.ingredientId) ?? 0) + s.amount);
  return [...sum].map(([ingredientId, amount]) => ({ ingredientId, amount }));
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
 *
 * Doppelt gekochte Gerichte (V5.3) bleiben mit ihren Resten ein Paar, auch über die Wochengrenze: Stehen die Reste in
 * der nächsten Woche, die bleibt, kocht das Gericht für so viele Personen, wie dort essen, und die Reste bekommen danach,
 * was es jetzt für sie kocht (`linkLeftovers`).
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
  // Reste in einer späteren Woche, die bleibt: Dort essen so viele, wie diese Woche hat (sie kann für eine andere Zahl
  // geplant sein als die des Fragebogens).
  const slotPeople = { ...replan.slotPeople };
  for (const lock of replan.locked) {
    if (lock.leftovers && weekOfDay(lock.leftovers.day) > fromWeek) slotPeople[mealKey(lock.leftovers)] ??= peopleAt(plan, lock.leftovers, request.people);
  }
  const month = planMonth({
    request: {
      ...request,
      ...(fromWeek === 0 && plan.weeks[0] ? { pantry: weekStartPantry(plan.weeks[0]) } : {}),
      locked: replan.locked,
      skipped: replan.skipped,
      slotPeople,
    },
    recipes,
    ingredients,
    startDate: replan.startDate,
    keepWeeks: replan.keepWeeks,
    untilWeek: fromWeek + 1,
  });
  return linkLeftovers(finishReplan(keepLaterWeeks(month, plan, { ingredients, recipe }), replan), { ingredients, recipe });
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
    weeks[k] = recomputeWeek(before, before.meals, carried, pantry, lookup, ingredients, NO_DAYS);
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
