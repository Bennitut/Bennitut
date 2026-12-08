// Welches Farbschema die App zeigt – ohne react-native, damit es die Tests prüfen können (test/theme.test.ts).
import type { ColorScheme } from "../components/colors";

/** Einstellung unter 👤 Profil: „Automatisch“ folgt dem Gerät (iPhone, Android, Browser über prefers-color-scheme). */
export const THEME_PREFERENCES = ["auto", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Schema aus Einstellung und Gerät. `device` ist, was `useColorScheme()` meldet: "light", "dark", "unspecified"
 * (React Native ab 0.82, vorher null) oder gar nichts – dann hell, wie bisher.
 */
export function resolveScheme(preference: ThemePreference, device: string | null | undefined): ColorScheme {
  if (preference !== "auto") return preference;
  return device === "dark" ? "dark" : "light";
}
