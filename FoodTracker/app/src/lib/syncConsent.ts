// Abgleich mit dem Konto erst nach der Einwilligung (Backlog V0.2 Teil 3b; Benjamins Antwort 1 vom 10.12.2026:
// ausdrückliche Einwilligung nach Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO – der Fragebogen enthält
// Unverträglichkeiten und Körperdaten –, erst nach dem Ja, im Profil abschaltbar; Datenschutzerklärung B6). Abgeglichen
// wird nur mit Konto (lib/dataSync.ts). Nach der Anmeldung fragt die App auf „Heute“, im Plan und im Profil
// (components/SyncConsent.tsx); „Ja, abgleichen“ weist die Einwilligung auf dem Server nach (PUT /api/consents/sync),
// erst danach beginnt der Abgleich. „Abgleich ausschalten“ im Profil widerruft sie (DELETE /api/consents/sync) – dabei
// löscht der Server alles Abgeglichene samt Fotos, auf den Geräten bleibt alles. Die Antwort gilt je Konto; auf einem
// anderen Gerät gilt die des Kontos (GET /api/consents). Ohne native Module, damit es in test/ läuft.
import {
  UNASKED,
  afterConsentRefused,
  answerConsent,
  applyServerConsent,
  consentStatus,
  isTime,
  unknownRoute,
  type ConsentAnswer,
  type ConsentEvent,
  type ConsentStatus,
} from "./consent";
import { DATA_KINDS, type DataSync } from "./dataSync";

/**
 * Fassung des Einwilligungstexts (Datenschutzerklärung B6, i18n „syncConsent.*“). Erhöhen, wenn sich wesentlich ändert,
 * was abgeglichen wird oder wer es bekommt – dann fragt die App neu.
 * 1 (12.12.2026): Fragebogen mit Unverträglichkeiten und Körperdaten, Sprache, Region und Anzeigename, Monatsplan mit
 * Häkchen und Verlauf, Vorrat, eigene und importierte Rezepte mit Fotos, Favoriten, Rezepttexte der KI und eigene Fotos
 * der Galerie; beim Konto auf dem Server.
 */
export const SYNC_CONSENT_VERSION = 1;

/** Antwort auf die Frage nach dem Abgleich (lib/consent.ts), je Konto („user:<id>“). */
export type SyncConsent = ConsentAnswer;

/** Voreinstellung: noch nicht gefragt – auch für alle, die vor V0.2 Teil 3b ohne Frage abglichen. */
export const DEFAULT_SYNC_CONSENT: SyncConsent = UNASKED;

export type SyncConsentStatus = ConsentStatus;

export function syncConsentStatus(answer: SyncConsent, owner: string, current = SYNC_CONSENT_VERSION): SyncConsentStatus {
  return consentStatus(answer, owner, current);
}

/** Antwort auf die Frage bzw. „Abgleich ausschalten“, jetzt, für dieses Konto. */
export function answerSyncConsent(yes: boolean, owner: string, now = new Date()): SyncConsent {
  return answerConsent(yes, owner, SYNC_CONSENT_VERSION, now);
}

/**
 * Gespeicherten Wert prüfen. Ältere Fassungen der App kennen ihn nicht – wer bisher ohne Frage abglich, wird gefragt
 * (was schon auf dem Server liegt, bleibt dort, bis er Nein sagt). Unlesbares gilt ebenso als „noch nicht gefragt“.
 */
export function readSyncConsent(raw: unknown): SyncConsent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_SYNC_CONSENT;
  const { on, version, at, owner } = raw as Record<string, unknown>;
  if (typeof on !== "boolean" || !isTime(at) || typeof owner !== "string" || owner === "") return DEFAULT_SYNC_CONSENT;
  if (on) return typeof version === "number" && Number.isInteger(version) && version >= 1 ? { on, version, at, owner } : DEFAULT_SYNC_CONSENT;
  return version === null ? { on, version, at, owner } : DEFAULT_SYNC_CONSENT;
}

/**
 * Was der Server für das Konto zuletzt gespeichert hat, gilt – auch eine Zustimmung oder ein Widerruf auf einem anderen
 * Gerät. Ohne Ereignis oder bei einer älteren Fassung bleibt die Antwort auf dem Gerät.
 */
export function fromServerSyncConsent(answer: SyncConsent, owner: string, consent: ConsentEvent | undefined, current = SYNC_CONSENT_VERSION): SyncConsent {
  return applyServerConsent(answer, owner, consent, current);
}

/**
 * Was gilt, wenn der Server den Abgleich ablehnt (403 „consent_required“, V0.2 Teil 3c): Nach einem Widerruf – etwa auf
 * einem anderen Gerät des Kontos, auch mitten in einem Abgleich – bleibt der Abgleich aus. Kennt der Server keine
 * Einwilligung (z. B. weil ein älterer Server sie nicht speichern konnte), fragt die App neu. Gilt die Antwort
 * inzwischen für ein anderes Konto, ändert sich nichts.
 */
export function afterSyncConsentRequired(answer: SyncConsent, owner: string, consent: ConsentEvent | null): SyncConsent {
  return afterConsentRefused(answer, owner, consent, SYNC_CONSENT_VERSION);
}

/**
 * Die Frage nach dem Abgleich: angemeldet, sobald das Gerät ins Konto übernommen ist und die App weiß, was das Konto
 * schon geantwortet hat (`checked`: GET /api/consents in dieser Sitzung beantwortet) – sonst stünde sie kurz da, obwohl
 * das Konto auf einem anderen Gerät schon zugestimmt hat.
 */
export function showSyncQuestion(p: { server: boolean; signedIn: boolean; claimed: boolean; checked: boolean; status: SyncConsentStatus }): boolean {
  return p.server && p.signedIn && p.claimed && p.checked && p.status === "unasked";
}

/**
 * Den Abgleich auf dem Server löschen: die Einwilligung widerrufen (DELETE /api/consents/sync, der Server löscht dabei
 * alles Abgeglichene samt Fotos). Ein älterer Server kennt das nicht (404): „unsupported“. Andere Fehler gehen weiter.
 */
export async function removeServerSync(withdraw: () => Promise<void>): Promise<"deleted" | "unsupported"> {
  try {
    await withdraw();
    return "deleted";
  } catch (e) {
    if (unknownRoute(e)) return "unsupported";
    throw e;
  }
}

/**
 * Nach dem Löschen auf dem Server: Die Marken des letzten Abgleichs gehören zu Daten, die es dort nicht mehr gibt – ohne
 * sie gleicht die App nach dem Einschalten von vorn ab (alles hoch, alles zurück). Was noch hoch muss, bleibt; Marken
 * eines anderen Kontos auch. Ohne Marke dieses Kontos dasselbe Objekt.
 */
export function forgetSyncMarks(sync: DataSync, owner: string): DataSync {
  if (!DATA_KINDS.some((kind) => sync[kind].mark?.owner === owner)) return sync;
  const next = { ...sync };
  for (const kind of DATA_KINDS) if (next[kind].mark?.owner === owner) next[kind] = { ...next[kind], mark: null };
  return next;
}
