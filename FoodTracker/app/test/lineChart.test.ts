import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lineChart } from "../src/lib/lineChart";

// Linie für die Kurve des Gewichts in der Ernährungshistorie (V5.6 Teil 2): ohne SVG, aus Punkten und gedrehten
// Strichen, damit sie in Expo Go und im Browser gleich aussieht. Je Balken der Historie ein Platz; Lücken ohne Wert
// überspringt die Linie.
describe("Linie: Punkte und Striche", () => {
  const size = { width: 200, height: 100 };
  const axis = { lo: 71, hi: 73 };

  it("Punkte in der Mitte ihres Platzes, oben der höchste Wert der Achse, unten der niedrigste – mit Abstand zum Rand", () => {
    // 200 px breit, 4 px Abstand links und rechts: vier Plätze zu 48 px.
    const { points } = lineChart([null, 72, 71, 73], size, axis, 4);
    assert.deepEqual(points, [
      { index: 1, x: 76, y: 50 },
      { index: 2, x: 124, y: 96 },
      { index: 3, x: 172, y: 4 },
    ]);
  });

  it("auch bei sehr vielen Plätzen bleibt jeder Punkt ganz in der Fläche", () => {
    const { points } = lineChart(Array.from({ length: 400 }, (_, i) => 71 + (i % 3)), size, axis, 4);
    assert.ok(points.every((p) => p.x >= 4 && p.x <= 196 && p.y >= 4 && p.y <= 96));
  });

  it("Striche verbinden aufeinanderfolgende Punkte über Lücken hinweg: Mitte, Länge und Winkel", () => {
    const { segments } = lineChart([72, null, null, 73], size, axis, 4);
    assert.equal(segments.length, 1);
    const [line] = segments;
    assert.equal(line!.cx, 100);
    assert.equal(line!.cy, 27);
    assert.equal(line!.length, Math.hypot(144, -46));
    assert.equal(line!.angle, Math.atan2(-46, 144));
  });

  it("ein Wert: ein Punkt ohne Strich; ohne Breite oder ohne Werte nichts", () => {
    assert.deepEqual(lineChart([null, 72], size, axis, 4), { points: [{ index: 1, x: 148, y: 50 }], segments: [] });
    assert.deepEqual(lineChart([72, 73], { width: 0, height: 100 }, axis, 4), { points: [], segments: [] });
    assert.deepEqual(lineChart([null, null], size, axis, 4), { points: [], segments: [] });
  });

  it("flache Achse: Punkte auf halber Höhe", () => {
    assert.deepEqual(lineChart([72], size, { lo: 72, hi: 72 }, 4).points, [{ index: 0, x: 100, y: 50 }]);
  });
});
