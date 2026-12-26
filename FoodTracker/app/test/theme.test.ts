import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { palettes } from "../src/components/colors";
import { THEME_PREFERENCES, browserBarColor, isThemePreference, resolveScheme, themeColorContent, type ThemePreference } from "../src/lib/theme";

describe("Farbschema", () => {
  it("folgt mit „Automatisch“ dem Gerät", () => {
    assert.equal(resolveScheme("auto", "dark"), "dark");
    assert.equal(resolveScheme("auto", "light"), "light");
  });

  it("nimmt hell, solange das Gerät nichts meldet (ältere Geräte, Browser ohne prefers-color-scheme)", () => {
    assert.equal(resolveScheme("auto", null), "light");
    assert.equal(resolveScheme("auto", undefined), "light");
    assert.equal(resolveScheme("auto", "unspecified"), "light");
  });

  it("bleibt bei „Hell“ und „Dunkel“, egal was das Gerät meldet", () => {
    for (const device of ["light", "dark", null, undefined, "unspecified"] as const) {
      assert.equal(resolveScheme("light", device), "light");
      assert.equal(resolveScheme("dark", device), "dark");
    }
  });

  it("kennt genau die drei Einstellungen, „Automatisch“ zuerst", () => {
    assert.deepEqual(THEME_PREFERENCES, ["auto", "light", "dark"]);
    for (const preference of THEME_PREFERENCES) assert.ok(isThemePreference(preference));
    for (const other of ["", "system", "Dark", null, undefined, 1, {}]) assert.equal(isThemePreference(other), false);
  });

  it("nimmt eine unbekannte Einstellung (z. B. aus beschädigtem Speicher) wie „Automatisch“", () => {
    // Sonst gäbe es zu „lila“ kein Farbschema, und die App fiele beim Start aus.
    for (const broken of ["lila", "", null, undefined, 1] as unknown as ThemePreference[]) {
      assert.equal(resolveScheme(broken, "dark"), "dark");
      assert.equal(resolveScheme(broken, "light"), "light");
    }
  });
});

describe("Browserleiste (meta theme-color)", () => {
  it("hat hell das Grün aus app.json und dunkel den Hintergrund wie in index.html", () => {
    // test/colors.test.ts prüft, dass app.json (web.themeColor) und index.html genau diese Farben nennen.
    assert.equal(browserBarColor("light"), palettes.light.primary);
    assert.equal(browserBarColor("dark"), palettes.dark.background);
  });

  it("bleibt mit „Automatisch“ wie in index.html und nimmt sonst die Farbe der Wahl", () => {
    // index.html hat zwei Angaben: ohne media (hell) und mit media="(prefers-color-scheme: dark)". Weicht die Wahl vom
    // Gerät ab, gälte sonst die des Geräts – z. B. eine grüne Leiste über der dunklen App.
    for (const original of [palettes.light.primary, palettes.dark.background]) {
      assert.equal(themeColorContent("auto", original), original);
      assert.equal(themeColorContent("light", original), palettes.light.primary);
      assert.equal(themeColorContent("dark", original), palettes.dark.background);
    }
  });
});
