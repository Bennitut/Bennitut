import type { PlanRequest } from "./catalog";
import { addDays } from "./dates";
import type { Body, DiaryEntry, Goal, Settings } from "./types";
import { formatWeight, readWeightKg, weightSeries, type WeightUnit } from "./weight";

const ACTIVITY_FACTOR = { wenig: 1.4, mittel: 1.6, viel: 1.8 } as const;
const GOAL_ADJUST: Record<Goal, number> = { abnehmen: -400, halten: 0, zunehmen: 300, muskelaufbau: 250 };

/** Tagesbedarf nach Mifflin-St Jeor, angepasst an Aktivität und Ziel, auf 50 kcal gerundet. */
export function dailyKcal(body: Body, goal: Goal): number {
  const base = 10 * body.weightKg + 6.25 * body.heightCm - 5 * body.age;
  const sexOffset = body.sex === "m" ? 5 : body.sex === "w" ? -161 : -78;
  const kcal = (base + sexOffset) * ACTIVITY_FACTOR[body.activity] + GOAL_ADJUST[goal];
  return Math.max(1200, Math.round(kcal / 50) * 50);
}

// ---------------------------------------------------------------------------------------------------------------
// Vorschlag fürs Kalorienziel (Backlog V5.6 Teil 3b, in der Karte „⚖️ Gewicht“ im Profil)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Ab so viel Abstand zum Gewicht im Fragebogen schlägt die App vor, das Kalorienziel neu zu berechnen: mindestens 2 kg
 * und mindestens 3 % des Gewichts im Fragebogen (bei 120 kg also 3,6 kg) – das Gewicht schwankt von Tag zu Tag ohnehin.
 */
export const KCAL_SUGGESTION_MIN_KG = 2;
export const KCAL_SUGGESTION_MIN_SHARE = 0.03;
/** Gewicht zurzeit: Ø der Tage mit Gewicht in der Woche bis zum letzten Wiegen – eine einzelne Schwankung löst nichts aus. */
export const KCAL_SUGGESTION_WEEK_DAYS = 7;
/** Länger als zwei Wochen nicht gewogen: kein Vorschlag – das Gewicht im Fragebogen kann dann neuer sein. */
export const KCAL_SUGGESTION_MAX_AGE_DAYS = 14;

/**
 * „Nein, danke“ beim Vorschlag: Gewicht im Fragebogen und Gewicht zurzeit beim Ablehnen. Bleibt nur auf dem Gerät
 * (lib/store.tsx) – das Gewicht aus dem Tagebuch geht nur mit Konto und der Einwilligung in die Sicherung auf den
 * Server (lib/weight.ts), nicht mit den Einstellungen.
 */
export interface KcalDismissal {
  bodyKg: number;
  kg: number;
}

export interface KcalSuggestion {
  /** Gewicht im Fragebogen (`settings.body.weightKg`). */
  bodyKg: number;
  /** Gewicht zurzeit (`recentWeight`), auf 0,01 kg. */
  currentKg: number;
  /** So kommt es mit dem Knopf in den Fragebogen: in ganzen kg wie dort. */
  newKg: number;
  /** Kalorienziel, das gerade gilt, und das neu berechnete (`dailyKcal` mit `newKg`, nie unter 1200 kcal). */
  kcal: number;
  newKcal: number;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Gewicht zurzeit: Ø der Tage mit Gewicht in der Woche bis zum letzten Wiegen (je Tag der zuletzt eingetragene Wert,
 * lib/weight.ts), auf 0,01 kg gerundet. null, wenn das letzte Wiegen länger als zwei Wochen her ist; Werte nach heute
 * (etwa von einem Gerät mit falsch gestellter Uhr) zählen nicht.
 */
export function recentWeight(entries: readonly DiaryEntry[], today: string): number | null {
  const series = weightSeries(entries, undefined, today);
  const last = series[series.length - 1];
  if (!last || last.date < addDays(today, -KCAL_SUGGESTION_MAX_AGE_DAYS)) return null;
  const from = addDays(last.date, -(KCAL_SUGGESTION_WEEK_DAYS - 1));
  const week = series.filter((day) => day.date >= from);
  return round2(week.reduce((sum, day) => sum + day.kg, 0) / week.length);
}

/**
 * Vorschlag, das Kalorienziel neu zu berechnen – nur mit Körperdaten aus dem Fragebogen (`settings.body`; ohne sie ist
 * das Ziel selbst festgelegt) und bei deutlicher Änderung des Gewichts (`KCAL_SUGGESTION_MIN_KG`, `…_MIN_SHARE`).
 * Dieselbe Rechnung wie im Fragebogen (`dailyKcal`, Mindestkalorien wie dort); ergibt sie das Ziel, das schon gilt, gibt
 * es nichts vorzuschlagen. Nach „Nein, danke“ (`dismissed`) erst wieder, wenn sich das Gewicht im Fragebogen geändert
 * hat oder das Gewicht zurzeit noch einmal deutlich vom Wert beim Ablehnen abweicht. Ändert nie selbst etwas.
 */
export function kcalSuggestion(
  settings: Pick<Settings, "body" | "goal" | "kcalPerPersonPerDay">,
  entries: readonly DiaryEntry[],
  today: string,
  dismissed: KcalDismissal | null = null,
): KcalSuggestion | null {
  const body = settings.body;
  if (!body || !Number.isFinite(body.weightKg)) return null;
  const currentKg = recentWeight(entries, today);
  if (currentKg === null) return null;
  // Auf 0,01 kg gerundet verglichen – sonst läge 116,4 kg bei 120 kg im Fragebogen knapp unter 3 %.
  const threshold = round2(Math.max(KCAL_SUGGESTION_MIN_KG, KCAL_SUGGESTION_MIN_SHARE * body.weightKg));
  if (round2(Math.abs(currentKg - body.weightKg)) < threshold) return null;
  if (dismissed && dismissed.bodyKg === body.weightKg && round2(Math.abs(currentKg - dismissed.kg)) < threshold) return null;
  const newKg = Math.round(currentKg);
  const newKcal = dailyKcal({ ...body, weightKg: newKg }, settings.goal);
  if (newKcal === settings.kcalPerPersonPerDay) return null;
  return { bodyKg: body.weightKg, currentKg, newKg, kcal: settings.kcalPerPersonPerDay, newKcal };
}

/** Was der Knopf „Auf … kcal anpassen“ in die Einstellungen schreibt: das Gewicht in ganzen kg und das neue Ziel. */
export function acceptKcalSuggestion(body: Body, suggestion: KcalSuggestion): { body: Body; kcalPerPersonPerDay: number } {
  return { body: { ...body, weightKg: suggestion.newKg }, kcalPerPersonPerDay: suggestion.newKcal };
}

/** Dieselben Körperdaten – auch als anderes Objekt (etwa nach einem Abgleich mit dem Konto). */
export function sameBody(a: Body | null, b: Body | null): boolean {
  if (!a || !b) return a === b;
  return a.sex === b.sex && a.age === b.age && a.heightCm === b.heightCm && a.weightKg === b.weightKg && a.activity === b.activity;
}

/**
 * Was zuletzt mit dem Vorschlag geschah – für die Zeile mit „Rückgängig“, solange das Profil offen ist: Fragebogen
 * (`body`) und Ziel (`kcal`) danach, beim Ablehnen auch das „Nein, danke“, und was „Rückgängig“ wiederherstellt.
 */
export type KcalDone =
  | { kind: "accepted"; body: Body; kcal: number; before: { body: Body; kcal: number; dismissal: KcalDismissal | null } }
  | { kind: "dismissed"; body: Body; kcal: number; dismissal: KcalDismissal; before: KcalDismissal | null };

/**
 * Was die Karte „⚖️ Gewicht“ zum Kalorienziel zeigt: Ein Vorschlag geht vor (etwa nach einem weiteren deutlich anderen
 * Wiegen). Sonst die Zeile nach dem Knopf bzw. „Nein, danke“ – nur, solange Fragebogen und Ziel (beim Ablehnen auch das
 * „Nein, danke“) noch so sind; sonst würde „Rückgängig“ eine spätere Änderung, etwa im Fragebogen, überschreiben.
 */
export function kcalBox(
  suggestion: KcalSuggestion | null,
  done: KcalDone | null,
  settings: Pick<Settings, "body" | "kcalPerPersonPerDay">,
  dismissal: KcalDismissal | null,
): { kind: "suggestion"; suggestion: KcalSuggestion } | { kind: KcalDone["kind"]; done: KcalDone } | null {
  if (suggestion) return { kind: "suggestion", suggestion };
  if (!done || !sameBody(settings.body, done.body) || settings.kcalPerPersonPerDay !== done.kcal) return null;
  if (done.kind === "dismissed" && (dismissal?.bodyKg !== done.dismissal.bodyKg || dismissal.kg !== done.dismissal.kg)) return null;
  return { kind: done.kind, done };
}

/** Was „Nein, danke“ sich merkt. */
export const dismissKcalSuggestion = (suggestion: KcalSuggestion): KcalDismissal => ({ bodyKg: suggestion.bodyKg, kg: suggestion.currentKg });

/** Gespeichertes „Nein, danke“: beide Gewichte brauchbar (das aktuelle 20 bis 400 kg wie im Tagebuch), sonst null. */
export function readKcalDismissal(value: unknown): KcalDismissal | null {
  if (!value || typeof value !== "object") return null;
  const { bodyKg, kg } = value as Record<string, unknown>;
  if (typeof bodyKg !== "number" || !Number.isFinite(bodyKg) || bodyKg <= 0) return null;
  const current = readWeightKg(kg);
  return current === null ? null : { bodyKg, kg: current };
}

/**
 * Platzhalter für die Texte des Vorschlags: die Gewichte in der gewählten Einheit (höchstens eine Nachkommastelle im
 * Format der Sprache; der Fragebogen speichert weiter kg) und beide Kalorienziele.
 */
export function kcalSuggestionTexts(suggestion: KcalSuggestion, unit: WeightUnit, language: string) {
  const shown = (kg: number) => formatWeight(kg, unit, language);
  return {
    now: shown(suggestion.currentKg),
    before: shown(suggestion.bodyKg),
    next: shown(suggestion.newKg),
    unit,
    kcal: suggestion.newKcal,
    current: suggestion.kcal,
  };
}

/** Planer-Optionen aus den gespeicherten Essgewohnheiten. */
export function planOptions(settings: Settings): Pick<
  PlanRequest,
  | "diet"
  | "allergens"
  | "excludeIngredients"
  | "maxCookMinutes"
  | "rules"
  | "preferredTags"
  | "priceFocus"
  | "proteinFocus"
  | "maxRepeats"
  | "planLeftovers"
> {
  return {
    diet: settings.diet,
    allergens: settings.allergens,
    excludeIngredients: settings.excludeIngredients,
    maxCookMinutes: settings.maxCookMinutes,
    rules: settings.rules,
    preferredTags: settings.cuisines,
    priceFocus: settings.budget === "guenstig" ? 3 : settings.budget === "egal" ? 0.2 : 1,
    proteinFocus: settings.goal === "muskelaufbau",
    maxRepeats: settings.variety === "hoch" ? 1 : 2,
    // Reste einplanen (V5.3 Teil 4): Abendessen kochen doppelt für das Mittagessen am nächsten Tag.
    planLeftovers: settings.planLeftovers,
  };
}

/**
 * „Reste einplanen“ für Fragebogen und Profil (V5.3 Teil 4b): aus, an oder an ohne Wirkung („needsMeals“) – der Planer
 * kocht nur Abendessen für das Mittagessen am nächsten Tag doppelt, dafür müssen beide Mahlzeiten in den Plan kommen.
 */
export function leftoverPlanning(settings: Pick<Settings, "planLeftovers" | "mealTypes">): "off" | "on" | "needsMeals" {
  if (!settings.planLeftovers) return "off";
  return settings.mealTypes.includes("lunch") && settings.mealTypes.includes("dinner") ? "on" : "needsMeals";
}
