import type {
  Diet,
  Ingredient,
  IngredientDiet,
  LockedMeal,
  MealPlan,
  MealType,
  PantryItem,
  PlanRequest,
  PlannedMeal,
  Recipe,
  ShoppingItem,
  SpoilageWarning,
} from "../types.js";
import { leftoverFits, leftoverPairs, slotKey } from "./leftovers.js";
import { addNutrients, nutrientsFor, recipeNutrients, roundNutrients } from "./nutrition.js";

/**
 * Zero-Waste-Planer.
 *
 * Wählt für jede Mahlzeit ein Rezept so, dass
 *  1. gekaufte Packungen verderblicher Zutaten möglichst vollständig aufgebraucht werden,
 *  2. vorhandene Vorräte zuerst verwertet werden,
 *  3. nichts nach Ablauf der Haltbarkeit eingeplant wird,
 *  4. der Kalorienbedarf pro Tag getroffen wird (über die Portionsgröße),
 *  5. genug Abwechslung bleibt,
 *  6. Lieblingsrezepte bevorzugt und vom Nutzer fixierte Gerichte beibehalten werden.
 *
 * Fixierte Paare aus doppelt gekochtem Gericht und seinen Resten (Backlog V5.3, planner/leftovers.ts) bleiben zusammen:
 * Das Gericht kauft für die Reste mit und kocht sie an seinem Tag, die Reste kaufen nichts und haben die Portion je Person
 * ihres Gerichts – die übrigen Gerichte ihres Tages gleichen die Kalorien aus. Mit „Reste einplanen“
 * (`PlanRequest.planLeftovers`, V5.3 Teil 4) bildet der Planer solche Paare selbst: Ein freies Abendessen, dessen Rezept
 * auch zum Mittagessen passt, kocht für das freie Mittagessen am nächsten Tag mit (`leftoverOptions`, `withLeftovers`).
 *
 * Das ist ein kombinatorisches Problem (Rezepte teilen sich Packungen). Gelöst wird es
 * per lokaler Suche mit mehreren Neustarts und festem Seed, damit Ergebnisse reproduzierbar sind.
 */

/** Ab dieser Haltbarkeit gilt ein Rest als Vorrat, der praktisch nicht verdirbt. */
const DURABLE_DAYS = 60;
/** Reste, die nach Planende noch so viele Tage halten, gehen in den Vorrat für den nächsten Plan. */
const CARRY_OVER_DAYS = 7;
/** Portion je Person: so weit passt der Planer die Menge an, um das Kalorienziel eines Tages zu treffen. */
export const MIN_PORTION = 0.7;
export const MAX_PORTION = 1.5;
/** Resteverwertung darf die Menge einer Zutat in einem Gericht um höchstens so viel erhöhen. */
const MAX_EXTRA_SHARE = 0.5;
/** …und den Tag höchstens auf diesen Anteil des Kalorienziels bringen. */
const MAX_DAY_KCAL_WITH_EXTRAS = 1.15;

const START_TEMPERATURE = 3;
const END_TEMPERATURE = 0.02;

const WEIGHTS = {
  perishableLeftover: 10, // pro übrig gebliebener (Anteil einer) Packung
  carryOverLeftover: 1.5, // hält noch bis in den nächsten Plan
  durableLeftover: 0.2,
  unusedPantry: 15,
  kcalDeviation: 8, // pro 100 % Abweichung pro Tag
  spoilage: 50,
  repeat: 40,
  sameAsYesterday: 1.5,
  sameDay: 8, // dasselbe Gericht zweimal am selben Tag (z. B. mittags und abends)
  price: 0.05, // pro Euro
  preferredCuisine: 3, // Bonus pro Mahlzeit aus einer bevorzugten Küche
  recent: 3, // Malus pro Mahlzeit, die schon im Vorplan dran war
  protein: 4, // Bonus pro Mahlzeit, gewichtet nach Eiweißanteil (nur bei Eiweiß-Fokus)
  favoriteFirst: 12, // Bonus, wenn ein Lieblingsrezept mindestens einmal vorkommt
  favoriteRepeat: 2, // kleiner Bonus für jede weitere Wiederholung
  rating: 1.2, // Bonus pro Mahlzeit je Stern über bzw. Malus unter 3 Sternen (Community-Bewertung)
};

const ALLOWED_DIETS: Record<Diet, IngredientDiet[]> = {
  vegan: ["vegan"],
  vegetarisch: ["vegan", "vegetarisch"],
  pescetarisch: ["vegan", "vegetarisch", "fisch"],
  alles: ["vegan", "vegetarisch", "fisch", "fleisch"],
};

/** Fehler mit Code, damit die App ihn übersetzen kann. */
export class PlanError extends Error {
  constructor(
    readonly code: "no_recipe_for_meal" | "unknown_locked_recipe" | "unknown_ingredient",
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

const keepsDays = (ingredient: Ingredient) => ingredient.openedShelfLifeDays ?? ingredient.shelfLifeDays;

/**
 * Ob ein Rest nach Ende eines Plans über `planDays` Tage noch verwendbar ist und in den Vorrat
 * wandert (statt Verschwendung). Geöffnete Dosen etc. verderben schnell und zählen nicht dazu.
 */
export function keepsAfterPlan(ingredient: Ingredient, planDays: number): boolean {
  return keepsDays(ingredient) >= planDays + CARRY_OVER_DAYS;
}

function leftoverWeight(ingredient: Ingredient, planDays: number): number {
  if (keepsDays(ingredient) >= DURABLE_DAYS) return WEIGHTS.durableLeftover;
  return keepsAfterPlan(ingredient, planDays) ? WEIGHTS.carryOverLeftover : WEIGHTS.perishableLeftover;
}

/** Prüft, ob ein Rezept zu Ernährungsform, Allergien, Abneigungen und Zeitbudget passt. */
export function matchesPreferences(
  recipe: Recipe,
  request: Pick<PlanRequest, "diet" | "allergens" | "excludeIngredients" | "maxCookMinutes" | "rules">,
  ingredients: Map<string, Ingredient>,
): boolean {
  if (request.maxCookMinutes > 0 && recipe.cookMinutes > request.maxCookMinutes) return false;
  const allowed = ALLOWED_DIETS[request.diet];
  const rules = request.rules ?? [];
  const used = recipe.ingredients.map((ri) => ingredients.get(ri.ingredientId));
  if (used.some((i) => i === undefined)) return false;
  const list = used as Ingredient[];
  if (rules.length > 0 && list.some((i) => i.pork)) return false;
  if (rules.includes("koscher")) {
    // Vereinfacht: keine Krebstiere, Fleisch nicht zusammen mit Milchprodukten.
    if (list.some((i) => i.allergens.includes("krebstiere"))) return false;
    if (list.some((i) => i.diet === "fleisch") && list.some((i) => i.allergens.includes("laktose"))) return false;
  }
  return list.every(
    (ingredient) =>
      allowed.includes(ingredient.diet) &&
      !ingredient.allergens.some((a) => request.allergens.includes(a)) &&
      !request.excludeIngredients.includes(ingredient.id),
  );
}

/** Strengste Ernährungsform, zu der ein Rezept passt. */
export function recipeDiet(recipe: Recipe, ingredients: Map<string, Ingredient>): Diet {
  const diets = new Set(recipe.ingredients.map((ri) => ingredients.get(ri.ingredientId)?.diet));
  if (diets.has("fleisch")) return "alles";
  if (diets.has("fisch")) return "pescetarisch";
  if (diets.has("vegetarisch")) return "vegetarisch";
  return "vegan";
}

/** Reihenfolge der Mahlzeiten eines Tages. */
const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner"];

interface Slot {
  day: number;
  mealType: MealType;
  candidates: number[]; // Indizes in recipes
  locked: boolean;
  /** Mahlzeit, die der Fragebogen nicht plant (im Tagesdialog hinzugefügt): zählt nicht zum Kalorienziel des Tages. */
  extra: boolean;
  /** Für so viele Personen wird hier gekocht – `people` oder die Zahl aus `slotPeople` (Gäste). */
  people: number;
  /** Fixiertes Gericht mit Vorrat, den der Plan nicht kennt (`LockedMeal.fromStock`), je Zutat des Rezepts. */
  stock?: StockShare[];
  /**
   * Doppelt gekocht (V5.3): Platz der Reste (Tag wie `day`, in der nächsten Woche auch danach) und für wie viele Personen
   * dort mitgekocht wird.
   */
  leftovers?: { day: number; mealType: MealType; people: number };
  /**
   * Reste (V5.3): Platz des Gerichts (Tag wie `day`, in einer früheren Woche auch davor). `source`: sein Index in dieser
   * Woche; liegt es davor, `portions`: so viele Portionen hat es für die Reste gekocht.
   */
  leftoverOf?: { day: number; mealType: MealType; source?: number; portions?: number };
}

/** Eine Zutat aus Vorrat, den der Plan nicht kennt: so viel ist da, so viel braucht das Rezept je Person und Portion. */
interface StockShare {
  ingredientId: string;
  amount: number;
  perPortion: number;
}

/**
 * Was ein Platz von jeder seiner Zutaten aus Vorrat nimmt, den der Plan nicht kennt: höchstens seinen Bedarf (Rezeptmenge
 * × Personen × Portion, bei einem doppelt gekochten Gericht samt Resten). Dafür kauft der Planer nichts ein.
 */
function stockCover(slot: Slot, portion: number): { ingredientId: string; need: number; covered: number }[] {
  return (slot.stock ?? []).map((s) => {
    const need = s.perPortion * cooksFor(slot) * portion;
    return { ingredientId: s.ingredientId, need, covered: Math.min(s.amount, need) };
  });
}

/** Für so viele Personen wird an einem Platz gekocht: seine und bei einem doppelt gekochten Gericht die der Reste. */
const cooksFor = (slot: Slot) => slot.people + (slot.leftovers?.people ?? 0);

/**
 * Portion je Person an einem Platz: die seines Tages (`portions`); Reste haben die ihres Gerichts – liegt es in einer
 * früheren Woche, so viel, wie es für sie gekocht hat.
 */
function slotPortion(slots: Slot[], i: number, portions: number[]): number {
  const slot = slots[i]!;
  const of = slot.leftoverOf;
  if (of?.source !== undefined) return portions[slots[of.source]!.day]!;
  if (of?.portions !== undefined) return of.portions / slot.people;
  return portions[slot.day]!;
}

/** Wie die Plätze über die Tage verteilt sind; ohne Tagesänderungen hat jeder Tag die Mahlzeiten des Fragebogens. */
interface Layout {
  /** Kalorienziel je Person und Tag für die Mahlzeiten des Fragebogens, die der Tag hat. */
  targets: number[];
  /** Je Platz der Platz derselben Mahlzeit am Vortag (-1: gibt es nicht). */
  previous: number[];
  /** Je Tag die Plätze [von, bis). */
  days: [number, number][];
}

interface Evaluation {
  cost: number;
  portions: number[]; // pro Tag
  needed: Map<string, number>;
  lastUseDay: Map<string, number>;
}

export interface PlannerInput {
  request: PlanRequest;
  recipes: Recipe[];
  ingredients: Map<string, Ingredient>;
  /**
   * Reste, deren Gericht in einer früheren Woche bzw. vor dem Monat steht (planMonth, Backlog V5.3 Teil 5): je Platz der
   * Reste („Tag:Mahlzeit“, Tag wie bei `locked`) die Portionen, die das Gericht für sie gekocht hat. Ohne Angabe sind
   * solche Reste ein eigenes Gericht.
   */
  leftoverPortions?: Record<string, number>;
}

export function planMeals({ request, recipes, ingredients, leftoverPortions }: PlannerInput): MealPlan {
  // Eigene Rezepte überschreiben gleichnamige IDs; fixierte Gerichte dürfen auch außerhalb der Filter liegen.
  const byId = new Map(recipes.map((r) => [r.id, r]));
  for (const recipe of byId.values()) {
    const unknown = recipe.ingredients.find((ri) => !ingredients.has(ri.ingredientId));
    if (unknown) throw new PlanError("unknown_ingredient", `${recipe.id}/${unknown.ingredientId}`);
  }
  const lockedIds = new Set(request.locked.map((l) => l.recipeId));
  const usable = [...byId.values()].filter((r) => lockedIds.has(r.id) || matchesPreferences(r, request, ingredients));
  const recipeKcal = usable.map((r) => recipeNutrients(r, ingredients).kcal);
  const favorites = new Set(request.favoriteRecipeIds);
  const isFavorite = usable.map((r) => favorites.has(r.id));
  // Pro Rezept vorab: Bonus/Malus für Küche, Wiederholung aus dem Vorplan, Bewertung und Eiweißanteil.
  const preferred = new Set(request.preferredTags ?? []);
  const recent = new Set(request.recentRecipeIds ?? []);
  const slotBonus = usable.map((r, i) => {
    let bonus = r.tags.some((t) => preferred.has(t)) ? WEIGHTS.preferredCuisine : 0;
    if (recent.has(r.id)) bonus -= WEIGHTS.recent;
    const stars = request.recipeRatings?.[r.id];
    if (stars !== undefined) bonus += WEIGHTS.rating * (stars - 3);
    if (request.proteinFocus) {
      const n = recipeNutrients(r, ingredients);
      bonus += WEIGHTS.protein * Math.min(1, (n.protein * 4) / Math.max(recipeKcal[i]!, 1) / 0.35);
    }
    return bonus;
  });
  const slots = buildSlots(request, usable, ingredients, leftoverPortions ?? {});
  const layout = buildLayout(slots, request);
  const pantry = aggregatePantry(request.pantry);
  const rng = mulberry32(request.seed ?? 42);
  // Reste einplanen (V5.3 Teil 4): Welche Abendessen für das Mittagessen danach mitkochen, hängt vom Rezept ab – die
  // Belegung entscheidet es bei jeder Bewertung neu. Ohne die Einstellung bleibt alles, wie es war.
  const options = leftoverOptions(slots, request);
  const fitsLunch = usable.map((r) => r.mealTypes.includes("lunch"));
  const resolve = (assignment: number[]) => withLeftovers(assignment, slots, options, fitsLunch);

  const evaluate = (assignment: number[]): Evaluation => {
    const resolved = resolve(assignment);
    return evaluateAssignment(resolved.assignment, resolved.slots, layout, usable, recipeKcal, isFavorite, slotBonus, ingredients, pantry, request);
  };

  let best: number[] = slots.map((s) => s.candidates[0]!);
  let bestEval: Evaluation | undefined = evaluate(best);
  const effort = request.effort ?? 1;
  const restarts = effort >= 1 ? 4 : 2;
  const iterations = Math.round((2000 + slots.length * 250) * Math.min(effort * 2, 1));

  for (let restart = 0; restart < restarts; restart++) {
    let current = slots.map((s) => pick(s.candidates, rng));
    let currentEval = evaluate(current);
    for (let i = 0; i < iterations; i++) {
      const next = [...current];
      if (rng() < 0.7) {
        const slotIndex = Math.floor(rng() * slots.length);
        if (slots[slotIndex]!.locked) continue;
        next[slotIndex] = pick(slots[slotIndex]!.candidates, rng);
      } else {
        // Tausch zweier Mahlzeiten gleichen Typs: hilft, Verderbliches nach vorne zu ziehen.
        const a = Math.floor(rng() * slots.length);
        const b = Math.floor(rng() * slots.length);
        if (slots[a]!.mealType !== slots[b]!.mealType || slots[a]!.locked || slots[b]!.locked) continue;
        if (!slots[a]!.candidates.includes(next[b]!) || !slots[b]!.candidates.includes(next[a]!)) continue;
        [next[a], next[b]] = [next[b]!, next[a]!];
      }
      const nextEval = evaluate(next);
      // Simulated Annealing: anfangs auch schlechtere Pläne zulassen, um lokale Optima
      // (z. B. eine angebrochene Milchpackung für ein einziges Frühstück) zu verlassen.
      const temperature = START_TEMPERATURE * Math.pow(END_TEMPERATURE / START_TEMPERATURE, i / iterations);
      const delta = nextEval.cost - currentEval.cost;
      if (delta <= 0 || rng() < Math.exp(-delta / temperature)) {
        current = next;
        currentEval = nextEval;
        if (!bestEval || currentEval.cost < bestEval.cost) {
          best = current;
          bestEval = currentEval;
        }
      }
    }
  }

  const resolved = resolve(best);
  return buildPlan(resolved.assignment, bestEval!, resolved.slots, layout, usable, ingredients, pantry, request);
}

/** Ein freies Abendessen und das freie Mittagessen am nächsten Tag derselben Woche (Indizes in `slots`). */
interface LeftoverOption {
  dinner: number;
  lunch: number;
}

/**
 * Reste einplanen (V5.3 Teil 4, `PlanRequest.planLeftovers`): wo der Planer selbst doppelt kochen darf – je freies
 * Abendessen, auf das am nächsten Tag derselben Woche ein freies Mittagessen folgt (ein Tag danach passt immer, siehe
 * `leftoverFits`). Fixierte Plätze bleiben, wie sie sind (auch Vergangenes, das die App fixiert mitgibt), entfernte gibt
 * es nicht. Ohne die Einstellung keine.
 */
function leftoverOptions(slots: Slot[], request: PlanRequest): LeftoverOption[] {
  if (!request.planLeftovers) return [];
  const options: LeftoverOption[] = [];
  slots.forEach((slot, dinner) => {
    if (slot.mealType !== "dinner" || slot.locked) return;
    const lunch = slots.findIndex((s) => s.day === slot.day + 1 && s.mealType === "lunch");
    if (lunch >= 0 && !slots[lunch]!.locked) options.push({ dinner, lunch });
  });
  return options;
}

/**
 * Die Belegung mit den Resten, die sie ergibt (V5.3 Teil 4): Passt das Rezept eines Abendessens aus `options` auch zum
 * Mittagessen, kocht es dafür mit, und am Mittag danach stehen seine Reste – nach denselben Regeln wie bei einem fixierten
 * Paar (`leftovers` bzw. `leftoverOf` der Plätze). Sonst plant der Planer das Mittagessen wie üblich. Ohne solche Paare
 * dieselben Arrays.
 */
function withLeftovers(
  assignment: number[],
  slots: Slot[],
  options: readonly LeftoverOption[],
  fitsLunch: readonly boolean[],
): { assignment: number[]; slots: Slot[] } {
  let paired = assignment;
  let linked = slots;
  for (const { dinner, lunch } of options) {
    const recipe = assignment[dinner]!;
    if (!fitsLunch[recipe]) continue;
    if (paired === assignment) {
      paired = [...assignment];
      linked = [...slots];
    }
    const source = slots[dinner]!;
    const rest = slots[lunch]!;
    paired[lunch] = recipe;
    linked[dinner] = { ...source, leftovers: { day: rest.day, mealType: rest.mealType, people: rest.people } };
    linked[lunch] = { ...rest, leftoverOf: { day: source.day, mealType: source.mealType, source: dinner } };
  }
  return { assignment: paired, slots: linked };
}

/**
 * Plätze je Tag: die Mahlzeiten des Fragebogens ohne die entfernten (`skipped`), dazu fixierte Gerichte anderer
 * Mahlzeiten (im Tagesdialog hinzugefügt) – ohne Tagesänderungen genau wie bisher. Ein fixiertes Gericht auf einem
 * entfernten Platz bleibt. Jeder Platz kennt seine Personen (Gäste: `slotPeople`) und, ob dort doppelt gekocht wird
 * bzw. Reste stehen (`leftoverLink`).
 */
function buildSlots(request: PlanRequest, recipes: Recipe[], ingredients: Map<string, Ingredient>, leftoverPortions: Record<string, number>): Slot[] {
  const skipped = new Set(request.skipped ?? []);
  const pairs = leftoverPairs(request.locked);
  const slots: Slot[] = [];
  for (let day = 0; day < request.days; day++) {
    const lockedToday = request.locked.filter((l) => l.day === day);
    const added = lockedToday.filter((l) => !request.mealTypes.includes(l.mealType)).map((l) => l.mealType);
    const mealTypes = added.length === 0 ? request.mealTypes : MEAL_ORDER.filter((t) => request.mealTypes.includes(t) || added.includes(t));
    for (const mealType of mealTypes) {
      const lock = lockedToday.find((l) => l.mealType === mealType);
      const extra = !request.mealTypes.includes(mealType);
      const people = request.slotPeople?.[`${day}:${mealType}`] ?? request.people;
      if (lock) {
        const index = recipes.findIndex((r) => r.id === lock.recipeId);
        if (index < 0) throw new PlanError("unknown_locked_recipe", lock.recipeId);
        const link = leftoverLink(lock, pairs, request, slots, leftoverPortions);
        // Reste nehmen nichts aus Vorrat: Was sie brauchen, kocht ihr Gericht.
        const stock = link.leftoverOf ? [] : stockShares(recipes[index]!, lock.fromStock);
        slots.push({ day, mealType, candidates: [index], locked: true, extra, people, ...(stock.length > 0 ? { stock } : {}), ...link });
        continue;
      }
      if (skipped.has(`${day}:${mealType}`)) continue;
      const candidates = recipes.flatMap((r, i) =>
        r.mealTypes.includes(mealType) && matchesPreferences(r, request, ingredients) ? [i] : [],
      );
      if (candidates.length === 0) throw new PlanError("no_recipe_for_meal", mealType);
      slots.push({ day, mealType, candidates, locked: false, extra, people });
    }
  }
  return slots;
}

/**
 * Was ein fixiertes Gericht mit Resten zu tun hat (V5.3). Als Gericht eines gültigen Paars (planner/leftovers.ts) – oder
 * mit Resten nach dieser Woche (`leftovers.day` ab `request.days`; planMonth gibt sie nur mit, wenn die nächste Woche sie
 * fixiert hat) – kocht es für deren Personen mit. Als Reste eines Gerichts dieser Woche bzw. einer früheren oder von vor
 * dem Monat (`leftoverPortions`) kauft es nichts. Alles andere ist ein eigenes Gericht.
 */
function leftoverLink(
  lock: LockedMeal,
  pairs: Map<string, string>,
  request: PlanRequest,
  slots: Slot[],
  leftoverPortions: Record<string, number>,
): Pick<Slot, "leftovers" | "leftoverOf"> {
  const key = slotKey(lock);
  const target = lock.leftovers;
  if (target && !lock.leftoverOf && (target.day < request.days ? pairs.get(key) === slotKey(target) : leftoverFits(lock, target))) {
    return { leftovers: { day: target.day, mealType: target.mealType, people: request.slotPeople?.[slotKey(target)] ?? request.people } };
  }
  const source = lock.leftoverOf;
  if (!source || lock.leftovers) return {};
  if (source.day >= 0 && pairs.get(slotKey(source)) === key) {
    // Das Gericht steht früher in der Woche, sein Platz ist schon angelegt.
    const index = slots.findIndex((s) => s.day === source.day && s.mealType === source.mealType);
    return index < 0 ? {} : { leftoverOf: { day: source.day, mealType: source.mealType, source: index } };
  }
  const portions = leftoverPortions[key];
  if (source.day < 0 && portions !== undefined && portions > 0 && leftoverFits(source, lock)) {
    return { leftoverOf: { day: source.day, mealType: source.mealType, portions } };
  }
  return {};
}

/** Vorrat, den der Plan nicht kennt, für die Zutaten des Rezepts (`LockedMeal.fromStock`); andere Angaben zählen nicht. */
function stockShares(recipe: Recipe, fromStock: PantryItem[] | undefined): StockShare[] {
  const shares: StockShare[] = [];
  for (const item of fromStock ?? []) {
    if (!(item.amount > 0) || shares.some((s) => s.ingredientId === item.ingredientId)) continue;
    const perPortion = recipe.ingredients.reduce((sum, ri) => (ri.ingredientId === item.ingredientId ? sum + ri.amount : sum), 0);
    if (perPortion > 0) shares.push({ ingredientId: item.ingredientId, amount: item.amount, perPortion });
  }
  return shares;
}

/**
 * Kalorienziel je Tag: anteilig für die Mahlzeiten des Fragebogens, die der Tag hat – ist eine entfernt, bekommen die
 * übrigen dafür keine größeren Portionen (wie beim Entfernen im Tagesdialog); hinzugefügte kommen mit derselben Portion
 * je Person obendrauf. Dazu für die Abwechslung dieselbe Mahlzeit am Vortag und die Plätze jedes Tages.
 */
function buildLayout(slots: Slot[], request: PlanRequest): Layout {
  const planned = new Array<number>(request.days).fill(0);
  for (const slot of slots) if (!slot.extra) planned[slot.day]!++;
  const perDay = request.mealTypes.length;
  const targets = planned.map((n) => (n === perDay ? request.kcalPerPersonPerDay : (request.kcalPerPersonPerDay * n) / perDay));
  const previous = slots.map((s) => slots.findIndex((p) => p.day === s.day - 1 && p.mealType === s.mealType));
  const days: [number, number][] = [];
  let start = 0;
  for (let day = 0; day < request.days; day++) {
    let end = start;
    while (end < slots.length && slots[end]!.day === day) end++;
    days.push([start, end]);
    start = end;
  }
  return { targets, previous, days };
}

function evaluateAssignment(
  assignment: number[],
  slots: Slot[],
  layout: Layout,
  recipes: Recipe[],
  recipeKcal: number[],
  isFavorite: boolean[],
  slotBonus: number[],
  ingredients: Map<string, Ingredient>,
  pantry: Map<string, number>,
  request: PlanRequest,
): Evaluation {
  let cost = 0;
  const priceWeight = WEIGHTS.price * (request.priceFocus ?? 1);

  // Portionsgröße pro Tag so wählen, dass das Kalorienziel des Tages getroffen wird. Hinzugefügte Mahlzeiten zählen
  // nicht mit, sie bekommen dieselbe Portion; ein Tag nur mit solchen (Ziel 0) normale Portionen. Reste eines früheren
  // Tages (V5.3) bringen die Portion ihres Gerichts mit: Die übrigen Gerichte des Tages gleichen aus. Deshalb Tag für Tag.
  const portions = new Array<number>(request.days).fill(1);
  for (let day = 0; day < request.days; day++) {
    const [from, to] = layout.days[day]!;
    let kcal = 0;
    let carried = 0;
    for (let i = from; i < to; i++) {
      const slot = slots[i]!;
      if (slot.extra) continue;
      const of = slot.leftoverOf;
      if (!of || (of.source !== undefined && slots[of.source]!.day === day)) kcal += recipeKcal[assignment[i]!]!;
      else carried += recipeKcal[assignment[i]!]! * slotPortion(slots, i, portions);
    }
    const target = layout.targets[day]!;
    if (target <= 0) continue;
    // Nur Reste eines früheren Tages: Für die übrigen (hinzugefügten) Gerichte bleibt es bei normalen Portionen.
    if (kcal > 0 || carried === 0) portions[day] = Math.round(clamp((target - carried) / Math.max(kcal, 1), MIN_PORTION, MAX_PORTION) * 20) / 20;
    cost += WEIGHTS.kcalDeviation * (Math.abs(kcal * portions[day]! + carried - target) / target);
  }

  const needed = new Map<string, number>();
  const lastUseDay = new Map<string, number>();
  const counts = new Map<number, number>();
  assignment.forEach((r, i) => {
    const slot = slots[i]!;
    cost -= slotBonus[r]!;
    // Reste (V5.3) kaufen nichts ein und zählen nicht als letzte Verwendung: Ihr Gericht kocht sie an seinem Tag mit.
    // Als Wiederholung zählen sie auch nicht – gekocht wird einmal (für „dasselbe am Vortag“ bzw. „am selben Tag“ schon).
    if (slot.leftoverOf) return;
    counts.set(r, (counts.get(r) ?? 0) + 1);
    const portion = portions[slot.day]!;
    const people = cooksFor(slot);
    // Vorrat, den der Plan nicht kennt (fixierte Gerichte, V5.2 Teil 3b): dafür nichts einkaufen. Kommt eine Zutat ganz
    // daraus, zählt das Gericht für sie nicht als letzte Verwendung (der Hinweis „verdirbt“ gilt dem Eingekauften).
    const cover = slot.stock ? stockCover(slot, portion) : null;
    for (const ri of recipes[r]!.ingredients) {
      needed.set(ri.ingredientId, (needed.get(ri.ingredientId) ?? 0) + ri.amount * people * portion);
      if (cover?.some((c) => c.ingredientId === ri.ingredientId && c.covered >= c.need - 1e-9)) continue;
      lastUseDay.set(ri.ingredientId, Math.max(lastUseDay.get(ri.ingredientId) ?? 0, slot.day));
    }
    for (const c of cover ?? []) needed.set(c.ingredientId, Math.max(0, needed.get(c.ingredientId)! - c.covered));
  });

  for (const [r, count] of counts) {
    if (count > request.maxRepeats) cost += WEIGHTS.repeat * (count - request.maxRepeats);
    if (isFavorite[r]) cost -= WEIGHTS.favoriteFirst + WEIGHTS.favoriteRepeat * (Math.min(count, request.maxRepeats) - 1);
  }
  // Nicht zweimal hintereinander dasselbe zur selben Mahlzeit.
  for (let i = 0; i < assignment.length; i++) {
    const previous = layout.previous[i]!;
    if (previous >= 0 && assignment[i] === assignment[previous]) cost += WEIGHTS.sameAsYesterday;
  }
  // Doppelte innerhalb eines Tages vermeiden.
  for (const [start, end] of layout.days) {
    for (let a = start; a < end; a++) {
      for (let b = a + 1; b < end; b++) if (assignment[a] === assignment[b]) cost += WEIGHTS.sameDay;
    }
  }

  for (const [id, amount] of needed) {
    const ingredient = ingredients.get(id)!;
    const fromPantry = Math.min(pantry.get(id) ?? 0, amount);
    const toBuy = amount - fromPantry;
    const packs = Math.ceil(toBuy / ingredient.packSize - 1e-9);
    const leftover = packs * ingredient.packSize - toBuy;
    cost += leftoverWeight(ingredient, request.days) * (leftover / ingredient.packSize);
    cost += priceWeight * packs * ingredient.packPrice;
    // Eingekauft wird an Tag 0; Verderbliches darf nur bis zum Ablauf eingeplant werden.
    if (packs > 0 && lastUseDay.get(id)! >= ingredient.shelfLifeDays) cost += WEIGHTS.spoilage;
  }

  for (const [id, amount] of pantry) {
    const ingredient = ingredients.get(id);
    if (!ingredient || keepsAfterPlan(ingredient, request.days)) continue;
    const unused = Math.max(0, amount - (needed.get(id) ?? 0));
    cost += WEIGHTS.unusedPantry * (unused / ingredient.packSize);
  }

  return { cost, portions, needed, lastUseDay };
}

function buildPlan(
  assignment: number[],
  evaluation: Evaluation,
  slots: Slot[],
  layout: Layout,
  recipes: Recipe[],
  ingredients: Map<string, Ingredient>,
  pantry: Map<string, number>,
  request: PlanRequest,
): MealPlan {
  const meals = assignment.map((r, i): PlannedMeal => {
    const slot = slots[i]!;
    const recipe = recipes[r]!;
    const portion = slotPortion(slots, i, evaluation.portions);
    const n = recipeNutrients(recipe, ingredients);
    // Das Gericht merkt sich, was es aus Vorrat nimmt, den der Plan nicht kennt – höchstens seinen Bedarf.
    const fromStock = stockCover(slot, portion)
      .filter((c) => c.covered > 0)
      .map((c) => ({ ingredientId: c.ingredientId, amount: c.covered < c.need ? c.covered : ceil1(c.need) }));
    const { leftovers, leftoverOf } = slot;
    return {
      day: slot.day,
      mealType: slot.mealType,
      recipeId: recipe.id,
      recipeName: recipe.name,
      // Reste eines Gerichts aus einer früheren Woche: genau die Portionen, die es für sie gekocht hat.
      portions: leftoverOf?.portions ?? portion * slot.people,
      locked: slot.locked,
      nutrientsPerPortion: {
        kcal: n.kcal * portion,
        protein: n.protein * portion,
        carbs: n.carbs * portion,
        fat: n.fat * portion,
      },
      extras: [] as PlannedMeal["extras"],
      ...(fromStock.length > 0 ? { fromStock } : {}),
      ...(leftovers ? { leftovers: { day: leftovers.day, mealType: leftovers.mealType, portions: portion * leftovers.people } } : {}),
      ...(leftoverOf ? { leftoverOf: { day: leftoverOf.day, mealType: leftoverOf.mealType } } : {}),
    };
  });

  // Zutaten, die ganz aus Vorrat kommen, den der Plan nicht kennt, stehen nicht auf der Einkaufsliste.
  const fromStockIds = new Set(slots.flatMap((s) => s.stock?.map((c) => c.ingredientId) ?? []));
  const shoppingList: ShoppingItem[] = [];
  const spoilageWarnings: SpoilageWarning[] = [];
  let boughtPerishable = 0;
  let leftoverPerishable = 0;
  for (const [id, amount] of [...evaluation.needed].sort(([a], [b]) => a.localeCompare(b))) {
    if (amount <= 1e-9 && fromStockIds.has(id)) continue;
    const ingredient = ingredients.get(id)!;
    const fromPantry = Math.min(pantry.get(id) ?? 0, amount);
    const toBuy = amount - fromPantry;
    const packs = Math.ceil(toBuy / ingredient.packSize - 1e-9);
    let leftover = packs * ingredient.packSize - toBuy;
    const durable = keepsAfterPlan(ingredient, request.days);
    if (!durable && leftover > 0) {
      leftover -= absorbLeftover(ingredient, leftover, meals, recipes, assignment, slots, layout);
    }
    if (!durable) {
      boughtPerishable += packs * ingredient.packSize;
      leftoverPerishable += leftover;
    }
    if (packs > 0 && evaluation.lastUseDay.get(id)! >= ingredient.shelfLifeDays) {
      spoilageWarnings.push({ ingredientId: id, shelfLifeDays: ingredient.shelfLifeDays, day: evaluation.lastUseDay.get(id)! });
    }
    shoppingList.push({
      ingredientId: id,
      unit: ingredient.unit,
      needed: round1(amount),
      fromPantry: round1(fromPantry),
      packs,
      packSize: ingredient.packSize,
      price: round2(packs * ingredient.packPrice),
      leftover: round1(leftover),
      durable,
    });
  }

  const unusedPantry: PantryItem[] = [];
  for (const [id, amount] of pantry) {
    let unused = amount - (evaluation.needed.get(id) ?? 0);
    const ingredient = ingredients.get(id);
    if (ingredient && !keepsAfterPlan(ingredient, request.days) && unused > 0) {
      unused -= absorbLeftover(ingredient, unused, meals, recipes, assignment, slots, layout);
    }
    if (unused > 1e-6) unusedPantry.push({ ingredientId: id, amount: round1(unused) });
  }

  const dailyKcalPerPerson = new Array<number>(request.days).fill(0);
  for (const meal of meals) {
    dailyKcalPerPerson[meal.day]! += meal.nutrientsPerPortion.kcal;
    meal.nutrientsPerPortion = roundNutrients(meal.nutrientsPerPortion);
  }

  return {
    meals,
    shoppingList,
    totalPrice: round2(shoppingList.reduce((s, i) => s + i.price, 0)),
    wasteRatio: boughtPerishable > 0 ? Math.round((leftoverPerishable / boughtPerishable) * 1000) / 1000 : 0,
    unusedPantry,
    dailyKcalPerPerson: dailyKcalPerPerson.map(Math.round),
    spoilageWarnings,
  };
}

/**
 * Verteilt den Rest einer angebrochenen Packung auf Gerichte, die die Zutat ohnehin
 * enthalten – von hinten nach vorne, damit nichts nach Ablauf eingeplant wird.
 * Mahlzeiten, die der Fragebogen nicht plant (im Tagesdialog hinzugefügt), bleiben, wie
 * sie sind, ebenso doppelt gekochte Gerichte und ihre Reste (V5.3: das Gericht kocht für
 * beide, mehr davon passte nicht zu den Portionen der Reste); die Grenze für die Kalorien
 * gilt für die Mahlzeiten des Fragebogens. Was ein
 * Gericht dazubekommt, teilen sich alle Personen seines Platzes (Gäste). Gibt die
 * verwertete Menge zurück.
 */
function absorbLeftover(
  ingredient: Ingredient,
  leftover: number,
  meals: PlannedMeal[],
  recipes: Recipe[],
  assignment: number[],
  slots: Slot[],
  layout: Layout,
): number {
  let remaining = leftover;
  for (let i = meals.length - 1; i >= 0 && remaining > 1e-9; i--) {
    const meal = meals[i]!;
    const slot = slots[i]!;
    if (slot.extra || slot.leftovers || slot.leftoverOf || meal.day >= ingredient.shelfLifeDays) continue;
    const base = recipes[assignment[i]!]!.ingredients.find((ri) => ri.ingredientId === ingredient.id);
    if (!base) continue;
    const kcalPerUnit = nutrientsFor(ingredient, 1).kcal / slot.people;
    const dayKcal = meals.reduce((sum, m, j) => (m.day === meal.day && !slots[j]!.extra ? sum + m.nutrientsPerPortion.kcal : sum), 0);
    const kcalRoom = Math.max(0, layout.targets[meal.day]! * MAX_DAY_KCAL_WITH_EXTRAS - dayKcal);
    const capacity = Math.min(
      base.amount * meal.portions * MAX_EXTRA_SHARE,
      kcalPerUnit > 0 ? kcalRoom / kcalPerUnit : Infinity,
    );
    // Auf eine Nachkommastelle gerundet, damit keine „0 Stk.“-Hinweise entstehen.
    const extra = Math.floor(Math.min(capacity, remaining) * 10) / 10;
    if (extra <= 0) continue;
    remaining -= extra;
    meal.extras.push({ ingredientId: ingredient.id, unit: ingredient.unit, amount: extra });
    meal.nutrientsPerPortion = addNutrients(meal.nutrientsPerPortion, nutrientsFor(ingredient, extra / slot.people));
  }
  return leftover - remaining;
}

function aggregatePantry(items: PantryItem[]): Map<string, number> {
  const pantry = new Map<string, number>();
  for (const item of items) pantry.set(item.ingredientId, (pantry.get(item.ingredientId) ?? 0) + item.amount);
  return pantry;
}

function pick<T>(items: T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)]!;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
/** Auf eine Nachkommastelle aufgerundet (ohne Rechenrauschen): Ein Bedarf aus Vorrat bleibt so ganz gedeckt. */
const ceil1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;

/** Kleiner deterministischer Zufallszahlengenerator. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
