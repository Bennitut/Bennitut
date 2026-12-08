// Farben der App – eigene Datei ohne react-native, damit die Tests (Node, ohne native Module) sie prüfen können.
// Bildschirme und Komponenten nehmen sie weiter über `colors` aus components/ui.tsx.

export const colors = {
  background: "#F2F5F0",
  card: "#FFFFFF",
  text: "#17201B",
  muted: "#6B746E",
  primary: "#1E9E5A",
  primaryDark: "#14774A",
  primaryText: "#FFFFFF",
  accent: "#FF8A3D",
  accentTint: "#FFF0E5",
  border: "#E4E9E2",
  /**
   * Dunkles Orange für Text und Abzeichen: 5,5 : 1 auf Weiß, 4,9 : 1 auf `accentTint` und auf dem Hintergrund (das
   * frühere #D9822B hatte nur 2,9 bzw. 2,6 : 1, empfohlen sind ab 4,5 : 1).
   */
  warning: "#A0561A",
  danger: "#C2362B",
  selected: "#DFF3E7",
  input: "#F7F9F6",
};
