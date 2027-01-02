// Linie für die Kurve des Gewichts in der Ernährungshistorie (Backlog V5.6 Teil 2). Ohne SVG: Die App zeichnet Punkte
// und Striche als gedrehte Views (components/WeightCard.tsx), so sieht die Kurve in Expo Go, auf Android und im Browser
// gleich aus und braucht kein weiteres Paket. Hier nur die Rechnung, ohne native Module, damit sie in test/ läuft.

export interface ChartPoint {
  /** Platz in der Reihe der Werte (je Balken der Historie einer). */
  index: number;
  x: number;
  y: number;
}

/** Strich zwischen zwei Punkten: Mitte, Länge und Winkel (Bogenmaß) – eine View dieser Breite, um die Mitte gedreht. */
export interface ChartSegment {
  cx: number;
  cy: number;
  length: number;
  angle: number;
}

/**
 * Punkte und Striche für Werte auf einer Achse von `lo` (unten) bis `hi` (oben). Jeder Wert steht in der Mitte seines
 * Platzes (Breite durch Zahl der Werte), `inset` hält Punkte von allen vier Rändern fern – so ragt auch bei sehr vielen
 * Plätzen kein Punkt aus der Fläche. Plätze ohne Wert (null) überspringt die Linie. Ohne Breite noch nichts (vor dem
 * ersten Messen der Fläche).
 */
export function lineChart(
  values: readonly (number | null)[],
  size: { width: number; height: number },
  axis: { lo: number; hi: number },
  inset = 0,
): { points: ChartPoint[]; segments: ChartSegment[] } {
  const points: ChartPoint[] = [];
  if (size.width <= 0 || values.length === 0) return { points, segments: [] };
  const slot = (size.width - 2 * inset) / values.length;
  const span = axis.hi - axis.lo;
  values.forEach((value, index) => {
    if (value === null) return;
    const y = span > 0 ? inset + ((axis.hi - value) / span) * (size.height - 2 * inset) : size.height / 2;
    points.push({ index, x: inset + (index + 0.5) * slot, y });
  });
  const segments = points.slice(1).map((to, i): ChartSegment => {
    const from = points[i]!;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return { cx: (from.x + to.x) / 2, cy: (from.y + to.y) / 2, length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) };
  });
  return { points, segments };
}
