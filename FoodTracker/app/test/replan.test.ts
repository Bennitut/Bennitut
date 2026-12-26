import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_MEAL_PEOPLE as SERVER_MAX_MEAL_PEOPLE } from "../../server/src/planner/monthPlanner";
import { MONTH_DAYS } from "../src/lib/catalog";
import { addDays } from "../src/lib/dates";
import { carryEaten, finishReplan, mealKey, prepareReplan } from "../src/lib/replan";
import { MAX_MEAL_PEOPLE, type LockedMeal, type MealType, type MonthPlan, type PlannedMeal, type WeekPlan } from "../src/lib/types";
import { meal } from "./fixtures";

const MEALS: MealType[] = ["breakfast", "lunch", "dinner"];
const START = "2026-11-21";
const known = () => true;

/** Monatsplan mit den vier Wochen (7, 7, 8, 8 Tage); `prepareReplan` braucht nur Startdatum, Wochen und Gerichte. */
function monthPlan(meals: PlannedMeal[], startDate = START): MonthPlan {
  const weeks = [
    [0, 7],
    [7, 7],
    [14, 8],
    [22, 8],
  ].map(([startDay, days]) => ({ startDay, days, meals: meals.filter((m) => m.day >= startDay! && m.day < startDay! + days!) }) as WeekPlan);
  return { startDate, weeks };
}

const locked = (day: number, mealType: MealType, recipeId: string) => meal({ day, mealType, recipeId, locked: true });

describe("Neu planen und Tauschen (Plan-Tab)", () => {
  const plan = monthPlan([
    meal({ day: 0, mealType: "lunch", recipeId: "linsen-dal" }),
    locked(1, "dinner", "kuerbissuppe"),
    locked(3, "lunch", "ofengemuese"),
    locked(5, "dinner", "pasta-pesto"),
    locked(10, "breakfast", "porridge"),
    locked(29, "dinner", "chili"),
  ]);

  it("ohne Plan: neuer Monat ab heute", () => {
    assert.deepEqual(prepareReplan({ plan: null, fromWeek: 0, mealTypes: MEALS, today: "2026-11-24", eaten: [], hasRecipe: known }), {
      startDate: "2026-11-24",
      keepWeeks: [],
      locked: [],
      kept: [],
      skipped: [],
      slotPeople: {},
    });
  });

  it("„Neu planen“ am Starttag: gleiches Startdatum, alle fixierten Gerichte bleiben", () => {
    const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, []);
    assert.deepEqual(replan.locked, [
      { day: 1, mealType: "dinner", recipeId: "kuerbissuppe" },
      { day: 3, mealType: "lunch", recipeId: "ofengemuese" },
      { day: 5, mealType: "dinner", recipeId: "pasta-pesto" },
      { day: 10, mealType: "breakfast", recipeId: "porridge" },
      { day: 29, mealType: "dinner", recipeId: "chili" },
    ]);
    assert.deepEqual(replan.kept, []);
  });

  it("„Neu planen“ drei Tage später: beginnt heute, fixierte Gerichte bleiben an ihrem Kalendertag", () => {
    const today = addDays(START, 3);
    const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today, eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, today);
    assert.deepEqual(replan.keepWeeks, []);
    // Tag 1 ist vorbei; Tag 3 des alten Plans ist heute (Tag 0), Tag 29 wird Tag 26.
    assert.deepEqual(replan.locked, [
      { day: 0, mealType: "lunch", recipeId: "ofengemuese" },
      { day: 2, mealType: "dinner", recipeId: "pasta-pesto" },
      { day: 7, mealType: "breakfast", recipeId: "porridge" },
      { day: 26, mealType: "dinner", recipeId: "chili" },
    ]);
    for (const lock of replan.locked) {
      const before = plan.weeks.flatMap((w) => w.meals).find((m) => m.recipeId === lock.recipeId)!;
      assert.equal(addDays(replan.startDate, lock.day), addDays(START, before.day), lock.recipeId);
    }
  });

  it("„Neu planen“ nach Ende des Monats: keine fixierten Gerichte mehr", () => {
    const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today: addDays(START, 30), eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, []);
  });

  it("Tauschen in der ersten Woche an einem späteren Tag: Startdatum bleibt, das Rezept kommt an den gewählten Tag", () => {
    // Früher begann der Plan dann heute: Das getauschte Gericht landete drei Tage zu spät, die übrigen
    // fixierten Gerichte gingen verloren, Gegessenes und Abgehaktes wurden zurückgesetzt.
    const swapped = { day: 4, mealType: "lunch" as const, recipeId: "shakshuka" };
    const replan = prepareReplan({ plan, fromWeek: 0, swapped, mealTypes: MEALS, today: addDays(START, 3), eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, []);
    // Das Mittagessen an Tag 0 ist vorbei: Es bleibt, wie es war (Aufgabe 14).
    assert.deepEqual(replan.locked, [
      { day: 0, mealType: "lunch", recipeId: "linsen-dal" },
      { day: 1, mealType: "dinner", recipeId: "kuerbissuppe" },
      { day: 3, mealType: "lunch", recipeId: "ofengemuese" },
      { day: 5, mealType: "dinner", recipeId: "pasta-pesto" },
      { day: 10, mealType: "breakfast", recipeId: "porridge" },
      { day: 29, mealType: "dinner", recipeId: "chili" },
      swapped,
    ]);
    assert.deepEqual(replan.kept, ["0:lunch"]);
  });

  it("Tauschen ab Woche 3: frühere Wochen bleiben, das neue Rezept ersetzt ein fixiertes am selben Platz", () => {
    const swapped = { day: 29, mealType: "dinner" as const, recipeId: "gemuesecurry" };
    const replan = prepareReplan({ plan, fromWeek: 3, swapped, mealTypes: MEALS, today: addDays(START, 20), eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, plan.weeks.slice(0, 3));
    assert.equal(replan.locked.filter((l) => l.day === 29 && l.mealType === "dinner").length, 1);
    assert.deepEqual(replan.locked.at(-1), swapped);
  });

  it("Fixierte Gerichte von Mahlzeiten, die nicht mehr geplant werden, fallen weg", () => {
    // Der Plan wurde mit Frühstück geplant (`mealTypes`), der Fragebogen nennt es nicht mehr.
    const replan = prepareReplan({ plan: { ...plan, mealTypes: MEALS }, fromWeek: 0, mealTypes: ["lunch", "dinner"], today: START, eaten: [], hasRecipe: known });
    assert.ok(!replan.locked.some((l) => l.mealType === "breakfast"));
    assert.equal(replan.locked.length, 4);
  });
});

// Backlog V4.2 Teil 3: Was im Tagesdialog entfernt („… entfällt“, `skipped`) oder hinzugefügt wurde (fixiert, auch
// Mahlzeiten, die der Fragebogen nicht plant), bleibt beim Neuplanen und Tauschen. Vorher füllten beide entfernte
// Mahlzeiten wieder auf und verwarfen hinzugefügte Frühstücke.
describe("Tagesänderungen bleiben beim Neuplanen und Tauschen", () => {
  const TWO: MealType[] = ["lunch", "dinner"];
  const removed = ["1:lunch", "4:lunch", "12:lunch"];
  const meals = Array.from({ length: MONTH_DAYS }, (_, day) => TWO.map((mealType) => meal({ day, mealType, recipeId: `${mealType}-${day}` })))
    .flat()
    .filter((m) => !removed.includes(mealKey(m)));
  /** Mit Mittag- und Abendessen geplant; Frühstück an Tag 1 und 5 hinzugefügt, drei Mittagessen entfernt. */
  const edited: MonthPlan = {
    ...monthPlan([...meals, locked(1, "breakfast", "porridge"), locked(5, "breakfast", "pancakes")]),
    skipped: removed,
    mealTypes: TWO,
  };
  const breakfasts = (replan: { locked: LockedMeal[] }) => replan.locked.filter((l) => l.mealType === "breakfast");

  it("„Neu planen“ drei Tage später: Entferntes und Hinzugefügtes bleibt an seinem Kalendertag", () => {
    const today = addDays(START, 3);
    const replan = prepareReplan({ plan: edited, fromWeek: 0, mealTypes: TWO, today, eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, today);
    // Tag 4 und 12 des alten Plans sind Tag 1 und 9 des neuen; Tag 1 ist vorbei.
    assert.deepEqual(replan.skipped, ["1:lunch", "9:lunch"]);
    assert.deepEqual(breakfasts(replan), [{ day: 2, mealType: "breakfast", recipeId: "pancakes" }]);
    assert.deepEqual(replan.kept, [], "Hinzugefügtes ist fixiert und behält sein 🔒");
  });

  it("Tauschen: entfernte Mahlzeiten bleiben, auch an vergangenen Tagen – sonst füllte der Planer sie wieder auf", () => {
    const swapped = { day: 6, mealType: "dinner" as const, recipeId: "shakshuka" };
    const replan = prepareReplan({ plan: edited, fromWeek: 0, swapped, mealTypes: TWO, today: addDays(START, 3), eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.skipped, removed);
    assert.deepEqual(breakfasts(replan), [
      { day: 1, mealType: "breakfast", recipeId: "porridge" },
      { day: 5, mealType: "breakfast", recipeId: "pancakes" },
    ]);
  });

  it("Entfernte Plätze von Mahlzeiten, die der Fragebogen nicht mehr plant, fallen weg", () => {
    const replan = prepareReplan({ plan: edited, fromWeek: 0, mealTypes: ["dinner"], today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.skipped, []);
    assert.equal(breakfasts(replan).length, 2, "hinzugefügte Frühstücke bleiben");
  });

  it("„Rest der Woche neu berechnen“ (Teil 3b): Das Startdatum bleibt auch in der ersten Woche, Änderungen an ihrem Tag", () => {
    // Ohne `keepStart` begänne der Plan heute – die Wochen danach, die bleiben sollen, lägen dann drei Tage verschoben.
    const today = addDays(START, 3);
    const replan = prepareReplan({ plan: edited, fromWeek: 0, keepStart: true, mealTypes: TWO, today, eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, []);
    assert.deepEqual(replan.skipped, removed);
    assert.deepEqual(breakfasts(replan), [
      { day: 1, mealType: "breakfast", recipeId: "porridge" },
      { day: 5, mealType: "breakfast", recipeId: "pancakes" },
    ]);
    // Die drei vergangenen Tage bleiben für den Planer fixiert, zeigen danach aber kein 🔒.
    assert.deepEqual(replan.kept, ["0:lunch", "0:dinner", "1:dinner", "2:lunch", "2:dinner"]);
  });

  it("Ein hinzugefügtes Gericht ohne 🔒 behandelt der Planer wie jedes andere", () => {
    const unlocked: MonthPlan = { ...edited, weeks: edited.weeks.map((w) => ({ ...w, meals: w.meals.map((m) => (m.day === 5 ? { ...m, locked: false } : m)) })) };
    const replan = prepareReplan({ plan: unlocked, fromWeek: 0, mealTypes: TWO, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(breakfasts(replan), [{ day: 1, mealType: "breakfast", recipeId: "porridge" }]);
  });

  it("Ältere Pläne ohne `mealTypes`: fixierte Gerichte anderer Mahlzeiten gelten als hinzugefügt", () => {
    const { mealTypes: _, ...older } = edited;
    const replan = prepareReplan({ plan: older, fromWeek: 0, mealTypes: TWO, today: START, eaten: [], hasRecipe: known });
    assert.equal(breakfasts(replan).length, 2);
    assert.deepEqual(replan.skipped, removed);
  });

  // V4.3 Teil 2: Gäste (`MonthPlan.slotPeople`) bleiben wie entfernte Mahlzeiten an ihrem Kalendertag.
  const guests: MonthPlan = { ...edited, slotPeople: { "1:dinner": 6, "4:lunch": 3, "5:breakfast": 6, "12:breakfast": 4, "29:dinner": 8 } };

  it("„Neu planen“ drei Tage später: Gäste bleiben an ihrem Kalendertag, vergangene fallen weg", () => {
    const replan = prepareReplan({ plan: guests, fromWeek: 0, mealTypes: TWO, today: addDays(START, 3), eaten: [], hasRecipe: known });
    // Auch für entfernte Mahlzeiten (Tag 4 mittags) und Mahlzeiten, die der Fragebogen nicht plant (Frühstück): Kommt dort
    // ein Gericht dazu, ist es für die Gäste.
    assert.deepEqual(replan.slotPeople, { "1:lunch": 3, "2:breakfast": 6, "9:breakfast": 4, "26:dinner": 8 });
    assert.deepEqual(prepareReplan({ plan: edited, fromWeek: 0, mealTypes: TWO, today: addDays(START, 3), eaten: [], hasRecipe: known }).slotPeople, {});
  });

  it("Tauschen, „Rest der Woche neu berechnen“ und Neuplanen ab einer späteren Woche: alle Gäste bleiben, wo sie sind", () => {
    // Auch an vergangenen Tagen und in Wochen, die bleiben: Der Planer rechnet deren Gerichte mit ihren Personen.
    const today = addDays(START, 3);
    const swapped = { day: 6, mealType: "dinner" as const, recipeId: "shakshuka" };
    for (const replan of [
      prepareReplan({ plan: guests, fromWeek: 0, swapped, mealTypes: TWO, today, eaten: [], hasRecipe: known }),
      prepareReplan({ plan: guests, fromWeek: 0, keepStart: true, mealTypes: TWO, today, eaten: [], hasRecipe: known }),
      prepareReplan({ plan: guests, fromWeek: 2, mealTypes: TWO, today: addDays(START, 15), eaten: [], hasRecipe: known }),
    ]) {
      assert.equal(replan.startDate, START);
      assert.deepEqual(replan.slotPeople, guests.slotPeople);
    }
  });

  it("Ungültige Personenzahlen übernimmt es nicht; die Höchstzahl ist dieselbe wie im Server", () => {
    assert.equal(MAX_MEAL_PEOPLE, SERVER_MAX_MEAL_PEOPLE);
    const slotPeople = { "2:lunch": 0, "3:lunch": 2.5, "4:lunch": MAX_MEAL_PEOPLE + 1, "5:brunch": 4, "x:dinner": 3, "6:dinner": "6", "7:dinner": MAX_MEAL_PEOPLE };
    const odd = { ...edited, slotPeople } as unknown as MonthPlan;
    assert.deepEqual(prepareReplan({ plan: odd, fromWeek: 0, mealTypes: TWO, today: START, eaten: [], hasRecipe: known }).slotPeople, { "7:dinner": MAX_MEAL_PEOPLE });
  });
});

// Aufgabe 14: Tauschen plante die schon vergangenen Tage der laufenden Woche mit (dort stand danach ein anderes Gericht,
// auch bei Gegessenem – der Haken hängt am Platz), „Neu planen“ an einem späteren Tag setzte das Gegessene von heute
// zurück. Jetzt bleibt beides für den Planer fixiert, zeigt danach aber kein 🔒.
describe("Vergangenes und Gegessenes bleibt beim Tauschen und Neuplanen", () => {
  /** Ein voller Monat mit drei Mahlzeiten am Tag, nichts fixiert; „lunch-4“ steht an Tag 4 mittags. */
  const full = monthPlan(Array.from({ length: MONTH_DAYS }, (_, day) => MEALS.map((mealType) => meal({ day, mealType, recipeId: `${mealType}-${day}` }))).flat());
  const slot = (day: number, mealType: MealType): LockedMeal => ({ day, mealType, recipeId: `${mealType}-${day}` });
  const keys = (slots: LockedMeal[]) => slots.map(mealKey);
  const daysOf = (...days: number[]) => days.flatMap((day) => MEALS.map((mealType) => slot(day, mealType)));
  const today = addDays(START, 3);
  const swapped = { day: 5, mealType: "dinner" as const, recipeId: "shakshuka" };

  it("Tauschen in der laufenden Woche: die vergangenen Tage bleiben, wie sie waren", () => {
    const replan = prepareReplan({ plan: full, fromWeek: 0, swapped, mealTypes: MEALS, today, eaten: [], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, []);
    assert.deepEqual(replan.locked, [...daysOf(0, 1, 2), swapped]);
    assert.deepEqual(replan.kept, keys(daysOf(0, 1, 2)));
  });

  it("Tauschen: Gegessenes bleibt auch heute und an späteren Tagen", () => {
    const replan = prepareReplan({ plan: full, fromWeek: 0, swapped, mealTypes: MEALS, today, eaten: ["3:breakfast", "6:lunch"], hasRecipe: known });
    const kept = [...daysOf(0, 1, 2), slot(3, "breakfast"), slot(6, "lunch")];
    assert.deepEqual(replan.locked, [...kept, swapped]);
    assert.deepEqual(replan.kept, keys(kept));
  });

  it("Tauschen ab einer späteren Woche: frühere Wochen bleiben ganz, aus dieser Woche Vergangenes und Gegessenes", () => {
    const later = { day: 12, mealType: "lunch" as const, recipeId: "shakshuka" };
    const replan = prepareReplan({ plan: full, fromWeek: 1, swapped: later, mealTypes: MEALS, today: addDays(START, 9), eaten: ["2:dinner", "10:breakfast"], hasRecipe: known });
    const kept = [...daysOf(7, 8), slot(10, "breakfast")];
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.keepWeeks, full.weeks.slice(0, 1));
    assert.deepEqual(replan.locked, [...kept, later]);
    assert.deepEqual(replan.kept, keys(kept));
  });

  it("Ein vergangenes Gericht tauschen: Das neue Rezept kommt an seinen Platz, der Rest des Tages bleibt", () => {
    const past = { day: 1, mealType: "lunch" as const, recipeId: "shakshuka" };
    const replan = prepareReplan({ plan: full, fromWeek: 0, swapped: past, mealTypes: MEALS, today, eaten: [], hasRecipe: known });
    const kept = daysOf(0, 1, 2).filter((s) => !(s.day === 1 && s.mealType === "lunch"));
    assert.deepEqual(replan.locked, [...kept, past]);
    assert.deepEqual(replan.kept, keys(kept));
  });

  it("„Neu planen“ an einem späteren Tag: Gegessenes von heute bleibt an seinem Kalendertag, Vergangenes fällt weg", () => {
    const replan = prepareReplan({ plan: full, fromWeek: 0, mealTypes: MEALS, today, eaten: ["1:dinner", "3:breakfast", "3:lunch"], hasRecipe: known });
    assert.equal(replan.startDate, today);
    assert.deepEqual(replan.keepWeeks, []);
    const kept = [
      { day: 0, mealType: "breakfast" as const, recipeId: "breakfast-3" },
      { day: 0, mealType: "lunch" as const, recipeId: "lunch-3" },
    ];
    assert.deepEqual(replan.locked, kept);
    assert.deepEqual(replan.kept, ["0:breakfast", "0:lunch"]);
  });

  it("„Neu planen“ am Starttag: Gegessenes bleibt", () => {
    const replan = prepareReplan({ plan: full, fromWeek: 0, mealTypes: MEALS, today: START, eaten: ["0:breakfast"], hasRecipe: known });
    assert.equal(replan.startDate, START);
    assert.deepEqual(replan.locked, [slot(0, "breakfast")]);
    assert.deepEqual(replan.kept, ["0:breakfast"]);
  });

  it("Fixiertes bleibt fixiert (mit 🔒), auch wenn es vergangen oder gegessen ist", () => {
    const withLocks: MonthPlan = {
      ...full,
      weeks: full.weeks.map((w) => ({
        ...w,
        meals: w.meals.map((m) => (mealKey(m) === "1:dinner" || mealKey(m) === "3:lunch" ? { ...m, locked: true } : m)),
      })),
    };
    const replan = prepareReplan({ plan: withLocks, fromWeek: 0, swapped, mealTypes: MEALS, today, eaten: ["3:lunch"], hasRecipe: known });
    assert.deepEqual(replan.locked, [...daysOf(0, 1, 2), slot(3, "lunch"), swapped]);
    assert.deepEqual(replan.kept, keys(daysOf(0, 1, 2)).filter((k) => k !== "1:dinner"));
  });

  it("Vergangenes und Gegessenes mit gelöschtem Rezept plant der Planer neu, statt „gibt es nicht mehr“ zu melden", () => {
    const gone = new Set(["lunch-1", "breakfast-3"]);
    const replan = prepareReplan({ plan: full, fromWeek: 0, swapped, mealTypes: MEALS, today, eaten: ["3:breakfast"], hasRecipe: (id) => !gone.has(id) });
    assert.ok(!replan.locked.some((l) => gone.has(l.recipeId)));
    assert.ok(!replan.kept.includes("1:lunch") && !replan.kept.includes("3:breakfast"));
    assert.equal(replan.kept.length, 8);
  });

  it("Mahlzeiten, die nicht mehr geplant werden, bleiben auch gegessen nicht", () => {
    const replan = prepareReplan({ plan: full, fromWeek: 0, swapped, mealTypes: ["lunch", "dinner"], today, eaten: ["3:breakfast"], hasRecipe: known });
    assert.deepEqual(replan.kept, ["0:lunch", "0:dinner", "1:lunch", "1:dinner", "2:lunch", "2:dinner"]);
    assert.ok(!replan.locked.some((l) => l.mealType === "breakfast"));
  });

  it("Nach dem Planen zeigt nur, was fixiert war oder getauscht wurde, ein 🔒", () => {
    // So gibt der Planer den Monat zurück: Jeder Platz aus `locked` hat `locked: true` – hier die vergangenen Tage 0 bis 2
    // (darunter das fixierte Abendessen an Tag 1), das gegessene Mittagessen an Tag 4 und das getauschte Abendessen an Tag 5.
    const fixed = new Set([...keys(daysOf(0, 1, 2)), "4:lunch", "5:dinner"]);
    const planned: MonthPlan = { ...full, weeks: full.weeks.map((w) => ({ ...w, meals: w.meals.map((m) => ({ ...m, locked: fixed.has(mealKey(m)) })) })) };
    const kept = [...keys(daysOf(0, 1, 2)).filter((k) => k !== "1:dinner"), "4:lunch"];
    const result = finishReplan(planned, { kept });
    assert.deepEqual(result.weeks.flatMap((w) => w.meals).filter((m) => m.locked).map(mealKey), ["1:dinner", "5:dinner"]);
    // Sonst ändert sich nichts.
    assert.deepEqual(
      result.weeks.map((w) => w.meals.map(({ locked: _locked, ...m }) => m)),
      planned.weeks.map((w) => w.meals.map(({ locked: _locked, ...m }) => m)),
    );
  });
});

// V5.3 Teil 2: Doppelt gekochte Gerichte und ihre Reste gehen beim Neuplanen, Tauschen und „Rest der Woche neu berechnen“
// als Paar an den Planer (`LockedMeal.leftovers` bzw. `leftoverOf`) – auch wenn sich das Startdatum verschiebt. Fällt eines
// von beiden weg (vorbei, getauscht, Mahlzeit nicht mehr im Fragebogen), plant der Planer den anderen Platz wie üblich: Das
// Gericht bleibt fixiert und kocht nur für sich; die Reste waren nur wegen ihres Gerichts fixiert – ihr Platz ist frei,
// außer er ist vorbei oder gegessen.
describe("Doppelt gekochte Gerichte und ihre Reste (V5.3)", () => {
  const dish = (day: number, mealType: MealType, target: { day: number; mealType: MealType }) =>
    meal({ day, mealType, recipeId: "lasagne", portions: 2, locked: true, leftovers: { ...target, portions: 2 } });
  const rest = (day: number, mealType: MealType, source: { day: number; mealType: MealType }) =>
    meal({ day, mealType, recipeId: "lasagne", portions: 2, locked: true, leftoverOf: source });
  const THU = { day: 4, mealType: "dinner" as const };
  const FRI = { day: 5, mealType: "lunch" as const };
  /** Mit drei Mahlzeiten geplant; Tag 4 abends doppelt gekocht, Reste an Tag 5 mittags, dazu ein fixiertes Frühstück an Tag 10. */
  const plan: MonthPlan = { ...monthPlan([dish(4, "dinner", FRI), rest(5, "lunch", THU), locked(10, "breakfast", "porridge")]), mealTypes: MEALS };
  const paired = (source: { day: number; mealType: MealType }, target: { day: number; mealType: MealType }): LockedMeal[] => [
    { ...source, recipeId: "lasagne", leftovers: target },
    { ...target, recipeId: "lasagne", leftoverOf: source },
  ];

  it("„Neu planen“ am Starttag: Gericht und Reste gehen als Paar an den Planer", () => {
    const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [...paired(THU, FRI), { day: 10, mealType: "breakfast", recipeId: "porridge" }]);
    assert.deepEqual(replan.kept, []);
  });

  it("„Neu planen“ zwei Tage später: Das Paar bleibt an seinen Kalendertagen", () => {
    const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today: addDays(START, 2), eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [...paired({ day: 2, mealType: "dinner" }, { day: 3, mealType: "lunch" }), { day: 8, mealType: "breakfast", recipeId: "porridge" }]);
  });

  // V5.3 Teil 5: Beginnt „Neu planen“ heute, liegt ein Gericht von gestern vor dem Plan – seine Reste bleiben Reste.
  const yesterdaysRest = (portions = 2): LockedMeal => ({ day: 0, mealType: "lunch", recipeId: "lasagne", leftoverOf: { day: -1, mealType: "dinner", portions } });

  it("„Neu planen“, nachdem das Gericht vorbei ist: Die Reste bleiben Reste – mit dem, was es für sie gekocht hat", () => {
    const today = addDays(START, 5);
    for (const eaten of [[], ["4:dinner"], ["5:lunch"]]) {
      const replan = prepareReplan({ plan, fromWeek: 0, mealTypes: MEALS, today, eaten, hasRecipe: known });
      assert.equal(replan.startDate, today);
      assert.deepEqual(replan.locked, [yesterdaysRest(), { day: 5, mealType: "breakfast", recipeId: "porridge" }], `gegessen: ${eaten.join()}`);
      assert.deepEqual(replan.kept, [], "die Reste behalten ihr 🔒");
    }
    // Gäste bei den Resten: Das Gericht hat für sie mitgekocht – so viel bleibt.
    const guests = monthPlan([{ ...dish(4, "dinner", FRI), leftovers: { ...FRI, portions: 4 } }, { ...rest(5, "lunch", THU), portions: 4 }]);
    assert.deepEqual(prepareReplan({ plan: guests, fromWeek: 0, mealTypes: MEALS, today, eaten: [], hasRecipe: known }).locked, [yesterdaysRest(4)]);
  });

  it("Reste bis drei Tage nach dem Gericht; Paare des Planers ohne 🔒", () => {
    const SAT = { day: 6, mealType: "dinner" as const };
    const later = monthPlan([dish(4, "dinner", SAT), rest(6, "dinner", THU)]);
    const replan = prepareReplan({ plan: later, fromWeek: 0, mealTypes: MEALS, today: addDays(START, 6), eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [{ day: 0, mealType: "dinner", recipeId: "lasagne", leftoverOf: { day: -2, mealType: "dinner", portions: 2 } }]);
    const auto = monthPlan([{ ...dish(4, "dinner", FRI), locked: false }, { ...rest(5, "lunch", THU), locked: false }]);
    const free = prepareReplan({ plan: auto, fromWeek: 0, mealTypes: MEALS, today: addDays(START, 5), eaten: [], hasRecipe: known });
    assert.deepEqual(free.locked, [yesterdaysRest()]);
    assert.deepEqual(free.kept, ["0:lunch"]);
  });

  it("Reste, deren Gericht schon vor dem Plan lag: bleiben, bis ihr Tag vorbei ist", () => {
    const today = addDays(START, 5);
    // Reste heute Mittag von gestern Abend (mit 🔒) und morgen Mittag von vorgestern Abend (vom Planer, ohne 🔒).
    const replanned: MonthPlan = {
      ...monthPlan([{ ...rest(0, "lunch", { day: -1, mealType: "dinner" }), portions: 3 }, { ...rest(1, "lunch", { day: -2, mealType: "dinner" }), locked: false }], today),
      mealTypes: MEALS,
    };
    const tomorrow = (day: number): LockedMeal => ({ day: day + 1, mealType: "lunch", recipeId: "lasagne", leftoverOf: { day: day - 2, mealType: "dinner", portions: 2 } });
    // Noch einmal „Neu planen“ am selben Tag und „Rest der Woche neu berechnen“: Beide Reste bleiben, wo sie sind.
    for (const keepStart of [false, true]) {
      const again = prepareReplan({ plan: replanned, fromWeek: 0, keepStart, mealTypes: MEALS, today, eaten: [], hasRecipe: known });
      assert.deepEqual(again.locked, [yesterdaysRest(3), tomorrow(0)]);
      assert.deepEqual(again.kept, ["1:lunch"]);
    }
    // Am nächsten Tag: Die Reste von heute sind vorbei, die übrigen liegen jetzt drei Tage nach ihrem Gericht.
    const next = prepareReplan({ plan: replanned, fromWeek: 0, mealTypes: MEALS, today: addDays(today, 1), eaten: [], hasRecipe: known });
    assert.deepEqual(next.locked, [tomorrow(-1)]);
    assert.deepEqual(next.kept, ["0:lunch"]);
  });

  it("Getauschte Reste, Mahlzeit nicht mehr im Fragebogen, gelöschtes Rezept: Der Platz ist frei", () => {
    const today = addDays(START, 5);
    const swapped = { day: 0, mealType: "lunch" as const, recipeId: "curry" };
    const replanned: MonthPlan = { ...monthPlan([{ ...rest(0, "lunch", { day: -1, mealType: "dinner" }) }], today), mealTypes: MEALS };
    assert.deepEqual(prepareReplan({ plan: replanned, fromWeek: 0, swapped, mealTypes: MEALS, today, eaten: [], hasRecipe: known }).locked, [swapped]);
    for (const p of [plan, replanned]) {
      assert.deepEqual(prepareReplan({ plan: p, fromWeek: 0, mealTypes: ["breakfast", "dinner"], today, eaten: [], hasRecipe: known }).locked.filter((l) => l.recipeId === "lasagne"), []);
      assert.deepEqual(prepareReplan({ plan: p, fromWeek: 0, mealTypes: MEALS, today, eaten: [], hasRecipe: (id) => id !== "lasagne" }).locked.filter((l) => l.recipeId === "lasagne"), []);
    }
  });

  it("Reste, die nicht zu ihrem Gericht passen, sind wie bisher ein eigenes Gericht", () => {
    const today = addDays(START, 5);
    const odd = monthPlan([
      // Das Gericht kocht für einen anderen Platz, hat ein anderes Rezept bzw. die Reste lägen vier Tage danach.
      dish(4, "dinner", { day: 5, mealType: "dinner" }),
      rest(5, "lunch", THU),
      { ...dish(3, "dinner", { day: 6, mealType: "lunch" }), recipeId: "curry" },
      rest(6, "lunch", { day: 3, mealType: "dinner" }),
      dish(1, "dinner", { day: 5, mealType: "breakfast" }),
      rest(5, "breakfast", { day: 1, mealType: "dinner" }),
    ]);
    const replan = prepareReplan({ plan: odd, fromWeek: 0, mealTypes: MEALS, today, eaten: ["5:breakfast"], hasRecipe: known });
    // Nur gegessen bleibt eines – als eigenes Gericht ohne 🔒.
    assert.deepEqual(replan.locked, [{ day: 0, mealType: "breakfast", recipeId: "lasagne" }]);
    assert.deepEqual(replan.kept, ["0:breakfast"]);
    const replanned: MonthPlan = { ...monthPlan([{ ...rest(0, "lunch", { day: -4, mealType: "dinner" }) }, { ...rest(1, "lunch", { day: -1, mealType: "dinner" }), portions: 0 }], today), mealTypes: MEALS };
    assert.deepEqual(prepareReplan({ plan: replanned, fromWeek: 0, mealTypes: MEALS, today, eaten: [], hasRecipe: known }).locked, []);
  });

  it("Tauschen des Gerichts: Das neue Rezept kommt an seinen Platz, der Platz der Reste ist frei", () => {
    const swapped = { ...THU, recipeId: "curry" };
    const replan = prepareReplan({ plan, fromWeek: 0, swapped, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [{ day: 10, mealType: "breakfast", recipeId: "porridge" }, swapped]);
  });

  it("Tauschen der Reste: Das Gericht bleibt fixiert und kocht nur noch für sich", () => {
    const swapped = { ...FRI, recipeId: "curry" };
    const replan = prepareReplan({ plan, fromWeek: 0, swapped, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [{ ...THU, recipeId: "lasagne" }, { day: 10, mealType: "breakfast", recipeId: "porridge" }, swapped]);
  });

  it("„Rest der Woche neu berechnen“: Das Paar bleibt, auch wenn das Gericht schon vorbei ist", () => {
    const replan = prepareReplan({ plan, fromWeek: 0, keepStart: true, mealTypes: MEALS, today: addDays(START, 5), eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked.slice(0, 2), paired(THU, FRI));
    assert.ok(!replan.kept.includes("4:dinner") && !replan.kept.includes("5:lunch"), "beide behalten ihr 🔒");
  });

  it("über eine Wochengrenze: Reste in der neu geplanten Woche zeigen auf das Gericht der behaltenen", () => {
    const SUN = { day: 6, mealType: "dinner" as const };
    const MON = { day: 7, mealType: "lunch" as const };
    const across = monthPlan([dish(6, "dinner", MON), rest(7, "lunch", SUN)]);
    const replan = prepareReplan({ plan: across, fromWeek: 1, mealTypes: MEALS, today: addDays(START, 6), eaten: [], hasRecipe: known });
    assert.deepEqual(replan.keepWeeks, across.weeks.slice(0, 1));
    assert.deepEqual(replan.locked, paired(SUN, MON));
  });

  it("Mahlzeit nicht mehr im Fragebogen: Fallen die Reste weg, kocht das Gericht nur für sich; fällt es weg, sind sie frei", () => {
    const noLunch = prepareReplan({ plan, fromWeek: 0, mealTypes: ["breakfast", "dinner"], today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(noLunch.locked, [{ ...THU, recipeId: "lasagne" }, { day: 10, mealType: "breakfast", recipeId: "porridge" }]);
    const noDinner = prepareReplan({ plan, fromWeek: 0, mealTypes: ["breakfast", "lunch"], today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(noDinner.locked, [{ day: 10, mealType: "breakfast", recipeId: "porridge" }]);
  });

  // Reste einplanen (V5.3 Teil 4): Paare, die der Planer selbst bildet, haben kein 🔒.
  const auto = (m: PlannedMeal): PlannedMeal => ({ ...m, locked: false });
  const porridge = { day: 10, mealType: "breakfast" as const, recipeId: "porridge" };
  const planned: MonthPlan = { ...monthPlan([auto(dish(4, "dinner", FRI)), auto(rest(5, "lunch", THU)), locked(10, "breakfast", "porridge")]), mealTypes: MEALS };

  it("Paar des Planers (ohne 🔒): Ist das Gericht vorbei oder gegessen, bleiben seine Reste bei ihm – beide ohne 🔒", () => {
    // Tauschen am Freitag (Tag 5): Das Abendessen am Donnerstag ist vorbei, seine Reste am Freitagmittag kommen noch.
    const swapped = { day: 6, mealType: "dinner" as const, recipeId: "curry" };
    const past = prepareReplan({ plan: planned, fromWeek: 0, swapped, mealTypes: MEALS, today: addDays(START, 5), eaten: [], hasRecipe: known });
    assert.deepEqual(past.locked, [...paired(THU, FRI), porridge, swapped]);
    assert.deepEqual(past.kept, ["4:dinner", "5:lunch"]);
    // Am Donnerstag schon gegessen: ebenso.
    const eaten = prepareReplan({ plan: planned, fromWeek: 0, swapped, mealTypes: MEALS, today: addDays(START, 4), eaten: ["4:dinner"], hasRecipe: known });
    assert.deepEqual(eaten.locked, [...paired(THU, FRI), porridge, swapped]);
    assert.deepEqual(eaten.kept, ["4:dinner", "5:lunch"]);
  });

  it("Paar des Planers, das noch kommt: plant er neu (mit „Reste einplanen“ bildet er dabei selbst wieder Paare)", () => {
    const replan = prepareReplan({ plan: planned, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [porridge]);
    assert.deepEqual(replan.kept, []);
  });

  it("Fixiert man eines von beiden (🔒), bleibt das andere bei ihm – ohne 🔒", () => {
    const dishLocked = monthPlan([dish(4, "dinner", FRI), auto(rest(5, "lunch", THU))]);
    const a = prepareReplan({ plan: dishLocked, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(a.locked, paired(THU, FRI));
    assert.deepEqual(a.kept, ["5:lunch"]);
    const restLocked = monthPlan([auto(dish(4, "dinner", FRI)), rest(5, "lunch", THU)]);
    const b = prepareReplan({ plan: restLocked, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(b.locked, paired(THU, FRI));
    assert.deepEqual(b.kept, ["4:dinner"]);
  });

  it("Angaben, die kein Paar ergeben, gehen ohne Reste an den Planer", () => {
    const odd = monthPlan([
      dish(4, "dinner", FRI),
      { ...rest(5, "lunch", { day: 4, mealType: "lunch" }) },
      dish(12, "dinner", { day: 13, mealType: "lunch" }),
      { ...rest(13, "lunch", { day: 12, mealType: "dinner" }), recipeId: "curry" },
    ]);
    const replan = prepareReplan({ plan: odd, fromWeek: 0, mealTypes: MEALS, today: START, eaten: [], hasRecipe: known });
    assert.deepEqual(replan.locked, [
      { day: 4, mealType: "dinner", recipeId: "lasagne" },
      { day: 12, mealType: "dinner", recipeId: "lasagne" },
    ]);
  });
});

describe("Der Haken „Gegessen“ im neuen Plan", () => {
  const plan = monthPlan(Array.from({ length: 7 }, (_, day) => MEALS.map((mealType) => meal({ day, mealType, recipeId: `${mealType}-${day}` }))).flat());
  const change = (source: MonthPlan, key: string, recipeId: string): MonthPlan => ({
    ...source,
    weeks: source.weeks.map((w) => ({ ...w, meals: w.meals.map((m) => (mealKey(m) === key ? { ...m, recipeId } : m)) })),
  });

  it("gleicher Monat: bleibt, wo dasselbe Gericht steht", () => {
    assert.deepEqual(carryEaten(plan, change(plan, "5:dinner", "shakshuka"), ["1:dinner", "3:breakfast"]), ["1:dinner", "3:breakfast"]);
  });

  it("neuer Monat ab heute: wandert mit dem Gericht an seinen neuen Tag", () => {
    const today = addDays(START, 3);
    const next = monthPlan(
      Array.from({ length: 4 }, (_, day) => MEALS.map((mealType) => meal({ day, mealType, recipeId: `${mealType}-${day + 3}` }))).flat(),
      today,
    );
    // Tag 1 liegt vor dem neuen Monat; Tag 3 des alten Plans ist Tag 0 des neuen.
    assert.deepEqual(carryEaten(plan, next, ["1:dinner", "3:breakfast", "4:lunch"]), ["0:breakfast", "1:lunch"]);
  });

  it("fällt weg, wo jetzt ein anderes Gericht steht oder die Mahlzeit nicht mehr geplant ist", () => {
    const next: MonthPlan = {
      ...change(plan, "3:breakfast", "porridge"),
      weeks: change(plan, "3:breakfast", "porridge").weeks.map((w) => ({ ...w, meals: w.meals.filter((m) => mealKey(m) !== "4:breakfast") })),
    };
    assert.deepEqual(carryEaten(plan, next, ["3:breakfast", "4:breakfast", "4:lunch"]), ["4:lunch"]);
  });

  it("ohne bisherigen Plan oder mit kaputten Einträgen: nichts Falsches übernehmen", () => {
    assert.deepEqual(carryEaten(null, plan, ["1:dinner"]), []);
    assert.deepEqual(carryEaten(plan, plan, ["x:dinner", "9:lunch", "1:dinner", "1:dinner"]), ["1:dinner"]);
  });
});
