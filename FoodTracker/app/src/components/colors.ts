// Farben der App, hell und dunkel – eigene Datei ohne react-native, damit die Tests (Node, ohne native Module) den
// Kontrast nach WCAG rechnen können (test/colors.test.ts). Nur hier stehen Farbwerte; Bildschirme und Komponenten
// nehmen sie über `useAppTheme()` aus components/ui.tsx (ein Test findet Farbwerte anderswo).
import type { Ingredient } from "../lib/types";

export const SCHEMES = ["light", "dark"] as const;
export type ColorScheme = (typeof SCHEMES)[number];

export interface Palette {
  /** Seite hinter den Karten, Kopfzeile. */
  background: string;
  /** Karten, Tab-Leiste, Chips. */
  card: string;
  text: string;
  /** Zweitrangiger Text: Hinweise, Nährwerte, Beschriftungen. */
  muted: string;
  /** Grün der App: Knöpfe, gewählte Chips, Links, aktive Tab-Beschriftung, Fortschritt. */
  primary: string;
  /** Schrift auf `primary` und `danger`. */
  primaryText: string;
  /** Orange als Fläche, z. B. Fortschritt über dem Ziel (keine Schrift). */
  accent: string;
  /** Hellorange hinter Hinweisen und Abzeichen („Bald verfügbar“, Entwurf). */
  accentTint: string;
  border: string;
  /** Dunkles Orange für Text und Abzeichen: „⚠️ bald verbrauchen“, Hinweise im Plan, Entwurf. */
  warning: string;
  /** Fehler, „Konto löschen“, gesperrte Nutzer:innen. */
  danger: string;
  /** Hellrot hinter Fehlerhinweisen und Abzeichen in `danger`. */
  dangerTint: string;
  /** Hellgrün: Zweitknöpfe, Symbolkreise, aktiver Tab. */
  selected: string;
  /** Eingabefelder. */
  input: string;
  /** Violett für Schrift auf `violetTint` (z. B. Kalorien im Plan). */
  violet: string;
  /** Farbton für Karten wie Mahlzeiten, Community und Galerie. */
  violetTint: string;
  /** Farbton für Bewertungen. */
  yellowTint: string;
  /** Volle Sterne der Bewertung. */
  star: string;
  /** Leere Sterne. */
  starEmpty: string;
  /** Blau für den Fortschritt beim Wasser (Karte auf „Heute“, V5.5) – Grafik, keine Schrift. */
  water: string;
  /** Hellblau hinter dem Symbol der Karte „Wasser“. */
  waterTint: string;
  /** Farbige Hauptkarte („Heute“, Einkauf) und die Schrift darauf. */
  hero: string;
  onHero: string;
  onHeroMuted: string;
  /** Kacheln und leerer Teil des Fortschrittsbalkens auf der Hauptkarte. */
  heroTile: string;
  heroTrack: string;
  /** Abdunkeln hinter Dialogen. */
  backdrop: string;
  /** Schatten der Karten (auf Android Elevation, dort ohne Farbe). */
  shadow: string;
  /** Web-Version im breiten Fenster: Fläche links und rechts der schmalen Spalte. */
  frame: string;
}

/**
 * Kontrast (WCAG 2.2 AA, mindestens 4,5 : 1 für Schrift) prüft test/colors.test.ts in beiden Schemata. Hell: das Grün ist
 * seit dem Dunkelmodus #167A4A (vorher #1E9E5A mit 3,4 : 1 auf Weiß und für weiße Schrift auf Knöpfen), `muted` #5F6862
 * (vorher 4,4 : 1 auf dem Hintergrund). Dunkel: helles Grün mit dunkler Schrift auf Knöpfen, die Hauptkarte dunkelgrün.
 */
export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: "#F2F5F0",
    card: "#FFFFFF",
    text: "#17201B",
    muted: "#5F6862",
    primary: "#167A4A",
    primaryText: "#FFFFFF",
    accent: "#FF8A3D",
    accentTint: "#FFF0E5",
    border: "#E4E9E2",
    warning: "#A0561A",
    danger: "#C2362B",
    dangerTint: "#FDECEA",
    selected: "#DFF3E7",
    input: "#F7F9F6",
    violet: "#5B57A8",
    violetTint: "#ECEBF8",
    yellowTint: "#FFF4D6",
    star: "#C98500",
    starEmpty: "#E4E9E2",
    water: "#2275B5",
    waterTint: "#E0F0FB",
    hero: "#167A4A",
    onHero: "#FFFFFF",
    onHeroMuted: "rgba(255, 255, 255, 0.9)",
    heroTile: "rgba(0, 0, 0, 0.14)",
    heroTrack: "rgba(255, 255, 255, 0.3)",
    backdrop: "rgba(0, 0, 0, 0.35)",
    shadow: "#1B3A2A",
    frame: "#E4E9E2",
  },
  dark: {
    background: "#0E1411",
    card: "#1B2520",
    text: "#E6EDE8",
    muted: "#9DA8A1",
    primary: "#5CCB8F",
    primaryText: "#0A1A11",
    accent: "#FF9A57",
    accentTint: "#3B2817",
    border: "#2B3630",
    warning: "#F2A865",
    danger: "#FF8A7F",
    dangerTint: "#3D1F1C",
    selected: "#1E3A2A",
    input: "#121A16",
    violet: "#B3AEF5",
    violetTint: "#29283F",
    yellowTint: "#3A3118",
    star: "#F5B83D",
    starEmpty: "#3A4640",
    water: "#8CC6F0",
    waterTint: "#1B2F3D",
    hero: "#1C5C3B",
    onHero: "#F1FAF4",
    onHeroMuted: "rgba(241, 250, 244, 0.8)",
    heroTile: "rgba(0, 0, 0, 0.2)",
    heroTrack: "rgba(255, 255, 255, 0.2)",
    backdrop: "rgba(0, 0, 0, 0.6)",
    shadow: "#000000",
    frame: "#080C0A",
  },
};

type Category = Ingredient["category"];

/**
 * Farbton (Kreis hinter dem Emoji, Kartensymbol) und Schriftfarbe (Preis im Einkauf, Menge im Vorrat) je
 * Zutatenkategorie. Die Schrift steht auf Karten – dort mindestens 4,5 : 1 (test/colors.test.ts).
 */
export const CATEGORY_COLORS: Record<ColorScheme, Record<Category, { tint: string; color: string }>> = {
  light: {
    gemuese: { tint: "#E3F4E1", color: "#277A34" },
    obst: { tint: "#FDE7E4", color: "#D2453A" },
    milch_ei: { tint: "#FFF4D6", color: "#8A6200" },
    fleisch: { tint: "#FBE3E6", color: "#B63A4C" },
    fisch: { tint: "#E0F0FB", color: "#2275B5" },
    pflanzlich: { tint: "#E8F6E4", color: "#367B28" },
    getreide: { tint: "#FBEFDD", color: "#93600F" },
    huelsenfruechte: { tint: "#F3E9E1", color: "#8A5A3B" },
    nuesse_samen: { tint: "#F5ECDD", color: "#9A6B2F" },
    vorrat: { tint: "#ECEBF8", color: "#5B57A8" },
  },
  dark: {
    gemuese: { tint: "#1D3321", color: "#7FD18B" },
    obst: { tint: "#3D2220", color: "#FF9C92" },
    milch_ei: { tint: "#3A3118", color: "#F0C75A" },
    fleisch: { tint: "#3D2025", color: "#F4A0AE" },
    fisch: { tint: "#1B2F3D", color: "#8CC6F0" },
    pflanzlich: { tint: "#21351D", color: "#9AD68A" },
    getreide: { tint: "#3A2C18", color: "#EDB56A" },
    huelsenfruechte: { tint: "#35291F", color: "#D9AE8E" },
    nuesse_samen: { tint: "#372C1C", color: "#DDB582" },
    vorrat: { tint: "#29283F", color: "#B3AEF5" },
  },
};
