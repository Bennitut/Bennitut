import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import * as SystemUI from "expo-system-ui";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { Appearance, Platform, StyleSheet, useColorScheme, type ViewStyle } from "react-native";
import { isThemePreference, resolveScheme, themeColorContent, type ThemePreference } from "../lib/theme";
import { CATEGORY_COLORS, palettes, type ColorScheme, type Palette } from "./colors";

/** Gemeinsame Stile der Bildschirme – je Farbschema einmal angelegt (react-native-web macht daraus CSS-Klassen). */
function createStyles(scheme: ColorScheme) {
  const c = palettes[scheme];
  /** Weicher Schatten für Karten (iOS/Web) bzw. Elevation (Android). Im Dunkeln heben sich Karten vor allem durch ihre Farbe ab. */
  const shadow: ViewStyle = Platform.select({
    android: { elevation: 2 },
    default: { shadowColor: c.shadow, shadowOpacity: scheme === "dark" ? 0.35 : 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  }) as ViewStyle;
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    screenContent: { padding: 16, gap: 14, paddingBottom: 48 },
    card: { backgroundColor: c.card, borderRadius: 20, padding: 18, gap: 10, ...shadow },
    cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
    cardTitle: { fontSize: 18, fontWeight: "700", color: c.text },
    text: { fontSize: 15, color: c.text },
    heading: { fontSize: 30, fontWeight: "800", color: c.text },
    muted: { fontSize: 13, color: c.muted },
    error: { fontSize: 14, color: c.danger },
    warning: { fontSize: 13, color: c.warning },
    link: { color: c.primary, textDecorationLine: "underline" },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    button: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 18, alignItems: "center" },
    buttonPrimary: { backgroundColor: c.primary },
    buttonSecondary: { backgroundColor: c.selected },
    buttonDanger: { backgroundColor: c.danger },
    buttonText: { fontSize: 15, fontWeight: "700" },
    input: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      color: c.text,
      backgroundColor: c.input,
    },
    chip: { borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
    chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
    chipText: { fontSize: 14, color: c.text, fontWeight: "500" },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    label: { fontSize: 14, fontWeight: "700", color: c.text },
    progressTrack: { height: 12, borderRadius: 6, backgroundColor: c.border, overflow: "hidden" },
    progressFill: { height: 12, borderRadius: 6 },
    heroText: { color: c.onHero, fontSize: 15 },
    heroMuted: { color: c.onHeroMuted, fontSize: 13 },
    heroHeading: { color: c.onHero, fontSize: 32, fontWeight: "800" },
    /** Dunkler Hintergrund hinter einem Dialog (Modal), der Dialog selbst ist eine Karte. */
    backdrop: { flex: 1, backgroundColor: c.backdrop, justifyContent: "center" },
  });
}

/** React Navigation (Kopfzeilen, Tab-Leiste, Hintergrund beim Wechseln der Seiten) in den Farben der App. */
function navigationTheme(scheme: ColorScheme, c: Palette): Theme {
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return { ...base, colors: { ...base.colors, primary: c.primary, background: c.background, card: c.card, text: c.text, border: c.border, notification: c.danger } };
}

function createTheme(scheme: ColorScheme) {
  const colors = palettes[scheme];
  return { scheme, colors, styles: createStyles(scheme), categories: CATEGORY_COLORS[scheme], navigation: navigationTheme(scheme, colors) };
}

const THEMES = { light: createTheme("light"), dark: createTheme("dark") };

export type AppTheme = (typeof THEMES)[ColorScheme];

const ThemeContext = createContext<AppTheme>(THEMES.light);

/**
 * Farbschema für alles darunter. „Automatisch“ folgt dem Gerät und wechselt mit, sobald es sich ändert
 * (`useColorScheme`; iOS meldet „dunkel“ nur mit `userInterfaceStyle: "automatic"` in app.json). „Hell“ und „Dunkel“
 * gelten unabhängig vom Gerät – am Handy über `Appearance.setColorScheme` auch für Tastatur und Systemdialoge, im
 * Browser auch für Bildlaufleisten und die Farbe der Browserleiste.
 */
export function AppThemeProvider({ preference = "auto", children }: { preference?: ThemePreference; children: ReactNode }) {
  // Unbekanntes (etwa aus beschädigtem Speicher) gilt als „Automatisch“.
  const choice: ThemePreference = isThemePreference(preference) ? preference : "auto";
  const device = useColorScheme();
  const theme = THEMES[resolveScheme(choice, device)];
  useEffect(() => {
    // React Native 0.88: „auto“ hebt eine frühere Wahl wieder auf (Doku zu Appearance). react-native-web kennt
    // setColorScheme nicht – dort übernimmt das der Effekt unten.
    if (Platform.OS !== "web") Appearance.setColorScheme(choice);
  }, [choice]);
  useEffect(() => {
    if (Platform.OS !== "web") {
      // Hintergrund hinter der App (z. B. kurz beim Öffnen der Tastatur oder beim Wechseln der Seiten) – sonst blitzt
      // im Dunkeln Weiß auf. Schlägt das fehl, bleibt nur dieser Rand hell.
      SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => undefined);
      return;
    }
    // Browser: Bildlaufleisten, Auswahllisten und der Rand beim Überscrollen passend zum Schema.
    if (typeof document === "undefined") return;
    document.documentElement.style.colorScheme = theme.scheme;
    document.body.style.backgroundColor = theme.colors.frame;
    // Browserleiste: index.html färbt sie wie das Gerät; weicht die Wahl davon ab, in der Farbe der Wahl.
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
      const original = (meta.dataset.original ??= meta.content);
      meta.content = themeColorContent(choice, original);
    });
  }, [theme, choice]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** Farben, gemeinsame Stile und Farben der Zutatenkategorien im aktuellen Schema. */
export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}
