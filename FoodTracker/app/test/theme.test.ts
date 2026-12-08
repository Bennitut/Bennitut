import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { THEME_PREFERENCES, isThemePreference, resolveScheme } from "../src/lib/theme";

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
});
