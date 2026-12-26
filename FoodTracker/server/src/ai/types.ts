import type { z } from "zod";
import type { FetchedImage } from "../social/fetchPost.js";
import type { AiTask } from "./models.js";

/** Eine KI-Anfrage mit strukturierter Antwort – gleich für Claude und Ollama (siehe provider.ts). */
export interface AiRequest<T extends z.ZodType> {
  /** Welche Funktion fragt: bestimmt das Claude-Modell und den Namen im Serverfenster (ai/models.ts). */
  task: AiTask;
  /** Form der Antwort: Beide Anbieter bekommen daraus ein JSON-Schema, die Antwort wird damit geprüft. */
  schema: T;
  system: string;
  text: string;
  /** Bilder vor dem Text, z. B. ein Foto oder Einzelbilder aus einem Video. */
  images?: FetchedImage[];
  /**
   * „Abbrechen“ (z. B. beim Video-Import): trennt die Verbindung zu Claude bzw. Ollama, damit nichts weiterrechnet. Die
   * Anfrage endet dann mit dem Grund des Signals (meist ein AbortError), nicht mit AiError.
   */
  signal?: AbortSignal;
}

/** Verbrauch einer Anfrage fürs Protokoll und die Kostenschätzung (ai/models.ts). */
export interface AiUsage {
  inputTokens?: number;
  outputTokens?: number;
  /** Claude: das Modell, das geantwortet hat – nach einem serverseitigen Fallback ein anderes als angefragt. */
  model?: string;
  /** Claude: jeder Versuch mit Modell und Tokens (usage.iterations der API), z. B. ein abgelehnter und der Fallback. */
  attempts?: { model: string; inputTokens: number; outputTokens: number }[];
}

export interface AiResult<T> {
  data: T;
  usage: AiUsage;
}

/** Die KI hat geantwortet, aber nicht brauchbar (HTTP 422, in der App errors.analysis_<code>). */
export class AnalysisError extends Error {
  constructor(
    readonly code: "refused" | "too_long" | "unreadable" | "not_a_recipe",
    /** Claude: Verbrauch der unbrauchbaren Antwort – die Tokens kosten trotzdem und zählen zum Monatsdeckel (ai/budget.ts). */
    readonly usage?: AiUsage,
  ) {
    super(code);
  }
}

/**
 * Keine KI nutzbar (in der App errors.ai_<code>):
 * not_configured – weder Claude-Schlüssel noch erreichbares Ollama; model_missing – Ollama läuft, das Modell fehlt;
 * unavailable – die KI ist ausgefallen oder lehnt ab; timeout – die Antwort hat zu lange gedauert;
 * consent_required – die Anfrage nennt keine Einwilligung in die KI-Funktionen (ai/consent.ts).
 */
export type AiErrorCode = "not_configured" | "model_missing" | "unavailable" | "timeout" | "consent_required";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    /** Nur fürs Serverprotokoll, geht nicht an die App. */
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export const AI_ERROR_STATUS = {
  not_configured: 503,
  model_missing: 503,
  unavailable: 503,
  timeout: 504,
  consent_required: 403,
} as const satisfies Record<AiErrorCode, number>;
