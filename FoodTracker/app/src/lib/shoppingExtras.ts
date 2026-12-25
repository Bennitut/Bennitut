import type { Ingredient, PantryItem } from "./types";

/*
 * „Fehlendes auf die Einkaufsliste“ (Backlog V5.2 Teil 4): Was einem Vorschlag aus „Was kann ich kochen?“ fehlt, kommt
 * mit einem Tipp in eigene Zeilen „Zusätzlich“ der Einkaufsliste – neben dem Wocheneinkauf des Plans und auch ohne Plan.
 * Je Zutat eine Zeile; sie merkt sich, wie viel welches Rezept braucht. Dasselbe Rezept noch einmal ändert nichts, zwei
 * Rezepte mit derselben Zutat zählen zusammen. Abgehakt und über „Abgehaktes in den Vorrat“ gebucht, kommt eine Zeile
 * als ganze Packungen in den Vorrat und ist danach weg – so kommt nichts doppelt hinein. Ohne native Module (Tests).
 */

export interface ShoppingExtra {
  ingredientId: string;
  /** Was die Rezepte brauchen: Rezept-ID → Menge in der Einheit der Zutat. */
  needs: Record<string, number>;
  /** Abgehakt (im Einkaufswagen). */
  checked: boolean;
  /** Wann die Zeile auf die Liste kam (ISO-Zeitpunkt). */
  addedAt: string;
}

/** Eine Zeile „Zusätzlich“, wie die Einkaufsliste sie zeigt. */
export interface ExtraLine {
  ingredientId: string;
  /** Was alle Rezepte zusammen brauchen. */
  amount: number;
  /** Ganze Packungen dafür. */
  packs: number;
  packSize: number;
  /** Richtpreis in Euro wie in der Einkaufsliste. */
  price: number;
  /** Für diese Rezepte, in der Reihenfolge, in der sie dazukamen. */
  recipeIds: string[];
  checked: boolean;
}

/** IDs wie im Vorrat bzw. bei Rezepten (lib/dataSync.ts) – damit die Zeilen später auch so abgleichen können. */
const INGREDIENT_ID = /^[a-z0-9_]{1,60}$/;
const RECIPE_ID = /^[A-Za-z0-9_-]{1,100}$/;
/** Höchstens so viel je Rezept (wie eine Menge im Vorrat). */
const MAX_AMOUNT = 1_000_000;
/** Mengen gelten bis auf eine Nachkommastelle (wie im Vorrat). */
const EPSILON = 0.05;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
const total = (needs: Record<string, number>) => Object.values(needs).reduce((sum, n) => sum + n, 0);
const packsFor = (amount: number, packSize: number) => Math.ceil(amount / packSize - 1e-9);

/**
 * Setzt, was einem Rezept fehlt, auf die Liste (je Zutat die größere Menge von bisher und jetzt – nie weniger). Wird
 * eine abgehakte Zeile dadurch eine Packung größer, ist der Haken weg: Was im Wagen liegt, reicht nicht mehr. Mengen ohne
 * Bedarf und Zutaten, die der Katalog nicht kennt, kommen nicht auf die Liste. Unverändert: dasselbe Array.
 */
export function addMissing(
  extras: readonly ShoppingExtra[],
  recipeId: string,
  missing: readonly { ingredientId: string; amount: number }[],
  ingredients: Map<string, Ingredient>,
  now: string,
): ShoppingExtra[] {
  let next: ShoppingExtra[] | null = null;
  for (const { ingredientId, amount } of missing) {
    const ingredient = ingredients.get(ingredientId);
    const wanted = round1(Math.min(amount, MAX_AMOUNT));
    if (!ingredient || !(wanted > 0)) continue;
    const list: ShoppingExtra[] = next ?? [...extras];
    const index = list.findIndex((e) => e.ingredientId === ingredientId);
    const old = index >= 0 ? list[index] : undefined;
    if (old && (old.needs[recipeId] ?? 0) >= wanted - EPSILON) continue;
    const needs = { ...old?.needs, [recipeId]: wanted };
    const grows = old !== undefined && packsFor(total(needs), ingredient.packSize) > packsFor(total(old.needs), ingredient.packSize);
    const row: ShoppingExtra = old ? { ...old, needs, checked: old.checked && !grows } : { ingredientId, needs, checked: false, addedAt: now };
    if (index >= 0) list[index] = row;
    else list.push(row);
    next = list;
  }
  return next ?? (extras as ShoppingExtra[]);
}

/** Steht alles, was dem Rezept fehlt, schon für dieses Rezept auf der Liste (mindestens in dieser Menge)? */
export function missingOnList(extras: readonly ShoppingExtra[], recipeId: string, missing: readonly { ingredientId: string; amount: number }[]): boolean {
  return missing.every(({ ingredientId, amount }) => {
    const need = extras.find((e) => e.ingredientId === ingredientId)?.needs[recipeId];
    return need !== undefined && need >= round1(amount) - EPSILON;
  });
}

/** Die Zeilen „Zusätzlich“ mit ganzen Packungen und Richtpreis; Zutaten, die der Katalog nicht kennt, fehlen. */
export function extraLines(extras: readonly ShoppingExtra[], ingredients: Map<string, Ingredient>): ExtraLine[] {
  return extras.flatMap((extra) => {
    const ingredient = ingredients.get(extra.ingredientId);
    if (!ingredient) return [];
    const amount = round1(total(extra.needs));
    const packs = packsFor(amount, ingredient.packSize);
    return [
      {
        ingredientId: extra.ingredientId,
        amount,
        packs,
        packSize: ingredient.packSize,
        price: round2(packs * ingredient.packPrice),
        recipeIds: Object.keys(extra.needs),
        checked: extra.checked,
      },
    ];
  });
}

/** Haken an bzw. weg; eine Zeile, die es nicht gibt, ändert nichts (dasselbe Array). */
export function toggleExtra(extras: readonly ShoppingExtra[], ingredientId: string): ShoppingExtra[] {
  if (!extras.some((e) => e.ingredientId === ingredientId)) return extras as ShoppingExtra[];
  return extras.map((e) => (e.ingredientId === ingredientId ? { ...e, checked: !e.checked } : e));
}

/** Nimmt eine Zeile von der Liste; eine Zeile, die es nicht gibt, ändert nichts (dasselbe Array). */
export function removeExtra(extras: readonly ShoppingExtra[], ingredientId: string): ShoppingExtra[] {
  if (!extras.some((e) => e.ingredientId === ingredientId)) return extras as ShoppingExtra[];
  return extras.filter((e) => e.ingredientId !== ingredientId);
}

/**
 * „Abgehaktes in den Vorrat“: Abgehakte Zeilen kommen als ganze Packungen × Packungsgröße in den Vorrat und von der
 * Liste – ein zweiter Tipp findet sie nicht mehr. Ohne Abgehaktes: keine Posten und dasselbe Array.
 */
export function bookExtras(extras: readonly ShoppingExtra[], ingredients: Map<string, Ingredient>): { items: PantryItem[]; extras: ShoppingExtra[] } {
  const items: PantryItem[] = [];
  const booked = new Set<string>();
  for (const line of extraLines(extras, ingredients)) {
    if (!line.checked || line.packs <= 0) continue;
    items.push({ ingredientId: line.ingredientId, amount: line.packs * line.packSize });
    booked.add(line.ingredientId);
  }
  if (booked.size === 0) return { items, extras: extras as ShoppingExtra[] };
  return { items, extras: extras.filter((e) => !booked.has(e.ingredientId)) };
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Was die Rezepte einer Zeile brauchen, ohne Unbrauchbares (ungültige Rezept-IDs, Mengen zu groß oder ohne Bedarf – auch
 * gerundet nicht).
 */
function readNeeds(raw: unknown): Record<string, number> {
  const needs: Record<string, number> = {};
  if (!isObject(raw)) return needs;
  for (const [recipeId, amount] of Object.entries(raw)) {
    if (RECIPE_ID.test(recipeId) && typeof amount === "number" && Number.isFinite(amount) && amount <= MAX_AMOUNT && round1(amount) > 0) needs[recipeId] = round1(amount);
  }
  return needs;
}

/**
 * Eine Zeile von einem anderen Gerät (Abgleich mit dem Konto, lib/dataSync.ts – der Server prüft sie genauso): ID der
 * Zutat, Rezepte mit ihrer Menge, Haken und Zeitpunkt als Text; sonst null. Felder einer neueren App fallen weg.
 */
export function readShoppingExtra(ingredientId: string, raw: unknown): ShoppingExtra | null {
  if (!INGREDIENT_ID.test(ingredientId) || !isObject(raw) || typeof raw.checked !== "boolean") return null;
  if (typeof raw.addedAt !== "string" || raw.addedAt.length > 40) return null;
  const needs = readNeeds(raw.needs);
  if (Object.keys(needs).length === 0) return null;
  return { ingredientId, needs, checked: raw.checked, addedAt: raw.addedAt };
}

/**
 * Die Zeilen aus dem Speicher (bzw. später von einem anderen Gerät): nur gültige, je Zutat eine – doppelte legt sie
 * zusammen (je Rezept die größere Menge, Haken und Zeitpunkt der ersten). Zeilen ohne Bedarf fallen weg.
 */
export function readShoppingExtras(raw: unknown): ShoppingExtra[] {
  if (!Array.isArray(raw)) return [];
  const result: ShoppingExtra[] = [];
  for (const item of raw) {
    if (!isObject(item) || typeof item.ingredientId !== "string" || !INGREDIENT_ID.test(item.ingredientId)) continue;
    const needs = readNeeds(item.needs);
    if (Object.keys(needs).length === 0) continue;
    const same = result.find((e) => e.ingredientId === item.ingredientId);
    if (same) {
      for (const [recipeId, amount] of Object.entries(needs)) same.needs[recipeId] = Math.max(same.needs[recipeId] ?? 0, amount);
      continue;
    }
    result.push({
      ingredientId: item.ingredientId,
      needs,
      checked: item.checked === true,
      addedAt: typeof item.addedAt === "string" && item.addedAt.length <= 40 ? item.addedAt : "",
    });
  }
  return result;
}
