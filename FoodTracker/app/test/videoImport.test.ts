import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_DURATION_MS, FRAME_COUNT, fitWithin, formatDuration, frameTimes, pickedDurationMs } from "../src/lib/videoImport";

describe("Video beim Rezept-Import", () => {
  it("verteilt die Einzelbilder gleichmäßig, ohne Anfang und Ende", () => {
    assert.deepEqual(frameTimes(70_000), [10_000, 20_000, 30_000, 40_000, 50_000, 60_000]);
    assert.equal(frameTimes(30_000).length, FRAME_COUNT);
    assert.deepEqual(frameTimes(4_000, 3), [1_000, 2_000, 3_000]);
    for (const t of frameTimes(15_000)) assert.ok(t > 0 && t < 15_000);
  });

  it("nimmt ohne bekannte Dauer die ersten 60 Sekunden", () => {
    const expected = frameTimes(DEFAULT_DURATION_MS);
    assert.deepEqual(frameTimes(null), expected);
    assert.deepEqual(frameTimes(undefined), expected);
    assert.deepEqual(frameTimes(0), expected);
    assert.deepEqual(frameTimes(Number.POSITIVE_INFINITY), expected);
    assert.deepEqual(frameTimes(Number.NaN), expected);
  });

  it("verkleinert Einzelbilder auf höchstens 1280 Pixel an der langen Seite, nie größer", () => {
    assert.deepEqual(fitWithin(1080, 1920), { width: 720, height: 1280 });
    assert.deepEqual(fitWithin(3840, 2160), { width: 1280, height: 720 });
    assert.deepEqual(fitWithin(640, 360), { width: 640, height: 360 });
    assert.deepEqual(fitWithin(1000, 1000, 500), { width: 500, height: 500 });
    assert.deepEqual(fitWithin(0, 0), { width: 1, height: 1 });
  });

  it("rechnet die Dauer aus der Auswahl in Millisekunden – im Browser kommt sie in Sekunden", () => {
    assert.equal(pickedDurationMs(42_500, false), 42_500);
    assert.equal(pickedDurationMs(42.5, true), 42_500);
    assert.equal(pickedDurationMs(null, false), null);
    assert.equal(pickedDurationMs(undefined, true), null);
    assert.equal(pickedDurationMs(0, true), null);
    assert.equal(pickedDurationMs(Number.POSITIVE_INFINITY, true), null);
  });

  it("zeigt die Dauer als Minuten und Sekunden", () => {
    assert.equal(formatDuration(42_000), "0:42");
    assert.equal(formatDuration(59_600), "1:00");
    assert.equal(formatDuration(725_000), "12:05");
    assert.equal(formatDuration(3_723_000), "1:02:03");
    assert.equal(formatDuration(-5), "0:00");
  });
});
