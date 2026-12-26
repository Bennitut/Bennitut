import { AiError } from "./types.js";

// Einwilligung vor den KI-Funktionen: Die App fragt vor der ersten Nutzung (app/src/lib/aiConsent.ts) und nennt bei
// jeder KI-Anfrage im Header die Fassung des Einwilligungstexts, der zugestimmt wurde. Fehlt er – etwa bei einer
// älteren App, nach dem Widerruf im Profil oder bei einer Anfrage an der App vorbei –, gibt der Server nichts an die KI
// weiter und antwortet mit 403 `ai_consent_required`.

/**
 * Fassung des Einwilligungstexts in der App; mindestens diese verlangt der Server. 2 seit 27.11.2026: Der Dialog nennt
 * „KI vom Laptop“ (Weiterleitung über Cloudflare, ai/relay.ts) als dritte Möglichkeit – eine ältere Zustimmung deckt
 * diesen Empfänger nicht, die App fragt neu.
 */
export const AI_CONSENT_VERSION = 2;

/**
 * Mindestens diese Fassung verlangt der Rezept-Import aus einem hochgeladenen Video (9.4 Teil 3): Dabei gehen der Ton
 * (an die Spracherkennung, ai/whisper.ts) und Standbilder an die KI – das deckt eine ältere Zustimmung nicht. Die App
 * fragt seit 04.12.2026 Fassung 3 ab (app/src/lib/aiConsent.ts). Die übrigen KI-Funktionen bleiben bewusst bei
 * AI_CONSENT_VERSION: Für sie hat sich nichts geändert, ältere Apps mit Fassung 2 funktionieren dort weiter.
 */
export const VIDEO_IMPORT_CONSENT_VERSION = 3;

/** Header der App mit der Fassung, der zugestimmt wurde (z. B. „1“). */
export const AI_CONSENT_HEADER = "X-AI-Consent";

/** Ob der Header eine Zustimmung zur verlangten (oder einer neueren) Fassung nennt. */
export function hasAiConsent(header: string | undefined, minimum: number = AI_CONSENT_VERSION): boolean {
  return header !== undefined && /^\d{1,6}$/.test(header.trim()) && Number(header) >= minimum;
}

/** Wirft AiError „consent_required“ (403), bevor Daten an die KI gehen. */
export function requireAiConsent(header: string | undefined, minimum: number = AI_CONSENT_VERSION): void {
  if (!hasAiConsent(header, minimum)) throw new AiError("consent_required");
}
