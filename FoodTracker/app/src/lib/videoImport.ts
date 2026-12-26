// Rechnerisches zum Video beim Rezept-Import (app/recipe/import.tsx, lib/videoFrames.ts): welche Stellen die App als
// Einzelbilder an die KI schickt, wie groß sie werden und wie die Dauer angezeigt wird. Ohne native Module, damit es in
// test/ läuft.

/** So viele Einzelbilder schickt die App aus einem Video an die KI (der Server nimmt höchstens 10). */
export const FRAME_COUNT = 6;
/** Lange Seite eines Einzelbilds im Browser – Claude verkleinert größere Bilder ohnehin auf etwa 1568 Pixel. */
export const FRAME_MAX_SIDE = 1280;
/** Ohne bekannte Dauer verteilt die App die Bilder über die ersten 60 Sekunden. */
export const DEFAULT_DURATION_MS = 60_000;

/** Zeitpunkte (ms) für `count` Einzelbilder, gleichmäßig verteilt, ohne den Anfang und das Ende des Videos. */
export function frameTimes(durationMs: number | null | undefined, count = FRAME_COUNT): number[] {
  const duration = durationMs && Number.isFinite(durationMs) && durationMs > 0 ? durationMs : DEFAULT_DURATION_MS;
  return Array.from({ length: Math.max(0, count) }, (_, i) => Math.round((duration * (i + 1)) / (count + 1)));
}

/** Größe eines Einzelbilds: die lange Seite höchstens `maxSide` Pixel, das Seitenverhältnis bleibt, nie größer als das Video. */
export function fitWithin(width: number, height: number, maxSide = FRAME_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Dauer eines gewählten Videos in Millisekunden. expo-image-picker liefert sie auf iPhone und Android in Millisekunden,
 * im Browser aber in Sekunden (er gibt `HTMLVideoElement.duration` weiter). null = unbekannt.
 */
export function pickedDurationMs(duration: number | null | undefined, web: boolean): number | null {
  if (duration == null || !Number.isFinite(duration) || duration <= 0) return null;
  return Math.round(web ? duration * 1000 : duration);
}

/** Dauer zum Anzeigen: „0:42“, „12:05“, „1:02:03“. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
