// Kochmodus (Backlog V5.1): ein Schritt je Bildschirm, Timer für die Zeitangaben im Text und die Zutaten des Schritts
// mit den Mengen, die das Rezept gerade zeigt (für alle am Platz im Plan oder eine Portion, lib/recipeAmounts.ts).
// Reine Logik ohne Store und native Module, damit sie in Node testbar ist (test/cooking.test.ts).
import { recipeNutrients } from "./nutrition";
import { parseSlotParam, plannedMealAt, slotParam, type AmountLine, type PlanSlotRef } from "./recipeAmounts";
import { mealKey } from "./replan";
import type { Ingredient, MonthPlan, Nutrients, PlannedMeal, Recipe } from "./types";

/* ------------------------------------------------------------------------------------------------------------------ */
/* Bildschirm „👩‍🍳 Kochen“ (V5.1 Teil 2)                                                                              */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Was der Link zum Kochmodus mitbringt: das Rezept, aus dem Plan sein Platz und ob das Rezept gerade eine Portion zeigte. */
export interface CookParams {
  recipeId: string | null;
  slot: PlanSlotRef | null;
  perPortion: boolean;
}

/**
 * Link aus dem Rezept zum Kochmodus (`/recipe/cook`). Aus dem Plan mit dem Platz – dann gelten die Mengen für alle am
 * Platz wie im Rezept (lib/recipeAmounts.ts) –, und mit `portion=1`, wenn das Rezept gerade auf „1 Portion“ steht.
 */
export function cookHref(recipeId: string, slot: PlanSlotRef | null, perPortion = false): string {
  const params = [`id=${encodeURIComponent(recipeId)}`];
  if (slot) params.push(`slot=${encodeURIComponent(slotParam(slot.date, slot.mealType))}`);
  if (slot && perPortion) params.push("portion=1");
  return `/recipe/cook?${params.join("&")}`;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Liest die Parameter des Kochmodus; Unbekanntes oder Kaputtes zählt als nicht angegeben. */
export function parseCookParams(params: { id?: string | string[]; slot?: string | string[]; portion?: string | string[] }): CookParams {
  return { recipeId: first(params.id) || null, slot: parseSlotParam(params.slot), perPortion: first(params.portion) === "1" };
}

/**
 * Seite des Kochmodus zur Bildlaufposition – Seite 0 ist die Übersicht der Zutaten, danach ein Schritt je Seite. Es
 * gilt die Seite, die mehr als zur Hälfte zu sehen ist; Nachfedern am Anfang und Ende bleibt auf der ersten bzw. letzten.
 */
export function pageAt(offset: number, width: number, pages: number): number {
  if (!(width > 0) || !(pages > 0) || !Number.isFinite(offset)) return 0;
  return Math.min(pages - 1, Math.max(0, Math.round(offset / width)));
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Zeitangaben im Text                                                                                                 */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Eine Zeitangabe in einem Schritt, z. B. „10 Minuten“ – im Kochmodus eine Taste „⏱ 10:00“. */
export interface TimeMention {
  /** Dauer in Sekunden; bei einer Spanne („10–12 Minuten“) die kürzere – nachsehen kann man immer noch. */
  seconds: number;
  /** Bei einer Spanne die längere Dauer in Sekunden. */
  maxSeconds?: number;
  /** Stelle im Text: `text.slice(start, end)` ist die Angabe. */
  start: number;
  end: number;
}

/** Mehr als 12 Stunden („24 Stunden marinieren“) ist Vorbereitung, kein Küchentimer; „über Nacht“ und Tage ohnehin nicht. */
const MAX_TIMER_SECONDS = 12 * 3600;

/** Zahlwörter vor einer Zeiteinheit, in den fünf Sprachen der App. */
const NUMBER_WORDS: Record<string, number> = {
  // Deutsch
  ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  zehn: 10, zwölf: 12, fünfzehn: 15, zwanzig: 20, dreißig: 30, anderthalb: 1.5, eineinhalb: 1.5,
  // Englisch
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30,
  // Französisch
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10, douze: 12, quinze: 15,
  vingt: 20, trente: 30,
  // Italienisch
  uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dodici: 12,
  quindici: 15, venti: 20, trenta: 30,
  // Spanisch
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15,
  veinte: 20, treinta: 30,
};

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

/** Zeiteinheiten mit ihrer Länge in Sekunden; längere Schreibweisen zuerst. */
const UNITS: [pattern: string, seconds: number][] = [
  ["sekunden|sekunde|sek\\.?|seconds|second|secs\\.?|sec\\.?|secondes|seconde|secondi|secondo|segundos|segundo", 1],
  ["minuten|minutes|minute|minutos|minuto|minuti|mins\\.?|min\\.?|mn", 60],
  ["stunden|stunde|std\\.?|hours|hour|hrs\\.?|hr\\.?|heures|heure|horas|hora|ore|ora|h", 3600],
];

/** Feste Wendungen ohne Ziffern („eine halbe Stunde“, „half an hour“, „mezz'ora“ …) mit Dauer und Einheit. */
const PHRASES: [pattern: string, seconds: number, unit: number][] = [
  // Deutsch
  ["(?:einer?\\s+)?halben?\\s+stunde", 1800, 3600],
  ["(?:einer?\\s+)?dreiviertelstunde", 2700, 3600],
  ["(?:einer?\\s+)?viertelstunde", 900, 3600],
  ["(?:einer?\\s+)?halben?\\s+minute", 30, 60],
  // Englisch
  ["(?:an|one)\\s+hour\\s+and\\s+a\\s+half", 5400, 3600],
  ["one\\s+and\\s+a\\s+half\\s+hours?", 5400, 3600],
  ["half\\s+an\\s+hour", 1800, 3600],
  ["(?:a\\s+)?half[\\s-]hour", 1800, 3600],
  ["three\\s+quarters\\s+of\\s+an\\s+hour", 2700, 3600],
  ["(?:a\\s+)?quarter\\s+of\\s+an\\s+hour", 900, 3600],
  ["half\\s+a\\s+minute", 30, 60],
  // Französisch
  ["une\\s+heure\\s+et\\s+demie", 5400, 3600],
  ["(?:une\\s+)?demi[\\s-]heure", 1800, 3600],
  ["trois\\s+quarts\\s+d['’]heure", 2700, 3600],
  ["(?:un\\s+)?quart\\s+d['’]heure", 900, 3600],
  // Italienisch
  ["un['’]ora\\s+e\\s+mezz[ao]", 5400, 3600],
  ["(?:una\\s+)?mezz(?:['’]|a\\s+)?ora", 1800, 3600],
  ["tre\\s+quarti\\s+d['’]ora", 2700, 3600],
  ["(?:un\\s+)?quarto\\s+d['’]ora", 900, 3600],
  ["un['’]ora", 3600, 3600],
  // Spanisch
  ["una\\s+hora\\s+y\\s+media", 5400, 3600],
  ["media\\s+hora", 1800, 3600],
  ["tres\\s+cuartos\\s+de\\s+hora", 2700, 3600],
  ["(?:un\\s+)?cuarto\\s+de\\s+hora", 900, 3600],
];

/** Kein Buchstabe danach – sonst wäre „Min“ auch der Anfang von „Minze“. */
const WORD_END = "(?![A-Za-zÀ-ÖØ-öø-ÿ])";
const NUMBER_WORD = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
const NUMBER = `(?:\\d+\\s+[1-3]\\/[24]|\\d+(?:[.,]\\d+)?(?:\\s*[½¼¾])?|[1-3]\\/[24]|[½¼¾]|\\b(?:${NUMBER_WORD})${WORD_END})`;
/** Spanne: „10–12“, „10 bis 12“, „10 to 12“, „de 10 à 12“, „entre 10 y 12“, „10 o 12“. */
const RANGE = "\\s*(?:–|—|-|bis|oder|to|or|à|ou|a|y|o)\\s*";
/** „2 heures et demie“, „2 horas y media“, „2 ore e mezza“, „2 hours and a half“. */
const AND_HALF = "(?:\\s*(?:et|e|y|and)\\s+(demie|mezza|mezzo|media|a\\s+half))?";
const MENTION_RE = new RegExp(
  `(${NUMBER})(?:${RANGE}(${NUMBER}))?\\s*(?:${UNITS.map(([p]) => `(${p})`).join("|")})${WORD_END}${AND_HALF}`,
  "gi",
);
const PHRASE_RE = new RegExp(`\\b(?:${PHRASES.map(([p]) => `(${p})`).join("|")})${WORD_END}`, "gi");
/** „1 h 30“ (französisch, ohne „min“): die Minuten nach dem „h“. */
const H_MINUTES_RE = /^\s*(\d{1,2})(?![\d.,])(?!\s*(?:min|mn|sec|s\b|°|%))/i;
/** Zwischen „1 Stunde“ und „30 Minuten“ darf höchstens ein „und“ stehen, damit es eine Angabe ist. */
const JOIN_RE = /^\s*(?:und|and|et|e|y)?\s*$/i;

interface RawMention extends TimeMention {
  /** Einheit in Sekunden (3600, 60, 1): eine Stunde und danach Minuten werden zu einer Angabe. */
  unit: number;
}

function numberValue(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  const word = NUMBER_WORDS[s];
  if (word !== undefined) return word;
  const mixed = /^(\d+)\s+([1-3])\/([24])$/.exec(s);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = /^([1-3])\/([24])$/.exec(s);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const withSymbol = /^(\d+(?:[.,]\d+)?)?\s*([½¼¾])$/.exec(s);
  if (withSymbol) return Number((withSymbol[1] ?? "0").replace(",", ".")) + (FRACTIONS[withSymbol[2]!] ?? 0);
  const plain = /^\d+(?:[.,]\d+)?$/.exec(s);
  return plain ? Number(s.replace(",", ".")) : null;
}

/** Zeitangaben in einem Schritt, in jeder der fünf Sprachen der App (die Schritte können auf Englisch zurückfallen). */
export function timeMentions(text: string): TimeMention[] {
  const phrases: RawMention[] = [];
  for (const match of text.matchAll(PHRASE_RE)) {
    const index = match.slice(1).findIndex((group) => group !== undefined);
    const phrase = PHRASES[index];
    if (!phrase) continue;
    phrases.push({ seconds: phrase[1], start: match.index, end: match.index + match[0].length, unit: phrase[2] });
  }

  const mentions: RawMention[] = [...phrases];
  for (const match of text.matchAll(MENTION_RE)) {
    const start = match.index;
    let end = start + match[0].length;
    if (phrases.some((p) => start < p.end && end > p.start)) continue;
    const unitIndex = [match[3], match[4], match[5]].findIndex((group) => group !== undefined);
    const unit = UNITS[unitIndex]?.[1];
    const from = numberValue(match[1] ?? "");
    if (unit === undefined || from === null) continue;
    const to = match[2] === undefined ? null : numberValue(match[2]);
    const half = match[6] ? 0.5 : 0;
    let seconds = Math.round((from + half) * unit);
    const maxSeconds = to !== null && to > from ? Math.round((to + half) * unit) : undefined;
    // „1 h 30“: die Minuten hinter dem „h“ gehören dazu.
    if (unit === 3600 && maxSeconds === undefined && /^h$/i.test(match[5] ?? "")) {
      const minutes = H_MINUTES_RE.exec(text.slice(end));
      if (minutes) {
        seconds += Number(minutes[1]) * 60;
        end += minutes[0].length;
      }
    }
    mentions.push({ seconds, ...(maxSeconds !== undefined ? { maxSeconds } : {}), start, end, unit });
  }
  mentions.sort((a, b) => a.start - b.start);

  // „1 Stunde 30 Minuten“, „1 hora y 20 minutos“: eine Angabe aus zwei.
  const joined: RawMention[] = [];
  for (const mention of mentions) {
    const last = joined[joined.length - 1];
    if (
      last &&
      last.maxSeconds === undefined &&
      mention.maxSeconds === undefined &&
      last.unit > mention.unit &&
      JOIN_RE.test(text.slice(last.end, mention.start))
    ) {
      joined[joined.length - 1] = { ...last, seconds: last.seconds + mention.seconds, end: mention.end, unit: mention.unit };
      continue;
    }
    joined.push(mention);
  }

  return joined
    .filter((m) => m.seconds > 0 && m.seconds <= MAX_TIMER_SECONDS)
    .map(({ seconds, maxSeconds, start, end }) => ({
      seconds,
      ...(maxSeconds !== undefined && maxSeconds <= MAX_TIMER_SECONDS ? { maxSeconds } : {}),
      start,
      end,
    }));
}

/** Restzeit wie auf einer Küchenuhr: „9:59“, ab einer Stunde „1:30:00“; angebrochene Sekunden zählen voll. */
export function formatTimer(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Timer                                                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Ein Timer im Kochmodus. Er läuft über seine Endzeit statt über ein Herunterzählen – so stimmt die Restzeit auch, wenn
 * das Handy kurz gesperrt war oder der Browser den Tab gebremst hat.
 */
export interface CookTimer {
  /** Schritt und Zeitangabe („2:0“ = dritter Schritt, erste Angabe); dieselbe Taste startet ihren Timer neu. */
  id: string;
  /** Schritt (ab 0), zu dem er gehört. */
  step: number;
  /** Eingestellte Dauer. */
  seconds: number;
  /** Laufend: Zeitpunkt (ms), an dem er abläuft; pausiert: null. */
  endsAt: number | null;
  /** Pausiert: verbleibende Zeit (ms). */
  leftMs: number;
  /** Schon gemeldet – `dueTimers` nennt ihn erst nach einem Neustart wieder. */
  rang: boolean;
}

export type TimerState = "running" | "paused" | "done";

/** Startet einen Timer – oder startet ihn neu, wenn es ihn schon gibt (an seiner Stelle in der Liste). */
export function startTimer(timers: CookTimer[], timer: { id: string; step: number; seconds: number }, now: number): CookTimer[] {
  const started: CookTimer = { ...timer, endsAt: now + timer.seconds * 1000, leftMs: timer.seconds * 1000, rang: false };
  return timers.some((t) => t.id === timer.id) ? timers.map((t) => (t.id === timer.id ? started : t)) : [...timers, started];
}

export function timerState(timer: CookTimer, now: number): TimerState {
  if (timer.endsAt === null) return "paused";
  return now >= timer.endsAt ? "done" : "running";
}

/** Verbleibende Zeit in ms, nie unter 0. */
export function timerLeft(timer: CookTimer, now: number): number {
  return timer.endsAt === null ? timer.leftMs : Math.max(0, timer.endsAt - now);
}

export function pauseTimer(timers: CookTimer[], id: string, now: number): CookTimer[] {
  return timers.map((t) =>
    t.id === id && t.endsAt !== null && timerState(t, now) === "running" ? { ...t, endsAt: null, leftMs: t.endsAt - now } : t,
  );
}

export function resumeTimer(timers: CookTimer[], id: string, now: number): CookTimer[] {
  return timers.map((t) => (t.id === id && t.endsAt === null ? { ...t, endsAt: now + t.leftMs } : t));
}

/** „+1 Minute“: verlängert einen laufenden oder pausierten Timer; ein abgelaufener läuft damit von vorn. */
export function addTime(timers: CookTimer[], id: string, seconds: number, now: number): CookTimer[] {
  return timers.map((t) => {
    if (t.id !== id) return t;
    if (t.endsAt === null) return { ...t, leftMs: t.leftMs + seconds * 1000 };
    if (now >= t.endsAt) return { ...t, endsAt: now + seconds * 1000, rang: false };
    return { ...t, endsAt: t.endsAt + seconds * 1000 };
  });
}

export function stopTimer(timers: CookTimer[], id: string): CookTimer[] {
  return timers.filter((t) => t.id !== id);
}

/** Kennung des Timers einer Zeitangabe: Schritt und Angabe, ab 0 („2:0“ = dritter Schritt, erste Angabe). */
export function timerId(step: number, mention: number): string {
  return `${step}:${mention}`;
}

/**
 * Ein Tipp auf die Taste einer Zeitangabe („⏱ 10:00“, V5.1 Teil 3): startet ihren Timer, hält ihn an bzw. setzt ihn fort;
 * klingelt er, beendet ihn der Tipp – der nächste startet ihn wieder mit der vollen Zeit.
 */
export function tapTimer(timers: CookTimer[], timer: { id: string; step: number; seconds: number }, now: number): CookTimer[] {
  const current = timers.find((t) => t.id === timer.id);
  if (!current) return startTimer(timers, timer, now);
  switch (timerState(current, now)) {
    case "running":
      return pauseTimer(timers, timer.id, now);
    case "paused":
      return resumeTimer(timers, timer.id, now);
    case "done":
      return stopTimer(timers, timer.id);
  }
}

/** Abgelaufene Timer, die noch nicht gemeldet sind – für Ton und Vibration genau einmal. */
export function dueTimers(timers: CookTimer[], now: number): CookTimer[] {
  return timers.filter((t) => !t.rang && timerState(t, now) === "done");
}

export function markRang(timers: CookTimer[], ids: string[]): CookTimer[] {
  return timers.map((t) => (ids.includes(t.id) ? { ...t, rang: true } : t));
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Zutaten je Schritt                                                                                                  */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Ein Schritt im Kochmodus. */
export interface CookStep {
  text: string;
  /** Zeitangaben im Text – je eine Timer-Taste. */
  timers: TimeMention[];
  /** Zutaten aus dem Katalog, die der Schritt nennt: in der Reihenfolge des Rezepts, mit den Mengen, die es zeigt. */
  ingredients: AmountLine[];
  /** Sonstige Zutaten (Gewürze …), die der Schritt nennt. */
  other: string[];
}

/**
 * Weitere Namen, unter denen Schritte eine Zutat nennen, wo der Name im Katalog es nicht hergibt („Öl“ für Olivenöl,
 * „Hack“ für Rinderhackfleisch). Je Sprache der Schritte.
 */
const OIL = { de: ["Öl", "Öls", "geölt"], en: ["oil", "oiled"], fr: ["huile", "huilé"], it: ["olio"], es: ["aceite"] };
const RICE = { de: ["Reis"], en: ["rice"], fr: ["riz"], it: ["riso"], es: ["arroz"] };
const ALIASES: Record<string, Partial<Record<string, string[]>>> = {
  eier: { de: ["Ei", "Spiegelei", "Rührei", "Eigelb", "Eiweiß"], en: ["yolk", "egg white"] },
  olivenoel: OIL,
  rapsoel: OIL,
  haehnchen: { de: ["Hähnchen", "Huhn", "Hühnchen"] },
  putenbrust: { de: ["Pute"] },
  hackfleisch: { de: ["Hack"], fr: ["viande hachée"] },
  hackfleisch_gemischt: { de: ["Hack"], fr: ["viande hachée"] },
  lachs: { de: ["Lachs"] },
  kabeljau: { de: ["Dorsch"] },
  reis: RICE,
  vollkornreis: RICE,
  risottoreis: RICE,
  nudeln: { en: ["noodles"] },
  lasagneplatten: { de: ["Platten", "Nudelplatten"] },
  spaetzle: { en: ["spätzle"] },
  passata: { de: ["Passata"] },
  hefe: { de: ["Hefe"] },
  gouda: { de: ["Käse"], en: ["cheese"], fr: ["fromage"], it: ["formaggio"] },
  bergkaese: { de: ["Käse"] },
  champignons: { de: ["Pilze"], it: ["funghi"], es: ["setas"] },
  weisskohl: { de: ["Kohl", "Kraut", "Weißkraut"] },
  rindergulasch: { de: ["Gulasch"] },
  haferdrink: { en: ["oat drink"] },
  sojadrink: { en: ["soy drink", "soya drink"] },
  paprika: { en: ["pepper", "bell pepper"] },
};

/**
 * Sammelwörter: „Gemüse würfeln“ meint alle Gemüse des Rezepts (außer Würzigem wie Knoblauch), „Fischstücke“ den Fisch.
 */
const COLLECTIVE: Partial<Record<Ingredient["category"], Partial<Record<string, string[]>>>> = {
  gemuese: { de: ["Gemüse"], en: ["vegetables", "veg"], fr: ["légumes"], it: ["verdure"], es: ["verduras"] },
  fisch: { de: ["Fisch"], en: ["fish"], fr: ["poisson"], it: ["pesce"], es: ["pescado"] },
  fleisch: { de: ["Fleisch"], en: ["meat"], fr: ["viande"], it: ["carne"], es: ["carne"] },
};
const NOT_COLLECTIVE = new Set(["knoblauch", "ingwer", "petersilie"]);

/** Einzelwörter, die nie eine Zutat sind, obwohl sie mit einer beginnen („Paprikapulver“ ist ein Gewürz). */
const NOT_INGREDIENTS = ["Paprikapulver", "Currypulver", "Chilipulver", "Knoblauchpulver", "Zwiebelpulver", "Ingwerpulver", "peppercorn"];

/**
 * Gewürz statt Gemüse: Im Englischen heißt die Gemüsepaprika in den Schritten meist „pepper“ wie der Pfeffer, im
 * Deutschen ist „Paprika“ neben Salz und Pfeffer das Gewürz. Solche Stellen werden vor dem Vergleich zu einem Wort, das
 * keine Zutat ist (NOT_INGREDIENTS) – die sonstige Zutat „Salt, pepper“ finden sie weiterhin.
 */
const SPICE_CONTEXTS: [RegExp, string][] = [
  [/\b(salt\s*(?:,|and|&)\s*)pepper\b/gi, "$1peppercorn"],
  [/\bpepper(\s*(?:,|and|&)\s*salt)\b/gi, "peppercorn$1"],
  [/\b(black|white|ground|cracked|sichuan|szechuan|cayenne)\s+pepper\b/gi, "$1 peppercorn"],
  [/\b(season(?:ed|ing)?\s+(?:\w+\s+)?with\s+)pepper\b/gi, "$1peppercorn"],
  [/\b(plenty\s+of\s+)pepper\b/gi, "$1peppercorn"],
  [/\bpepper\s+flakes\b/gi, "peppercorn flakes"],
  [/\b((?:salz|pfeffer)\s*(?:,|und)\s*)paprika\b/gi, "$1Paprikapulver"],
  [/\bpaprika(\s*(?:,|und)\s*(?:salz|pfeffer))\b/gi, "Paprikapulver$1"],
];

const maskSpices = (text: string) => SPICE_CONTEXTS.reduce((t, [re, to]) => t.replace(re, to), text);

/**
 * Wortteile, die allein keine Zutat bestimmen: „Sauce“ ist nicht die Sojasauce, „Würfel“ nicht die Speckwürfel,
 * „Kerne“ nicht die Sonnenblumenkerne.
 */
const GENERIC_HEADS = [
  // Deutsch
  "Sauce", "Soße", "Würfel", "Paste", "Brust", "Filet", "Mark", "Streifen", "Scheiben", "Stücke", "Ringe", "Spalten",
  "Saft", "Pulver", "Kerne", "Samen", "Platten", "Mischung", "Mix", "Drink", "Kraut",
  // Englisch, Französisch, Italienisch, Spanisch: Wörter, die im Namen nicht das Hauptwort sind („Salmon fillet“)
  "seeds", "fillet", "breast", "lardons", "strips", "sheets", "steak", "wheat", "tenderloin", "escalopes", "leaves",
  "pavé", "graines", "feuilles", "flocons", "boisson", "filetto", "petto", "sfoglie", "fiocchi", "scaloppine",
  "pechuga", "lomo", "solomillo", "placas", "copos", "bebida",
];

/**
 * Beschreibende Wörter in Zutatennamen, die Schritte meist weglassen („Rote Linsen“ → „Linsen“), je Sprache durch
 * Leerzeichen getrennt. (Als Zeichenkette, weil test/colors.test.ts einzelne Farbwörter wie Farbwerte behandelt.)
 */
const DESCRIPTORS = [
  "rote braune weiße schwarze grüne gehackte passierte natur gemischt gekocht mix",
  "red brown white black green plain frozen tinned mixed baby cooked smoked dried rolled low-fat semi-skimmed wholewheat " +
    "wholegrain chopped powder fresh stewing",
  "rouge rouges brun brune brunes blanc blancs blanche noir noirs vert verts nature surgelé surgelés surgelée surgelées " +
    "cuit cuite cuites demi-écrémé complet complètes entière sèche petits fumé corail concassées mignon",
  "rosso rosse rossi marroni bianco neri verde naturale surgelato surgelati cotte parzialmente scremato integrale secco " +
    "affumicato granulare mista misto",
  "rojo rojas rojos pardinas blancas negros verdes natural congelado congelados congeladas cocido cocida semidesnatada " +
    "desnatado integral seca ahumado polvo mixta",
].join(" ");

/** Füllwörter, die beim Vergleich wegfallen („lait de coco“ → „lait coco“). */
const STOPWORDS = [
  // Deutsch
  "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "und", "oder", "mit", "in", "im",
  "auf", "aus", "bei", "zu", "zum", "zur", "von", "vom", "für", "an", "am", "als", "bis", "nach", "etwas",
  // Englisch
  "the", "a", "an", "and", "or", "with", "into", "on", "onto", "of", "for", "to", "from", "at", "by", "some",
  // Französisch
  "le", "la", "les", "l", "un", "une", "du", "de", "d", "et", "ou", "avec", "dans", "sur", "en", "au", "aux", "pour",
  // Italienisch
  "il", "lo", "i", "gli", "uno", "una", "e", "o", "con", "nel", "nella", "su", "sul", "di", "del", "della", "dei", "da",
  "per", "al", "alla",
  // Spanisch
  "el", "los", "las", "y", "sobre", "para", "por",
];

/** Mengen, Einheiten und Füllwörter in sonstigen Zutaten („1 TL Kreuzkümmel“ → „Kreuzkümmel“). */
const MEASURES = [
  // Deutsch
  "prise", "tl", "el", "teelöffel", "esslöffel", "msp", "messerspitze", "geschmack", "belieben", "wahl", "frisch",
  "frische", "gemahlen", "gemahlener", "getrocknet", "getrocknete", "bund", "dose", "packung", "glas", "handvoll",
  "scheibe", "scheiben", "spritzer", "schuss", "stück", "zehe", "zehen", "optional", "einige", "paar", "nach",
  // Englisch
  "pinch", "tsp", "tbsp", "teaspoon", "teaspoons", "tablespoon", "tablespoons", "taste", "freshly", "ground",
  "handful", "dash", "splash", "few", "bunch", "can", "tin", "jar", "clove", "cloves", "slice", "slices", "sprig",
  "sprigs",
  // Französisch
  "pincée", "cuillère", "cuillères", "café", "soupe", "quelques", "frais", "fraîche", "haché", "hachée", "moulu",
  "botte", "boîte", "gousse", "gousses", "selon", "goût",
  // Italienisch
  "pizzico", "cucchiaino", "cucchiaini", "cucchiaio", "cucchiai", "qualche", "fresco", "fresca", "tritato", "macinato",
  "mazzo", "barattolo", "spicchio", "spicchi", "qb", "piacere",
  // Spanisch
  "pizca", "cucharadita", "cucharaditas", "cucharada", "cucharadas", "algunos", "algunas", "picado", "picada",
  "molido", "molida", "manojo", "lata", "bote", "diente", "dientes", "gusto",
];

/** Klein, ohne Akzente, „ß“ als „ss“, „œ“ als „oe“. */
function fold(text: string): string {
  return text.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "");
}

/**
 * Wörter mit festem Stamm, wo Einzahl und Mehrzahl etwas anderes sind: „peppers“ (Paprika) gegenüber „pepper“
 * (Pfeffer) – sonst würde „pepper“ zu „pepp“ und sähe aus wie der Anfang von „peppers“.
 */
const FIXED_STEMS = new Set(["peppers", "pepper"]);

/**
 * Leichter Wortstamm für alle fünf Sprachen, damit Einzahl und Mehrzahl zusammenfinden: „Tomaten“, „Tomate“,
 * „tomatoes“, „tomates“ → „tomat“; „Zwiebeln“ → „zwiebel“; „cipolle“ und „cipolla“ → „cipoll“.
 */
function stem(word: string): string {
  if (FIXED_STEMS.has(word)) return word;
  let s = word;
  // Mehrzahl und Beugung: „-en“, „-er“, „-es“, „-s“; „-n“ nur nach l oder r („Zwiebeln“) – „onion“ bleibt „onion“.
  if (s.length > 4 && /(?:en|er|es)$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && /(?:s|[lr]n)$/.test(s)) s = s.slice(0, -1);
  if (s.length > 3 && /[aeio]$/.test(s)) s = s.slice(0, -1);
  return s;
}

const STOP = new Set(STOPWORDS.map(fold));
const DESCRIPTOR = new Set(
  fold(DESCRIPTORS)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem),
);
const MEASURE = new Set(MEASURES.map((m) => stem(fold(m))));
const GENERIC = new Set(GENERIC_HEADS.map((h) => stem(fold(h))));
const BLOCKED = new Set(NOT_INGREDIENTS.map((w) => stem(fold(w))));

/** Wortstämme eines Texts ohne Füllwörter und Zahlen. */
function tokens(text: string): string[] {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

/** Muster einer Zutat: die Wortstämme ihres Namens; `head` nur das Hauptwort eines längeren Namens (schwächer). */
interface Pattern {
  ingredientId: string;
  words: string[];
  head: boolean;
}

/** Hauptwort mehrteiliger Namen: im Deutschen und Englischen das letzte („Sweet potatoes“), sonst das erste. */
const HEAD_LAST = new Set(["de", "en"]);

const APP_LANGUAGES = ["de", "en", "fr", "it", "es"];

/** Muster eines Namens; bei Namen aus dem Katalog (`withHead`) auch das Hauptwort allein, bei ALIASES nicht. */
function namePatterns(ingredientId: string, name: string, language: string, withHead: boolean): Pattern[] {
  const all = tokens(name.replace(/\([^)]*\)/g, " "));
  const words = all.filter((w) => !DESCRIPTOR.has(w)).length > 0 ? all.filter((w) => !DESCRIPTOR.has(w)) : all;
  if (words.length === 0) return [];
  const patterns: Pattern[] = [{ ingredientId, words, head: false }];
  // Hauptwort ohne Wörter wie „fillet“ oder „seeds“: „Salmon fillet“ → „salmon“, „Pavé de saumon“ → „saumon“.
  const heads = words.filter((w) => !GENERIC.has(w));
  const head = HEAD_LAST.has(language) ? heads[heads.length - 1] : heads[0];
  if (withHead && words.length > 1 && head && APP_LANGUAGES.includes(language)) {
    patterns.push({ ingredientId, words: [head], head: true });
  }
  return patterns;
}

/**
 * Muster einer Zutat in der Sprache der Schritte: ihr Name (Deutsch auch der österreichische und Schweizer), ALIASES
 * und – nur für die Zutaten des Rezepts – Sammelwörter wie „Gemüse“. Bei einer anderen Sprache alle Namen.
 */
function patternsOf(ingredient: Ingredient, language: string, collective: boolean): Pattern[] {
  const all = ingredient.name as Record<string, string | undefined>;
  const names = APP_LANGUAGES.includes(language)
    ? [all[language], ...(language === "de" ? [all["de-AT"], all["de-CH"]] : [])]
    : Object.values(all);
  const extra = [
    ...(ALIASES[ingredient.id]?.[language] ?? []),
    ...(collective && !NOT_COLLECTIVE.has(ingredient.id) ? (COLLECTIVE[ingredient.category]?.[language] ?? []) : []),
  ];
  return [
    ...names.filter((n): n is string => !!n).flatMap((n) => namePatterns(ingredient.id, n, language, true)),
    ...extra.flatMap((n) => namePatterns(ingredient.id, n, language, false)),
  ];
}

/** Wie ein Wort im Schritt zu einem Wort im Namen passt: genau, als Teil eines zusammengesetzten Worts – oder gar nicht. */
type Fit = "exact" | "part" | null;

/**
 * Vergleich zweier Wortstämme. Außer „genau“ zählen zusammengesetzte Wörter: Das Wort im Schritt ist Teil des Namens
 * („Brot“ in „Vollkornbrot“, „Lachs“ in „Lachsfilet“) oder enthält den Namen („Kartoffelwürfel“, „Zitronensaft“) – das
 * Letzte nur, wenn das Wort nicht selbst eine andere Zutat ist („Kokosmilch“ ist keine Milch).
 */
function fit(word: string, name: string, known: ReadonlySet<string>): Fit {
  if (word === name) return "exact";
  if (BLOCKED.has(word)) return null;
  if (!GENERIC.has(word) && isPart(word, name)) return "part";
  if (!known.has(word) && isPart(name, word)) return "part";
  return null;
}

/**
 * `part` steht vorn oder hinten in einem zusammengesetzten Wort `whole`. Beide Teile brauchen mindestens 4 bzw. 3
 * Buchstaben – „peppers“ ist kein Wort aus „pepper“ und „s“, „Reis“ (Stamm „rei“) nennt ALIASES ausdrücklich.
 */
function isPart(part: string, whole: string): boolean {
  return part.length >= 4 && whole.length - part.length >= 3 && (whole.startsWith(part) || whole.endsWith(part));
}

interface Hit {
  ingredientId: string;
  length: number;
  exact: boolean;
  head: boolean;
}

/**
 * Welche Zutaten ein Schritt nennt: an jeder Stelle die längste, genaueste Übereinstimmung („lait de coco“ vor „lait“).
 * `used` sind die Wörter, die eine Zutat getroffen haben.
 */
function ingredientsIn(words: string[], patterns: Pattern[], known: ReadonlySet<string>): { found: Set<string>; used: Set<number> } {
  const found = new Set<string>();
  const used = new Set<number>();
  let i = 0;
  while (i < words.length) {
    const hits: Hit[] = [];
    for (const pattern of patterns) {
      const n = pattern.words.length;
      if (i + n > words.length) continue;
      const fits = pattern.words.map((w, k) => fit(words[i + k]!, w, known));
      // Mehrteilige Namen nur Wort für Wort genau; Einzelwörter auch als Teil eines zusammengesetzten Worts.
      if (fits.some((f) => f === null) || (n > 1 && fits.some((f) => f !== "exact"))) continue;
      hits.push({ ingredientId: pattern.ingredientId, length: n, exact: fits.every((f) => f === "exact"), head: pattern.head });
    }
    if (hits.length === 0) {
      i++;
      continue;
    }
    const best = (a: Hit, b: Hit) => b.length - a.length || Number(b.exact) - Number(a.exact) || Number(a.head) - Number(b.head);
    hits.sort(best);
    const top = hits[0]!;
    for (const hit of hits) if (best(top, hit) === 0) found.add(hit.ingredientId);
    for (let k = 0; k < top.length; k++) used.add(i + k);
    i += top.length;
  }
  return { found, used };
}

/** Ob ein Schritt eine sonstige Zutat nennt („1 Prise Zimt“ – „mit Zimt bestreuen“). */
function mentionsOther(stepWords: string[], line: string): boolean {
  const words = tokens(line.replace(/\([^)]*\)/g, " ")).filter((w) => w.length >= 3 && !MEASURE.has(w) && !DESCRIPTOR.has(w));
  return words.some((w) => stepWords.some((s) => s === w || isPart(w, s)));
}

/**
 * Die Schritte für den Kochmodus: je Schritt die Zeitangaben und die Zutaten, die er nennt. `text` sind die Texte, die
 * das Rezept zeigt (`localizeRecipe`), `language` ihre Sprache (`stepsLanguage`), `lines` die Zutaten mit den Mengen,
 * die das Rezept gerade zeigt. Zutaten, die kein Schritt nennt, zeigt der Kochmodus vorab in der Übersicht.
 */
export function cookSteps(
  text: { steps: string[]; otherIngredients: string[] },
  language: string,
  lines: AmountLine[],
  ingredients: ReadonlyMap<string, Ingredient>,
): CookStep[] {
  // Einzelwörter, die selbst eine Zutat aus dem Katalog sind – „Kokosmilch“ zählt dann nicht als Milch.
  const known = new Set<string>();
  for (const ingredient of ingredients.values()) {
    for (const pattern of patternsOf(ingredient, language, false)) {
      if (pattern.words.length === 1 && !pattern.head) known.add(pattern.words[0]!);
    }
  }
  const patterns = lines.flatMap((line) => {
    const ingredient = ingredients.get(line.ingredientId);
    return ingredient ? patternsOf(ingredient, language, true) : [];
  });

  return text.steps.map((step) => {
    const words = tokens(maskSpices(step));
    const { found, used } = ingredientsIn(words, patterns, known);
    // „Chop the onion and pepper“: das „pepper“ ist schon die Paprika, nicht „Salt, pepper“.
    const rest = words.filter((_, i) => !used.has(i));
    return {
      text: step,
      timers: timeMentions(step),
      ingredients: lines.filter((line) => found.has(line.ingredientId)),
      other: text.otherIngredients.filter((line) => mentionsOther(rest, line)),
    };
  });
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* „Als gegessen abhaken“ am Ende (V5.1 Teil 4)                                                                         */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Was „✓ Als gegessen abhaken“ am Ende des Kochmodus bucht. */
export type CookEaten =
  /**
   * Aus dem Plan geöffnet und am Platz steht noch dieses Rezept: wie „Gegessen“ im Plan (store: markMealEaten) – eine
   * Portion mit den Nährwerten des Plans ins Tagebuch, die Zutaten für alle am Platz aus dem Vorrat. `done`: schon abgehakt.
   */
  | { kind: "plan"; meal: PlannedMeal; nutrients: Nutrients; done: boolean }
  /** Sonst eine Portion mit den Nährwerten des Rezepts ins Tagebuch; der Vorrat bleibt, wie er ist. */
  | { kind: "portion"; nutrients: Nutrients };

export function cookEaten({
  plan,
  slot,
  recipe,
  ingredients,
  eaten,
}: {
  plan: MonthPlan | null;
  slot: PlanSlotRef | null;
  recipe: Recipe;
  ingredients: Map<string, Ingredient>;
  /** Abgehakte Gerichte des Plans (`mealKey`). */
  eaten: readonly string[];
}): CookEaten {
  const meal = plannedMealAt(plan, slot, recipe.id);
  if (meal) return { kind: "plan", meal, nutrients: meal.nutrientsPerPortion, done: eaten.includes(mealKey(meal)) };
  // Gerundet wie die Nährwerte im Plan (server/src/planner/nutrition.ts: roundNutrients).
  const n = recipeNutrients(recipe, ingredients);
  const round1 = (value: number) => Math.round(value * 10) / 10;
  return { kind: "portion", nutrients: { kcal: Math.round(n.kcal), protein: round1(n.protein), carbs: round1(n.carbs), fat: round1(n.fat) } };
}
