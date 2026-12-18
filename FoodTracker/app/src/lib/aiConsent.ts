// Einwilligung vor den KI-Funktionen (Art. 6 Abs. 1 lit. a und – für Gesundheitsangaben – Art. 9 Abs. 2 lit. a DSGVO):
// Mahlzeit und Kassenbon erkennen, Rezepte importieren, übersetzen und mit KI verbessern sowie Wünsche im Plan schicken
// Daten über den Server an eine KI. Die App fragt vor der ersten Nutzung (components/AiConsent.tsx), im Profil lässt sich
// die Erlaubnis widerrufen. Ein Mindestalter gibt es nicht (Benjamins Entscheidung vom 24.11.2026), der Dialog weist aber
// auf die Zustimmung eines Elternteils hin. Jede KI-Anfrage nennt dem Server die Fassung, der zugestimmt wurde; ohne
// lehnt er ab (server/src/ai/consent.ts).
// Seit V0.2 Teil 4 (17.12.2026) gilt die Antwort je Besitzer wie bei Tagebuch und Abgleich (lib/consent.ts): mit Konto
// für das Konto, ohne Konto für das Gerät. „Einverstanden“ und „Erlaubnis widerrufen“ weist der Server nach
// (PUT/DELETE /api/consents/ai, Datenschutzerklärung B3); nach der Anmeldung gilt die Einwilligung des Kontos – wer sich
// mit einem anderen Konto anmeldet, wird gefragt. Ohne native Module, damit es in test/ läuft.
import { UNASKED, answerConsent, applyServerConsent, consentStatus, isTime, type ConsentAnswer, type ConsentEvent, type ConsentStatus } from "./consent";

/**
 * Fassung des Einwilligungstexts. Erhöhen, wenn sich wesentlich ändert, was an wen geht (ein neuer KI-Anbieter, eine
 * Funktion, die andere Daten schickt) – dann fragt die App beim nächsten Mal neu. Mindestens so hoch wie jede Fassung,
 * die der Server verlangt (`AI_CONSENT_VERSION` und `VIDEO_IMPORT_CONSENT_VERSION` in server/src/ai/consent.ts; ein
 * Test prüft das).
 * 1 (26.11.2026): Claude von Anthropic oder ein Modell auf dem Server. 2 (27.11.2026): dazu „KI vom Laptop“ – ein
 * Modell auf einem Rechner des Betreibers, den der Server über Cloudflare erreicht (docs/SERVER-HOSTING.md).
 * 3 (04.12.2026): Rezept-Import aus einem hochgeladenen Video – der Server zieht Standbilder und den Ton heraus, eine
 * Spracherkennung macht aus dem Gesprochenen Text, Video, Ton und Standbilder löscht er gleich danach.
 */
export const AI_CONSENT_VERSION = 3;

/** Header, mit dem die App bei KI-Anfragen die Fassung nennt, der zugestimmt wurde. */
export const AI_CONSENT_HEADER = "X-AI-Consent";

/**
 * Antwort auf die Frage nach den KI-Funktionen (lib/consent.ts), je Besitzer: „user:<id>“ bzw. „device:<Geräte-Kennung>“.
 * `owner` null nur bei einer Zustimmung von vor V0.2 Teil 4 – sie galt für das ganze Gerät, bis die App sie beim ersten
 * Start dem dann angemeldeten Besitzer zuordnet (adoptAiConsent).
 */
export type AiConsent = ConsentAnswer;

/** Voreinstellung: noch nicht gefragt. „Nicht jetzt“ im Dialog speichert nichts – die App fragt beim nächsten Mal wieder. */
export const DEFAULT_AI_CONSENT: AiConsent = UNASKED;

/** Die KI-Funktionen der App; der Dialog sagt jeweils, was dafür an die KI geht. */
export type AiFeature = "meal" | "receipt" | "import" | "translate" | "improve" | "wishes";

export const AI_FEATURES: readonly AiFeature[] = ["meal", "receipt", "import", "translate", "improve", "wishes"];

/** Satz im Dialog: was diese Funktion an die KI schickt. */
export const AI_FEATURE_TEXT = {
  meal: "aiConsent.sendsMeal",
  receipt: "aiConsent.sendsReceipt",
  import: "aiConsent.sendsImport",
  translate: "aiConsent.sendsTranslate",
  improve: "aiConsent.sendsImprove",
  wishes: "aiConsent.sendsWishes",
} as const satisfies Record<AiFeature, `aiConsent.${string}`>;

/**
 * Was für diesen Besitzer gilt: „on“ nur mit Zustimmung zur aktuellen Fassung (`current`). „off“ nach einem Widerruf,
 * „unasked“ sonst – in beiden Fällen fragt die App vor der nächsten KI-Funktion.
 */
export function aiConsentStatus(answer: AiConsent, owner: string, current = AI_CONSENT_VERSION): ConsentStatus {
  return consentStatus(answer, owner, current);
}

/** „Einverstanden“ (true) bzw. „Erlaubnis widerrufen“ (false), jetzt, für diesen Besitzer – mit der aktuellen Fassung. */
export function answerAiConsent(yes: boolean, owner: string, now = new Date()): AiConsent {
  return answerConsent(yes, owner, AI_CONSENT_VERSION, now);
}

/**
 * Gespeicherten Wert prüfen. Bis V0.2 Teil 4 speicherte die App nur eine Zustimmung (`{ version, at }`, galt für das
 * ganze Gerät, Widerruf = nichts gespeichert) – sie kommt ohne Besitzer zurück. Unlesbares gilt als „noch nicht
 * gefragt“: Dann fragt die App lieber noch einmal, statt ohne Zustimmung zu senden.
 */
export function readAiConsent(raw: unknown): AiConsent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_AI_CONSENT;
  const { on, version, at, owner } = raw as Record<string, unknown>;
  const validVersion = typeof version === "number" && Number.isInteger(version) && version >= 1;
  if (on === undefined) return validVersion && isTime(at) ? { on: true, version, at, owner: null } : DEFAULT_AI_CONSENT;
  if (typeof on !== "boolean" || !isTime(at) || typeof owner !== "string" || owner === "") return DEFAULT_AI_CONSENT;
  if (on) return validVersion ? { on, version, at, owner } : DEFAULT_AI_CONSENT;
  return version === null ? { on, version, at, owner } : DEFAULT_AI_CONSENT;
}

/**
 * Eine Zustimmung von vor V0.2 Teil 4 galt für das ganze Gerät: Sie gehört dem Besitzer, der beim ersten Start danach
 * angemeldet ist (bzw. dem Gerät). Danach gilt sie nur noch für ihn; der Server weist sie nachträglich nach
 * (aiConsentToRecord). Alles andere bleibt, wie es ist.
 */
export function adoptAiConsent(answer: AiConsent, owner: string): AiConsent {
  return answer.on && answer.owner === null ? { ...answer, owner } : answer;
}

/**
 * Was der Server für diesen Besitzer zuletzt gespeichert hat, gilt (GET /api/consents) – mit Konto die Einwilligung des
 * Kontos, auch eine Zustimmung oder ein Widerruf auf einem anderen Gerät; nach der Anmeldung auch, was das Gerät vorher
 * ohne Konto beantwortet hat (der Server übernimmt es beim Anmelden ins Konto). Ohne Ereignis oder bei einer älteren
 * Fassung bleibt die Antwort auf dem Gerät.
 */
export function fromServerAiConsent(answer: AiConsent, owner: string, consent: ConsentEvent | undefined, current = AI_CONSENT_VERSION): AiConsent {
  return applyServerConsent(answer, owner, consent, current);
}

/**
 * Eine Zustimmung, die der Server nicht kennt – von vor V0.2 Teil 4 oder weil ein älterer Server sie nicht speichern
 * konnte –, einmal nachträglich nachweisen: die Fassung für PUT /api/consents/ai, sonst null. Kennt der Server eine
 * Zustimmung oder einen Widerruf, gilt seins (fromServerAiConsent) – sonst überschriebe das Gerät etwa einen Widerruf auf
 * einem anderen Gerät des Kontos.
 */
export function aiConsentToRecord(answer: AiConsent, owner: string, consent: ConsentEvent | undefined, current = AI_CONSENT_VERSION): number | null {
  return !consent && aiConsentStatus(answer, owner, current) === "on" ? answer.version : null;
}

/** Fassung, die KI-Anfragen nennen (lib/api.ts, setAiConsent): nur mit Zustimmung dieses Besitzers zur aktuellen Fassung. */
export function aiConsentVersion(answer: AiConsent, owner: string): number | null {
  return aiConsentStatus(answer, owner) === "on" ? answer.version : null;
}

/** Header für eine KI-Anfrage; leer ohne Zustimmung zur aktuellen Fassung. */
export function aiConsentHeaders(version: number | null | undefined): Record<string, string> {
  return typeof version === "number" && version >= AI_CONSENT_VERSION ? { [AI_CONSENT_HEADER]: String(version) } : {};
}
