import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addTime, tapTimer, timerLeft, timerState } from "../src/lib/cooking";
import { CookTimers } from "../src/lib/cookTimers";

// V5.1 Teil 3: Die Timer des Kochmodus gehören der ganzen App. Sie laufen weiter, wenn man den Kochmodus verlässt (etwa
// zurück ins Rezept), sind beim Zurückkommen wieder da und klingeln, solange die App offen ist. Ein abgelaufener Timer
// klingelt sofort, dann alle 10 Sekunden wieder, bis man ihn beendet oder verlängert – höchstens eine Minute lang.

const T0 = 1_000_000;
const fiveMinutes = { id: "0:0", step: 0, seconds: 300 };
const oneMinute = { id: "1:0", step: 1, seconds: 60 };

/** Wann die Uhr (alle halbe Sekunde) zwischen `from` und `to` klingelt – als Abstand zu `from`. */
function ringsBetween(board: CookTimers, from: number, to: number): number[] {
  const rings: number[] = [];
  for (let now = from; now <= to; now += 500) if (board.tick(now)) rings.push(now - from);
  return rings;
}

describe("Kochmodus: Timer für die ganze App", () => {
  it("merkt sich die Timer je Rezept – nach dem Verlassen des Kochmodus sind sie wieder da", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, fiveMinutes, now));
    board.change("linsen_bolognese", T0 + 1_000, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.deepEqual(board.list("porridge_beeren").map((t) => t.id), ["0:0"]);
    assert.deepEqual(board.list("linsen_bolognese").map((t) => t.id), ["1:0"]);
    assert.deepEqual(board.list("pancakes"), []);
    assert.equal(timerLeft(board.list("porridge_beeren")[0]!, T0 + 100_000), 200_000);
  });

  it("nimmt für die Anzeige die Zeit des letzten Tipps bzw. der Uhr", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, fiveMinutes, now));
    assert.equal(board.now, T0);
    assert.equal(timerLeft(board.list("porridge_beeren")[0]!, board.now), 300_000);
    board.tick(T0 + 1_500);
    assert.equal(board.now, T0 + 1_500);
  });

  it("klingelt sofort, wenn ein Timer abläuft – auch für ein anderes Rezept als das offene", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, fiveMinutes, now));
    board.change("linsen_bolognese", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(board.tick(T0 + 59_500), false);
    assert.equal(board.tick(T0 + 60_000), true);
    assert.equal(board.tick(T0 + 60_500), false);
    assert.equal(board.tick(T0 + 300_000), true);
  });

  it("klingelt alle 10 Sekunden wieder, solange der abgelaufene Timer nicht beendet ist – höchstens eine Minute lang", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.deepEqual(ringsBetween(board, T0 + 60_000, T0 + 200_000), [0, 10_000, 20_000, 30_000, 40_000, 50_000]);
    // Er bleibt als abgelaufen stehen, bis man ihn beendet.
    assert.equal(timerState(board.list("porridge_beeren")[0]!, T0 + 200_000), "done");
  });

  it("hört auf zu klingeln, sobald man den abgelaufenen Timer beendet", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(board.tick(T0 + 60_000), true);
    board.change("porridge_beeren", T0 + 62_000, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.deepEqual(board.list("porridge_beeren"), []);
    assert.deepEqual(ringsBetween(board, T0 + 62_500, T0 + 200_000), []);
  });

  it("hört nach „+1 Min.“ auf einen abgelaufenen Timer auf und klingelt erst wieder, wenn die Minute um ist", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(board.tick(T0 + 60_000), true);
    // „+1 Min.“ nach dem Ablauf: läuft wieder eine Minute, bis dahin Ruhe.
    board.change("porridge_beeren", T0 + 65_000, (timers, now) => addTime(timers, "1:0", 60, now));
    assert.deepEqual(ringsBetween(board, T0 + 65_500, T0 + 125_000), [59_500]);
  });

  it("klingelt einmal, wenn der Timer abgelaufen ist, während die App im Hintergrund war – ohne Wiederholung", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    // Die Uhr stand fünf Minuten (Handy gesperrt, Tab im Hintergrund).
    assert.deepEqual(ringsBetween(board, T0 + 360_000, T0 + 500_000), [0]);
  });

  it("klingelt nicht für laufende oder angehaltene Timer", () => {
    const board = new CookTimers();
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    board.change("porridge_beeren", T0 + 30_000, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(timerState(board.list("porridge_beeren")[0]!, T0 + 30_000), "paused");
    assert.deepEqual(ringsBetween(board, T0 + 30_500, T0 + 400_000), []);
  });

  it("braucht die Uhr nur, solange es Timer gibt", () => {
    const board = new CookTimers();
    assert.equal(board.active, false);
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(board.active, true);
    board.change("porridge_beeren", T0 + 70_000, (timers, now) => tapTimer(timers, oneMinute, now));
    assert.equal(board.active, false);
  });

  it("sagt Bescheid, wenn sich etwas ändert – mit jedem Tick der Uhr, damit die Anzeige mitzählt", () => {
    const board = new CookTimers();
    let calls = 0;
    const versions: number[] = [];
    const stop = board.subscribe(() => {
      calls++;
      versions.push(board.version);
    });
    board.change("porridge_beeren", T0, (timers, now) => tapTimer(timers, oneMinute, now));
    board.tick(T0 + 500);
    assert.equal(calls, 2);
    assert.equal(new Set(versions).size, 2);
    stop();
    board.tick(T0 + 1_000);
    assert.equal(calls, 2);
  });
});
