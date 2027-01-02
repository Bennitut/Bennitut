// Gewicht und Fortschritt (Backlog V5.6): Jedes Wiegen ist ein Eintrag im Tagebuch (`source: "gewicht"`, Gewicht in kg
// in `weight`). So wird es für immer gespeichert, mit der Historie gesichert und gleicht sich ab wie Mahlzeiten und
// Wasser – auf dem Server aber nur mit Konto und der Einwilligung in Fassung 2 (server/src/diary/store.ts,
// diarySourcesFor); sonst bleibt es auf dem Gerät. Je Tag zählt ein Wert: Ein neuer Wert für einen Tag ersetzt den
// bisherigen (lib/diary.ts, setWeight). Gespeichert wird immer in kg mit höchstens zwei Nachkommastellen – so kommt ein
// Wert in lb mit einer Nachkommastelle ohne Rundungsfehler zurück –, angezeigt in kg oder lb (`weightUnit` in den
// Einstellungen). Ohne native Module, damit alles in test/ läuft.
import { addDays } from "./dates";
import type { DiaryEntry } from "./types";

export type WeightUnit = "kg" | "lb";
export const WEIGHT_UNITS: readonly WeightUnit[] = ["kg", "lb"];
/** 1 lb = 0,45359237 kg (internationales Pfund, seit 1959 festgelegt). */
export const KG_PER_LB = 0.45359237;
/** Ein Gewicht hat 20 bis 400 kg – alles darunter oder darüber ist ein Tippfehler (etwa 7,25 oder 725 statt 72,5). */
export const WEIGHT_MIN_KG = 20;
export const WEIGHT_MAX_KG = 400;

export type WeightEntry = DiaryEntry & { source: "gewicht"; weight: number };

export const isWeight = (entry: DiaryEntry): entry is WeightEntry => entry.source === "gewicht";
export const isWeightUnit = (value: unknown): value is WeightUnit => value === "kg" || value === "lb";

/** Auf 0,01 kg gerundet. */
const roundKg = (kg: number) => Math.round(kg * 100) / 100;

/** Gewicht eines Eintrags in kg: 20 bis 400, auf 0,01 kg gerundet; sonst null. */
export function readWeightKg(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const kg = roundKg(value);
  return kg >= WEIGHT_MIN_KG && kg <= WEIGHT_MAX_KG ? kg : null;
}

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;

/** Länder, in denen man das Körpergewicht in Pfund angibt: USA, Liberia, Myanmar. */
const POUND_REGIONS = new Set(["US", "LR", "MM"]);

/** Einheit, solange nichts anderes eingestellt ist – nach der Region des Geräts (z. B. „US“), sonst kg. */
export function defaultWeightUnit(regionCode: string | null | undefined): WeightUnit {
  return regionCode && POUND_REGIONS.has(regionCode.toUpperCase()) ? "lb" : "kg";
}

/** Eine Zahl mit höchstens einer Nachkommastelle, im Zahlenformat der Sprache: „72,5“ auf Deutsch, „72.5“ auf Englisch. */
function formatOneDecimal(value: number, language: string): string {
  try {
    return new Intl.NumberFormat(language, { maximumFractionDigits: 1, useGrouping: false }).format(value);
  } catch {
    return String(Math.round(value * 10) / 10);
  }
}

/** Gewicht zum Anzeigen in der gewählten Einheit, ohne Einheit: „72,5“ (kg, Deutsch) bzw. „160.4“ (lb, Englisch). */
export function formatWeight(kg: number, unit: WeightUnit, language: string): string {
  return formatOneDecimal(unit === "lb" ? kgToLb(kg) : kg, language);
}

/**
 * Eingabe aus dem Textfeld in der gewählten Einheit – mit Komma oder Punkt, höchstens zwei Nachkommastellen – als kg
 * (auf 0,01 kg gerundet); null, wenn sie unbrauchbar ist oder außerhalb von 20 bis 400 kg liegt.
 */
export function parseWeight(text: string, unit: WeightUnit): number | null {
  const match = /^\s*(\d{1,4})(?:[.,](\d{1,2}))?\s*$/.exec(text);
  if (!match) return null;
  const value = Number(`${match[1]}.${match[2] ?? "0"}`);
  return readWeightKg(unit === "lb" ? lbToKg(value) : value);
}

/**
 * Titel eines Eintrags. Die App zeigt das Gewicht mit eigenem Text; der Titel steht für Sicherungsdateien und für
 * ältere Fassungen der App, die das Gewicht noch nicht kennen und den Eintrag als Mahlzeit mit 0 kcal zeigen.
 */
export const weightTitle = (kg: number) => `⚖️ ${kg} kg`;

/** Ein Wiegen als Eintrag im Tagebuch – ohne Nährwerte. */
export function weightEntry(id: string, date: string, time: string, kg: number): WeightEntry {
  return { id, date, time, title: weightTitle(kg), nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, source: "gewicht", weight: kg };
}

/** Zuletzt eingetragen: neuester Zeitpunkt (`updatedAt`), bei Gleichstand die spätere Uhrzeit, dann die Kennung. */
const later = (a: WeightEntry, b: WeightEntry) =>
  (a.updatedAt ?? "").localeCompare(b.updatedAt ?? "") || a.time.localeCompare(b.time) || a.id.localeCompare(b.id);

/**
 * Gewicht eines Tages: der zuletzt eingetragene Wert und alle Einträge des Tages. Mehrere gibt es nur, wenn zwei Geräte
 * ohne Verbindung denselben Tag eingetragen haben – das nächste Eintragen räumt sie auf (lib/diary.ts, setWeight).
 */
export function weightOfDay(entries: readonly DiaryEntry[], date: string): { kg: number | null; last: WeightEntry | null; all: WeightEntry[] } {
  const all = entries.filter((e): e is WeightEntry => e.date === date && isWeight(e));
  const last = all.reduce<WeightEntry | null>((best, e) => (!best || later(e, best) > 0 ? e : best), null);
  return { kg: last?.weight ?? null, last, all };
}

/** Verlauf für die Kurve: je Tag der zuletzt eingetragene Wert, älteste zuerst; auf Wunsch nur von … bis (je einschließlich). */
export function weightSeries(entries: readonly DiaryEntry[], from?: string, to?: string): { date: string; kg: number }[] {
  const byDate = new Map<string, WeightEntry>();
  for (const entry of entries) {
    if (!isWeight(entry) || (from !== undefined && entry.date < from) || (to !== undefined && entry.date > to)) continue;
    const best = byDate.get(entry.date);
    if (!best || later(entry, best) > 0) byDate.set(entry.date, entry);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((e) => ({ date: e.date, kg: e.weight }));
}

// ---------------------------------------------------------------------------------------------------------------
// Eintragen und Kurve in der App (V5.6 Teil 2: components/WeightCard.tsx und die Ernährungshistorie im Profil)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Kleinste Spanne der Achse: 2 kg bzw. 4 lb. Sonst füllte schon eine Schwankung von 0,3 kg die ganze Höhe – das
 * Gewicht schwankt von Tag zu Tag ohnehin, und die Kurve soll nicht dramatischer wirken, als sie ist.
 */
export const WEIGHT_AXIS_MIN_SPAN: Record<WeightUnit, number> = { kg: 2, lb: 4 };
/** Früher lässt sich kein Tag wählen – wie bei der Ernährungshistorie (lib/history.ts). */
export const WEIGHT_EARLIEST_DAY = "2000-01-01";

/**
 * Achse der Kurve für Werte in der gewählten Einheit: ganze Zahlen vom abgerundeten kleinsten bis zum aufgerundeten
 * größten Wert. Ist das weniger als `WEIGHT_AXIS_MIN_SPAN`, reicht die Achse von der Mitte der Werte so weit nach unten
 * und oben (auf ganze Zahlen gerundet) – die Werte stehen dann etwa in der Mitte, ein einzelner genau. null ohne Werte.
 */
export function weightAxis(values: readonly number[], unit: WeightUnit): { lo: number; hi: number } | null {
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  let lo = Math.floor(min);
  let hi = Math.ceil(max);
  const span = WEIGHT_AXIS_MIN_SPAN[unit];
  if (hi - lo < span) {
    const middle = (min + max) / 2;
    lo = Math.min(lo, Math.floor(middle - span / 2));
    hi = Math.max(hi, Math.ceil(middle + span / 2));
  }
  return { lo, hi };
}

export type WeightSave = { kind: "unchanged" } | { kind: "invalid" } | { kind: "save"; kg: number };

/**
 * Was „Speichern“ mit dem Feld der Karte tut. Steht der Wert des Tages noch so im Feld, wie die App ihn zeigt
 * (`edited` false), ändert sich nichts – sonst würde die Anzeige mit einer Nachkommastelle den gespeicherten Wert runden
 * (72,45 kg → 72,5; 72,5 kg in lb gezeigt als 159,8 → 72,48 kg). Getipptes zählt in kg, derselbe Wert wie bisher ändert
 * nichts; ein leeres oder unbrauchbares Feld ist "invalid".
 */
export function weightToSave(text: string, unit: WeightUnit, current: number | null, edited: boolean): WeightSave {
  if (!edited && current !== null) return { kind: "unchanged" };
  const kg = parseWeight(text, unit);
  if (kg === null) return { kind: "invalid" };
  return kg === current ? { kind: "unchanged" } : { kind: "save", kg };
}

/**
 * Änderung zwischen zwei Werten in der gewählten Einheit mit Vorzeichen und einer Nachkommastelle: „−0,8“, „+1,3“;
 * unter 0,05 „±0“. Mit echtem Minuszeichen (U+2212), das Screenreader als „minus“ lesen.
 */
export function formatWeightChange(deltaKg: number, unit: WeightUnit, language: string): string {
  const delta = Math.round((unit === "lb" ? kgToLb(deltaKg) : deltaKg) * 10) / 10;
  if (delta === 0) return "±0";
  return `${delta > 0 ? "+" : "−"}${formatOneDecimal(Math.abs(delta), language)}`;
}

/** Tag zum Eintragen einen Tag zurück (-1) oder vor (1): nie nach heute und nicht vor 2000. */
export function stepWeightDay(date: string, direction: 1 | -1, today: string): string {
  const next = addDays(date, direction);
  if (next > today) return today;
  return next < WEIGHT_EARLIEST_DAY ? WEIGHT_EARLIEST_DAY : next;
}

/**
 * Wo das Gewicht liegt – für den Hinweis in der Karte „⚖️ Gewicht“ (Backlog V5.6 Teil 3). Das Gewicht ist ein
 * Gesundheitsdatum: Auf den Server geht es nur mit Konto und der Einwilligung in die Sicherung in Fassung 2
 * (lib/diaryBackup.ts; der Server prüft beides selbst, server/src/diary/store.ts). `backup`: was für den angemeldeten
 * Besitzer bei der Sicherung gilt; `heldBack`: Gewichte, die der Server laut seiner letzten Antwort nicht annimmt
 * (lib/diary.ts, heldBackByServer) – mit Konto und Ja etwa ein Server, der älter ist als die App.
 */
export type WeightBackup = "device" | "needsAccount" | "needsConsent" | "waiting" | "account";

export function weightBackup(p: { server: boolean; signedIn: boolean; backup: "unasked" | "on" | "off"; heldBack: number }): WeightBackup {
  if (!p.server) return "device";
  if (!p.signedIn) return "needsAccount";
  if (p.backup !== "on") return "needsConsent";
  return p.heldBack > 0 ? "waiting" : "account";
}
