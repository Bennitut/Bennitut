import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addTime,
  cookEaten,
  cookHref,
  cookSteps,
  dueTimers,
  formatTimer,
  markRang,
  pageAt,
  parseCookParams,
  pauseTimer,
  resumeTimer,
  startTimer,
  stopTimer,
  tapTimer,
  timeMentions,
  timerLeft,
  timerState,
  type CookTimer,
} from "../src/lib/cooking";
import { INGREDIENTS, RECIPES } from "../src/lib/catalog";
import { portionAmounts } from "../src/lib/recipeAmounts";
import { localizeRecipe, stepsLanguage } from "../src/lib/recipeText";
import type { Ingredient, MonthPlan, PlannedMeal, Recipe } from "../src/lib/types";
import { ingredient, meal, recipe } from "./fixtures";

// V5.1 Teil 1: Logik für den Kochmodus – Zeitangaben in den Schritten werden zu Timern, jeder Schritt kennt seine
// Zutaten (mit den Mengen, die das Rezept gerade zeigt), mehrere Timer laufen gleichzeitig über ihre Endzeit.

const ingredients = new Map<string, Ingredient>(INGREDIENTS.map((i) => [i.id, i]));
const catalog = (id: string): Recipe => {
  const r = RECIPES.find((x) => x.id === id);
  assert.ok(r, `Rezept ${id} fehlt im Katalog`);
  return r;
};

/** Gefundene Zeitangaben als [Text, Sekunden, längere Sekunden einer Spanne]. */
const found = (text: string) =>
  timeMentions(text).map((m) => [text.slice(m.start, m.end), m.seconds, m.maxSeconds ?? null] as const);

describe("Kochmodus: Zeitangaben im Text", () => {
  it("findet Minuten, Stunden und Sekunden auf Deutsch", () => {
    assert.deepEqual(found("Haferflocken mit Milch aufkochen und bei schwacher Hitze 5 Minuten köcheln lassen."), [["5 Minuten", 300, null]]);
    assert.deepEqual(found("Teig kneten und 1 Stunde gehen lassen."), [["1 Stunde", 3600, null]]);
    assert.deepEqual(found("knapp unter dem Siedepunkt etwa 2 Stunden weich garen"), [["2 Stunden", 7200, null]]);
    assert.deepEqual(found("30 Sekunden rühren, dann 1 Min. ruhen lassen"), [["30 Sekunden", 30, null], ["1 Min.", 60, null]]);
    assert.deepEqual(found("Zugedeckt 90 Minuten schmoren"), [["90 Minuten", 5400, null]]);
    assert.deepEqual(found("1 Std. 30 Min. backen"), [["1 Std. 30 Min.", 5400, null]]);
  });

  it("findet mehrere Zeitangaben in einem Schritt, jede für sich", () => {
    assert.deepEqual(found("Gemüse 8 Minuten darin garen, Garnelen 3 Minuten mitziehen lassen."), [
      ["8 Minuten", 480, null],
      ["3 Minuten", 180, null],
    ]);
  });

  it("nimmt bei einer Spanne die kürzere Zeit und merkt sich die längere", () => {
    assert.deepEqual(found("Bei 250 °C 10–12 Minuten knusprig backen."), [["10–12 Minuten", 600, 720]]);
    assert.deepEqual(found("10 bis 15 Minuten ziehen lassen"), [["10 bis 15 Minuten", 600, 900]]);
    assert.deepEqual(found("Bake at 250 °C for 10-12 minutes until crisp."), [["10-12 minutes", 600, 720]]);
    assert.deepEqual(found("Cook for 10 to 12 minutes."), [["10 to 12 minutes", 600, 720]]);
  });

  it("versteht Kommazahlen, Brüche und Wörter", () => {
    assert.deepEqual(found("1,5 Stunden schmoren"), [["1,5 Stunden", 5400, null]]);
    assert.deepEqual(found("1½ Stunden schmoren"), [["1½ Stunden", 5400, null]]);
    assert.deepEqual(found("eine halbe Stunde ruhen lassen"), [["eine halbe Stunde", 1800, null]]);
    assert.deepEqual(found("eine Viertelstunde quellen lassen"), [["eine Viertelstunde", 900, null]]);
    assert.deepEqual(found("nach einer halben Stunde wenden"), [["einer halben Stunde", 1800, null]]);
    assert.deepEqual(found("zwei Minuten rühren"), [["zwei Minuten", 120, null]]);
    assert.deepEqual(found("Leave to rest for half an hour."), [["half an hour", 1800, null]]);
    assert.deepEqual(found("Stir for a minute."), [["a minute", 60, null]]);
    assert.deepEqual(found("Simmer for 1.5 hours."), [["1.5 hours", 5400, null]]);
  });

  it("versteht Englisch, Französisch, Italienisch und Spanisch", () => {
    assert.deepEqual(found("Simmer the oats in the milk for 5 minutes."), [["5 minutes", 300, null]]);
    assert.deepEqual(found("Leave to rise for 1 hour, then bake for 25 mins."), [["1 hour", 3600, null], ["25 mins.", 1500, null]]);
    assert.deepEqual(found("Roast for 1 hr 15 min."), [["1 hr 15 min.", 4500, null]]);
    assert.deepEqual(found("Laisser mijoter 20 minutes, puis cuire 1 h 30 au four."), [["20 minutes", 1200, null], ["1 h 30", 5400, null]]);
    assert.deepEqual(found("Laisser reposer une demi-heure."), [["une demi-heure", 1800, null]]);
    assert.deepEqual(found("Cuire de 10 à 12 minutes."), [["10 à 12 minutes", 600, 720]]);
    assert.deepEqual(found("Cuocere per 10 minuti, poi lasciar riposare 2 ore."), [["10 minuti", 600, null], ["2 ore", 7200, null]]);
    assert.deepEqual(found("Lasciare lievitare mezz'ora."), [["mezz'ora", 1800, null]]);
    assert.deepEqual(found("Lasciare lievitare un'ora."), [["un'ora", 3600, null]]);
    assert.deepEqual(found("Cocer 10 minutos y dejar reposar 30 segundos."), [["10 minutos", 600, null], ["30 segundos", 30, null]]);
    assert.deepEqual(found("Hornear media hora."), [["media hora", 1800, null]]);
    assert.deepEqual(found("Cocinar entre 10 y 12 minutos."), [["10 y 12 minutos", 600, 720]]);
    assert.deepEqual(found("Guisar 1 hora y 20 minutos."), [["1 hora y 20 minutos", 4800, null]]);
  });

  it("übersieht Temperaturen, Mengen, Tage, „über Nacht“ und Wörter wie „Minze“", () => {
    assert.deepEqual(found("Mit 250 ml Wasser und 200 g Reis bei 180 °C backen."), []);
    assert.deepEqual(found("Über Nacht quellen lassen."), []);
    assert.deepEqual(found("Chill overnight and top with blueberries."), []);
    assert.deepEqual(found("Hält 2–3 Tage im Kühlschrank."), []);
    assert.deepEqual(found("Minze hacken und mit 2 Minzblättern garnieren."), []);
    assert.deepEqual(found("Add 2 min. of your time"), [["2 min.", 120, null]]);
    assert.deepEqual(found("Leave for a few minutes."), []);
  });

  it("macht aus mehr als 12 Stunden keinen Timer", () => {
    assert.deepEqual(found("24 Stunden marinieren."), []);
    assert.deepEqual(found("12 Stunden garen."), [["12 Stunden", 43200, null]]);
  });

  it("findet die Zeitangaben aller Katalogrezepte auf Deutsch und Englisch", () => {
    let mentions = 0;
    for (const r of RECIPES) {
      for (const language of ["de", "en"]) {
        for (const step of localizeRecipe(r, language).steps) {
          const digits = step.match(/\d+(?:[–-]\d+)?\s*(?:Minuten|Stunden?|minutes|hours?)\b/g) ?? [];
          const times = timeMentions(step);
          assert.equal(times.length, digits.length, `${r.id} (${language}): „${step}“`);
          mentions += times.length;
        }
      }
    }
    assert.ok(mentions > 400, `nur ${mentions} Zeitangaben`);
  });
});

describe("Kochmodus: Anzeige der Timer", () => {
  it("zeigt Minuten und Sekunden, ab einer Stunde auch Stunden", () => {
    assert.equal(formatTimer(600_000), "10:00");
    assert.equal(formatTimer(65_000), "1:05");
    assert.equal(formatTimer(3_599_000), "59:59");
    assert.equal(formatTimer(3_600_000), "1:00:00");
    assert.equal(formatTimer(5_400_000), "1:30:00");
  });

  it("rundet angebrochene Sekunden auf, damit 0:00 erst am Ende steht", () => {
    assert.equal(formatTimer(59_001), "1:00");
    assert.equal(formatTimer(400), "0:01");
    assert.equal(formatTimer(0), "0:00");
    assert.equal(formatTimer(-5_000), "0:00");
  });
});

describe("Kochmodus: mehrere Timer gleichzeitig", () => {
  const T0 = 1_000_000;
  const one = (timers: CookTimer[], id: string) => {
    const timer = timers.find((t) => t.id === id);
    assert.ok(timer, `Timer ${id} fehlt`);
    return timer;
  };

  it("startet einen Timer über seine Endzeit – er läuft weiter, auch wenn die App kurz schläft", () => {
    const timers = startTimer([], { id: "0:0", step: 0, seconds: 300 }, T0);
    assert.equal(timerState(one(timers, "0:0"), T0 + 1_000), "running");
    assert.equal(timerLeft(one(timers, "0:0"), T0 + 1_000), 299_000);
    assert.equal(timerLeft(one(timers, "0:0"), T0 + 200_000), 100_000);
    assert.equal(timerState(one(timers, "0:0"), T0 + 300_000), "done");
    assert.equal(timerLeft(one(timers, "0:0"), T0 + 400_000), 0);
  });

  it("lässt mehrere Timer nebeneinander laufen; derselbe Knopf startet seinen Timer neu", () => {
    let timers = startTimer([], { id: "0:0", step: 0, seconds: 300 }, T0);
    timers = startTimer(timers, { id: "2:1", step: 2, seconds: 60 }, T0 + 10_000);
    assert.deepEqual(timers.map((t) => t.id), ["0:0", "2:1"]);
    timers = startTimer(timers, { id: "0:0", step: 0, seconds: 300 }, T0 + 50_000);
    assert.equal(timers.length, 2);
    assert.equal(timerLeft(one(timers, "0:0"), T0 + 50_000), 300_000);
  });

  it("pausiert und setzt fort, ohne Zeit zu verlieren", () => {
    let timers = startTimer([], { id: "1:0", step: 1, seconds: 600 }, T0);
    timers = pauseTimer(timers, "1:0", T0 + 100_000);
    assert.equal(timerState(one(timers, "1:0"), T0 + 500_000), "paused");
    assert.equal(timerLeft(one(timers, "1:0"), T0 + 500_000), 500_000);
    timers = resumeTimer(timers, "1:0", T0 + 500_000);
    assert.equal(timerLeft(one(timers, "1:0"), T0 + 600_000), 400_000);
    assert.equal(timerState(one(timers, "1:0"), T0 + 1_000_000), "done");
  });

  it("gibt eine Minute dazu – auch nach dem Ablauf, dann läuft er wieder", () => {
    let timers = startTimer([], { id: "1:0", step: 1, seconds: 120 }, T0);
    timers = addTime(timers, "1:0", 60, T0 + 60_000);
    assert.equal(timerLeft(one(timers, "1:0"), T0 + 60_000), 120_000);
    timers = markRang(timers, ["1:0"]);
    timers = addTime(timers, "1:0", 60, T0 + 500_000);
    assert.equal(timerState(one(timers, "1:0"), T0 + 500_000), "running");
    assert.equal(timerLeft(one(timers, "1:0"), T0 + 500_000), 60_000);
    assert.deepEqual(dueTimers(timers, T0 + 560_000).map((t) => t.id), ["1:0"]);
    // Pausiert: die Minute kommt zur Restzeit.
    timers = pauseTimer(startTimer([], { id: "2:0", step: 2, seconds: 120 }, T0), "2:0", T0 + 30_000);
    timers = addTime(timers, "2:0", 60, T0 + 90_000);
    assert.equal(timerLeft(one(timers, "2:0"), T0 + 200_000), 150_000);
  });

  it("meldet jeden abgelaufenen Timer genau einmal", () => {
    let timers = startTimer([], { id: "0:0", step: 0, seconds: 60 }, T0);
    timers = startTimer(timers, { id: "1:0", step: 1, seconds: 120 }, T0);
    assert.deepEqual(dueTimers(timers, T0 + 59_999), []);
    assert.deepEqual(dueTimers(timers, T0 + 60_000).map((t) => t.id), ["0:0"]);
    timers = markRang(timers, ["0:0"]);
    assert.deepEqual(dueTimers(timers, T0 + 90_000), []);
    assert.deepEqual(dueTimers(timers, T0 + 130_000).map((t) => t.id), ["1:0"]);
    // Neu gestartet klingelt er wieder.
    timers = startTimer(timers, { id: "0:0", step: 0, seconds: 60 }, T0 + 130_000);
    assert.deepEqual(dueTimers(timers, T0 + 190_000).map((t) => t.id), ["0:0", "1:0"]);
  });

  it("beendet einen Timer; ein pausierter klingelt nie", () => {
    let timers = startTimer([], { id: "0:0", step: 0, seconds: 60 }, T0);
    timers = startTimer(timers, { id: "1:0", step: 1, seconds: 60 }, T0);
    timers = stopTimer(timers, "0:0");
    assert.deepEqual(timers.map((t) => t.id), ["1:0"]);
    timers = pauseTimer(timers, "1:0", T0 + 30_000);
    assert.deepEqual(dueTimers(timers, T0 + 999_000), []);
  });

  it("lässt unbekannte Timer und doppeltes Pausieren oder Fortsetzen in Ruhe", () => {
    const timers = startTimer([], { id: "0:0", step: 0, seconds: 60 }, T0);
    assert.deepEqual(pauseTimer(timers, "9:9", T0 + 1_000), timers);
    assert.deepEqual(resumeTimer(timers, "0:0", T0 + 1_000), timers);
    const paused = pauseTimer(timers, "0:0", T0 + 10_000);
    assert.deepEqual(pauseTimer(paused, "0:0", T0 + 20_000), paused);
  });
});

// V5.1 Teil 3: Jede Zeitangabe im Schritt ist eine Taste „⏱ 10:00“ – ein Tipp startet ihren Timer, der nächste hält ihn
// an, der dritte setzt ihn fort; klingelt er, beendet ihn ein Tipp.
describe("Kochmodus: Taste einer Zeitangabe", () => {
  const T0 = 1_000_000;
  const tenMinutes = { id: "1:0", step: 1, seconds: 600 };
  const only = (timers: CookTimer[]) => {
    assert.equal(timers.length, 1);
    return timers[0]!;
  };

  it("startet beim ersten Tipp, hält beim zweiten an und setzt beim dritten fort, ohne Zeit zu verlieren", () => {
    let timers = tapTimer([], tenMinutes, T0);
    assert.equal(timerState(only(timers), T0 + 1_000), "running");
    timers = tapTimer(timers, tenMinutes, T0 + 100_000);
    assert.equal(timerState(only(timers), T0 + 400_000), "paused");
    assert.equal(timerLeft(only(timers), T0 + 400_000), 500_000);
    timers = tapTimer(timers, tenMinutes, T0 + 400_000);
    assert.equal(timerState(only(timers), T0 + 450_000), "running");
    assert.equal(timerLeft(only(timers), T0 + 450_000), 450_000);
  });

  it("beendet einen abgelaufenen Timer; der nächste Tipp startet ihn mit der vollen Zeit", () => {
    let timers = tapTimer([], tenMinutes, T0);
    timers = tapTimer(timers, tenMinutes, T0 + 600_000);
    assert.deepEqual(timers, []);
    timers = tapTimer(timers, tenMinutes, T0 + 700_000);
    assert.equal(timerLeft(only(timers), T0 + 700_000), 600_000);
  });

  it("lässt die Timer der anderen Zeitangaben, wie sie sind, und in ihrer Reihenfolge", () => {
    let timers = tapTimer([], { id: "0:0", step: 0, seconds: 60 }, T0);
    timers = tapTimer(timers, tenMinutes, T0 + 1_000);
    timers = tapTimer(timers, tenMinutes, T0 + 2_000);
    assert.deepEqual(timers.map((t) => [t.id, timerState(t, T0 + 3_000)]), [
      ["0:0", "running"],
      ["1:0", "paused"],
    ]);
  });
});

describe("Kochmodus: Sprache der Schritte", () => {
  it("nennt die Sprache der Zubereitung, die das Rezept zeigt – mit Rückfall auf Englisch bzw. das Original", () => {
    const r = catalog("porridge_beeren");
    assert.equal(stepsLanguage(r, "de"), "de");
    assert.equal(stepsLanguage(r, "en"), "en");
    // Französisch gibt es im Katalog nur den Namen; die Schritte kommen auf Englisch.
    assert.equal(stepsLanguage(r, "fr"), "en");
    const translated = { ...r, translations: { ...r.translations, fr: { name: "Porridge", steps: ["Faire cuire."] } } };
    assert.equal(stepsLanguage(translated, "fr"), "fr");
    const own = recipe({ id: "x", language: "it", ingredients: [], steps: ["Cuocere."] });
    assert.equal(stepsLanguage(own, "de"), "it");
  });
});

/** Zutaten je Schritt: [Zutaten-IDs, sonstige Zutaten] für jeden Schritt des Rezepts in der Sprache. */
const stepsOf = (r: Recipe, language: string, lines = portionAmounts(r)) =>
  cookSteps(localizeRecipe(r, language), stepsLanguage(r, language), lines, ingredients);
const perStep = (r: Recipe, language: string) => stepsOf(r, language).map((s) => [s.ingredients.map((l) => l.ingredientId), s.other] as const);

describe("Kochmodus: Zutaten je Schritt", () => {
  it("ordnet die Zutaten den Schritten zu, in denen sie vorkommen – auch in der Einzahl", () => {
    assert.deepEqual(perStep(catalog("porridge_beeren"), "de"), [
      [["haferflocken", "milch"], []],
      [["beeren"], ["1 Prise Zimt"]],
    ]);
    assert.deepEqual(perStep(catalog("joghurt_bowl"), "de"), [
      [["apfel"], []],
      [["joghurt", "haferflocken", "apfel"], []],
    ]);
  });

  it("erkennt zusammengesetzte Namen wie „Vollkornbrot“ als „Brot“ und „Cherrytomaten“ als „Tomaten“", () => {
    assert.deepEqual(perStep(catalog("avocado_brot"), "de"), [
      [["eier"], []],
      [["vollkornbrot", "avocado"], []],
      [["vollkornbrot", "eier", "kirschtomaten"], []],
    ]);
    assert.deepEqual(perStep(catalog("avocado_brot"), "en"), [
      [["eier"], []],
      [["vollkornbrot", "avocado"], []],
      [["vollkornbrot", "eier", "kirschtomaten"], []],
    ]);
  });

  it("findet „Öl“ für Olivenöl, „Brot“ für Vollkornbrot und „Spinat“ für Babyspinat", () => {
    assert.deepEqual(perStep(catalog("ruehrei_brot"), "de"), [
      [["spinat", "olivenoel"], []],
      [["eier"], []],
      [["vollkornbrot"], []],
    ]);
  });

  it("findet „Hähnchenwürfel“ und „des Öls“, aber nicht „1 grüne Chili“ in „Koriandergrün“", () => {
    const r = recipe({
      id: "test",
      ingredients: [
        { ingredientId: "haehnchen", amount: 150 },
        { ingredientId: "olivenoel", amount: 10 },
      ],
      steps: ["Hähnchenwürfel mit der Hälfte des Öls marinieren.", "Mit Koriandergrün bestreuen.", "Chili hacken."],
      otherIngredients: ["1 grüne Chili (optional)"],
    });
    assert.deepEqual(perStep(r, "de"), [
      [["haehnchen", "olivenoel"], []],
      [[], []],
      [[], ["1 grüne Chili (optional)"]],
    ]);
  });

  it("ordnet sonstige Zutaten wie Gewürze dem Schritt zu, der sie nennt", () => {
    const r = recipe({
      id: "test",
      ingredients: [{ ingredientId: "linsen", amount: 80 }],
      steps: ["Linsen mit dem Lorbeerblatt in Salzwasser kochen.", "Mit Kreuzkümmel, Salz und Pfeffer abschmecken."],
      otherIngredients: ["2 Lorbeerblätter", "1 TL Kreuzkümmel", "Salz, Pfeffer", "1 Prise Zucker"],
    });
    assert.deepEqual(perStep(r, "de"), [
      [["linsen"], ["2 Lorbeerblätter", "Salz, Pfeffer"]],
      [[], ["1 TL Kreuzkümmel", "Salz, Pfeffer"]],
    ]);
  });

  it("ordnet die Zutaten in Reihenfolge des Rezepts, jede einmal je Schritt, mit der Menge, die das Rezept zeigt", () => {
    const r = recipe({
      id: "test",
      ingredients: [
        { ingredientId: "zwiebel", amount: 1 },
        { ingredientId: "tomaten", amount: 200 },
        { ingredientId: "nudeln", amount: 100 },
      ],
      steps: ["Tomaten und Zwiebel würfeln, die Zwiebel in Öl anbraten.", "Nudeln kochen."],
    });
    const lines = [
      { ingredientId: "zwiebel", amount: 6, extra: 0 },
      { ingredientId: "tomaten", amount: 1200, extra: 50 },
      { ingredientId: "nudeln", amount: 600, extra: 0 },
    ];
    const steps = stepsOf(r, "de", lines);
    assert.deepEqual(steps[0]?.ingredients, [lines[0], lines[1]]);
    assert.deepEqual(steps[1]?.ingredients, [lines[2]]);
    assert.deepEqual(steps[0]?.text, "Tomaten und Zwiebel würfeln, die Zwiebel in Öl anbraten.");
  });

  it("verwechselt Milch nicht mit Kokosmilch und Pfeffer nicht mit Paprika", () => {
    const r = recipe({
      id: "test",
      language: "en",
      ingredients: [
        { ingredientId: "milch", amount: 100 },
        { ingredientId: "kokosmilch", amount: 100 },
        { ingredientId: "paprika", amount: 1 },
      ],
      steps: [
        "Warm the milk.",
        "Stir in the coconut milk.",
        "Slice the peppers.",
        "Season with salt and pepper.",
        "Chop the onion and pepper.",
        "Toast plenty of black pepper in the butter, season with pepper.",
      ],
      otherIngredients: ["Salt, pepper"],
    });
    assert.deepEqual(perStep(r, "en"), [
      [["milch"], []],
      [["kokosmilch"], []],
      [["paprika"], []],
      [[], ["Salt, pepper"]],
      [["paprika"], []],
      [[], ["Salt, pepper"]],
    ]);
    const de = {
      ...r,
      language: "de",
      steps: ["Milch erwärmen.", "Kokosmilch einrühren.", "Paprika in Streifen schneiden.", "Mit Paprikapulver würzen.", "Mit Salz, Pfeffer und Paprika abschmecken."],
      otherIngredients: ["1 TL Paprikapulver"],
    };
    assert.deepEqual(perStep(de, "de"), [
      [["milch"], []],
      [["kokosmilch"], []],
      [["paprika"], []],
      [[], ["1 TL Paprikapulver"]],
      [[], ["1 TL Paprikapulver"]],
    ]);
  });

  it("nimmt bei Schritten in einer anderen Sprache deren Namen – hier Französisch", () => {
    const r = recipe({
      id: "test",
      language: "fr",
      ingredients: [
        { ingredientId: "kartoffeln", amount: 200 },
        { ingredientId: "apfel", amount: 1 },
        { ingredientId: "kokosmilch", amount: 100 },
      ],
      steps: ["Éplucher les pommes de terre.", "Couper les pommes en quartiers.", "Ajouter le lait de coco et laisser mijoter 10 minutes."],
    });
    const steps = stepsOf(r, "fr");
    assert.deepEqual(steps.map((s) => s.ingredients.map((l) => l.ingredientId)), [["kartoffeln"], ["apfel"], ["kokosmilch"]]);
    assert.deepEqual(steps[2]?.timers.map((t) => t.seconds), [600]);
  });

  it("trifft in den Katalogrezepten fast alle Zutaten in mindestens einem Schritt, auf Deutsch und Englisch", () => {
    for (const language of ["de", "en"]) {
      let total = 0;
      let hit = 0;
      for (const r of RECIPES) {
        const steps = stepsOf(r, language);
        const seen = new Set(steps.flatMap((s) => s.ingredients.map((l) => l.ingredientId)));
        total += r.ingredients.length;
        hit += r.ingredients.filter((ri) => seen.has(ri.ingredientId)).length;
      }
      assert.ok(hit / total >= 0.9, `${language}: nur ${hit} von ${total} Zutaten in einem Schritt`);
    }
  });
});

// V5.1 Teil 2: der Bildschirm „👩‍🍳 Kochen“ – Link aus dem Rezept (mit dem Platz im Plan und der gewählten Menge) und
// die Seite zur Bildlaufposition (Seite 0 ist die Übersicht der Zutaten, danach ein Schritt je Seite).

/** Parameter eines Links wie `useLocalSearchParams` sie liefert. */
const paramsOf = (href: string) => Object.fromEntries(new URL(href, "https://foodtracker.test").searchParams);

describe("Kochmodus: Link aus dem Rezept", () => {
  const slot = { date: "2026-12-27", mealType: "dinner" } as const;

  it("öffnet den Kochmodus mit dem Rezept – Sonderzeichen in der Kennung bleiben erhalten", () => {
    assert.equal(cookHref("linsen_bolognese", null), "/recipe/cook?id=linsen_bolognese");
    const href = cookHref("eigen_a b&c", null);
    assert.ok(href.startsWith("/recipe/cook?"));
    assert.deepEqual(parseCookParams(paramsOf(href)), { recipeId: "eigen_a b&c", slot: null, perPortion: false });
  });

  it("nimmt den Platz im Plan mit, damit die Mengen für alle am Platz gelten", () => {
    const href = cookHref("linsen", slot);
    assert.equal(href, "/recipe/cook?id=linsen&slot=2026-12-27%3Adinner");
    assert.deepEqual(parseCookParams(paramsOf(href)), { recipeId: "linsen", slot, perPortion: false });
  });

  it("merkt sich „1 Portion“, wenn das Rezept gerade eine Portion zeigt – ohne Platz gibt es nichts umzuschalten", () => {
    assert.deepEqual(parseCookParams(paramsOf(cookHref("linsen", slot, true))), { recipeId: "linsen", slot, perPortion: true });
    assert.equal(cookHref("linsen", null, true), "/recipe/cook?id=linsen");
  });

  it("übergeht kaputte oder fehlende Angaben, statt etwas zu raten", () => {
    assert.deepEqual(parseCookParams({}), { recipeId: null, slot: null, perPortion: false });
    assert.deepEqual(parseCookParams({ id: "", slot: "2026-02-30:dinner", portion: "ja" }), { recipeId: null, slot: null, perPortion: false });
    assert.deepEqual(parseCookParams({ id: ["linsen", "x"], slot: ["2026-12-27:lunch"], portion: ["1"] }), {
      recipeId: "linsen",
      slot: { date: "2026-12-27", mealType: "lunch" },
      perPortion: true,
    });
  });
});

describe("Kochmodus: Seite zur Bildlaufposition", () => {
  it("rundet auf die Seite, die gerade mehr als zur Hälfte zu sehen ist", () => {
    assert.equal(pageAt(0, 390, 5), 0);
    assert.equal(pageAt(390, 390, 5), 1);
    assert.equal(pageAt(194, 390, 5), 0);
    assert.equal(pageAt(196, 390, 5), 1);
    assert.equal(pageAt(1560, 390, 5), 4);
  });

  it("bleibt beim Nachfedern am Anfang und am Ende auf der ersten bzw. letzten Seite", () => {
    assert.equal(pageAt(-40, 390, 5), 0);
    assert.equal(pageAt(1560 + 60, 390, 5), 4);
  });

  it("zeigt die Übersicht, solange die Breite noch nicht feststeht oder es keine Seiten gibt", () => {
    assert.equal(pageAt(500, 0, 5), 0);
    assert.equal(pageAt(Number.NaN, 390, 5), 0);
    assert.equal(pageAt(390, 390, 0), 0);
  });
});

// V5.1 Teil 4: „Als gegessen abhaken“ am Ende des Kochmodus – aus dem Plan geöffnet wie „Gegessen“ im Plan (eine Portion
// ins Tagebuch, die Zutaten für alle am Platz aus dem Vorrat), sonst eine Portion des Rezepts ins Tagebuch.

describe("Kochmodus: „Als gegessen abhaken“", () => {
  const ingredients = new Map<string, Ingredient>([
    ["linsen", ingredient({ id: "linsen", nutrients: { kcal: 100, protein: 2, carbs: 20, fat: 1 } })],
    ["ei", ingredient({ id: "ei", unit: "stk", nutrients: { kcal: 33.3, protein: 1.23, carbs: 5.55, fat: 0.07 } })],
  ]);
  const lentils = recipe({ id: "linsen", mealTypes: ["dinner"], ingredients: [{ ingredientId: "linsen", amount: 80 }, { ingredientId: "ei", amount: 1.5 }] });
  const dinner: PlannedMeal = meal({
    recipeId: "linsen",
    day: 4,
    mealType: "dinner",
    portions: 6.6,
    nutrientsPerPortion: { kcal: 612, protein: 30.5, carbs: 80, fat: 12.3 },
    extras: [{ ingredientId: "linsen", unit: "g", amount: 50 }],
  });
  const plan: MonthPlan = {
    startDate: "2026-12-23",
    weeks: [
      {
        meals: [dinner, meal({ recipeId: "anderes", day: 5, mealType: "dinner", portions: 2 })],
        shoppingList: [],
        totalPrice: 0,
        wasteRatio: 0,
        unusedPantry: [],
        dailyKcalPerPerson: [],
        spoilageWarnings: [],
        startDay: 0,
        days: 7,
        endPantry: [],
        people: 2,
      },
    ],
  };
  const slot = { date: "2026-12-27", mealType: "dinner" } as const;

  it("aus dem Plan: das Gericht am Platz mit den Nährwerten einer Portion laut Plan – wie „Gegessen“ im Plan", () => {
    assert.deepEqual(cookEaten({ plan, slot, recipe: lentils, ingredients, eaten: [] }), {
      kind: "plan",
      meal: dinner,
      nutrients: { kcal: 612, protein: 30.5, carbs: 80, fat: 12.3 },
      done: false,
    });
  });

  it("aus dem Plan: schon gegessen, wenn das Gericht im Plan abgehakt ist", () => {
    const result = cookEaten({ plan, slot, recipe: lentils, ingredients, eaten: ["0:breakfast", "4:dinner"] });
    assert.equal(result.kind, "plan");
    assert.equal(result.kind === "plan" && result.done, true);
    // Ein anderes Gericht ist abgehakt, nicht dieses.
    const other = cookEaten({ plan, slot, recipe: lentils, ingredients, eaten: ["5:dinner"] });
    assert.equal(other.kind === "plan" && other.done, false);
  });

  it("ohne Plan: eine Portion mit den Nährwerten des Rezepts, gerundet wie im Plan", () => {
    // 80 g Linsen: 80 kcal, 1,6 g Eiweiß, 16 g Kohlenhydrate, 0,8 g Fett; 1,5 Eier: 49,95 kcal, 1,845 g, 8,325 g, 0,105 g.
    assert.deepEqual(cookEaten({ plan: null, slot: null, recipe: lentils, ingredients, eaten: [] }), {
      kind: "portion",
      nutrients: { kcal: 130, protein: 3.4, carbs: 24.3, fat: 0.9 },
    });
    assert.equal(cookEaten({ plan, slot: null, recipe: lentils, ingredients, eaten: [] }).kind, "portion");
  });

  it("steht am Platz inzwischen ein anderes Gericht oder liegt der Tag nicht im Plan: eine Portion, nichts im Plan abhaken", () => {
    const swapped = { date: "2026-12-28", mealType: "dinner" } as const;
    assert.equal(cookEaten({ plan, slot: swapped, recipe: lentils, ingredients, eaten: [] }).kind, "portion");
    assert.equal(cookEaten({ plan, slot: { date: "2027-02-01", mealType: "dinner" }, recipe: lentils, ingredients, eaten: [] }).kind, "portion");
    assert.equal(cookEaten({ plan: null, slot, recipe: lentils, ingredients, eaten: ["4:dinner"] }).kind, "portion");
  });

  it("Zutaten, die die App nicht kennt, zählen nicht – nie NaN im Tagebuch", () => {
    const unknown = recipe({ id: "fremd", ingredients: [{ ingredientId: "gibtsnicht", amount: 100 }] });
    assert.deepEqual(cookEaten({ plan: null, slot: null, recipe: unknown, ingredients, eaten: [] }), {
      kind: "portion",
      nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    });
  });
});
