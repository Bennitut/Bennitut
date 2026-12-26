import { CATEGORY_ORDER } from "./emoji";
import type { Ingredient, Settings } from "./types";

/*
 * Einkaufsliste nach Laden sortieren (Backlog V5.4): Die Bereiche der Einkaufsliste (Kategorien der Zutaten) stehen in der
 * Reihenfolge, in der man durch den eigenen Laden geht; die Reihenfolge lässt sich ändern und steht in den Einstellungen
 * (`Settings.shops`, mit dem Konto abgeglichen). Je Laden eine Reihenfolge; ohne Laden gilt die Standardreihenfolge
 * (`CATEGORY_ORDER`: frisch zuerst, Vorratsschrank zuletzt). Abgehaktes rutscht nach unten. Ohne native Module (Tests).
 */

export type Category = Ingredient["category"];

/** Ein Laden mit eigener Reihenfolge der Bereiche. */
export interface Shop {
  /** Kennung („1“, „2“ …), bleibt beim Umbenennen gleich. */
  id: string;
  /** Name, den man selbst vergibt; leer beim ersten Laden. */
  name: string;
  /** Alle Bereiche in der Reihenfolge des Ladens. */
  order: Category[];
}

/** Höchstens so viele Läden. */
export const MAX_SHOPS = 10;
/** Höchstens so viele Zeichen im Namen eines Ladens. */
export const MAX_SHOP_NAME = 40;
const SHOP_ID = /^[a-z0-9]{1,20}$/;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Eine Reihenfolge aus dem Speicher bzw. von einem anderen Gerät: nur bekannte Bereiche, jeder einmal (das erste
 * Vorkommen zählt). Fehlt einer (etwa von einer App, die ihn noch nicht kannte), kommt er hinter den Bereich, der ihm in
 * der Standardreihenfolge vorausgeht – geht ihm keiner voraus, nach vorn. Keine Liste: null.
 */
export function readOrder(raw: unknown): Category[] | null {
  if (!Array.isArray(raw)) return null;
  const order: Category[] = [];
  for (const value of raw) {
    if (CATEGORY_ORDER.includes(value as Category) && !order.includes(value as Category)) order.push(value as Category);
  }
  CATEGORY_ORDER.forEach((category, index) => {
    if (order.includes(category)) return;
    const before = CATEGORY_ORDER.slice(0, index).filter((c) => order.includes(c)).pop();
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, category);
  });
  return order;
}

/** Ist das die Standardreihenfolge? */
export const isDefaultOrder = (order: readonly Category[]) => order.length === CATEGORY_ORDER.length && order.every((c, i) => c === CATEGORY_ORDER[i]);

/** Schiebt einen Bereich um eine Stelle nach oben (−1) bzw. unten (+1); am Rand: dasselbe Array. */
export function moveCategory(order: readonly Category[], category: Category, by: -1 | 1): Category[] {
  const from = order.indexOf(category);
  const to = from + by;
  if (from < 0 || to < 0 || to >= order.length) return order as Category[];
  const next = [...order];
  next[from] = next[to]!;
  next[to] = category;
  return next;
}

/** Der gewählte Laden, sonst der erste; ohne Läden keiner. */
const chosenShop = ({ shops, shopId }: Pick<Settings, "shops" | "shopId">) => shops.find((s) => s.id === shopId) ?? shops[0];

/** Die Reihenfolge des gewählten Ladens (vollständig); ohne Laden die Standardreihenfolge. */
export function shopOrder(settings: Pick<Settings, "shops" | "shopId">): Category[] {
  return readOrder(chosenShop(settings)?.order) ?? [...CATEGORY_ORDER];
}

/**
 * Neue Reihenfolge für den gewählten Laden (bzw. den ersten). Ohne Laden legt die erste Änderung einen an und wählt
 * ihn – für die Standardreihenfolge braucht es keinen (unverändert: dieselben Werte).
 */
export function withShopOrder(settings: Pick<Settings, "shops" | "shopId">, order: readonly Category[]): Pick<Settings, "shops" | "shopId"> {
  const complete = readOrder(order) ?? [...CATEGORY_ORDER];
  const shop = chosenShop(settings);
  if (!shop) return isDefaultOrder(complete) ? { shops: settings.shops, shopId: settings.shopId } : { shops: [{ id: "1", name: "", order: complete }], shopId: "1" };
  const same = complete.length === shop.order.length && complete.every((c, i) => c === shop.order[i]);
  return { shops: same ? settings.shops : settings.shops.map((s) => (s === shop ? { ...s, order: complete } : s)), shopId: shop.id };
}

/**
 * Läden aus dem Speicher bzw. von einem anderen Gerät (Abgleich, lib/dataSync.ts): nur mit gültiger, eindeutiger
 * Kennung, Namen als Text (ohne Leerzeichen am Rand, gekürzt) und Reihenfolge als Liste (ergänzt wie bei `readOrder`);
 * höchstens `MAX_SHOPS`. Felder einer neueren App fallen weg. Keine Liste: null.
 */
export function readShops(raw: unknown): Shop[] | null {
  if (!Array.isArray(raw)) return null;
  const shops: Shop[] = [];
  for (const item of raw) {
    if (shops.length >= MAX_SHOPS) break;
    if (!isObject(item) || typeof item.id !== "string" || !SHOP_ID.test(item.id) || typeof item.name !== "string") continue;
    const order = readOrder(item.order);
    if (!order || shops.some((s) => s.id === item.id)) continue;
    shops.push({ id: item.id, name: item.name.trim().slice(0, MAX_SHOP_NAME), order });
  }
  return shops;
}

/** Ein Bereich der Einkaufsliste mit seinen Zeilen; `done`: alles darin abgehakt. */
export interface ShopGroup<T> {
  category: Category;
  items: T[];
  done: boolean;
}

/**
 * Die Einkaufsliste in Bereichen, in der Reihenfolge des Ladens: In jedem Bereich zuerst, was noch fehlt, dann
 * Abgehaktes (sonst in der Reihenfolge der Eingabe, z. B. nach Namen); Bereiche, in denen alles abgehakt ist, rutschen
 * ans Ende – untereinander wieder in der Reihenfolge des Ladens. Zeilen ohne bekannten Bereich fehlen.
 */
export function shopGroups<T>(items: readonly T[], categoryOf: (item: T) => Category | undefined, isChecked: (item: T) => boolean, order: readonly Category[]): ShopGroup<T>[] {
  const groups = order.flatMap((category) => {
    const inGroup = items.filter((item) => categoryOf(item) === category);
    if (inGroup.length === 0) return [];
    const open = inGroup.filter((item) => !isChecked(item));
    return [{ category, items: [...open, ...inGroup.filter((item) => isChecked(item))], done: open.length === 0 }];
  });
  return [...groups.filter((g) => !g.done), ...groups.filter((g) => g.done)];
}

/**
 * Eine Liste ohne Bereiche (z. B. die Zeilen „Zusätzlich“): zuerst alles, was noch fehlt, in der Reihenfolge des Ladens,
 * dann Abgehaktes ebenso; innerhalb eines Bereichs in der Reihenfolge der Eingabe. Ohne bekannten Bereich ans Ende.
 */
export function shopSorted<T>(items: readonly T[], categoryOf: (item: T) => Category | undefined, isChecked: (item: T) => boolean, order: readonly Category[]): T[] {
  const rank = (item: T) => {
    const category = categoryOf(item);
    const index = category ? order.indexOf(category) : -1;
    return (isChecked(item) ? order.length + 1 : 0) + (index < 0 ? order.length : index);
  };
  // Array.prototype.sort ist stabil: Gleich eingeordnete Zeilen behalten die Reihenfolge der Eingabe.
  return [...items].sort((a, b) => rank(a) - rank(b));
}
