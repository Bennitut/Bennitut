// Wasser trinken (Backlog V5.5): Jedes Glas ist ein Eintrag im Tagebuch (`source: "wasser"`, Menge in `water`). So wird
// es für immer gespeichert, mit der Historie gesichert und gleicht sich ab wie die Mahlzeiten – und zwei Geräte, die
// beide offline etwas eintragen, verlieren keine Gläser (Tagessummen würden sich gegenseitig überschreiben).
// „Rückgängig“ löscht das zuletzt eingetragene Glas des Tages. Ohne native Module, damit alles in test/ läuft.
import type { DiaryEntry, MealEntry } from "./types";

/** So viele ml kommen mit einem Tipp dazu, solange nichts anderes eingestellt ist. */
export const DEFAULT_GLASS_ML = 250;
/** Größen zur Auswahl: Gläser, eine Dose und Flaschen. */
export const GLASS_CHOICES: readonly number[] = [200, 250, 300, 330, 500, 750, 1000];
/** Ein Eintrag hat 50 bis 2000 ml – mehr ist keine Portion, sondern ein Tippfehler. */
export const WATER_MIN_ML = 50;
export const WATER_MAX_ML = 2000;
/** Tagesziel, solange nichts anderes eingestellt ist: 2 l. */
export const DEFAULT_WATER_GOAL_ML = 2000;
export const WATER_GOAL_MIN_ML = 500;
export const WATER_GOAL_MAX_ML = 6000;
/** Im Profil ändert sich das Tagesziel in Schritten zu 250 ml (V5.5 Teil 2). */
export const WATER_GOAL_STEP_ML = 250;

export type WaterEntry = DiaryEntry & { source: "wasser"; water: number };

export const isWater = (entry: DiaryEntry): entry is WaterEntry => entry.source === "wasser";
/** Eine Mahlzeit: weder ein Glas Wasser noch ein Wiegen (Backlog V5.6, lib/weight.ts). */
export const isMeal = (entry: DiaryEntry): entry is MealEntry => entry.source !== "wasser" && entry.source !== "gewicht";

const wholeMl = (value: unknown, min: number, max: number): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : null;

/** Menge eines Glases bzw. Eintrags: ganze ml von 50 bis 2000, sonst null. */
export const readWaterAmount = (value: unknown): number | null => wholeMl(value, WATER_MIN_ML, WATER_MAX_ML);
/** Tagesziel: ganze ml von 500 bis 6000, sonst null. */
export const readWaterGoal = (value: unknown): number | null => wholeMl(value, WATER_GOAL_MIN_ML, WATER_GOAL_MAX_ML);

/**
 * Titel eines Glases. Die App zeigt Wasser mit eigenem Text; der Titel steht für Sicherungsdateien und für ältere
 * Fassungen der App, die Wasser noch nicht kennen und den Eintrag als Mahlzeit mit 0 kcal zeigen.
 */
export const waterTitle = (ml: number) => `💧 ${ml} ml`;

/** Ein Glas als Eintrag im Tagebuch – ohne Nährwerte. */
export function waterEntry(id: string, date: string, time: string, ml: number): WaterEntry {
  return { id, date, time, title: waterTitle(ml), nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, source: "wasser", water: ml };
}

/** Zuletzt eingetragen: neuester Zeitpunkt (`updatedAt`), bei Gleichstand die spätere Uhrzeit, dann die Kennung. */
const later = (a: WaterEntry, b: WaterEntry) =>
  (a.updatedAt ?? "").localeCompare(b.updatedAt ?? "") || a.time.localeCompare(b.time) || a.id.localeCompare(b.id);

/**
 * Tagesziel einen Schritt höher (1) bzw. tiefer (-1), von 0,5 bis 6 l. Ein Ziel zwischen den Schritten (etwa von einem
 * anderen Gerät) rastet auf den nächsten Schritt in diese Richtung ein; am Rand bleibt es, wie es ist.
 */
export function stepWaterGoal(goal: number, direction: 1 | -1): number {
  const step = WATER_GOAL_STEP_ML;
  const next = direction > 0 ? Math.floor(goal / step) * step + step : Math.ceil(goal / step) * step - step;
  return Math.min(WATER_GOAL_MAX_ML, Math.max(WATER_GOAL_MIN_ML, next));
}

/** Liter mit höchstens zwei Nachkommastellen im Format der Sprache: „1,25“ auf Deutsch, „1.25“ auf Englisch. */
export function formatLiters(ml: number, language: string): string {
  const liters = ml / 1000;
  try {
    return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(liters);
  } catch {
    return String(Math.round(liters * 100) / 100);
  }
}

/** Für die Karte auf „Heute“: was bis zum Tagesziel fehlt (nie weniger als nichts) und ob es erreicht ist. */
export function waterGoalStatus(ml: number, goal: number): { left: number; reached: boolean } {
  return { left: Math.max(goal - ml, 0), reached: ml >= goal };
}

/** Getrunkenes eines Tages: Menge, Zahl der Einträge und der zuletzt eingetragene (für „Rückgängig“). */
export function waterOfDay(entries: readonly DiaryEntry[], date: string): { ml: number; glasses: number; last: WaterEntry | null } {
  let ml = 0;
  let glasses = 0;
  let last: WaterEntry | null = null;
  for (const entry of entries) {
    if (entry.date !== date || !isWater(entry)) continue;
    ml += entry.water;
    glasses++;
    if (!last || later(entry, last) > 0) last = entry;
  }
  return { ml, glasses, last };
}
