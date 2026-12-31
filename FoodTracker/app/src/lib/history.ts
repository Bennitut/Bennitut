// Ernährungshistorie im Profil: Auswertung für 7 Tage bis „Alles“, Export (CSV und JSON) und Import (JSON).
// Ohne native Module, damit alles in test/ läuft; das Speichern und Auswählen der Datei steht in historyFiles.ts.
import { addDays, daysBetween, nextMonth, startOfWeek } from "./dates";
import { isoTime, mergeRecords, normalizeEntry, type DiaryRecord, type DiaryState } from "./diary";
import { sumNutrients } from "./pantry";
import type { DiaryEntry, DiarySource, MealEntry, Nutrients } from "./types";
import { isMeal, isWater } from "./water";
import { formatWeight, weightSeries, type WeightUnit } from "./weight";

export const HISTORY_RANGES = [7, 30, 365, "all"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];
/** Womit die Ansicht im Profil öffnet, solange das Gerät keine andere Wahl gemerkt hat (V4.1: alles, was es gibt). */
export const DEFAULT_HISTORY_RANGE: HistoryRange = "all";

/** Gemerkte Wahl aus dem gespeicherten Zustand; fehlt sie oder ist sie unbekannt, gilt „Alles“. */
export function readHistoryRange(value: unknown): HistoryRange {
  return HISTORY_RANGES.find((range) => range === value) ?? DEFAULT_HISTORY_RANGE;
}

/** Wofür ein Balken steht: ein Tag, eine Woche (Montag bis Sonntag) oder ein Monat. */
export type BarUnit = "day" | "week" | "month";

export interface HistoryDay {
  date: string;
  /** Mahlzeiten des Tages – leer an einem Tag, an dem nur Wasser eingetragen ist. */
  entries: MealEntry[];
  total: Nutrients;
  /** Getrunkenes Wasser in ml (0 ohne Glas, V5.5). */
  water: number;
  /** Gewicht des Tages in kg – der zuletzt eingetragene Wert (V5.6, lib/weight.ts); null ohne Wiegen. */
  weight: number | null;
}

export interface HistoryBar {
  /** Erster Tag: der Tag selbst, der Montag der Woche bzw. der Monatserste. */
  start: string;
  /** Erfasste Tage im Balken. */
  logged: number;
  /** Ø kcal pro erfasstem Tag (0 ohne erfasste Tage). */
  kcal: number;
  /** Tage mit Wasser im Balken. */
  waterDays: number;
  /** Ø ml Wasser pro Tag mit Wasser (0 ohne). */
  water: number;
  /** Tage mit Gewicht im Balken (V5.6 Teil 2). */
  weightDays: number;
  /** Ø kg der Tage mit Gewicht (0 ohne) – ein Punkt der Kurve. */
  weight: number;
}

export interface HistorySummary {
  from: string;
  to: string;
  /** Tage im Zeitraum (bei „Alles“ seit dem ersten Eintrag). */
  totalDays: number;
  unit: BarUnit;
  /** Älteste zuerst. */
  bars: HistoryBar[];
  /** Erfasste Tage (mit Mahlzeiten), neueste zuerst. */
  days: HistoryDay[];
  /** Alle Tage mit Mahlzeiten, Wasser oder Gewicht, neueste zuerst – die Liste zum Blättern im Profil. */
  list: HistoryDay[];
  /** Durchschnitt pro erfasstem Tag. */
  avg: Nutrients;
  /** Wasser (V5.5): Tage mit mindestens einem Glas und Ø ml pro solchem Tag (0 ohne). */
  water: { days: number; avg: number };
  /** Gewicht (V5.6 Teil 2): Tage mit Gewicht, erster und letzter Wert im Zeitraum (null ohne). */
  weight: { days: number; first: { date: string; kg: number } | null; last: { date: string; kg: number } | null };
  /** Häufigste Gerichte: Name und Anzahl. */
  top: [string, number][];
}

/** Ältere Einträge (falsche Uhr o. Ä.) ziehen „Alles“ nicht über Jahrzehnte. */
const EARLIEST = "2000-01-01";

/**
 * Auswertung für den Zeitraum. Gläser Wasser (lib/water.ts) sind keine Mahlzeiten: Sie zählen weder bei Kalorien und
 * erfassten Tagen noch bei den häufigsten Gerichten – ein Tag nur mit Wasser zöge den Durchschnitt sonst nach unten.
 * Wasser hat eigene Werte (V5.5 Teil 3): je Tag, im Durchschnitt und je Balken jeweils pro Tag mit Wasser; die Liste
 * zeigt auch Tage, an denen nur Wasser eingetragen ist, und „Alles“ beginnt mit dem ersten Eintrag, auch einem Glas.
 * Das Gewicht (V5.6 Teil 2) ebenso: je Tag der zuletzt eingetragene Wert, je Balken der Ø der Tage mit Gewicht (ein
 * Punkt der Kurve), dazu erster und letzter Wert im Zeitraum; Tage nur mit Gewicht stehen in der Liste.
 */
export function historySummary(all: readonly DiaryEntry[], range: HistoryRange, today: string): HistorySummary {
  const entries = all.filter(isMeal);
  const glasses = all.filter(isWater);
  let first: string | null = null;
  let last: string | null = null;
  for (const e of all) {
    if (e.date < EARLIEST) continue;
    if (first === null || e.date < first) first = e.date;
    if (last === null || e.date > last) last = e.date;
  }
  // Einträge mit späterem Datum (Uhr eines anderen Geräts) zählen bei „Alles“ mit.
  const to = range === "all" && last !== null && last > today ? last : today;
  const from = range === "all" ? (first !== null && first < to ? first : to) : addDays(today, -(range - 1));
  const totalDays = daysBetween(from, to) + 1;
  const unit: BarUnit =
    range === 7 || range === 30 ? "day" : range === 365 ? "week" : totalDays <= 31 ? "day" : totalDays <= 366 ? "week" : "month";

  const inRange = (date: string) => date >= from && date <= to;
  const byDate = new Map<string, MealEntry[]>();
  for (const e of entries) {
    if (!inRange(e.date)) continue;
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  const waterByDate = new Map<string, number>();
  for (const glass of glasses) if (inRange(glass.date)) waterByDate.set(glass.date, (waterByDate.get(glass.date) ?? 0) + glass.water);
  const weights = weightSeries(all, from, to);
  const weightByDate = new Map(weights.map((w) => [w.date, w.kg]));
  const list: HistoryDay[] = [...new Set([...byDate.keys(), ...waterByDate.keys(), ...weightByDate.keys()])]
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const meals = byDate.get(date) ?? [];
      return { date, entries: meals, total: sumNutrients(meals.map((e) => e.nutrients)), water: waterByDate.get(date) ?? 0, weight: weightByDate.get(date) ?? null };
    });
  const days = list.filter((day) => day.entries.length > 0);

  const keyOf = (date: string) => (unit === "day" ? date : unit === "week" ? startOfWeek(date) : `${date.slice(0, 7)}-01`);
  const step = (date: string) => (unit === "day" ? addDays(date, 1) : unit === "week" ? addDays(date, 7) : nextMonth(date));
  const bars: HistoryBar[] = [];
  const index = new Map<string, HistoryBar>();
  for (let cursor = keyOf(from), end = keyOf(to); cursor <= end; cursor = step(cursor)) {
    const bar: HistoryBar = { start: cursor, logged: 0, kcal: 0, waterDays: 0, water: 0, weightDays: 0, weight: 0 };
    bars.push(bar);
    index.set(cursor, bar);
  }
  for (const day of list) {
    const bar = index.get(keyOf(day.date));
    if (!bar) continue;
    if (day.entries.length > 0) {
      bar.logged++;
      bar.kcal += day.total.kcal;
    }
    if (day.water > 0) {
      bar.waterDays++;
      bar.water += day.water;
    }
    if (day.weight !== null) {
      bar.weightDays++;
      bar.weight += day.weight;
    }
  }
  for (const bar of bars) {
    bar.kcal = bar.logged > 0 ? bar.kcal / bar.logged : 0;
    bar.water = bar.waterDays > 0 ? bar.water / bar.waterDays : 0;
    bar.weight = bar.weightDays > 0 ? bar.weight / bar.weightDays : 0;
  }

  const sum = sumNutrients(days.map((d) => d.total));
  const n = Math.max(1, days.length);
  const waterDays = waterByDate.size;
  const waterSum = [...waterByDate.values()].reduce((a, b) => a + b, 0);
  const counts = new Map<string, number>();
  for (const d of days) for (const e of d.entries) counts.set(e.title, (counts.get(e.title) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
  return {
    from,
    to,
    totalDays,
    unit,
    bars,
    days,
    list,
    avg: { kcal: sum.kcal / n, protein: sum.protein / n, carbs: sum.carbs / n, fat: sum.fat / n },
    water: { days: waterDays, avg: waterDays > 0 ? waterSum / waterDays : 0 },
    weight: { days: weights.length, first: weights[0] ?? null, last: weights.at(-1) ?? null },
    top,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Export und Import
// ---------------------------------------------------------------------------------------------------------------

/** Dateiname ohne Sprache, z. B. „FoodTracker-Historie-2026-11-24.json“. */
export const backupFileName = (today: string, extension: "json" | "csv") => `FoodTracker-Historie-${today}.${extension}`;

export interface CsvLabels {
  date: string;
  time: string;
  title: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  source: string;
  sources: Record<DiarySource, string>;
  /** Spalte mit der Menge eines Glases Wasser (bei Mahlzeiten leer). */
  water: string;
  /** Spalte mit dem Gewicht eines Wiegens samt Einheit, z. B. „Gewicht (kg)“ (V5.6; sonst leer). */
  weight: string;
}

const byDateTime = (a: DiaryEntry, b: DiaryEntry) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

/**
 * Tabelle für Excel, Numbers oder LibreOffice. Mit Dezimalkomma (Deutsch, Französisch, Italienisch, Spanisch) trennt
 * „;“ die Spalten, sonst „,“ – so öffnet Excel die Datei in der jeweiligen Sprache direkt richtig. Mit BOM, damit
 * Umlaute stimmen; Texte, die mit = + - @ beginnen, bekommen ein ' davor, damit Excel sie nicht als Formel ausführt.
 * Das Gewicht (V5.6) steht in der gewählten Einheit (`weightUnit`) mit einer Nachkommastelle – so, wie man es einträgt.
 */
export function diaryCsv(entries: readonly DiaryEntry[], labels: CsvLabels, decimalComma: boolean, weightUnit: WeightUnit = "kg"): string {
  const separator = decimalComma ? ";" : ",";
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[";,\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const num = (value: number) => {
    const text = String(Math.round(value * 10) / 10);
    return decimalComma ? text.replace(".", ",") : text;
  };
  const header = [labels.date, labels.time, labels.title, labels.kcal, labels.protein, labels.carbs, labels.fat, labels.source, labels.water, labels.weight].map(cell);
  const rows = [...entries]
    .sort(byDateTime)
    .map((e) => [
      e.date,
      e.time,
      cell(e.title),
      num(e.nutrients.kcal),
      num(e.nutrients.protein),
      num(e.nutrients.carbs),
      num(e.nutrients.fat),
      cell(labels.sources[e.source]),
      e.source === "wasser" && e.water !== undefined ? num(e.water) : "",
      e.source === "gewicht" && e.weight !== undefined ? formatWeight(e.weight, weightUnit, decimalComma ? "de" : "en") : "",
    ]);
  return `﻿${[header, ...rows].map((r) => r.join(separator)).join("\r\n")}\r\n`;
}

/** Sicherung zum Wieder-Importieren: alle Einträge (eine Zeile pro Eintrag) und die Löschmarken. */
export function diaryJson(state: DiaryState, now = new Date()): string {
  const entries = [...state.entries].sort(byDateTime).map((e) => `    ${JSON.stringify(e)}`);
  return [
    "{",
    '  "app": "FoodTracker",',
    '  "kind": "diary",',
    '  "version": 1,',
    `  "exportedAt": ${JSON.stringify(now.toISOString())},`,
    entries.length > 0 ? `  "entries": [\n${entries.join(",\n")}\n  ],` : '  "entries": [],',
    `  "deleted": ${JSON.stringify(state.deleted)}`,
    "}",
    "",
  ].join("\n");
}

export type ImportResult =
  | { ok: true; state: DiaryState; added: number; updated: number; unchanged: number }
  | { ok: false; error: "not_json" | "not_backup" };

/**
 * Übernimmt eine Sicherung (von „Als Sicherung (JSON)“ oder eine reine Liste von Einträgen). Nichts doppelt: Einträge
 * mit derselben ID kommen nur dazu, wenn sie neuer sind; im Tagebuch Gelöschtes bleibt gelöscht, wenn es danach
 * gelöscht wurde. Gelöscht wird nichts, was in der Datei fehlt.
 */
export function importDiaryJson(state: DiaryState, text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return { ok: false, error: "not_json" };
  }
  const backup = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const rawEntries = Array.isArray(data) ? data : backup && (backup.app === "FoodTracker" || backup.kind === "diary") && Array.isArray(backup.entries) ? backup.entries : null;
  if (!rawEntries) return { ok: false, error: "not_backup" };
  const entries = rawEntries.map(normalizeEntry).filter((e): e is DiaryEntry => e !== null);
  if (rawEntries.length > 0 && entries.length === 0) return { ok: false, error: "not_backup" };
  const tombstones = (backup && Array.isArray(backup.deleted) ? backup.deleted : []).flatMap((d): DiaryRecord[] => {
    const record = d as { id?: unknown; deletedAt?: unknown };
    const deletedAt = isoTime(record?.deletedAt);
    return typeof record?.id === "string" && record.id.length > 0 && record.id.length <= 100 && deletedAt ? [{ id: record.id, updatedAt: deletedAt, entry: null }] : [];
  });
  const records: DiaryRecord[] = [...entries.map((entry) => ({ id: entry.id, updatedAt: entry.updatedAt!, entry })), ...tombstones];
  const merged = mergeRecords(state, records, { fromServer: false });
  return { ok: true, state: merged.state, added: merged.added, updated: merged.updated, unchanged: entries.length - merged.added - merged.updated };
}
