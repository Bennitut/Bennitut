// Automatische Sicherung des Tagebuchs auf dem Server – erst nach der Einwilligung (Backlog V0.2 Teil 2; Benjamins
// Antwort 1 vom 10.12.2026: ausdrückliche Einwilligung nach Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO, erst
// nach dem Ja, im Profil abschaltbar). Die App fragt auf „Heute“ nach dem ersten Eintrag und im Profil unter
// 💾 Sicherung (components/DiaryConsent.tsx); „Ja, sichern“ weist die Einwilligung auf dem Server nach
// (PUT /api/consents/diary), „Sicherung ausschalten“ widerruft sie (DELETE /api/consents/diary) – dabei löscht der
// Server die Sicherung. Die Antwort gilt je Besitzer: mit Konto für das Konto (dessen Einwilligung gilt auf allen
// Geräten, GET /api/consents), sonst für die Geräte-Kennung des Servers – ein anderes Konto oder ein anderer Server
// fragt neu. Ohne native Module, damit es in test/ läuft.

import {
  UNASKED,
  afterConsentRefused,
  answerConsent,
  applyServerConsent,
  consentStatus,
  isTime,
  recordConsent,
  switchOffConsent,
  unknownRoute,
  type ConsentAnswer,
  type ConsentEvent,
  type ConsentStatus,
} from "./consent";

export { consentRequired, type ConsentEvent, type SwitchOffResult, type SwitchOffSteps } from "./consent";

/**
 * Fassung des Einwilligungstexts (Datenschutzerklärung B5, i18n „diaryConsent.*“). Erhöhen, wenn sich wesentlich
 * ändert, was gesichert wird oder wer es bekommt – dann fragt die App neu.
 * 1 (11.12.2026): Tag und Uhrzeit, Gericht, Kalorien und Nährwerte, Herkunft des Eintrags; mit Konto im Konto, sonst
 * unter der Geräte-Kennung.
 * 2 (01.01.2027, Backlog V5.6 Teil 3): dazu getrunkenes Wasser und – nur mit Konto – das Gewicht. Erst ab dieser Fassung
 * nimmt der Server das Gewicht an (server/src/diary/store.ts, WEIGHT_CONSENT_VERSION); wer Fassung 1 zugestimmt hatte,
 * wird einmal neu gefragt (diaryBackupRenewal), bis dahin pausiert die Sicherung.
 */
export const DIARY_CONSENT_VERSION = 2;

/** Antwort auf die Frage nach der Sicherung (lib/consent.ts): an mit Fassung, aus oder noch nicht gefragt, je Besitzer. */
export type DiaryBackup = ConsentAnswer;

/** Voreinstellung: noch nicht gefragt – ohne Ja sichert die App nichts. */
export const DEFAULT_DIARY_BACKUP: DiaryBackup = UNASKED;

/** Was für den Besitzer gilt: noch nicht gefragt, an (Einwilligung) oder aus (Nein bzw. widerrufen). */
export type DiaryBackupStatus = ConsentStatus;

export function diaryBackupStatus(backup: DiaryBackup, owner: string, current = DIARY_CONSENT_VERSION): DiaryBackupStatus {
  return consentStatus(backup, owner, current);
}

/**
 * Die Frage kommt wieder, weil sich der Text geändert hat: Dieser Besitzer hatte einer älteren Fassung zugestimmt. Die
 * Frage sagt dann, was neu ist, und dass „Nein“ die Sicherung ausschaltet und auf dem Server löscht.
 */
export function diaryBackupRenewal(backup: DiaryBackup, owner: string, current = DIARY_CONSENT_VERSION): boolean {
  return backup.on && backup.owner === owner && (backup.version ?? 0) < current;
}

/** Antwort auf die Frage bzw. „Sicherung ausschalten“, jetzt, für diesen Besitzer. */
export function answerDiaryBackup(yes: boolean, owner: string, now = new Date()): DiaryBackup {
  return answerConsent(yes, owner, DIARY_CONSENT_VERSION, now);
}

/**
 * Gespeicherten Wert prüfen. Ältere Fassungen der App kennen ihn nicht bzw. speicherten nur { on, at }: Wer bisher
 * automatisch sicherte, wird gefragt (seine Sicherung bleibt auf dem Server, bis er Nein sagt); wer die Sicherung vor
 * V0.2 gelöscht hatte, behält „aus“. Unlesbares gilt als „noch nicht gefragt“ – lieber nichts senden und neu fragen.
 */
export function readDiaryBackup(raw: unknown): DiaryBackup {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_DIARY_BACKUP;
  const { on, version, at, owner } = raw as Record<string, unknown>;
  if (typeof on !== "boolean") return DEFAULT_DIARY_BACKUP;
  if (!("owner" in raw)) {
    // Fassung vor V0.2: nur „aus nach dem Löschen“ bleibt; „an“ war keine Einwilligung.
    return !on && isTime(at) ? { on: false, version: null, at, owner: null } : DEFAULT_DIARY_BACKUP;
  }
  if (!isTime(at) || typeof owner !== "string" || owner === "") return DEFAULT_DIARY_BACKUP;
  if (on) return typeof version === "number" && Number.isInteger(version) && version >= 1 ? { on, version, at, owner } : DEFAULT_DIARY_BACKUP;
  return version === null ? { on, version, at, owner } : DEFAULT_DIARY_BACKUP;
}

/**
 * Was der Server für diesen Besitzer zuletzt gespeichert hat, gilt – mit Konto die Einwilligung des Kontos, auch wenn
 * sie auf einem anderen Gerät gegeben bzw. widerrufen wurde. Ohne Ereignis oder bei einer älteren Fassung bleibt die
 * Antwort auf dem Gerät.
 */
export function fromServerConsent(backup: DiaryBackup, owner: string, consent: ConsentEvent | undefined, current = DIARY_CONSENT_VERSION): DiaryBackup {
  // Hat das Konto einer älteren Fassung zugestimmt (z. B. auf einem anderen Gerät oder als Gerät vor dem Anmelden), gibt
  // es dort schon eine Sicherung: Die Frage kommt dann als Erneuerung – mit dem Hinweis, dass „Nein“ sie löscht. Gesendet
  // wird bis zur Antwort nichts (eine ältere Fassung gilt als „noch nicht gefragt“).
  const older = consent?.action === "given" && consent.version < current;
  if (older && consentStatus(backup, owner, current) === "unasked" && !diaryBackupRenewal(backup, owner, current)) {
    return { on: true, version: consent.version, at: consent.at, owner };
  }
  return applyServerConsent(backup, owner, consent, current);
}

/**
 * Was nach „consent_required“ gilt: Nach einem Widerruf – etwa auf einem anderen Gerät des Kontos, auch mitten in einem
 * Abgleich – bleibt die Sicherung aus. Kennt der Server keine Einwilligung (z. B. nach dem Umzug auf eine leere
 * Datenbank oder wenn er sie früher nicht speichern konnte), fragt die App neu. Gilt die Antwort inzwischen für einen
 * anderen Besitzer (angemeldet, abgemeldet), ändert sich nichts.
 */
export function afterConsentRequired(backup: DiaryBackup, owner: string, consent: ConsentEvent | null): DiaryBackup {
  return afterConsentRefused(backup, owner, consent, DIARY_CONSENT_VERSION);
}

/** Die Frage auf „Heute“: nach dem ersten Eintrag, sobald ein Server eingestellt ist, bis eine Antwort da ist. */
export function showDiaryQuestion(p: { server: boolean; entries: number; status: DiaryBackupStatus; signedIn: boolean; claimed: boolean }): boolean {
  // Mit Konto erst, wenn das Gerät übernommen ist – danach kommt die Einwilligung des Kontos (GET /api/consents).
  return p.server && p.entries > 0 && p.status === "unasked" && (!p.signedIn || p.claimed);
}

/**
 * „Ja, sichern“ auf dem Server nachweisen (PUT /api/consents/diary). Ein älterer Server ohne Einwilligungen antwortet
 * mit 404 – dann gilt die Einwilligung nur auf dem Gerät („local“), die App fragt trotzdem. Andere Fehler gehen weiter.
 */
export const recordDiaryConsent = recordConsent;

/**
 * Die Sicherung auf dem Server löschen: die Einwilligung widerrufen (DELETE /api/consents/diary, der Server löscht
 * dabei die Sicherung). Ein älterer Server kennt das nicht – ohne Konto dann „Sicherung auf dem Server löschen“
 * (DELETE /api/diary/device, `deleteDevice`; mit Konto null). Kann er gar nicht löschen: „unsupported“.
 */
export async function removeServerBackup(calls: { withdraw: () => Promise<unknown>; deleteDevice: (() => Promise<void>) | null }): Promise<"deleted" | "unsupported"> {
  try {
    await calls.withdraw();
    return "deleted";
  } catch (e) {
    if (!unknownRoute(e)) throw e;
  }
  if (!calls.deleteDevice) return "unsupported";
  try {
    await calls.deleteDevice();
    return "deleted";
  } catch (e) {
    if (unknownRoute(e)) return "unsupported";
    throw e;
  }
}

/**
 * Nach dem Löschen der Sicherung auf dem Server: Die Marke des letzten Abgleichs gehört zu einer Sicherung, die es nicht
 * mehr gibt – ohne sie gleicht die App nach dem Einschalten von vorn ab (alles hoch, alles zurück). Einträge,
 * Löschmarken und was noch hoch muss, bleiben auf dem Gerät. Die Marke eines anderen Besitzers bleibt.
 */
export function forgetServerBackup<T extends { sync: { owner: string } | null }>(diary: T, owner: string): T {
  return diary.sync?.owner === owner ? { ...diary, sync: null } : diary;
}

/**
 * „Sicherung ausschalten“ (und „Nein“, wenn es schon eine Sicherung geben kann): erst aus, dann warten, bis ein
 * laufender Abgleich fertig ist, und erst dann löschen – sonst legte ein Abgleich, der gerade unterwegs ist, die
 * Sicherung gleich wieder an. Klappt das Löschen nicht, gilt wieder der vorige Stand (lib/consent.ts).
 */
export const switchOffDiaryBackup = switchOffConsent;
