import { matchesPreferences, type PlanRequest } from "./catalog";
import { addDays, daysBetween } from "./dates";
import { cookedPortions } from "./leftovers";
import { daysLeft, type StockItem } from "./pantry";
import { mealKey } from "./replan";
import { MEAL_TYPES, type Ingredient, type MonthPlan, type PantryItem, type PlannedMeal, type Recipe } from "./types";

/*
 * „Was kann ich damit kochen?“ (Backlog V5.2 „Reste verwerten“): Rezepte nach dem Anteil ihrer Zutaten, die schon im
 * Vorrat sind – bald Ablaufendes zuerst –, ohne KI und ohne Server. Ernährungsweise, Allergien, Abneigungen, Speiseregeln
 * und Kochzeit gelten wie im Planer. Was der Plan an den kommenden Tagen noch aus dem Vorrat nimmt, ist verplant und
 * zählt nicht: Reste sind, was übrig bleibt (`splitStock`).
 */

/** Ab wie vielen Tagen Resthaltbarkeit ein Lebensmittel als „bald verbrauchen“ gilt (Vorrat-Tab und Vorschläge). */
export const SOON_DAYS = 2;

/** Eine Zutat zählt als da, wenn der freie Vorrat mindestens diesen Anteil der Menge deckt – Mengen im Rezept sind Richtwerte. */
export const ENOUGH_SHARE = 0.9;

export interface StockSplit {
  /** Was der Plan nicht mehr braucht: die Posten des Vorrats mit ihrem Einkaufstag, ohne leere. */
  free: StockItem[];
  /** Was der Plan an den kommenden Tagen aus dem Vorrat nimmt, je Zutat (nach ID sortiert). */
  reserved: PantryItem[];
}

export interface SplitContext {
  /** Heutiges Datum (YYYY-MM-DD). */
  today: string;
  /** Gegessenes (`mealKey`, wie `eatenMeals` im Store): Seine Zutaten sind schon vom Vorrat abgezogen. */
  eaten: readonly string[];
  /** Rezept nach ID (Katalog, eigene und KI-Rezepte); gelöschte fehlen. */
  recipe: (id: string) => Recipe | undefined;
  ingredients: Map<string, Ingredient>;
}

/**
 * Teilt den Vorrat in Verplantes und Freies. Verplant ist, was die Gerichte ab heute, die noch nicht gegessen sind, aus
 * dem Vorrat nehmen – Rezeptmengen × Portionen plus Resteverwertung, wie „Gegessen“ es abbucht (`consumeMeal`) –, der
 * Reihe nach und die ältesten Posten zuerst. Ein Posten, der bis zum Tag eines Gerichts verdorben ist, gehört nicht dazu:
 * Dafür kauft der Plan frisch ein. Für heute zählt alles, was da ist – gekocht wird mit dem Vorhandenen.
 */
export function splitStock(stock: readonly StockItem[], plan: MonthPlan | null, ctx: SplitContext): StockSplit {
  const lots = stock.filter((s) => s.amount > 0).map((s) => ({ ...s }));
  const reserved = new Map<string, number>();
  if (plan) {
    const todayIndex = daysBetween(plan.startDate, ctx.today);
    const upcoming = plan.weeks
      .flatMap((w) => w.meals)
      .filter((m) => m.day >= todayIndex && m.portions > 0 && !ctx.eaten.includes(mealKey(m)))
      .sort((a, b) => a.day - b.day || MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType));
    // Dieselben Objekte wie in `lots`, nach Einkaufstag: Verbraucht wird das Älteste zuerst (wie in lib/pantry.ts).
    const byAge = [...lots].sort((a, b) => a.addedAt.localeCompare(b.addedAt));
    for (const meal of upcoming) {
      const date = addDays(plan.startDate, meal.day);
      for (const [ingredientId, amount] of needsOf(meal, ctx.recipe(meal.recipeId))) {
        const shelfLife = ctx.ingredients.get(ingredientId)?.shelfLifeDays ?? Infinity;
        let left = amount;
        for (const lot of byAge) {
          if (left <= 0) break;
          if (lot.ingredientId !== ingredientId || lot.amount <= 0) continue;
          if (date !== ctx.today && daysBetween(lot.addedAt, date) > shelfLife) continue;
          const used = Math.min(lot.amount, left);
          lot.amount -= used;
          left -= used;
          reserved.set(ingredientId, (reserved.get(ingredientId) ?? 0) + used);
        }
      }
    }
  }
  return {
    free: lots.map((s) => ({ ...s, amount: round1(s.amount) })).filter((s) => s.amount > 0),
    reserved: [...reserved]
      .map(([ingredientId, amount]) => ({ ingredientId, amount: round1(amount) }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => a.ingredientId.localeCompare(b.ingredientId)),
  };
}

/**
 * Was ein Gericht aus dem Vorrat nimmt, je Zutat; von einem gelöschten Rezept nur die Resteverwertung. Ein doppelt
 * gekochtes nimmt auch für seine Reste, die Reste selbst nichts (lib/leftovers.ts, Backlog V5.3).
 */
function needsOf(meal: PlannedMeal, recipe: Recipe | undefined): Map<string, number> {
  const needs = new Map<string, number>();
  const portions = cookedPortions(meal);
  for (const ri of recipe?.ingredients ?? []) needs.set(ri.ingredientId, (needs.get(ri.ingredientId) ?? 0) + ri.amount * portions);
  for (const e of meal.extras) needs.set(e.ingredientId, (needs.get(e.ingredientId) ?? 0) + e.amount);
  return needs;
}

export interface PantryRecipesInput {
  /** Freier Vorrat (`splitStock`). */
  free: readonly StockItem[];
  /** Verplantes (`splitStock`): Die Zeilen nennen es, es zählt aber nicht. */
  reserved?: readonly PantryItem[];
  /** Alle Rezepte (Katalog, eigene, gespeicherte); bei Gleichstand bleibt ihre Reihenfolge. */
  recipes: Iterable<Recipe>;
  ingredients: Map<string, Ingredient>;
  /** Essgewohnheiten wie im Planer (`planOptions` in lib/profile.ts). */
  preferences: Pick<PlanRequest, "diet" | "allergens" | "excludeIngredients" | "maxCookMinutes" | "rules">;
  /** Für so viele Portionen (Personen). */
  portions: number;
  now?: Date;
}

/** Eine Zutat des Rezepts, Mengen in ihrer Einheit. */
export interface PantryLine {
  ingredientId: string;
  /** Für alle Portionen. */
  needed: number;
  /** Davon im freien Vorrat (höchstens `needed`). */
  inStock: number;
  /** Im Vorrat, aber für den Plan verplant (alles davon, nicht nur für dieses Rezept). */
  planned: number;
  /** Tage, bis der älteste freie Posten verdirbt (negativ = überfällig); null ohne freien Vorrat. */
  daysLeft: number | null;
}

/** Was fürs Rezept fehlt – zum Einkaufen in ganzen Packungen, mit Richtpreis in Euro wie in der Einkaufsliste. */
export interface MissingItem {
  ingredientId: string;
  amount: number;
  packs: number;
  packSize: number;
  price: number;
}

export interface PantryRecipe {
  recipe: Recipe;
  lines: PantryLine[];
  /** 0–1: Durchschnitt über die Zutaten, wie viel der Menge der freie Vorrat deckt (ab `ENOUGH_SHARE` ganz). */
  coverage: number;
  /** Zutaten, die da sind („3 von 5 Zutaten da“). */
  have: number;
  total: number;
  /** Bald Ablaufendes aus dem freien Vorrat, das das Rezept verbraucht – das Dringendste zuerst. */
  soon: { ingredientId: string; daysLeft: number }[];
  missing: MissingItem[];
}

/**
 * Rezepte, für die schon etwas im freien Vorrat ist, und die zu den Essgewohnheiten passen. Reihenfolge: zuerst die, die
 * bald Ablaufendes verbrauchen – darunter die mit dem größten Anteil im Vorrat, dann die, die mehr davon verbrauchen, dann
 * die mit dem Dringendsten –, danach die übrigen nach Anteil. Bei Gleichstand weniger Fehlendes zuerst, sonst die
 * Reihenfolge der Rezepte.
 */
export function pantryRecipes(input: PantryRecipesInput): PantryRecipe[] {
  const { ingredients, portions, now = new Date() } = input;
  const free = [...input.free];
  const inStock = new Map<string, number>();
  for (const s of free) if (s.amount > 0) inStock.set(s.ingredientId, (inStock.get(s.ingredientId) ?? 0) + s.amount);
  const planned = new Map((input.reserved ?? []).map((r) => [r.ingredientId, r.amount]));
  const days = new Map<string, number | null>();
  const daysOf = (ingredient: Ingredient) => {
    if (!days.has(ingredient.id)) days.set(ingredient.id, daysLeft(free, ingredient, now));
    return days.get(ingredient.id) ?? null;
  };

  const found: (PantryRecipe & { position: number })[] = [];
  let position = 0;
  for (const recipe of input.recipes) {
    position++;
    if (!matchesPreferences(recipe, input.preferences, ingredients)) continue;
    const needed = new Map<string, number>();
    for (const ri of recipe.ingredients) {
      if (ri.amount > 0) needed.set(ri.ingredientId, (needed.get(ri.ingredientId) ?? 0) + ri.amount * portions);
    }
    if (![...needed.keys()].some((id) => (inStock.get(id) ?? 0) > 0)) continue;

    const lines: PantryLine[] = [];
    const missing: MissingItem[] = [];
    const soon: PantryRecipe["soon"] = [];
    let covered = 0;
    let have = 0;
    for (const [ingredientId, amount] of needed) {
      // Bekannt: Ohne die Zutat im Katalog passt kein Rezept zu den Essgewohnheiten (`matchesPreferences`).
      const ingredient = ingredients.get(ingredientId)!;
      const stock = inStock.get(ingredientId) ?? 0;
      const left = stock > 0 ? daysOf(ingredient) : null;
      lines.push({ ingredientId, needed: round1(amount), inStock: round1(Math.min(stock, amount)), planned: planned.get(ingredientId) ?? 0, daysLeft: left });
      if (left !== null && left <= SOON_DAYS) soon.push({ ingredientId, daysLeft: left });
      const share = Math.min(stock, amount) / amount;
      if (share >= ENOUGH_SHARE) {
        covered += 1;
        have += 1;
        continue;
      }
      covered += share;
      const short = amount - stock;
      const packs = Math.ceil(short / ingredient.packSize - 1e-9);
      missing.push({ ingredientId, amount: round1(short), packs, packSize: ingredient.packSize, price: round2(packs * ingredient.packPrice) });
    }
    soon.sort((a, b) => a.daysLeft - b.daysLeft);
    found.push({ recipe, lines, coverage: covered / lines.length, have, total: lines.length, soon, missing, position });
  }

  // Anteile auf sechs Stellen: Gleiche Anteile, verschieden gerechnet, sollen als gleich gelten.
  const share = (r: PantryRecipe) => Math.round(r.coverage * 1e6);
  return found
    .sort(
      (a, b) =>
        Number(b.soon.length > 0) - Number(a.soon.length > 0) ||
        share(b) - share(a) ||
        b.soon.length - a.soon.length ||
        (a.soon[0]?.daysLeft ?? 0) - (b.soon[0]?.daysLeft ?? 0) ||
        a.missing.length - b.missing.length ||
        a.position - b.position,
    )
    .map(({ position: _, ...rest }) => rest);
}

/** Ab diesem Anteil im freien Vorrat ist „das meiste schon da“ – im Bildschirm und in der Karte im Vorrat. */
export const MOST_SHARE = 0.5;

export interface PantrySections {
  /** „⏳ Verbraucht, was bald abläuft“: Rezepte mit bald Ablaufendem aus dem freien Vorrat, egal wie viel sonst da ist. */
  soon: PantryRecipe[];
  /** „🧺 Das meiste ist schon da“: die übrigen, für die mindestens `MOST_SHARE` da ist. */
  most: PantryRecipe[];
}

/**
 * Die Abschnitte des Bildschirms „Was kann ich damit kochen?“, je in der Reihenfolge von `pantryRecipes`. Getrennt,
 * damit ein Rezept, für das alles da ist, nicht hinter vielen mit einer einzigen bald ablaufenden Zutat verschwindet.
 */
export function pantrySections(list: readonly PantryRecipe[]): PantrySections {
  return {
    soon: list.filter((r) => r.soon.length > 0),
    most: list.filter((r) => r.soon.length === 0 && r.coverage >= MOST_SHARE),
  };
}

/**
 * Was dem Rezept fehlt, obwohl es im Vorrat liegt: Es ist für den Plan verplant – mit der verplanten Menge. Verplantes,
 * von dem frei genug da ist, nennt der Bildschirm nicht.
 */
export function reservedMissing(entry: PantryRecipe): { ingredientId: string; amount: number }[] {
  const missing = new Set(entry.missing.map((m) => m.ingredientId));
  return entry.lines.filter((l) => l.planned > 0 && missing.has(l.ingredientId)).map((l) => ({ ingredientId: l.ingredientId, amount: l.planned }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
