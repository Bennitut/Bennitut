// Bevor eine KI-Funktion fragt, macht der Server die KI bereit (POST /api/ai/warmup, Backlog V3.1): Mit lokaler KI
// (Ollama) lädt er das Modell in den Speicher – nach einer Pause kann das Minuten dauern. Solange zeigt die App „Die KI
// wird gestartet …“ (components/AiStarting.tsx), statt nur zu warten. Ohne native Module, damit es in test/ läuft.

/** So lange wartet die App, bevor sie den Hinweis zeigt – ist das Modell schon geladen, antwortet der Server sofort. */
export const STARTING_HINT_AFTER_MS = 1500;

let starting = 0;
const listeners = new Set<() => void>();
const change = (delta: number) => {
  starting += delta;
  for (const listener of listeners) listener();
};

/** Ob gerade eine KI gestartet wird – für useSyncExternalStore. */
export const aiStartingStore = {
  get: (): boolean => starting > 0,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/**
 * Führt `warm` aus (die Anfrage an /api/ai/warmup, lib/api.ts). Dauert es länger als `hintAfterMs`, gilt die KI bis zum
 * Ende als „wird gestartet“. Fehler übergeht es: Die eigentliche KI-Anfrage danach meldet, was nicht geht (keine KI,
 * Budget aufgebraucht, keine Verbindung, älterer Server ohne /api/ai/warmup …), genauso wie vorher – und der Server lädt
 * das Modell zur Not dort.
 */
export async function warmUpAi(warm: () => Promise<unknown>, hintAfterMs = STARTING_HINT_AFTER_MS): Promise<void> {
  let shown = false;
  const timer = setTimeout(() => {
    shown = true;
    change(+1);
  }, hintAfterMs);
  try {
    await warm();
  } catch {
    // Siehe oben: Die KI-Anfrage selbst bringt die Meldung.
  } finally {
    clearTimeout(timer);
    if (shown) change(-1);
  }
}
