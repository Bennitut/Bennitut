import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays } from "../src/lib/dates";
import { addEntry, emptyDiary, removeEntry, type DiaryState } from "../src/lib/diary";
import {
  DEFAULT_HISTORY_RANGE,
  HISTORY_RANGES,
  backupFileName,
  diaryCsv,
  diaryJson,
  historySummary,
  importDiaryJson,
  readHistoryRange,
  type CsvLabels,
} from "../src/lib/history";
import type { DiaryEntry } from "../src/lib/types";
import { waterEntry } from "../src/lib/water";
import { weightEntry } from "../src/lib/weight";

const entry = (id: string, date: string, kcal: number, title = "Linsen-Bolognese", time = "12:30"): DiaryEntry => ({
  id,
  date,
  time,
  title,
  nutrients: { kcal, protein: 20, carbs: 50, fat: 10 },
  source: "plan",
  updatedAt: `${date}T10:00:00.000Z`,
});
const TODAY = "2026-11-24"; // ein Dienstag

describe("Ernährungshistorie: Auswertung", () => {
  it("7 Tage: ein Balken pro Tag, Durchschnitt über die erfassten Tage, häufigste Gerichte", () => {
    const entries = [entry("a", "2026-11-24", 500), entry("b", "2026-11-24", 700, "Rösti"), entry("c", "2026-11-22", 1800), entry("alt", "2026-11-17", 3000)];
    const h = historySummary(entries, 7, TODAY);
    assert.equal(h.unit, "day");
    assert.equal(h.from, "2026-11-18");
    assert.equal(h.bars.length, 7);
    assert.deepEqual(h.bars.map((b) => b.kcal), [0, 0, 0, 0, 1800, 0, 1200]);
    assert.deepEqual(h.days.map((d) => d.date), ["2026-11-24", "2026-11-22"], "neueste zuerst, „alt“ liegt davor");
    assert.equal(h.avg.kcal, 1500);
    assert.deepEqual(h.top, [["Linsen-Bolognese", 2], ["Rösti", 1]]);
  });

  it("1 Jahr: ein Balken pro Woche (Montag bis Sonntag) mit Ø pro erfasstem Tag", () => {
    const entries = [entry("mo", "2026-11-23", 2000), entry("di", "2026-11-24", 1000), entry("so", "2026-11-22", 1500), entry("vorjahr", "2025-11-26", 1700)];
    const h = historySummary(entries, 365, TODAY);
    assert.equal(h.unit, "week");
    assert.equal(h.totalDays, 365);
    assert.ok(h.bars.every((b) => new Date(`${b.start}T12:00:00`).getDay() === 1), "jeder Balken beginnt an einem Montag");
    assert.equal(h.bars.at(-1)?.start, "2026-11-23");
    assert.deepEqual({ logged: h.bars.at(-1)?.logged, kcal: h.bars.at(-1)?.kcal }, { logged: 2, kcal: 1500 });
    assert.deepEqual({ start: h.bars.at(-2)?.start, kcal: h.bars.at(-2)?.kcal }, { start: "2026-11-16", kcal: 1500 });
    assert.equal(h.bars[0]?.kcal, 1700, "erster Balken: Woche mit dem 26.11.2025");
    assert.equal(h.days.length, 4);
  });

  it("Alles: seit dem ersten Eintrag, bei langen Zeiträumen ein Balken pro Monat", () => {
    const entries = [entry("a", "2024-12-31", 2100), entry("b", "2025-01-15", 1900), entry("c", "2025-01-16", 2100), entry("d", TODAY, 1800)];
    const h = historySummary(entries, "all", TODAY);
    assert.equal(h.unit, "month");
    assert.equal(h.from, "2024-12-31");
    assert.equal(h.bars.length, 24, "Dezember 2024 bis November 2026");
    assert.deepEqual(h.bars.slice(0, 2).map((b) => [b.start, b.kcal]), [["2024-12-01", 2100], ["2025-01-01", 2000]]);
    assert.equal(h.days.length, 4);
    assert.equal(h.totalDays, 694);
  });

  it("Alles: kurze Historie pro Tag bzw. Woche, ohne Einträge nur heute", () => {
    assert.equal(historySummary([entry("a", addDays(TODAY, -10), 2000)], "all", TODAY).unit, "day");
    assert.equal(historySummary([entry("a", addDays(TODAY, -100), 2000)], "all", TODAY).unit, "week");
    const empty = historySummary([], "all", TODAY);
    assert.deepEqual([empty.from, empty.to, empty.bars.length, empty.days.length], [TODAY, TODAY, 1, 0]);
    // Einträge mit sehr altem Datum (falsche Uhr) ziehen „Alles“ nicht über Jahrzehnte.
    assert.equal(historySummary([entry("x", "1970-01-01", 100), entry("a", TODAY, 2000)], "all", TODAY).from, TODAY);
  });
});

describe("Ernährungshistorie: Zeitraum der Ansicht (V4.1)", () => {
  it("öffnet ohne gemerkte Wahl mit „Alles“", () => {
    assert.equal(DEFAULT_HISTORY_RANGE, "all");
    assert.equal(readHistoryRange(undefined), "all", "Zustand von vor V4.1 ohne gemerkte Wahl");
  });

  it("behält eine gemerkte Wahl, so wie sie im Zustand steht", () => {
    for (const range of HISTORY_RANGES) assert.equal(readHistoryRange(JSON.parse(JSON.stringify(range))), range);
  });

  it("nimmt Unbekanntes und Unlesbares als „Alles“", () => {
    for (const raw of [null, 0, 14, "7", "alles", {}, [7], Number.NaN]) assert.equal(readHistoryRange(raw), "all", JSON.stringify(raw));
  });
});

const LABELS: CsvLabels = {
  date: "Datum",
  time: "Uhrzeit",
  title: "Gericht",
  kcal: "kcal",
  protein: "Eiweiß (g)",
  carbs: "Kohlenhydrate (g)",
  fat: "Fett (g)",
  source: "Quelle",
  sources: { foto: "Foto", plan: "Plan", manuell: "von Hand", wasser: "Wasser", gewicht: "Gewicht" },
  water: "Wasser (ml)",
  weight: "Gewicht (kg)",
};

describe("Ernährungshistorie: Export und Import", () => {
  it("CSV für Excel: Dezimalkomma mit „;“, Anführungszeichen, keine Formeln, BOM", () => {
    const entries = [
      { ...entry("b", "2026-11-24", 612.44, 'Pasta "al forno"; extra'), time: "19:00" },
      { ...entry("a", "2026-11-24", 450.06, "=HYPERLINK(1)"), time: "08:00", source: "foto" as const },
    ];
    const csv = diaryCsv(entries, LABELS, true);
    assert.ok(csv.startsWith("﻿Datum;Uhrzeit;Gericht;kcal;Eiweiß (g);Kohlenhydrate (g);Fett (g);Quelle;Wasser (ml);Gewicht (kg)\r\n"));
    const lines = csv.slice(1).trimEnd().split("\r\n");
    assert.equal(lines[1], "2026-11-24;08:00;'=HYPERLINK(1);450,1;20;50;10;Foto;;", "nach Uhrzeit sortiert, Formel entschärft");
    assert.equal(lines[2], '2026-11-24;19:00;"Pasta ""al forno""; extra";612,4;20;50;10;Plan;;');
    assert.equal(diaryCsv(entries, LABELS, false).split("\r\n")[1], "2026-11-24,08:00,'=HYPERLINK(1),450.1,20,50,10,Foto,,");
    assert.equal(backupFileName(TODAY, "csv"), "FoodTracker-Historie-2026-11-24.csv");
  });

  it("JSON-Sicherung: wieder importieren ohne Duplikate, Gelöschtes bleibt gelöscht", () => {
    let phone = addEntry(emptyDiary(), entry("a", "2026-11-23", 500), new Date("2026-11-23T10:00:00Z"));
    phone = addEntry(phone, entry("b", "2026-11-24", 700), new Date("2026-11-24T10:00:00Z"));
    phone = addEntry(phone, entry("c", "2026-11-24", 300), new Date("2026-11-24T11:00:00Z"));
    phone = removeEntry(phone, "c", new Date("2026-11-24T12:00:00Z"));
    const file = diaryJson(phone, new Date("2026-11-24T13:00:00Z"));
    assert.ok(JSON.parse(file).exportedAt === "2026-11-24T13:00:00.000Z");

    // Neues Gerät ohne Server und Konto: alles kommt zurück, die Löschmarke von c auch.
    const restored = importDiaryJson(emptyDiary(), file);
    assert.ok(restored.ok);
    assert.deepEqual([restored.added, restored.updated, restored.unchanged], [2, 0, 0]);
    assert.deepEqual(restored.state.entries, phone.entries);
    assert.deepEqual(restored.state.deleted, phone.deleted);
    assert.deepEqual([...restored.state.pending].sort(), ["a", "b", "c"], "geht bei Gelegenheit auch auf den Server");

    // Noch einmal importieren: nichts doppelt.
    const again = importDiaryJson(restored.state, file);
    assert.ok(again.ok);
    assert.deepEqual([again.added, again.updated, again.unchanged], [0, 0, 2]);
    assert.equal(again.state.entries.length, 2);

    // Nach dem Export gelöscht: die alte Sicherung bringt den Eintrag nicht zurück; Fehlendes wird nicht gelöscht.
    const later = removeEntry(addEntry(phone, entry("d", "2026-11-25", 900), new Date("2026-11-25T08:00:00Z")), "a", new Date("2026-11-25T09:00:00Z"));
    const merged = importDiaryJson(later, file);
    assert.ok(merged.ok);
    assert.deepEqual(merged.state.entries.map((e) => e.id), ["b", "d"]);
  });

  it("nimmt auch eine reine Liste von Einträgen und meldet falsche Dateien", () => {
    const list = importDiaryJson(emptyDiary(), JSON.stringify([entry("x", "2026-11-24", 400), { kaputt: true }]));
    assert.ok(list.ok && list.added === 1);
    const results = [importDiaryJson(emptyDiary(), "kein json"), importDiaryJson(emptyDiary(), '{"name":"anderes"}'), importDiaryJson(emptyDiary(), "[1,2,3]")];
    assert.deepEqual(results.map((r) => (r.ok ? "ok" : r.error)), ["not_json", "not_backup", "not_backup"]);
    const bom = importDiaryJson(emptyDiary() as DiaryState, `﻿${diaryJson(emptyDiary())}`);
    assert.ok(bom.ok && bom.added === 0);
  });
});

describe("Ernährungshistorie: Wasser ist keine Mahlzeit (V5.5)", () => {
  const water = (id: string, date: string, ml = 500): DiaryEntry => ({ ...waterEntry(id, date, "09:00", ml), updatedAt: `${date}T08:00:00.000Z` });

  it("zählt Gläser nicht bei Kalorien, erfassten Tagen und häufigsten Gerichten", () => {
    const entries = [entry("a", "2026-11-24", 1800), water("w1", "2026-11-24"), water("w2", "2026-11-23"), water("w3", "2026-11-23")];
    const h = historySummary(entries, 7, TODAY);
    assert.deepEqual(h.days.map((d) => d.date), ["2026-11-24"]);
    assert.deepEqual(h.days[0]?.entries.map((e) => e.id), ["a"]);
    assert.equal(h.avg.kcal, 1800, "ein Tag nur mit Wasser zieht den Durchschnitt nicht nach unten");
    assert.deepEqual(h.top, [["Linsen-Bolognese", 1]]);
    assert.deepEqual(h.bars.map((b) => b.logged), [0, 0, 0, 0, 0, 0, 1]);
    // Wo „Alles“ beginnt, steht seit V5.5 Teil 3 unten: mit dem ersten Eintrag, auch einem Glas.
  });

  it("CSV: Gläser als eigene Zeilen mit der Menge in der Spalte „Wasser (ml)“", () => {
    const csv = diaryCsv([entry("a", "2026-11-24", 500), water("w", "2026-11-24", 330)], LABELS, true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    assert.equal(lines[1], "2026-11-24;09:00;💧 330 ml;0;0;0;0;Wasser;330;");
    assert.equal(lines[2], "2026-11-24;12:30;Linsen-Bolognese;500;20;50;10;Plan;;");
  });

  it("JSON-Sicherung: Gläser kommen mit ihrer Menge zurück", () => {
    const phone = addEntry(addEntry(emptyDiary(), entry("a", "2026-11-24", 500)), water("w", "2026-11-24", 330));
    const restored = importDiaryJson(emptyDiary(), diaryJson(phone));
    assert.ok(restored.ok);
    assert.deepEqual(restored.state.entries, phone.entries);
    assert.equal(restored.state.entries.find((e) => e.id === "w")?.water, 330);
  });
});

describe("Ernährungshistorie: Wasser je Tag, im Durchschnitt und je Balken (V5.5 Teil 3)", () => {
  const water = (id: string, date: string, ml = 500): DiaryEntry => ({ ...waterEntry(id, date, "09:00", ml), updatedAt: `${date}T08:00:00.000Z` });

  it("nennt je Tag das Wasser und listet auch Tage nur mit Wasser – erfasste Tage bleiben die mit Mahlzeiten", () => {
    const entries = [entry("a", "2026-11-24", 1800), water("w1", "2026-11-24", 750), water("w2", "2026-11-23", 250), water("w3", "2026-11-23", 330), water("vorher", "2026-11-10")];
    const h = historySummary(entries, 7, TODAY);
    assert.deepEqual(h.list.map((d) => [d.date, d.water, d.entries.length]), [["2026-11-24", 750, 1], ["2026-11-23", 580, 0]], "neueste zuerst, nur im Zeitraum");
    assert.deepEqual(h.days.map((d) => [d.date, d.water]), [["2026-11-24", 750]]);
    assert.deepEqual(h.list[1]?.total, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    assert.equal(h.avg.kcal, 1800, "ein Tag nur mit Wasser zieht den Durchschnitt der Kalorien nicht nach unten");
  });

  it("Durchschnitt je Tag mit Wasser: Tage ohne Glas zählen nicht mit", () => {
    const h = historySummary([entry("a", "2026-11-22", 1800), water("w1", "2026-11-24", 2000), water("w2", "2026-11-23", 1000)], 30, TODAY);
    assert.deepEqual(h.water, { days: 2, avg: 1500 });
    assert.deepEqual(historySummary([entry("a", "2026-11-24", 1800)], 7, TODAY).water, { days: 0, avg: 0 });
  });

  it("je Balken: Tage mit Wasser und Ø ml pro Tag mit Wasser – pro Tag wie pro Woche, die Kalorien bleiben", () => {
    const daily = historySummary([water("w1", "2026-11-24", 500), water("w2", "2026-11-24", 500), water("w3", "2026-11-22", 1500)], 7, TODAY);
    assert.deepEqual(
      daily.bars.map((b) => [b.waterDays, b.water]),
      [[0, 0], [0, 0], [0, 0], [0, 0], [1, 1500], [0, 0], [1, 1000]],
    );
    // 1 Jahr: Die Woche ab Montag, 23.11., hat 2 l und 1 l an zwei Tagen – Ø 1,5 l; die Mahlzeit zählt wie bisher.
    const weekly = historySummary([water("w1", "2026-11-24", 1000), water("w2", "2026-11-23", 2000), entry("a", "2026-11-23", 1800)], 365, TODAY);
    const week = weekly.bars.at(-1);
    assert.deepEqual([week?.start, week?.waterDays, week?.water, week?.logged, week?.kcal], ["2026-11-23", 2, 1500, 1, 1800]);
  });

  it("„Alles“ beginnt mit dem ersten Eintrag, auch einem Glas; nur mit Wasser gibt es keinen erfassten Tag", () => {
    assert.equal(historySummary([water("w0", "2026-11-01"), entry("a", "2026-11-24", 1800)], "all", TODAY).from, "2026-11-01");
    const onlyWater = historySummary([water("w0", "2026-11-20")], "all", TODAY);
    assert.deepEqual([onlyWater.from, onlyWater.days.length, onlyWater.list.length, onlyWater.water.days], ["2026-11-20", 0, 1, 1]);
  });
});

describe("Ernährungshistorie: Gewicht ist keine Mahlzeit (V5.6)", () => {
  const weighed = (id: string, date: string, kg = 72.5): DiaryEntry => ({ ...weightEntry(id, date, "07:10", kg), updatedAt: `${date}T06:10:00.000Z` });

  it("zählt das Gewicht nicht bei Kalorien, erfassten Tagen und häufigsten Gerichten", () => {
    const entries = [entry("a", "2026-11-24", 1800), weighed("g1", "2026-11-24"), weighed("g2", "2026-11-23")];
    const h = historySummary(entries, 7, TODAY);
    assert.deepEqual(h.days.map((d) => d.date), ["2026-11-24"]);
    assert.deepEqual(h.days[0]?.entries.map((e) => e.id), ["a"]);
    assert.equal(h.avg.kcal, 1800);
    assert.deepEqual(h.top, [["Linsen-Bolognese", 1]]);
    assert.deepEqual(h.bars.map((b) => b.logged), [0, 0, 0, 0, 0, 0, 1]);
    assert.deepEqual(h.list.map((d) => d.date), ["2026-11-24", "2026-11-23"], "seit V5.6 Teil 2 steht auch ein Tag nur mit Gewicht in der Liste");
  });

  it("CSV: das Gewicht als eigene Zeile in der Spalte „Gewicht“ – in der gewählten Einheit, eine Nachkommastelle", () => {
    const entries = [entry("a", "2026-11-24", 500), weighed("g", "2026-11-24", 72.76)];
    const kg = diaryCsv(entries, LABELS, true).slice(1).trimEnd().split("\r\n");
    assert.equal(kg[1], "2026-11-24;07:10;⚖️ 72.76 kg;0;0;0;0;Gewicht;;72,8");
    assert.equal(kg[2], "2026-11-24;12:30;Linsen-Bolognese;500;20;50;10;Plan;;");
    const lb = diaryCsv(entries, { ...LABELS, weight: "Weight (lb)" }, false, "lb").slice(1).trimEnd().split("\r\n");
    assert.ok(lb[0]!.endsWith(",Weight (lb)"));
    assert.equal(lb[1], "2026-11-24,07:10,⚖️ 72.76 kg,0,0,0,0,Gewicht,,160.4");
  });

  it("JSON-Sicherung: das Gewicht kommt zurück", () => {
    const phone = addEntry(addEntry(emptyDiary(), entry("a", "2026-11-24", 500)), weighed("g", "2026-11-24", 72.76));
    const restored = importDiaryJson(emptyDiary(), diaryJson(phone));
    assert.ok(restored.ok);
    assert.deepEqual(restored.state.entries, phone.entries);
    assert.equal(restored.state.entries.find((e) => e.id === "g")?.weight, 72.76);
  });
});

describe("Ernährungshistorie: Gewicht je Tag, je Balken und im Zeitraum (V5.6 Teil 2)", () => {
  const weighed = (id: string, date: string, kg: number, updatedAt = `${date}T06:10:00.000Z`): DiaryEntry => ({
    ...weightEntry(id, date, "07:10", kg),
    updatedAt,
  });

  it("nennt je Tag das Gewicht und listet auch Tage nur mit Gewicht – erfasste Tage bleiben die mit Mahlzeiten", () => {
    const entries = [entry("a", "2026-11-24", 1800), weighed("g1", "2026-11-24", 72.5), weighed("g2", "2026-11-22", 73.1), weighed("vorher", "2026-11-10", 75)];
    const h = historySummary(entries, 7, TODAY);
    assert.deepEqual(h.list.map((d) => [d.date, d.weight, d.entries.length, d.water]), [["2026-11-24", 72.5, 1, 0], ["2026-11-22", 73.1, 0, 0]], "neueste zuerst, nur im Zeitraum");
    assert.deepEqual(h.days.map((d) => d.date), ["2026-11-24"]);
    assert.equal(historySummary([entry("a", "2026-11-24", 1800)], 7, TODAY).list[0]?.weight, null, "ohne Wiegen kein Gewicht");
  });

  it("zwei Werte am selben Tag (zwei Geräte ohne Verbindung): es gilt der zuletzt eingetragene", () => {
    const entries = [weighed("früh", "2026-11-24", 73, "2026-11-24T06:00:00.000Z"), weighed("später", "2026-11-24", 72.4, "2026-11-24T19:00:00.000Z")];
    const h = historySummary(entries, 7, TODAY);
    assert.deepEqual(h.list.map((d) => [d.date, d.weight]), [["2026-11-24", 72.4]]);
    assert.deepEqual([h.bars.at(-1)?.weightDays, h.bars.at(-1)?.weight], [1, 72.4]);
  });

  it("je Balken: Tage mit Gewicht und Ø kg der Tage mit Gewicht – pro Tag wie pro Woche, Kalorien und Wasser bleiben", () => {
    const daily = historySummary([weighed("g1", "2026-11-24", 72), weighed("g2", "2026-11-22", 73)], 7, TODAY);
    assert.deepEqual(
      daily.bars.map((b) => [b.weightDays, b.weight]),
      [[0, 0], [0, 0], [0, 0], [0, 0], [1, 73], [0, 0], [1, 72]],
    );
    // 1 Jahr: Die Woche ab Montag, 23.11., hat 72 und 73 kg – Ø 72,5 kg; Mahlzeit und Glas zählen wie bisher.
    const water = { ...waterEntry("w", "2026-11-23", "09:00", 500), updatedAt: "2026-11-23T08:00:00.000Z" };
    const weekly = historySummary([weighed("g1", "2026-11-24", 72), weighed("g2", "2026-11-23", 73), entry("a", "2026-11-23", 1800), water], 365, TODAY);
    const week = weekly.bars.at(-1);
    assert.deepEqual([week?.start, week?.weightDays, week?.weight, week?.logged, week?.kcal, week?.waterDays, week?.water], ["2026-11-23", 2, 72.5, 1, 1800, 1, 500]);
  });

  it("im Zeitraum: an wie vielen Tagen gewogen, erster und letzter Wert", () => {
    const entries = [weighed("g1", "2026-11-24", 72.5), weighed("g2", "2026-11-20", 73.1), weighed("g3", "2026-11-22", 72.9), weighed("vorher", "2026-11-10", 75)];
    assert.deepEqual(historySummary(entries, 7, TODAY).weight, {
      days: 3,
      first: { date: "2026-11-20", kg: 73.1 },
      last: { date: "2026-11-24", kg: 72.5 },
    });
    assert.deepEqual(historySummary([entry("a", "2026-11-24", 1800)], 7, TODAY).weight, { days: 0, first: null, last: null });
  });

  it("„Alles“ beginnt mit dem ersten Eintrag, auch einem Wiegen; nur mit Gewicht gibt es keinen erfassten Tag", () => {
    assert.equal(historySummary([weighed("g0", "2026-11-01", 74), entry("a", "2026-11-24", 1800)], "all", TODAY).from, "2026-11-01");
    const onlyWeight = historySummary([weighed("g0", "2026-11-20", 74)], "all", TODAY);
    assert.deepEqual([onlyWeight.from, onlyWeight.days.length, onlyWeight.list.length, onlyWeight.weight.days], ["2026-11-20", 0, 1, 1]);
  });
});
