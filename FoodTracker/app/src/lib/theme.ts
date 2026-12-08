// Welches Farbschema die App zeigt – ohne react-native, damit es die Tests prüfen können (test/theme.test.ts).
import { palettes, type ColorScheme } from "../components/colors";

/** Einstellung unter 👤 Profil: „Automatisch“ folgt dem Gerät (iPhone, Android, Browser über prefers-color-scheme). */
export const THEME_PREFERENCES = ["auto", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Schema aus Einstellung und Gerät. `device` ist, was `useColorScheme()` meldet: "light", "dark", "unspecified"
 * (React Native ab 0.82, vorher null) oder gar nichts – dann hell, wie bisher. Eine unbekannte Einstellung (etwa aus
 * beschädigtem Speicher) gilt als „Automatisch“.
 */
export function resolveScheme(preference: ThemePreference, device: string | null | undefined): ColorScheme {
  if (preference === "light" || preference === "dark") return preference;
  return device === "dark" ? "dark" : "light";
}

/** Farbe der Browserleiste je Schema – wie in app.json (`web.themeColor`) bzw. index.html (test/colors.test.ts). */
export function browserBarColor(scheme: ColorScheme): string {
  return scheme === "dark" ? palettes.dark.background : palettes.light.primary;
}

/**
 * Inhalt einer `<meta name="theme-color">` aus index.html: Mit „Automatisch“ bleibt die Angabe, wie sie ist (je nach
 * Gerät hell oder dunkel); bei „Hell“ oder „Dunkel“ die Farbe der Wahl, damit über der dunklen App keine grüne Leiste
 * steht und umgekehrt.
 */
export function themeColorContent(preference: ThemePreference, original: string): string {
  return preference === "light" || preference === "dark" ? browserBarColor(preference) : original;
}
