// Erinnerungen (Backlog V5.7): lokale Benachrichtigungen auf dem Handy – ans Abhaken der Mahlzeiten, ans Einkaufen, an
// Vorrat, der nur noch bis morgen hält, und ans Wassertrinken. Alles ist standardmäßig aus und wird im Profil einzeln
// eingeschaltet. Die App plant die Benachrichtigungen für heute und die sechs Tage danach – mit dem Gericht aus dem Plan
// bzw. den Namen aus dem Vorrat – und plant neu, sobald sich etwas ändert; öffnet man sie eine Woche lang nicht, pausieren
// die Erinnerungen. Die Einstellungen gelten nur für dieses Gerät (kein Abgleich): Benachrichtigungen erlaubt man je
// Gerät, und nichts davon geht an einen Server oder einen Push-Dienst. Ohne native Module, damit alles in test/ läuft.
import type { TKey } from "../i18n";
import { addDays, daysBetween } from "./dates";
import { today, type StockItem } from "./pantry";
import { mealKey } from "./replan";
import { MEAL_TYPES, type DiaryEntry, type Ingredient, type MealType, type MonthPlan, type PlannedMeal } from "./types";
import { isMeal, isWater, waterOfDay } from "./water";

/** Eine Erinnerung zu einer Uhrzeit („HH:MM“, Ortszeit). */
export interface TimedReminder {
  on: boolean;
  time: string;
}

/** Wochentag nach ISO 8601: 1 = Montag bis 7 = Sonntag. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Ans Wasser erinnern: von–bis (Ortszeit) alle paar Stunden. */
export interface WaterReminder {
  on: boolean;
  from: string;
  to: string;
  everyHours: number;
}

export interface ReminderSettings {
  /** Mahlzeiten abhaken: je Mahlzeit eine Uhrzeit. */
  meals: Record<MealType, TimedReminder>;
  /** Einkaufen: einmal die Woche. */
  shopping: TimedReminder & { weekday: Weekday };
  /** Vorrat, der nur noch bis morgen hält: am Vortag zu dieser Uhrzeit. */
  pantry: TimedReminder;
  water: WaterReminder;
}

/** Alles aus – mit Uhrzeiten, die beim Einschalten schon passen. */
export const DEFAULT_REMINDERS: ReminderSettings = {
  meals: { breakfast: { on: false, time: "08:00" }, lunch: { on: false, time: "12:30" }, dinner: { on: false, time: "18:30" } },
  shopping: { on: false, weekday: 6, time: "10:00" },
  pantry: { on: false, time: "18:00" },
  water: { on: false, from: "09:00", to: "19:00", everyHours: 2 },
};

/** Abstände fürs Wasser in Stunden – stündlich wäre zu viel, und die Obergrenze unten reichte nur für wenige Tage. */
export const WATER_EVERY_HOURS: readonly number[] = [2, 3, 4];
/** Geplant wird für heute und die sechs Tage danach. */
export const REMINDER_DAYS = 7;
/**
 * Höchstens so viele Benachrichtigungen auf einmal: iOS behält nur die nächsten 64 einer App; ein paar bleiben frei für
 * andere Zwecke (etwa Timer im Kochmodus).
 */
export const MAX_REMINDERS = 60;
/** Kennungen der Erinnerungen beginnen damit – so lassen sie sich von anderen Benachrichtigungen der App unterscheiden. */
export const REMINDER_ID_PREFIX = "ft-reminder-";
/** Ohne Plan keine Erinnerung ans Eintragen, wenn in den zwei Stunden davor schon etwas im Tagebuch steht. */
const MEAL_LOGGED_MINUTES = 120;
/** Keine Erinnerung ans Wasser, wenn in der Stunde davor ein Glas dazukam. */
const WATER_RECENT_MINUTES = 60;

export type ReminderKind = "meal" | "water" | "pantry" | "shopping";
/** Zur selben Zeit in dieser Reihenfolge. */
const KIND_ORDER: readonly ReminderKind[] = ["meal", "water", "pantry", "shopping"];

/** Eine Benachrichtigung, wie sie das Betriebssystem bekommt. */
export interface PlannedReminder {
  /** Feste Kennung, z. B. „ft-reminder-meal-2027-01-02-lunch“: gleiche Kennung, gleiche Erinnerung. */
  id: string;
  kind: ReminderKind;
  /** Kalendertag (YYYY-MM-DD) und Uhrzeit (HH:MM) in Ortszeit. */
  date: string;
  time: string;
  title: string;
  body: string;
  /** Bildschirm, den ein Tipp auf die Benachrichtigung öffnet. */
  url: "/" | "/shopping" | "/pantry";
}

/** Texte in der Sprache der App – in der App aus `useI18n()`. */
export interface ReminderTexts {
  language: string;
  t: (key: TKey, params?: Record<string, string | number>) => string;
  mealType: (mealType: MealType) => string;
  /** Name des Gerichts in der Sprache der App. */
  dish: (meal: PlannedMeal) => string;
  ingredient: (id: string) => string;
}

export interface ReminderInput {
  settings: ReminderSettings;
  now: Date;
  plan: MonthPlan | null;
  /** Gegessene Mahlzeiten des Plans („Tag:Mahlzeit“). */
  eaten: readonly string[];
  diary: readonly DiaryEntry[];
  waterGoalMl: number;
  pantry: readonly StockItem[];
  ingredients: ReadonlyMap<string, Ingredient>;
  texts: ReminderTexts;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const isClockTime = (value: unknown): value is string => typeof value === "string" && CLOCK.test(value);
const isWeekday = (value: unknown): value is Weekday => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 7;
const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/** Minuten seit Mitternacht und zurück. */
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function readTimed(value: unknown, fallback: TimedReminder): TimedReminder {
  const saved = asRecord(value);
  return {
    on: typeof saved?.on === "boolean" ? saved.on : fallback.on,
    time: isClockTime(saved?.time) ? saved.time : fallback.time,
  };
}

/** Gespeicherte Einstellungen lesen: Was nicht passt, bekommt den Standard – nur diese eine Angabe. */
export function readReminders(value: unknown): ReminderSettings {
  const saved = asRecord(value);
  const meals = asRecord(saved?.meals);
  const shopping = asRecord(saved?.shopping);
  const water = asRecord(saved?.water);
  const fallback = DEFAULT_REMINDERS;
  const from = isClockTime(water?.from) ? water.from : fallback.water.from;
  const to = isClockTime(water?.to) ? water.to : fallback.water.to;
  const ordered = from < to;
  return {
    meals: {
      breakfast: readTimed(meals?.breakfast, fallback.meals.breakfast),
      lunch: readTimed(meals?.lunch, fallback.meals.lunch),
      dinner: readTimed(meals?.dinner, fallback.meals.dinner),
    },
    shopping: { ...readTimed(shopping, fallback.shopping), weekday: isWeekday(shopping?.weekday) ? shopping.weekday : fallback.shopping.weekday },
    pantry: readTimed(saved?.pantry, fallback.pantry),
    water: {
      on: typeof water?.on === "boolean" ? water.on : fallback.water.on,
      from: ordered ? from : fallback.water.from,
      to: ordered ? to : fallback.water.to,
      everyHours: typeof water?.everyHours === "number" && WATER_EVERY_HOURS.includes(water.everyHours) ? water.everyHours : fallback.water.everyHours,
    },
  };
}

/** Ob überhaupt eine Erinnerung eingeschaltet ist. */
export function anyReminderOn(settings: ReminderSettings): boolean {
  return MEAL_TYPES.some((m) => settings.meals[m].on) || settings.shopping.on || settings.pantry.on || settings.water.on;
}

/** Uhrzeiten fürs Wasser: ab `from` im gewählten Abstand, bis höchstens `to`. */
export function waterTimes(water: Pick<WaterReminder, "from" | "to" | "everyHours">): string[] {
  const step = water.everyHours * 60;
  const end = minutesOf(water.to);
  if (!(step > 0)) return [water.from];
  const times: string[] = [];
  for (let m = minutesOf(water.from); m <= end; m += step) times.push(clock(m));
  return times;
}

/** Wochentag eines Kalendertags nach ISO: Montag 1 bis Sonntag 7. */
export function isoWeekday(date: string): Weekday {
  const [y, m, d] = date.split("-").map(Number);
  return (((new Date(y!, m! - 1, d!).getDay() + 6) % 7) + 1) as Weekday;
}

/** Ob im Tagebuch an dem Tag zwischen `time` minus `minutes` und `time` etwas steht, das `match` erfüllt. */
function entryBefore(diary: readonly DiaryEntry[], date: string, time: string, minutes: number, match: (e: DiaryEntry) => boolean): boolean {
  const from = clock(Math.max(0, minutesOf(time) - minutes));
  return diary.some((e) => e.date === date && match(e) && e.time >= from && e.time <= time);
}

/** Tage eines Plans (ab 0): bis zum Ende seiner letzten Woche. */
const planLength = (plan: MonthPlan) => plan.weeks.reduce((sum, w) => Math.max(sum, w.startDay + w.days), 0);

function mealReminders(input: ReminderInput, date: string): PlannedReminder[] {
  const { settings, plan, eaten, diary, texts } = input;
  const day = plan ? daysBetween(plan.startDate, date) : -1;
  const inPlan = plan !== null && day >= 0 && day < planLength(plan);
  const skipped = new Set(inPlan ? (plan.skipped ?? []) : []);
  const meals = inPlan ? plan.weeks.flatMap((w) => w.meals).filter((m) => m.day === day) : [];
  const found: PlannedReminder[] = [];
  for (const mealType of MEAL_TYPES) {
    const { on, time } = settings.meals[mealType];
    const slot = mealKey({ day, mealType });
    if (!on || skipped.has(slot)) continue;
    const dishes = meals.filter((m) => m.mealType === mealType);
    let body: string;
    if (dishes.length > 0) {
      // Geplant: bis es abgehakt ist – auch Reste vom Vortag.
      if (eaten.includes(slot)) continue;
      const names = dishes.map((m) => (m.leftoverOf ? texts.t("reminders.mealLeftovers", { dish: texts.dish(m) }) : texts.dish(m)));
      body = texts.t("reminders.mealPlanned", { dish: names.join(", ") });
    } else {
      // Nichts geplant: ans Eintragen erinnern – außer es steht schon etwas im Tagebuch.
      if (entryBefore(diary, date, time, MEAL_LOGGED_MINUTES, isMeal)) continue;
      body = texts.t("reminders.mealLog");
    }
    const title = texts.t("reminders.mealTitle", { meal: texts.mealType(mealType) });
    found.push({ id: `${REMINDER_ID_PREFIX}meal-${date}-${mealType}`, kind: "meal", date, time, title, body, url: "/" });
  }
  return found;
}

function waterReminders({ settings, diary, waterGoalMl, texts }: ReminderInput, date: string): PlannedReminder[] {
  if (!settings.water.on || waterOfDay(diary, date).ml >= waterGoalMl) return [];
  return waterTimes(settings.water)
    .filter((time) => !entryBefore(diary, date, time, WATER_RECENT_MINUTES, isWater))
    .map((time) => ({
      id: `${REMINDER_ID_PREFIX}water-${date}-${time.replace(":", "")}`,
      kind: "water",
      date,
      time,
      title: texts.t("reminders.waterTitle"),
      body: texts.t("reminders.waterBody"),
      url: "/",
    }));
}

/** Vorrat, dessen letzter Tag (Einkauf plus Haltbarkeit, wie im Vorrat „heute verbrauchen“) morgen ist. */
function pantryReminders({ settings, pantry, ingredients, texts }: ReminderInput, date: string): PlannedReminder[] {
  if (!settings.pantry.on) return [];
  const tomorrow = addDays(date, 1);
  const ids = new Set<string>();
  for (const item of pantry) {
    const shelfLife = ingredients.get(item.ingredientId)?.shelfLifeDays;
    if (item.amount > 0 && typeof shelfLife === "number" && Number.isFinite(shelfLife) && addDays(item.addedAt, shelfLife) === tomorrow) ids.add(item.ingredientId);
  }
  if (ids.size === 0) return [];
  const names = [...ids].map(texts.ingredient).sort((a, b) => a.localeCompare(b, texts.language));
  const [a, b, c] = names;
  const body =
    names.length === 1
      ? texts.t("reminders.pantryOne", { a: a! })
      : names.length === 2
        ? texts.t("reminders.pantryTwo", { a: a!, b: b! })
        : names.length === 3
          ? texts.t("reminders.pantryThree", { a: a!, b: b!, c: c! })
          : texts.t("reminders.pantryMore", { a: a!, b: b!, n: names.length - 2 });
  const { time } = settings.pantry;
  return [{ id: `${REMINDER_ID_PREFIX}pantry-${date}`, kind: "pantry", date, time, title: texts.t("reminders.pantryTitle"), body, url: "/pantry" }];
}

function shoppingReminders({ settings, texts }: ReminderInput, date: string): PlannedReminder[] {
  const { on, weekday, time } = settings.shopping;
  if (!on || isoWeekday(date) !== weekday) return [];
  const title = texts.t("reminders.shoppingTitle");
  return [{ id: `${REMINDER_ID_PREFIX}shopping-${date}`, kind: "shopping", date, time, title, body: texts.t("reminders.shoppingBody"), url: "/shopping" }];
}

const stamp = (r: Pick<PlannedReminder, "date" | "time">) => `${r.date} ${r.time}`;

/**
 * Die Benachrichtigungen für heute und die sechs Tage danach, nach Zeitpunkt geordnet und höchstens `MAX_REMINDERS` –
 * nur, was nach der laufenden Minute kommt.
 */
export function plannedReminders(input: ReminderInput): PlannedReminder[] {
  if (!anyReminderOn(input.settings)) return [];
  const first = today(input.now);
  const now = stamp({ date: first, time: clock(input.now.getHours() * 60 + input.now.getMinutes()) });
  const found: PlannedReminder[] = [];
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const date = addDays(first, i);
    found.push(...mealReminders(input, date), ...waterReminders(input, date), ...pantryReminders(input, date), ...shoppingReminders(input, date));
  }
  return found
    .filter((r) => stamp(r) > now)
    .sort((a, b) => stamp(a).localeCompare(stamp(b)) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.id.localeCompare(b.id))
    .slice(0, MAX_REMINDERS);
}
