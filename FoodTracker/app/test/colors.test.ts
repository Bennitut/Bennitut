import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { colors } from "../src/components/colors";

/** Relative Leuchtdichte nach WCAG 2.2 für eine Farbe „#RRGGBB“. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Kontrastverhältnis zweier Farben, z. B. 4.5 für 4,5 : 1. */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe("Farben", () => {
  it("rechnet den Kontrast wie WCAG", () => {
    assert.equal(contrast("#000000", "#FFFFFF"), 21);
    assert.equal(contrast("#777777", "#777777"), 1);
    assert.ok(Math.abs(contrast("#767676", "#FFFFFF") - 4.54) < 0.01);
  });

  it("hat für Orange als Textfarbe mindestens 4,5 : 1 – auf Karten, Hellorange und dem Hintergrund", () => {
    // `warning` färbt Text: „⚠️ bald verbrauchen“, Resthaltbarkeit im Vorrat, Hinweise im Plan, Abzeichen auf `accentTint`.
    for (const [name, background] of Object.entries({ card: colors.card, accentTint: colors.accentTint, background: colors.background })) {
      const ratio = contrast(colors.warning, background);
      assert.ok(ratio >= 4.5, `warning auf ${name}: ${ratio.toFixed(2)} : 1`);
    }
  });
});
