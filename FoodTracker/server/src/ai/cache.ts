import { createHash } from "node:crypto";
import type { z } from "zod";
import type { AiTask } from "./models.js";
import type { AiRequest } from "./types.js";

// Zwischenspeicher für Antworten der KI (Backlog-Punkt 9, Teil 2): Kommt genau dieselbe Anfrage noch einmal – etwa nach
// einer abgebrochenen Verbindung oder weil jemand dasselbe Rezept in dieselbe Sprache übersetzt –, antwortet der Server
// ohne neue KI-Anfrage. Spart bei Claude API-Guthaben und bei Ollama 20–90 Sekunden Rechenzeit der Grafikkarte.
// Nur im Arbeitsspeicher, nie in der Datenbank; gespeichert wird die Antwort unter einer Prüfsumme der Anfrage, nicht die
// Anfrage selbst (kein Foto, kein Konto, keine Adresse) – so steht es in der Datenschutzerklärung (B3).

export interface AiCacheSettings {
  /** So lange gilt eine Antwort (AI_CACHE_HOURS); 0 = kein Zwischenspeicher. */
  ttlMs: number;
  /** Höchstens so viele Antworten (AI_CACHE_ENTRIES); darüber fällt die älteste weg. */
  maxEntries: number;
}

const HOUR_MS = 60 * 60_000;
export const DEFAULT_AI_CACHE: AiCacheSettings = { ttlMs: 24 * HOUR_MS, maxEntries: 500 };

/** AI_CACHE_HOURS (auch mit Komma-Anteil, 0 = aus) und AI_CACHE_ENTRIES; ungültige Werte zählen nicht. */
export function aiCacheSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): AiCacheSettings {
  const hours = Number(env.AI_CACHE_HOURS?.trim() || Number.NaN);
  const entries = Number(env.AI_CACHE_ENTRIES?.trim() || Number.NaN);
  return {
    ttlMs: Number.isFinite(hours) && hours >= 0 ? Math.round(hours * HOUR_MS) : DEFAULT_AI_CACHE.ttlMs,
    maxEntries: Number.isInteger(entries) && entries > 0 ? entries : DEFAULT_AI_CACHE.maxEntries,
  };
}

/**
 * Funktionen, deren Antwort allein von der Anfrage abhängen soll: Erkennen, Importieren, Übersetzen, Verbessern. Nicht
 * die KI-Wünsche im Plan – wer mit denselben Wünschen neu plant, will neue Vorschläge.
 */
export const CACHED_TASKS: ReadonlySet<AiTask> = new Set<AiTask>(["photo", "receipt", "import", "improve", "translate"]);

/**
 * Prüfsumme einer Anfrage: Anbieter, Modell, Funktion, Anweisungen, Text und alle Bilder in ihrer Reihenfolge. Jeder Teil
 * mit seiner Länge davor, damit sich verschiedene Anfragen nicht zufällig gleich zusammensetzen.
 */
export function aiRequestKey(provider: string, model: string, req: AiRequest<z.ZodType>): string {
  const hash = createHash("sha256");
  const part = (value: string) => hash.update(`${value.length}:`).update(value).update("\n");
  for (const value of [provider, model, req.task, req.system, req.text]) part(value);
  for (const image of req.images ?? []) {
    part(image.mediaType);
    part(image.data);
  }
  return hash.digest("hex");
}

interface Entry {
  value: unknown;
  expires: number;
}

/**
 * Antworten nach Prüfsumme, in der Reihenfolge, in der sie dazukamen (alle gelten gleich lange, vorne liegt also immer
 * die, die als Nächstes abläuft). Heraus geht immer eine Kopie, damit niemand den Inhalt nachträglich verändert.
 */
export class AiCache {
  private readonly entries = new Map<string, Entry>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(readonly settings: AiCacheSettings) {}

  get size(): number {
    return this.entries.size;
  }

  get(key: string): unknown {
    this.purge();
    const entry = this.entries.get(key);
    return entry ? structuredClone(entry.value) : undefined;
  }

  set(key: string, value: unknown): void {
    this.purge();
    this.entries.delete(key);
    while (this.entries.size >= this.settings.maxEntries) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value: structuredClone(value), expires: Date.now() + this.settings.ttlMs });
    this.schedule();
  }

  /** Abgelaufenes vorne wegnehmen. */
  private purge() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expires > now) break;
      this.entries.delete(key);
    }
  }

  /**
   * Aufräumen, sobald die älteste Antwort abläuft – auch wenn keine Anfrage mehr kommt, liegt keine Antwort länger als
   * eingestellt im Arbeitsspeicher. Hält den Server nicht am Laufen (unref).
   */
  private schedule() {
    if (this.timer !== undefined) return;
    const first = this.entries.values().next().value;
    if (!first) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.purge();
      this.schedule();
    }, Math.max(0, first.expires - Date.now()));
    this.timer.unref?.();
  }
}
