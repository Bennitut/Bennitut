// Automatische Sicherung des Tagebuchs auf dem Server – erst nach der Einwilligung (Backlog V0.2 Teil 2; Benjamins
// Antwort 1 vom 10.12.2026: ausdrückliche Einwilligung nach Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO, erst
// nach dem Ja, im Profil abschaltbar). Die App fragt auf „Heute“ nach dem ersten Eintrag und im Profil unter
// 💾 Sicherung (components/DiaryConsent.tsx); „Ja, sichern“ weist die Einwilligung auf dem Server nach
// (PUT /api/consents/diary), „Sicherung ausschalten“ widerruft sie (DELETE /api/consents/diary) – dabei löscht der
// Server die Sicherung. Die Antwort gilt je Besitzer: mit Konto für das Konto (dessen Einwilligung gilt auf allen
// Geräten, GET /api/consents), sonst für die Geräte-Kennung des Servers – ein anderes Konto oder ein anderer Server
// fragt neu. Ohne native Module, damit es in test/ läuft.

/**
 * Fassung des Einwilligungstexts (Datenschutzerklärung B5, i18n „diaryConsent.*“). Erhöhen, wenn sich wesentlich
 * ändert, was gesichert wird oder wer es bekommt – dann fragt die App neu.
 * 1 (11.12.2026): Tag und Uhrzeit, Gericht, Kalorien und Nährwerte, Herkunft des Eintrags; mit Konto im Konto, sonst
 * unter der Geräte-Kennung.
 */
export const DIARY_CONSENT_VERSION = 1;

export interface DiaryBackup {
  /** true: „Ja, sichern“ – das Tagebuch geht automatisch auf den Server. */
  on: boolean;
  /** Fassung des Texts, dem zugestimmt wurde; null ohne Zustimmung. */
  version: number | null;
  /** Wann geantwortet bzw. umgeschaltet (ISO); null = noch nicht gefragt. */
  at: string | null;
  /**
   * Für wen die Antwort gilt: „user:<id>“ bzw. „device:<Geräte-Kennung>“; null nur bei „aus“ aus der Zeit vor V0.2
   * (damals galt der Schalter für jeden Besitzer auf diesem Gerät).
   */
  owner: string | null;
}

/** Voreinstellung: noch nicht gefragt – ohne Ja sichert die App nichts. */
export const DEFAULT_DIARY_BACKUP: DiaryBackup = { on: false, version: null, at: null, owner: null };

/** Was für den Besitzer gilt: noch nicht gefragt, an (Einwilligung) oder aus (Nein bzw. widerrufen). */
export type DiaryBackupStatus = "unasked" | "on" | "off";

export function diaryBackupStatus(backup: DiaryBackup, owner: string, current = DIARY_CONSENT_VERSION): DiaryBackupStatus {
  if (backup.on) return backup.owner === owner && (backup.version ?? 0) >= current ? "on" : "unasked";
  return backup.at !== null && (backup.owner === owner || backup.owner === null) ? "off" : "unasked";
}

/** Antwort auf die Frage bzw. „Sicherung ausschalten“, jetzt, für diesen Besitzer. */
export function answerDiaryBackup(yes: boolean, owner: string, now = new Date()): DiaryBackup {
  return { on: yes, version: yes ? DIARY_CONSENT_VERSION : null, at: now.toISOString(), owner };
}

const isTime = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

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

/** Ein Ereignis aus GET /api/consents (server/src/consent/store.ts). */
export interface ConsentEvent {
  kind: string;
  action: "given" | "withdrawn";
  version: number;
  at: string;
}

/**
 * Was der Server für diesen Besitzer zuletzt gespeichert hat, gilt – mit Konto die Einwilligung des Kontos, auch wenn
 * sie auf einem anderen Gerät gegeben bzw. widerrufen wurde. Ohne Ereignis oder bei einer älteren Fassung bleibt die
 * Antwort auf dem Gerät.
 */
export function fromServerConsent(backup: DiaryBackup, owner: string, consent: ConsentEvent | undefined, current = DIARY_CONSENT_VERSION): DiaryBackup {
  if (!consent) return backup;
  const status = diaryBackupStatus(backup, owner, current);
  if (consent.action === "given") {
    if (consent.version < current || status === "on") return backup;
    return { on: true, version: consent.version, at: consent.at, owner };
  }
  return status === "off" && backup.owner === owner ? backup : { on: false, version: null, at: consent.at, owner };
}

const isConsentEvent = (value: unknown): value is ConsentEvent => {
  if (!value || typeof value !== "object") return false;
  const { kind, action, version, at } = value as Record<string, unknown>;
  return typeof kind === "string" && (action === "given" || action === "withdrawn") && typeof version === "number" && Number.isInteger(version) && isTime(at);
};

/**
 * Seit V0.2 Teil 2b nimmt der Server das Tagebuch nur mit Einwilligung an (server/src/consent/store.ts,
 * whileConsented). Fehlt sie, antwortet er mit 403 „consent_required“ und dem letzten Ereignis – das liefert diese
 * Funktion (null, wenn es keins gibt oder es unlesbar ist); bei anderen Fehlern undefined.
 */
export function consentRequired(e: unknown): { consent: ConsentEvent | null } | undefined {
  if ((e as { code?: unknown } | null)?.code !== "consent_required") return undefined;
  const consent = ((e as { details?: { consent?: unknown } }).details ?? {}).consent;
  return { consent: isConsentEvent(consent) ? consent : null };
}

/**
 * Was nach „consent_required“ gilt: Nach einem Widerruf – etwa auf einem anderen Gerät des Kontos, auch mitten in einem
 * Abgleich – bleibt die Sicherung aus. Kennt der Server keine Einwilligung (z. B. nach dem Umzug auf eine leere
 * Datenbank oder wenn er sie früher nicht speichern konnte), fragt die App neu. Gilt die Antwort inzwischen für einen
 * anderen Besitzer (angemeldet, abgemeldet), ändert sich nichts.
 */
export function afterConsentRequired(backup: DiaryBackup, owner: string, consent: ConsentEvent | null): DiaryBackup {
  if (backup.owner !== owner) return backup;
  if (consent?.action === "withdrawn") return fromServerConsent(backup, owner, consent);
  return backup.on ? DEFAULT_DIARY_BACKUP : backup;
}

/** Die Frage auf „Heute“: nach dem ersten Eintrag, sobald ein Server eingestellt ist, bis eine Antwort da ist. */
export function showDiaryQuestion(p: { server: boolean; entries: number; status: DiaryBackupStatus; signedIn: boolean; claimed: boolean }): boolean {
  // Mit Konto erst, wenn das Gerät übernommen ist – danach kommt die Einwilligung des Kontos (GET /api/consents).
  return p.server && p.entries > 0 && p.status === "unasked" && (!p.signedIn || p.claimed);
}

/** Fehler eines älteren Servers, der die Schnittstelle nicht kennt. */
const unknownRoute = (e: unknown) => (e as { status?: unknown } | null)?.status === 404;

/**
 * „Ja, sichern“ auf dem Server nachweisen (PUT /api/consents/diary). Ein älterer Server ohne Einwilligungen antwortet
 * mit 404 – dann gilt die Einwilligung nur auf dem Gerät („local“), die App fragt trotzdem. Andere Fehler gehen weiter.
 */
export async function recordDiaryConsent(give: () => Promise<void>): Promise<"recorded" | "local"> {
  try {
    await give();
    return "recorded";
  } catch (e) {
    if (unknownRoute(e)) return "local";
    throw e;
  }
}

/**
 * Die Sicherung auf dem Server löschen: die Einwilligung widerrufen (DELETE /api/consents/diary, der Server löscht
 * dabei die Sicherung). Ein älterer Server kennt das nicht – ohne Konto dann „Sicherung auf dem Server löschen“
 * (DELETE /api/diary/device, `deleteDevice`; mit Konto null). Kann er gar nicht löschen: „unsupported“.
 */
export async function removeServerBackup(calls: { withdraw: () => Promise<void>; deleteDevice: (() => Promise<void>) | null }): Promise<"deleted" | "unsupported"> {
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
 * „deleted“: aus und auf dem Server gelöscht; „local“: aus, aber der Server kann (noch) nicht löschen; „offline“ bzw.
 * „failed“: nicht geklappt, es gilt der vorige Stand.
 */
export type SwitchOffResult = "deleted" | "local" | "offline" | "failed";

/** Die Schritte, die der Store (lib/store.tsx) dafür ausführt. */
export interface SwitchOffSteps {
  /** Sicherung für diesen Besitzer ausschalten – ab jetzt beginnt kein Abgleich des Tagebuchs mehr. */
  switchOff: () => void;
  /** Wartet, bis ein gerade laufender Abgleich fertig ist. */
  idle: () => Promise<void>;
  /** Sicherung auf dem Server löschen (`removeServerBackup`). */
  remove: () => Promise<"deleted" | "unsupported">;
  /** Gelöscht: die Marke des letzten Abgleichs vergessen (`forgetServerBackup`). */
  deleted: () => void;
  /** Nicht gelöscht: den vorigen Stand wiederherstellen – der Server hat die Sicherung ja noch. */
  restore: () => void;
}

/**
 * „Sicherung ausschalten“ (und „Nein“, wenn es schon eine Sicherung geben kann): erst aus, dann warten, bis ein
 * laufender Abgleich fertig ist, und erst dann löschen – sonst legte ein Abgleich, der gerade unterwegs ist, die
 * Sicherung gleich wieder an. Klappt das Löschen nicht, gilt wieder der vorige Stand.
 */
export async function switchOffDiaryBackup(steps: SwitchOffSteps): Promise<SwitchOffResult> {
  steps.switchOff();
  let removed: "deleted" | "unsupported";
  try {
    await steps.idle();
    removed = await steps.remove();
  } catch (e) {
    steps.restore();
    return (e as { code?: unknown } | null)?.code === "network" ? "offline" : "failed";
  }
  if (removed === "unsupported") return "local";
  steps.deleted();
  return "deleted";
}
