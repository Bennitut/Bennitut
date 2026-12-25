// Verlauf vergangener Plan-Tage (V4.1 Teil 2, Benjamins Wunsch vom 09.12.2026): was geplant war und ob es gegessen
// wurde – auch nachdem ein neuer Plan den alten ersetzt hat (auf dem Gerät oder über den Abgleich). Ohne native Module,
// damit alles in test/ läuft.
//
// Grundsätze:
// - Ändern sich Plan oder Gegessenes, kommen die vergangenen Tage des bisherigen Stands in den Verlauf
//   (`keepPastDays`, im Store bei jeder Änderung). Vergangen heißt: vor dem heutigen Tag.
// - Ein Tag kommt nur einmal vor. Je Mahlzeit gilt die neuere Fassung; was sie nicht hat (z. B. Frühstück, nachdem es im
//   Fragebogen abgewählt wurde), bleibt, wie es war. Nichts wird automatisch gelöscht.
// - Die Ansicht (`pastPlanDays`) zeigt den Verlauf und dazu die vergangenen Tage des aktuellen Plans.
// - Gespeichert wird wie beim Tagebuch unter eigenen Schlüsseln (ein Teil pro Jahr), nicht im übrigen Zustand – so geht
//   der Verlauf nicht verloren, wenn Fotos und importierte Rezepte den Speicher füllen.
// - Doppelt gekochte Gerichte und ihre Reste (V5.3) behalten ihre Verbindung: beim Gericht, wann es die Reste gab, bei
//   den Resten, von welchem Gericht sie sind – mit Datum, weil der Plan, aus dem sie kamen, nicht bleibt.
import { addDays, daysBetween } from "./dates";
import type { KeyValueStorage } from "./diary";
import { leftoverFits } from "./leftovers";
import { mealKey } from "./replan";
import { MEAL_TYPES, type MealType, type MonthPlan } from "./types";

/** Ein Gericht an einem vergangenen Plan-Tag. */
export interface PastMeal {
  mealType: MealType;
  recipeId: string;
  /** Name beim Planen – für Rezepte, die es nicht mehr gibt. */
  recipeName: string;
  portions: number;
  kcalPerPortion: number;
  eaten: boolean;
  /** Doppelt gekocht (V5.3): Die Reste gab es an diesem Tag zu dieser Mahlzeit. */
  leftovers?: PastSlot;
  /** Reste (V5.3) des Gerichts von diesem Tag und dieser Mahlzeit. */
  leftoverOf?: PastSlot;
}

/** Tag (YYYY-MM-DD) und Mahlzeit im Verlauf. */
export interface PastSlot {
  date: string;
  mealType: MealType;
}

/** Vergangene Plan-Tage: Datum (YYYY-MM-DD) → Gerichte in der Reihenfolge Frühstück, Mittag, Abend. */
export type PlanHistory = Readonly<Record<string, readonly PastMeal[]>>;

/** Ein Tag in der Ansicht. */
export interface PastDay {
  date: string;
  meals: readonly PastMeal[];
}

const order = (meal: PastMeal) => MEAL_TYPES.indexOf(meal.mealType);

/** Die Tage eines Plans vor `today`, je Datum die Gerichte. */
function daysBefore(plan: MonthPlan | null, eaten: readonly string[], today: string): Map<string, PastMeal[]> {
  const days = new Map<string, PastMeal[]>();
  if (!plan) return days;
  const eatenKeys = new Set(eaten);
  for (const week of plan.weeks) {
    for (const meal of week.meals) {
      const date = addDays(plan.startDate, meal.day);
      if (date >= today) continue;
      const meals = days.get(date) ?? [];
      const at = (slot: { day: number; mealType: MealType }): PastSlot => ({ date: addDays(plan.startDate, slot.day), mealType: slot.mealType });
      meals.push({
        mealType: meal.mealType,
        recipeId: meal.recipeId,
        recipeName: meal.recipeName,
        portions: meal.portions,
        kcalPerPortion: Math.round(meal.nutrientsPerPortion.kcal),
        eaten: eatenKeys.has(mealKey(meal)),
        ...(meal.leftovers ? { leftovers: at(meal.leftovers) } : {}),
        ...(meal.leftoverOf ? { leftoverOf: at(meal.leftoverOf) } : {}),
      });
      days.set(date, meals);
    }
  }
  return days;
}

const sameSlot = (a: PastSlot | undefined, b: PastSlot | undefined) => a === b || (!!a && !!b && a.date === b.date && a.mealType === b.mealType);

const sameMeal = (a: PastMeal, b: PastMeal) =>
  a.mealType === b.mealType &&
  a.recipeId === b.recipeId &&
  a.recipeName === b.recipeName &&
  a.portions === b.portions &&
  a.kcalPerPortion === b.kcalPerPortion &&
  a.eaten === b.eaten &&
  sameSlot(a.leftovers, b.leftovers) &&
  sameSlot(a.leftoverOf, b.leftoverOf);

/** Ein Tag mit der neueren Fassung je Mahlzeit; unverändert derselbe Tag (dann muss nichts gespeichert werden). */
function mergeDay(older: readonly PastMeal[] | undefined, newer: readonly PastMeal[]): readonly PastMeal[] {
  const byType = new Map((older ?? []).map((m) => [m.mealType, m]));
  for (const meal of newer) byType.set(meal.mealType, meal);
  const merged = [...byType.values()].sort((a, b) => order(a) - order(b));
  return older && older.length === merged.length && older.every((m, i) => sameMeal(m, merged[i]!)) ? older : merged;
}

/** Übernimmt die Tage des Plans vor `today` in den Verlauf; ohne Änderung derselbe Verlauf. */
export function recordPastDays(history: PlanHistory, plan: MonthPlan | null, eaten: readonly string[], today: string): PlanHistory {
  let next: Record<string, readonly PastMeal[]> | null = null;
  for (const [date, meals] of daysBefore(plan, eaten, today)) {
    const merged = mergeDay(history[date], meals);
    if (merged === history[date]) continue;
    next ??= { ...history };
    next[date] = merged;
  }
  return next ?? history;
}

/**
 * Ein Tag von einem anderen Gerät (Abgleich mit dem Konto, lib/dataSync.ts): Je Mahlzeit gilt dessen Fassung, was nur
 * dieses Gerät an dem Tag kennt, bleibt. Ohne Änderung derselbe Verlauf.
 */
export function withPastDay(history: PlanHistory, date: string, meals: readonly PastMeal[]): PlanHistory {
  const merged = mergeDay(history[date], meals);
  return merged === history[date] ? history : { ...history, [date]: merged };
}

/** Ob das ein Tag ist, wie ihn der Verlauf speichert (YYYY-MM-DD). */
export const isPastDate = (date: string) => DATE.test(date);

/**
 * Wohin bzw. woher Reste eines Gerichts am Tag `date` zur Mahlzeit `mealType` kamen (V5.3) – nur, wenn sie dorthin passen
 * (lib/leftovers.ts: später am selben Tag oder höchstens drei Tage danach); sonst nichts, und das Gericht ist ein eigenes.
 */
function readLink(date: string, mealType: MealType, leftovers: unknown, leftoverOf: unknown): Pick<PastMeal, "leftovers" | "leftoverOf"> {
  const slot = (raw: unknown): PastSlot | null => {
    if (raw && typeof raw === "object") {
      const { date: d, mealType: m } = raw as Record<string, unknown>;
      if (typeof d === "string" && DATE.test(d) && MEAL_TYPES.includes(m as MealType)) return { date: d, mealType: m as MealType };
    }
    return null;
  };
  const fits = (source: PastSlot, target: PastSlot) =>
    leftoverFits({ day: 0, mealType: source.mealType }, { day: daysBetween(source.date, target.date), mealType: target.mealType });
  const own = { date, mealType };
  const target = slot(leftovers);
  if (target && leftoverOf === undefined && fits(own, target)) return { leftovers: target };
  const source = slot(leftoverOf);
  if (source && leftovers === undefined && fits(source, own)) return { leftoverOf: source };
  return {};
}

/**
 * Gerichte eines Tages (`date`) von einem anderen Gerät, jedes für sich geprüft wie beim Laden: Unbrauchbares und
 * Mahlzeiten, die diese App nicht kennt (aus einer neueren), fallen weg, unbekannte Felder auch; je Mahlzeit gilt das
 * letzte Gericht. null, wenn nichts übrig bleibt.
 */
export function readPastDay(raw: unknown, date: string): PastMeal[] | null {
  const meals = raw && typeof raw === "object" ? (raw as { meals?: unknown }).meals : undefined;
  if (!Array.isArray(meals)) return null;
  const byType = new Map<MealType, PastMeal>();
  for (const m of meals as unknown[]) {
    if (!m || typeof m !== "object") continue;
    const { mealType, recipeId, recipeName, portions, kcalPerPortion, eaten } = m as Record<string, unknown>;
    if (!MEAL_TYPES.includes(mealType as MealType) || typeof eaten !== "boolean") continue;
    if (typeof recipeId !== "string" || recipeId.length === 0 || recipeId.length > 200 || typeof recipeName !== "string") continue;
    if (!amount(portions, 1000) || !amount(kcalPerPortion, 100_000)) continue;
    const { leftovers, leftoverOf } = m as Record<string, unknown>;
    const link = DATE.test(date) ? readLink(date, mealType as MealType, leftovers, leftoverOf) : {};
    byType.set(mealType as MealType, { mealType: mealType as MealType, recipeId, recipeName: recipeName.slice(0, 300), portions, kcalPerPortion, eaten, ...link });
  }
  return byType.size > 0 ? [...byType.values()].sort((a, b) => order(a) - order(b)) : null;
}

/** Was der Verlauf vom Zustand der App braucht. */
interface PlanState {
  plan: MonthPlan | null;
  eatenMeals: readonly string[];
  planHistory: PlanHistory;
}

/**
 * Beim Übergang zu einem neuen Zustand: Haben sich Plan oder Gegessenes geändert (neuer Plan, „Neu planen“, Tauschen,
 * Abgleich, ein Haken), kommen die vergangenen Tage des bisherigen Stands in den Verlauf – gerechnet ab heute, damit
 * auch Tage dabei sind, die seit der letzten Änderung vergangen sind. Sonst bleibt der Zustand derselbe.
 */
export function keepPastDays<S extends PlanState>(before: PlanState, after: S, today: string): S {
  if (before.plan === after.plan && before.eatenMeals === after.eatenMeals) return after;
  const planHistory = recordPastDays(after.planHistory, before.plan, before.eatenMeals, today);
  return planHistory === after.planHistory ? after : { ...after, planHistory };
}

/** Alle vergangenen Plan-Tage, neueste zuerst: der Verlauf und die vergangenen Tage des aktuellen Plans (die gelten). */
export function pastPlanDays(history: PlanHistory, plan: MonthPlan | null, eaten: readonly string[], today: string): PastDay[] {
  const all = recordPastDays(history, plan, eaten, today);
  return Object.keys(all)
    .filter((date) => date < today)
    .sort((a, b) => b.localeCompare(a))
    .map((date) => ({ date, meals: all[date]! }));
}

// ---------------------------------------------------------------------------------------------------------------
// Speicher: ein Schlüssel mit der Übersicht der Jahre, dazu ein Schlüssel pro Jahr mit den Gerichten in Kurzform.
// ---------------------------------------------------------------------------------------------------------------

export const PLAN_HISTORY_KEY = "foodtracker/planHistory/v1";
const yearKey = (year: string) => `${PLAN_HISTORY_KEY}/${year}`;

/**
 * Gericht in Kurzform: Datum, Mahlzeit, Rezept-ID, Name, Portionen, kcal pro Portion, gegessen (1/0) – bei doppelt
 * gekochten Gerichten und Resten (V5.3) dazu, wann es die Reste gab bzw. von welchem Gericht sie sind („Datum:Mahlzeit“).
 */
type Row = [string, MealType, string, string, number, number, 0 | 1] | [string, MealType, string, string, number, number, 0 | 1, RowLink];
type RowLink = { leftovers: string } | { leftoverOf: string };

const slotText = (slot: PastSlot) => `${slot.date}:${slot.mealType}`;
/** „Datum:Mahlzeit“ aus einer Zeile als Platz – oder etwas, das `readLink` verwirft. */
const slotOfText = (text: unknown) => (typeof text === "string" ? { date: text.slice(0, 10), mealType: text.slice(11) } : null);

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const amount = (value: unknown, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max;

function fromRow(row: unknown): [string, PastMeal] | null {
  if (!Array.isArray(row)) return null;
  const [date, mealType, recipeId, recipeName, portions, kcalPerPortion, eaten] = row as unknown[];
  if (typeof date !== "string" || !DATE.test(date) || !MEAL_TYPES.includes(mealType as MealType)) return null;
  if (typeof recipeId !== "string" || recipeId.length === 0 || recipeId.length > 200 || typeof recipeName !== "string") return null;
  if (!amount(portions, 1000) || !amount(kcalPerPortion, 100_000)) return null;
  const link = row.length > 7 && row[7] && typeof row[7] === "object" ? (row[7] as Record<string, unknown>) : {};
  const leftovers = "leftovers" in link ? slotOfText(link.leftovers) : undefined;
  const leftoverOf = "leftoverOf" in link ? slotOfText(link.leftoverOf) : undefined;
  return [date, { mealType: mealType as MealType, recipeId, recipeName: recipeName.slice(0, 300), portions, kcalPerPortion, eaten: eaten === 1, ...readLink(date, mealType as MealType, leftovers, leftoverOf) }];
}

/** Alle Schlüssel mit ihrem Inhalt; Jahre ohne Tage bekommen einen leeren Teil, damit nichts Altes stehen bleibt. */
function historyParts(history: PlanHistory, knownYears: Iterable<string>): Map<string, string> {
  const byYear = new Map<string, Row[]>();
  for (const year of knownYears) byYear.set(year, []);
  for (const date of Object.keys(history).sort()) {
    const year = date.slice(0, 4);
    const rows = byYear.get(year) ?? [];
    for (const m of history[date]!) {
      const row: Row = [date, m.mealType, m.recipeId, m.recipeName, m.portions, m.kcalPerPortion, m.eaten ? 1 : 0];
      const link: RowLink | null = m.leftovers ? { leftovers: slotText(m.leftovers) } : m.leftoverOf ? { leftoverOf: slotText(m.leftoverOf) } : null;
      rows.push(link ? [...row, link] : row);
    }
    byYear.set(year, rows);
  }
  const parts = new Map<string, string>();
  const years = [...byYear.keys()].sort();
  for (const year of years) parts.set(yearKey(year), JSON.stringify(byYear.get(year)));
  parts.set(PLAN_HISTORY_KEY, JSON.stringify({ version: 1, years }));
  return parts;
}

/**
 * Speichert, was sich seit dem letzten Mal geändert hat (`written` merkt sich das Geschriebene): erst die Jahre, dann die
 * Übersicht. Wirft bei einem Fehler (z. B. Speicher voll) – die App zeigt dann einen Hinweis.
 */
export async function savePlanHistory(storage: KeyValueStorage, history: PlanHistory, written: Map<string, string>): Promise<void> {
  const knownYears = [...written.keys()].filter((k) => k.startsWith(`${PLAN_HISTORY_KEY}/`)).map((k) => k.slice(PLAN_HISTORY_KEY.length + 1));
  const parts = historyParts(history, knownYears);
  const keys = [...parts.keys()].sort((a, b) => (a === PLAN_HISTORY_KEY ? 1 : b === PLAN_HISTORY_KEY ? -1 : a.localeCompare(b)));
  for (const key of keys) {
    const value = parts.get(key)!;
    if (written.get(key) === value) continue;
    await storage.setItem(key, value);
    written.set(key, value);
  }
}

export interface LoadedPlanHistory {
  history: PlanHistory;
  /** Was gerade im Speicher steht (für `savePlanHistory`). */
  written: Map<string, string>;
  /** Unlesbare Teile; ihr Inhalt wurde vorher unter „…/kaputt-<Zeit>“ gesichert. */
  corrupt: string[];
}

/** Lädt den Verlauf. Wirft nur, wenn der Speicher selbst nicht lesbar ist – dann darf die App nichts speichern. */
export async function loadPlanHistory(storage: KeyValueStorage, now = new Date()): Promise<LoadedPlanHistory> {
  const written = new Map<string, string>();
  const corrupt: string[] = [];
  const backup = async (key: string, raw: string) => {
    corrupt.push(key);
    await storage.setItem(`${key}/kaputt-${now.getTime()}`, raw).catch(() => {});
  };
  let years: string[] = [];
  const rawMeta = await storage.getItem(PLAN_HISTORY_KEY);
  if (rawMeta !== null) {
    try {
      const meta = JSON.parse(rawMeta) as { years?: unknown };
      years = Array.isArray(meta.years) ? meta.years.filter((y): y is string => typeof y === "string" && /^\d{4}$/.test(y)) : [];
      written.set(PLAN_HISTORY_KEY, rawMeta);
    } catch {
      await backup(PLAN_HISTORY_KEY, rawMeta);
    }
  }
  // Auch das laufende und das letzte Jahr ansehen – falls zuletzt nur der Teil eines Jahres gespeichert wurde. Ist die
  // Übersicht kaputt, alle Jahre seit 2020 (wie beim Tagebuch).
  const thisYear = now.getFullYear();
  const probe = corrupt.length > 0 ? Array.from({ length: thisYear - 2019 + 1 }, (_, i) => String(2020 + i)) : [String(thisYear - 1), String(thisYear)];
  const history: Record<string, PastMeal[]> = {};
  for (const year of [...new Set([...years, ...probe])].sort()) {
    const raw = await storage.getItem(yearKey(year));
    if (raw === null) continue;
    try {
      const rows = JSON.parse(raw) as unknown;
      if (!Array.isArray(rows)) throw new Error("keine Liste");
      for (const row of rows) {
        const parsed = fromRow(row);
        if (!parsed || parsed[0].slice(0, 4) !== year) continue;
        const [date, meal] = parsed;
        const meals = (history[date] ??= []);
        const same = meals.findIndex((m) => m.mealType === meal.mealType);
        if (same >= 0) meals[same] = meal;
        else meals.push(meal);
      }
      written.set(yearKey(year), raw);
    } catch {
      await backup(yearKey(year), raw);
    }
  }
  for (const meals of Object.values(history)) meals.sort((a, b) => order(a) - order(b));
  return { history, written, corrupt };
}
