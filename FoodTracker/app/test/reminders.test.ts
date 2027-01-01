import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { translate, type UILanguage } from "../src/i18n";
import type { StockItem } from "../src/lib/pantry";
import {
  DEFAULT_REMINDERS,
  MAX_REMINDERS,
  REMINDER_DAYS,
  REMINDER_ID_PREFIX,
  WATER_EVERY_HOURS,
  anyReminderOn,
  isoWeekday,
  plannedReminders,
  readReminders,
  waterTimes,
  type PlannedReminder,
  type ReminderInput,
  type ReminderSettings,
  type ReminderTexts,
} from "../src/lib/reminders";
import type { DiaryEntry, Ingredient, MonthPlan, PlannedMeal, WeekPlan } from "../src/lib/types";
import { waterEntry } from "../src/lib/water";
import { ingredient, meal } from "./fixtures";

// Erinnerungen (Backlog V5.7 Teil 1): Welche lokalen Benachrichtigungen die App für die nächsten Tage plant – Mahlzeiten
// abhaken, Einkaufen, Vorrat läuft morgen ab, Wasser. Alles standardmäßig aus; die Logik kennt keine nativen Module, das
// Planen beim Betriebssystem kommt mit Teil 2.

/** Freitag, 1. Jänner 2027, 10:00 Uhr Ortszeit. */
const NOW = new Date(2027, 0, 1, 10, 0);
const TODAY = "2027-01-01";

const NAMES: Record<string, string> = { spinat: "Spinat", joghurt: "Joghurt", milch: "Milch", tofu: "Tofu", reis: "Reis" };

function texts(language: UILanguage = "de"): ReminderTexts {
  return {
    language,
    t: (key, params) => translate(language, key, params),
    mealType: (m) => translate(language, `mealTypes.${m}`),
    dish: (m: PlannedMeal) => m.recipeName,
    ingredient: (id) => NAMES[id] ?? id,
  };
}

/** Einstellungen mit den eingeschalteten Erinnerungen – alles andere aus wie im Standard. */
function on(patch: Partial<ReminderSettings>): ReminderSettings {
  return { ...DEFAULT_REMINDERS, ...patch };
}

const allMeals: ReminderSettings["meals"] = {
  breakfast: { on: true, time: "08:00" },
  lunch: { on: true, time: "12:30" },
  dinner: { on: true, time: "18:30" },
};

function input(patch: Partial<ReminderInput>): ReminderInput {
  return {
    settings: DEFAULT_REMINDERS,
    now: NOW,
    plan: null,
    eaten: [],
    diary: [],
    waterGoalMl: 2000,
    pantry: [],
    ingredients: new Map(),
    texts: texts(),
    ...patch,
  };
}

function week(meals: PlannedMeal[], patch: Partial<WeekPlan> = {}): WeekPlan {
  return {
    meals,
    shoppingList: [],
    totalPrice: 0,
    wasteRatio: 0,
    unusedPantry: [],
    dailyKcalPerPerson: [],
    spoilageWarnings: [],
    startDay: 0,
    days: 7,
    endPantry: [],
    people: 1,
    ...patch,
  };
}

/**
 * Plan ab Montag, 28.12.2026, zwei Wochen (bis 10.1.2027). Heute (1.1.) ist Tag 4: Frühstück Porridge, Mittagessen
 * Linsen-Bolognese, Abendessen Gemüsecurry (doppelt gekocht für morgen Mittag). Tag 5: Frühstück nicht geplant, Mittagessen
 * Reste vom Curry, Abendessen entfernt.
 */
function samplePlan(): MonthPlan {
  return {
    startDate: "2026-12-28",
    weeks: [
      week([
        meal({ recipeId: "porridge", recipeName: "Porridge", day: 4, mealType: "breakfast" }),
        meal({ recipeId: "bolo", recipeName: "Linsen-Bolognese", day: 4, mealType: "lunch" }),
        meal({ recipeId: "curry", recipeName: "Gemüsecurry", day: 4, mealType: "dinner", leftovers: { day: 5, mealType: "lunch", portions: 1 } }),
        meal({ recipeId: "curry", recipeName: "Gemüsecurry", day: 5, mealType: "lunch", leftoverOf: { day: 4, mealType: "dinner" } }),
        meal({ recipeId: "pasta", recipeName: "Pasta", day: 6, mealType: "dinner" }),
      ]),
      week([meal({ recipeId: "dal", recipeName: "Linsen-Dal", day: 8, mealType: "lunch" })], { startDay: 7 }),
    ],
    skipped: ["5:dinner"],
  };
}

const diaryMeal = (time: string, date = TODAY): DiaryEntry => ({
  id: `m-${date}-${time}`,
  date,
  time,
  title: "Brot",
  nutrients: { kcal: 300, protein: 10, carbs: 40, fat: 8 },
  source: "manuell",
});

const byId = (list: PlannedReminder[], id: string) => list.find((r) => r.id === id);
const ofKind = (list: PlannedReminder[], kind: PlannedReminder["kind"]) => list.filter((r) => r.kind === kind);

describe("Erinnerungen – Einstellungen (V5.7)", () => {
  it("sind standardmäßig alle aus, mit Uhrzeiten, die beim Einschalten schon passen", () => {
    assert.equal(anyReminderOn(DEFAULT_REMINDERS), false);
    assert.deepEqual(DEFAULT_REMINDERS, {
      meals: { breakfast: { on: false, time: "08:00" }, lunch: { on: false, time: "12:30" }, dinner: { on: false, time: "18:30" } },
      shopping: { on: false, weekday: 6, time: "10:00" },
      pantry: { on: false, time: "18:00" },
      water: { on: false, from: "09:00", to: "19:00", everyHours: 2 },
    });
    assert.deepEqual(WATER_EVERY_HOURS, [2, 3, 4]);
  });

  it("merkt, sobald eine einzige Erinnerung an ist", () => {
    assert.equal(anyReminderOn(on({ pantry: { on: true, time: "18:00" } })), true);
    assert.equal(anyReminderOn(on({ meals: { ...DEFAULT_REMINDERS.meals, dinner: { on: true, time: "19:00" } } })), true);
    assert.equal(anyReminderOn(on({ water: { ...DEFAULT_REMINDERS.water, on: true } })), true);
    assert.equal(anyReminderOn(on({ shopping: { ...DEFAULT_REMINDERS.shopping, on: true } })), true);
  });

  it("liest Gespeichertes und nimmt für Unlesbares den Standard", () => {
    assert.deepEqual(readReminders(undefined), DEFAULT_REMINDERS);
    assert.deepEqual(readReminders(null), DEFAULT_REMINDERS);
    assert.deepEqual(readReminders("an"), DEFAULT_REMINDERS);
    assert.deepEqual(readReminders([]), DEFAULT_REMINDERS);
    const saved: ReminderSettings = {
      meals: { breakfast: { on: true, time: "07:15" }, lunch: { on: false, time: "13:00" }, dinner: { on: true, time: "19:45" } },
      shopping: { on: true, weekday: 3, time: "17:30" },
      pantry: { on: true, time: "20:00" },
      water: { on: true, from: "08:00", to: "22:00", everyHours: 3 },
    };
    assert.deepEqual(readReminders(JSON.parse(JSON.stringify(saved))), saved);
  });

  it("ersetzt nur die Angaben, die nicht passen", () => {
    const read = readReminders({
      meals: { breakfast: { on: "ja", time: "7:15" }, lunch: { on: true, time: "24:00" }, dinner: { on: true }, brunch: { on: true, time: "10:00" } },
      shopping: { on: true, weekday: 0, time: "10:60" },
      pantry: { on: 1, time: "18:00" },
      water: { on: true, from: "20:00", to: "08:00", everyHours: 5 },
    });
    assert.deepEqual(read, {
      meals: { breakfast: { on: false, time: "08:00" }, lunch: { on: true, time: "12:30" }, dinner: { on: true, time: "18:30" } },
      shopping: { on: true, weekday: 6, time: "10:00" },
      pantry: { on: false, time: "18:00" },
      water: { on: true, from: "09:00", to: "19:00", everyHours: 2 },
    });
    assert.equal(readReminders({ shopping: { on: true, weekday: 8, time: "10:00" } }).shopping.weekday, 6);
    assert.equal(readReminders({ shopping: { on: true, weekday: "6", time: "10:00" } }).shopping.weekday, 6);
    assert.equal(readReminders({ shopping: { on: true, weekday: 7, time: "10:00" } }).shopping.weekday, 7);
  });

  it("nennt die Uhrzeiten fürs Wasser von–bis im gewählten Abstand", () => {
    assert.deepEqual(waterTimes({ from: "09:00", to: "19:00", everyHours: 2 }), ["09:00", "11:00", "13:00", "15:00", "17:00", "19:00"]);
    assert.deepEqual(waterTimes({ from: "08:30", to: "20:00", everyHours: 3 }), ["08:30", "11:30", "14:30", "17:30"]);
    assert.deepEqual(waterTimes({ from: "10:00", to: "12:00", everyHours: 4 }), ["10:00"]);
  });

  it("kennt den Wochentag nach ISO: Montag 1 bis Sonntag 7", () => {
    assert.equal(isoWeekday("2027-01-01"), 5);
    assert.equal(isoWeekday("2027-01-03"), 7);
    assert.equal(isoWeekday("2027-01-04"), 1);
  });
});

describe("Erinnerungen – was die App plant (V5.7)", () => {
  it("plant nichts, solange alles aus ist", () => {
    assert.deepEqual(plannedReminders(input({ plan: samplePlan(), diary: [diaryMeal("09:00")] })), []);
  });

  it("erinnert an das geplante Gericht, solange es nicht gegessen ist", () => {
    const list = plannedReminders(input({ settings: on({ meals: allMeals }), plan: samplePlan(), eaten: ["4:dinner"] }));
    const lunch = byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-01-lunch`);
    assert.deepEqual(lunch, {
      id: `${REMINDER_ID_PREFIX}meal-2027-01-01-lunch`,
      kind: "meal",
      date: TODAY,
      time: "12:30",
      title: "🍽️ Mittagessen",
      body: "Linsen-Bolognese – schon gegessen? Auf „Heute“ hakst du es ab.",
      url: "/",
    });
    // Das Frühstück um 8 Uhr ist schon vorbei, das Abendessen gegessen.
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-01-breakfast`), undefined);
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-01-dinner`), undefined);
  });

  it("nennt Reste als Reste und lässt entfernte Mahlzeiten aus", () => {
    const list = plannedReminders(input({ settings: on({ meals: allMeals }), plan: samplePlan() }));
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-02-lunch`)?.body, "Reste von Gemüsecurry – schon gegessen? Auf „Heute“ hakst du es ab.");
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-02-dinner`), undefined);
  });

  it("erinnert ohne geplantes Gericht ans Eintragen – im Plan wie nach seinem Ende", () => {
    const list = plannedReminders(input({ settings: on({ meals: allMeals }), plan: samplePlan() }));
    // Tag 5 ohne Frühstück im Plan, der 7.1. (Tag 10) ganz ohne Gericht.
    for (const id of ["meal-2027-01-02-breakfast", "meal-2027-01-07-dinner"]) {
      assert.equal(byId(list, `${REMINDER_ID_PREFIX}${id}`)?.body, "Was gab es? Trag es in dein Tagebuch ein.", id);
    }
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-05-lunch`)?.body, "Linsen-Dal – schon gegessen? Auf „Heute“ hakst du es ab.");
  });

  it("erinnert ohne Plan nicht ans Eintragen, wenn in den zwei Stunden davor etwas im Tagebuch steht", () => {
    const lunch = { ...DEFAULT_REMINDERS.meals, lunch: { on: true, time: "12:30" } };
    const id = `${REMINDER_ID_PREFIX}meal-2027-01-01-lunch`;
    assert.equal(byId(plannedReminders(input({ settings: on({ meals: lunch }), diary: [diaryMeal("11:00")] })), id), undefined);
    assert.ok(byId(plannedReminders(input({ settings: on({ meals: lunch }), diary: [diaryMeal("10:00")] })), id), "drei Stunden davor zählt nicht");
    assert.ok(byId(plannedReminders(input({ settings: on({ meals: lunch }), diary: [diaryMeal("11:00", "2026-12-31")] })), id), "gestern zählt nicht");
    const glass = waterEntry("w1", TODAY, "12:00", 250);
    assert.ok(byId(plannedReminders(input({ settings: on({ meals: lunch }), diary: [glass] })), id), "Wasser ist keine Mahlzeit");
  });

  it("plant heute und die sechs Tage danach, nur was noch kommt", () => {
    const breakfast = { ...DEFAULT_REMINDERS.meals, breakfast: { on: true, time: "08:00" } };
    const list = plannedReminders(input({ settings: on({ meals: breakfast }) }));
    assert.equal(REMINDER_DAYS, 7);
    assert.deepEqual(
      list.map((r) => r.date),
      ["2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"],
    );
  });

  it("plant nur Zeiten nach der laufenden Minute", () => {
    const lunch = { ...DEFAULT_REMINDERS.meals, lunch: { on: true, time: "12:30" } };
    const id = `${REMINDER_ID_PREFIX}meal-2027-01-01-lunch`;
    assert.equal(byId(plannedReminders(input({ settings: on({ meals: lunch }), now: new Date(2027, 0, 1, 12, 30, 20) })), id), undefined);
    assert.ok(byId(plannedReminders(input({ settings: on({ meals: lunch }), now: new Date(2027, 0, 1, 12, 29, 59) })), id));
  });

  it("erinnert ans Wasser im gewählten Abstand, heute nicht mehr nach dem Tagesziel", () => {
    const water = { on: true, from: "09:00", to: "19:00", everyHours: 2 };
    const list = plannedReminders(input({ settings: on({ water }) }));
    assert.deepEqual(
      ofKind(list, "water").filter((r) => r.date === TODAY).map((r) => r.time),
      ["11:00", "13:00", "15:00", "17:00", "19:00"],
    );
    assert.equal(ofKind(list, "water").filter((r) => r.date === "2027-01-02").length, 6);
    assert.deepEqual(byId(list, `${REMINDER_ID_PREFIX}water-2027-01-01-1100`), {
      id: `${REMINDER_ID_PREFIX}water-2027-01-01-1100`,
      kind: "water",
      date: TODAY,
      time: "11:00",
      title: "💧 Wasser",
      body: "Zeit für ein Glas Wasser. Auf „Heute“ trägst du es mit einem Tipp ein.",
      url: "/",
    });

    const full = [waterEntry("w1", TODAY, "08:00", 1000), waterEntry("w2", TODAY, "09:30", 1000)];
    const reached = plannedReminders(input({ settings: on({ water }), diary: full, waterGoalMl: 2000 }));
    assert.equal(ofKind(reached, "water").filter((r) => r.date === TODAY).length, 0);
    assert.equal(ofKind(reached, "water").filter((r) => r.date === "2027-01-02").length, 6);
  });

  it("lässt die Erinnerung ans Wasser aus, wenn in der Stunde davor ein Glas dazukam", () => {
    const water = { on: true, from: "09:00", to: "19:00", everyHours: 2 };
    const now = new Date(2027, 0, 1, 12, 20);
    const list = plannedReminders(input({ settings: on({ water }), now, diary: [waterEntry("w1", TODAY, "12:15", 250)] }));
    assert.deepEqual(
      ofKind(list, "water").filter((r) => r.date === TODAY).map((r) => r.time),
      ["15:00", "17:00", "19:00"],
    );
  });

  it("erinnert am Vortag an Vorrat, der nur noch bis morgen hält", () => {
    const ingredients = new Map<string, Ingredient>([
      ["spinat", ingredient({ id: "spinat", shelfLifeDays: 3 })],
      ["joghurt", ingredient({ id: "joghurt", shelfLifeDays: 10 })],
      ["milch", ingredient({ id: "milch", shelfLifeDays: 5 })],
      ["reis", ingredient({ id: "reis", shelfLifeDays: 365 })],
    ]);
    const pantry: StockItem[] = [
      { ingredientId: "spinat", amount: 200, addedAt: "2026-12-31" }, // letzter Tag 3.1. → Erinnerung am 2.1.
      { ingredientId: "joghurt", amount: 500, addedAt: "2026-12-24" }, // letzter Tag 3.1.
      { ingredientId: "milch", amount: 1000, addedAt: "2026-12-28" }, // letzter Tag 2.1. → heute 18 Uhr
      { ingredientId: "milch", amount: 0, addedAt: "2026-12-29" }, // leer – zählt nicht
      { ingredientId: "reis", amount: 1000, addedAt: "2026-06-01" },
      { ingredientId: "tofu", amount: 400, addedAt: "2026-12-31" }, // unbekannte Zutat
    ];
    const list = plannedReminders(input({ settings: on({ pantry: { on: true, time: "18:00" } }), pantry, ingredients }));
    assert.deepEqual(list, [
      {
        id: `${REMINDER_ID_PREFIX}pantry-2027-01-01`,
        kind: "pantry",
        date: TODAY,
        time: "18:00",
        title: "⏳ Vorrat",
        body: "Milch hält nur noch bis morgen.",
        url: "/pantry",
      },
      {
        id: `${REMINDER_ID_PREFIX}pantry-2027-01-02`,
        kind: "pantry",
        date: "2027-01-02",
        time: "18:00",
        title: "⏳ Vorrat",
        body: "Joghurt und Spinat halten nur noch bis morgen.",
        url: "/pantry",
      },
    ]);
  });

  it("nennt bei viel Vorrat zwei Namen und wie viele dazukommen", () => {
    const ids = ["spinat", "joghurt", "milch", "tofu"];
    const ingredients = new Map(ids.map((id) => [id, ingredient({ id, shelfLifeDays: 2 })]));
    const pantry = (n: number): StockItem[] => ids.slice(0, n).map((id) => ({ ingredientId: id, amount: 100, addedAt: TODAY }));
    const body = (n: number) =>
      plannedReminders(input({ settings: on({ pantry: { on: true, time: "18:00" } }), pantry: pantry(n), ingredients })).map((r) => r.body);
    assert.deepEqual(body(3), ["Joghurt, Milch und Spinat halten nur noch bis morgen."]);
    assert.deepEqual(body(4), ["Joghurt, Milch und 2 weitere halten nur noch bis morgen."]);
  });

  it("erinnert am gewählten Wochentag ans Einkaufen", () => {
    const list = plannedReminders(input({ settings: on({ shopping: { on: true, weekday: 6, time: "10:00" } }) }));
    assert.deepEqual(list, [
      {
        id: `${REMINDER_ID_PREFIX}shopping-2027-01-02`,
        kind: "shopping",
        date: "2027-01-02",
        time: "10:00",
        title: "🛒 Einkaufen",
        body: "Heute ist dein Einkaufstag. Tippe hier für die Einkaufsliste.",
        url: "/shopping",
      },
    ]);
    // Heute ist Freitag: um 9 Uhr schon vorbei, um 11 Uhr noch nicht.
    assert.deepEqual(plannedReminders(input({ settings: on({ shopping: { on: true, weekday: 5, time: "09:00" } }) })), []);
    assert.equal(plannedReminders(input({ settings: on({ shopping: { on: true, weekday: 5, time: "11:00" } }) }))[0]?.date, TODAY);
  });

  it("ordnet nach Zeitpunkt und hält sich an die Obergrenze des Betriebssystems", () => {
    const settings = on({ meals: allMeals, water: { on: true, from: "07:00", to: "21:00", everyHours: 2 } });
    const list = plannedReminders(input({ settings }));
    assert.equal(list.length, MAX_REMINDERS);
    const stamps = list.map((r) => `${r.date} ${r.time}`);
    assert.deepEqual(stamps, [...stamps].sort());
    assert.equal(new Set(list.map((r) => r.id)).size, list.length, "jede Kennung nur einmal");
    assert.ok(list.every((r) => r.id.startsWith(REMINDER_ID_PREFIX)));
    // Die frühesten bleiben: Was wegfällt, liegt nach allem, was bleibt.
    assert.equal(list.at(-1)?.date, "2027-01-06");
    // Zur selben Zeit kommt die Mahlzeit vor dem Wasser.
    const same = plannedReminders(input({ settings: on({ meals: { ...allMeals, lunch: { on: true, time: "13:00" } }, water: settings.water }) }));
    assert.deepEqual(
      same.filter((r) => r.date === TODAY && r.time === "13:00").map((r) => r.kind),
      ["meal", "water"],
    );
  });

  it("schreibt in der Sprache der App", () => {
    const list = plannedReminders(
      input({
        settings: on({ meals: allMeals, shopping: { on: true, weekday: 6, time: "10:00" } }),
        plan: samplePlan(),
        texts: texts("en"),
      }),
    );
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-01-lunch`)?.title, "🍽️ Lunch");
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}meal-2027-01-02-lunch`)?.body, "Leftovers of Gemüsecurry – eaten yet? Check it off on “Today”.");
    assert.equal(byId(list, `${REMINDER_ID_PREFIX}shopping-2027-01-02`)?.title, "🛒 Shopping");
  });
});
