import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { CATEGORY_COLORS, SCHEMES, palettes, type Palette } from "../src/components/colors";

/** Rot, Grün, Blau (0–255) und Deckkraft (0–1) aus „#RRGGBB“ oder „rgba(r, g, b, a)“. */
function channels(color: string): [number, number, number, number] {
  const hex = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(color);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
  const rgba = /^rgba\((\d+), ?(\d+), ?(\d+), ?(0(?:\.\d+)?|1)\)$/.exec(color);
  if (rgba) return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
  throw new Error(`Keine Farbe im erwarteten Format: ${color}`);
}

/** Wie der Bildschirm eine halb durchsichtige Farbe über einer deckenden zeigt. */
function over(color: string, background: string): [number, number, number] {
  const [r, g, b, a] = channels(color);
  const [br, bg, bb] = channels(background);
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];
}

/** Relative Leuchtdichte nach WCAG 2.2. */
function luminance([r, g, b]: [number, number, number]): number {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!;
}

/** Kontrastverhältnis von Schrift auf Hintergrund, z. B. 4.5 für 4,5 : 1 (Schrift darf halb durchsichtig sein). */
function contrast(text: string, background: string): number {
  const [light, dark] = [luminance(over(text, background)), luminance(over(background, background))].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

type Key = keyof Palette;

/**
 * Wo Schrift auf welchem Hintergrund steht – jede Kombination braucht nach WCAG 2.2 (AA, 1.4.3) mindestens 4,5 : 1.
 * Fette 15 px zählen noch als kleiner Text, deshalb gilt das auch für Knöpfe und Abzeichen.
 */
const TEXT_ON: [Key, Key[]][] = [
  // Fließtext und Überschriften auf Seite, Karten, Eingabefeldern und allen Farbtönen der Karten.
  ["text", ["background", "card", "input", "selected", "accentTint", "dangerTint", "violetTint", "yellowTint"]],
  ["muted", ["background", "card", "input", "selected", "accentTint", "dangerTint", "violetTint", "yellowTint"]],
  // Grün als Schrift: Links, aktive Tab-Beschriftung, Abzeichen und Zweitknöpfe auf `selected`.
  ["primary", ["background", "card", "input", "selected"]],
  // Schrift auf grünen und roten Knöpfen und gewählten Chips.
  ["primaryText", ["primary", "danger"]],
  ["warning", ["background", "card", "accentTint"]],
  ["danger", ["background", "card", "input", "dangerTint"]],
  // Hauptkarte („Heute“, Einkauf): Text und halb durchsichtiger Zusatz.
  ["onHero", ["hero"]],
  ["onHeroMuted", ["hero"]],
  // Kacheln im Plan: Kalorien in Violett auf ihrem Farbton (Preis und Mahlzeiten stehen oben bei warning und primary).
  ["violet", ["card", "violetTint"]],
];

describe("Farben", () => {
  it("rechnet den Kontrast wie WCAG", () => {
    assert.equal(contrast("#000000", "#FFFFFF"), 21);
    assert.equal(contrast("#777777", "#777777"), 1);
    assert.ok(Math.abs(contrast("#767676", "#FFFFFF") - 4.54) < 0.01);
    // Halb durchsichtiges Weiß auf Schwarz wirkt wie Grau.
    assert.ok(Math.abs(contrast("rgba(255, 255, 255, 0.5)", "#000000") - contrast("#808080", "#000000")) < 0.05);
  });

  it("hat hell und dunkel dieselben Farben, jede als #RRGGBB oder rgba(…)", () => {
    assert.deepEqual(SCHEMES, ["light", "dark"]);
    const keys = Object.keys(palettes.light).sort();
    assert.deepEqual(Object.keys(palettes.dark).sort(), keys);
    assert.deepEqual(Object.keys(CATEGORY_COLORS.dark).sort(), Object.keys(CATEGORY_COLORS.light).sort());
    for (const scheme of SCHEMES) {
      for (const [name, color] of Object.entries(palettes[scheme])) assert.doesNotThrow(() => channels(color), `${scheme}.${name}`);
      for (const [name, { tint, color }] of Object.entries(CATEGORY_COLORS[scheme])) {
        assert.doesNotThrow(() => channels(tint), `${scheme}.${name}.tint`);
        assert.doesNotThrow(() => channels(color), `${scheme}.${name}.color`);
      }
    }
  });

  it("ist im dunklen Schema wirklich dunkel: dunkle Flächen, helle Schrift", () => {
    for (const surface of ["background", "card", "input", "selected", "hero"] as const) {
      assert.ok(luminance(over(palettes.dark[surface], palettes.dark.background)) < 0.1, `dark.${surface}`);
    }
    for (const surface of ["background", "card", "input", "selected"] as const) {
      assert.ok(luminance(over(palettes.light[surface], palettes.light.background)) > 0.8, `light.${surface}`);
    }
    assert.ok(luminance(over(palettes.dark.text, palettes.dark.background)) > 0.7);
    assert.ok(luminance(over(palettes.light.text, palettes.light.background)) < 0.05);
  });

  it("hat für Schrift in beiden Schemata mindestens 4,5 : 1 (WCAG AA)", () => {
    const failures: string[] = [];
    for (const scheme of SCHEMES) {
      const c = palettes[scheme];
      for (const [text, backgrounds] of TEXT_ON) {
        for (const background of backgrounds) {
          const ratio = contrast(c[text], c[background]);
          if (ratio < 4.5) failures.push(`${scheme}: ${text} auf ${background} ${ratio.toFixed(2)} : 1`);
        }
      }
    }
    assert.deepEqual(failures, []);
  });

  it("hat auf den Kacheln der Hauptkarte („Heute“: Eiweiß, Kohlenhydrate, Fett) genug Kontrast", () => {
    for (const scheme of SCHEMES) {
      const c = palettes[scheme];
      const tile = `#${over(c.heroTile, c.hero)
        .map((v) => Math.round(v).toString(16).padStart(2, "0"))
        .join("")}`;
      for (const text of ["onHero", "onHeroMuted"] as const) {
        const ratio = contrast(c[text], tile);
        assert.ok(ratio >= 4.5, `${scheme}: ${text} auf heroTile ${ratio.toFixed(2)} : 1`);
      }
    }
  });

  it("hat für die Farben der Zutatenkategorien auf Karten mindestens 4,5 : 1 (Preise im Einkauf, Mengen im Vorrat)", () => {
    const failures: string[] = [];
    for (const scheme of SCHEMES) {
      for (const [category, { color }] of Object.entries(CATEGORY_COLORS[scheme])) {
        const ratio = contrast(color, palettes[scheme].card);
        if (ratio < 4.5) failures.push(`${scheme}: ${category} ${ratio.toFixed(2)} : 1`);
      }
    }
    assert.deepEqual(failures, []);
  });

  it("zeigt volle Sterne der Bewertung mit mindestens 3 : 1 auf der Karte (WCAG 1.4.11, Grafik statt Schrift)", () => {
    for (const scheme of SCHEMES) {
      const c = palettes[scheme];
      assert.ok(contrast(c.star, c.card) >= 3, `${scheme}: star auf card ${contrast(c.star, c.card).toFixed(2)} : 1`);
    }
  });

  it("zeigt den Fortschritt beim Wasser mit mindestens 3 : 1 auf der Karte und dem leeren Balken (WCAG 1.4.11)", () => {
    for (const scheme of SCHEMES) {
      const c = palettes[scheme];
      for (const surface of ["card", "border"] as const) {
        assert.ok(contrast(c.water, c[surface]) >= 3, `${scheme}: water auf ${surface} ${contrast(c.water, c[surface]).toFixed(2)} : 1`);
      }
      // Hinter dem Symbol der Karte nur das Emoji – der Farbton muss sich aber von der Karte abheben.
      assert.notEqual(c.waterTint, c.card, scheme);
    }
  });

  it("folgt dem Gerät und nimmt in app.json, Web-Manifest und index.html dieselben Farben wie die App", () => {
    const app = path.resolve(__dirname, "..");
    const config = JSON.parse(readFileSync(path.join(app, "app.json"), "utf8")) as { expo: { userInterfaceStyle: string; web: { themeColor: string } } };
    // Ohne "automatic" meldet iOS der App immer „hell“, auch wenn das iPhone dunkel eingestellt ist.
    assert.equal(config.expo.userInterfaceStyle, "automatic");
    assert.equal(config.expo.web.themeColor, palettes.light.primary);
    const manifest = JSON.parse(readFileSync(path.join(app, "public", "manifest.json"), "utf8")) as { theme_color: string; background_color: string };
    assert.equal(manifest.theme_color, palettes.light.primary);
    assert.equal(manifest.background_color, palettes.light.background);
    const html = readFileSync(path.join(app, "public", "index.html"), "utf8");
    assert.ok(html.includes('<meta name="color-scheme" content="light dark" />'));
    assert.ok(html.includes(`<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${palettes.dark.background}" />`));
  });

  it("trägt Farben nur in components/colors.ts ein – Bildschirme und Komponenten nehmen sie aus dem Farbschema", () => {
    const src = path.resolve(__dirname, "../src");
    const own = path.join(src, "components", "colors.ts");
    const literal = /["'`](?:#[0-9A-Fa-f]{3,8}|rgba?\([^)]*\)|(?:white|black|red|green|blue|gray|grey|orange|yellow|purple)\b)["'`]/;
    const found: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.tsx?$/.test(entry.name) && file !== own) {
          readFileSync(file, "utf8")
            .split("\n")
            .forEach((line, i) => {
              if (literal.test(line)) found.push(`${path.relative(src, file)}:${i + 1}: ${line.trim()}`);
            });
        }
      }
    };
    walk(src);
    assert.deepEqual(found, []);
  });
});
