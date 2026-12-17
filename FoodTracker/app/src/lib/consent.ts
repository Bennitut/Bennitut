// Einwilligungen, die die App vor dem Senden einholt und der Server nachweist (Backlog V0.2; server/src/consent/store.ts):
// was für einen Besitzer gilt, die Antwort, was der Server zuletzt gespeichert hat, und das Ausschalten samt Löschen
// auf dem Server. Gemeinsam für die Sicherung des Tagebuchs (lib/diaryBackup.ts, Datenschutzerklärung B5) und den
// Abgleich mit dem Konto (lib/syncConsent.ts, B6). Ohne native Module, damit es in test/ läuft.

/** Ein Ereignis aus GET /api/consents (server/src/consent/store.ts). */
export interface ConsentEvent {
  kind: string;
  action: "given" | "withdrawn";
  version: number;
  at: string;
}

/** Antwort auf eine Frage nach einer Einwilligung, wie die App sie speichert. */
export interface ConsentAnswer {
  /** true: zugestimmt – die App schickt die Daten. */
  on: boolean;
  /** Fassung des Texts, dem zugestimmt wurde; null ohne Zustimmung. */
  version: number | null;
  /** Wann geantwortet bzw. umgeschaltet (ISO); null = noch nicht gefragt. */
  at: string | null;
  /**
   * Für wen die Antwort gilt: „user:<id>“ bzw. „device:<Geräte-Kennung>“; null nur beim Tagebuch bei „aus“ aus der Zeit
   * vor V0.2 (damals galt der Schalter für jeden Besitzer auf diesem Gerät).
   */
  owner: string | null;
}

/** Noch nicht gefragt – ohne Ja schickt die App nichts. */
export const UNASKED: ConsentAnswer = { on: false, version: null, at: null, owner: null };

/** Was für den Besitzer gilt: noch nicht gefragt, an (Einwilligung) oder aus (Nein bzw. widerrufen). */
export type ConsentStatus = "unasked" | "on" | "off";

/** `current`: Fassung des Texts, die die App heute zeigt – einer älteren Zustimmung fragt sie neu. */
export function consentStatus(answer: ConsentAnswer, owner: string, current: number): ConsentStatus {
  if (answer.on) return answer.owner === owner && (answer.version ?? 0) >= current ? "on" : "unasked";
  return answer.at !== null && (answer.owner === owner || answer.owner === null) ? "off" : "unasked";
}

/** Antwort auf die Frage bzw. „… ausschalten“, jetzt, für diesen Besitzer; `version`: Fassung des gezeigten Texts. */
export function answerConsent(yes: boolean, owner: string, version: number, now = new Date()): ConsentAnswer {
  return { on: yes, version: yes ? version : null, at: now.toISOString(), owner };
}

/**
 * Was der Server für diesen Besitzer zuletzt gespeichert hat, gilt – mit Konto die Einwilligung des Kontos, auch wenn
 * sie auf einem anderen Gerät gegeben bzw. widerrufen wurde. Ohne Ereignis oder bei einer älteren Fassung bleibt die
 * Antwort auf dem Gerät.
 */
export function applyServerConsent(answer: ConsentAnswer, owner: string, consent: ConsentEvent | undefined, current: number): ConsentAnswer {
  if (!consent) return answer;
  const status = consentStatus(answer, owner, current);
  if (consent.action === "given") {
    if (consent.version < current || status === "on") return answer;
    return { on: true, version: consent.version, at: consent.at, owner };
  }
  return status === "off" && answer.owner === owner ? answer : { on: false, version: null, at: consent.at, owner };
}

/**
 * Was nach „consent_required“ (siehe consentRequired) gilt: Nach einem Widerruf – etwa auf einem anderen Gerät des Kontos,
 * auch mitten in einem Abgleich – bleibt es aus. Kennt der Server keine Einwilligung (z. B. nach dem Umzug auf eine leere
 * Datenbank oder weil ein älterer Server sie nicht speichern konnte), fragt die App neu. Gilt die Antwort inzwischen für
 * einen anderen Besitzer (angemeldet, abgemeldet), ändert sich nichts.
 */
export function afterConsentRefused(answer: ConsentAnswer, owner: string, consent: ConsentEvent | null, current: number): ConsentAnswer {
  if (answer.owner !== owner) return answer;
  if (consent?.action === "withdrawn") return applyServerConsent(answer, owner, consent, current);
  return answer.on ? UNASKED : answer;
}

export const isTime = (value: unknown): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value));

const isConsentEvent = (value: unknown): value is ConsentEvent => {
  if (!value || typeof value !== "object") return false;
  const { kind, action, version, at } = value as Record<string, unknown>;
  return typeof kind === "string" && (action === "given" || action === "withdrawn") && typeof version === "number" && Number.isInteger(version) && isTime(at);
};

/**
 * Fehlt die Einwilligung, antwortet der Server mit 403 „consent_required“ und dem letzten Ereignis
 * (server/src/consent/store.ts, whileConsented) – das liefert diese Funktion (null, wenn es keins gibt oder es unlesbar
 * ist); bei anderen Fehlern undefined.
 */
export function consentRequired(e: unknown): { consent: ConsentEvent | null } | undefined {
  if ((e as { code?: unknown } | null)?.code !== "consent_required") return undefined;
  const consent = ((e as { details?: { consent?: unknown } }).details ?? {}).consent;
  return { consent: isConsentEvent(consent) ? consent : null };
}

/** Fehler eines älteren Servers, der die Schnittstelle nicht kennt. */
export const unknownRoute = (e: unknown) => (e as { status?: unknown } | null)?.status === 404;

/**
 * Die Zustimmung auf dem Server nachweisen (PUT /api/consents/:kind). Ein älterer Server ohne Einwilligungen antwortet
 * mit 404 – dann gilt die Einwilligung nur auf dem Gerät („local“), die App fragt trotzdem. Andere Fehler gehen weiter.
 */
export async function recordConsent(give: () => Promise<unknown>): Promise<"recorded" | "local"> {
  try {
    await give();
    return "recorded";
  } catch (e) {
    if (unknownRoute(e)) return "local";
    throw e;
  }
}

/**
 * Auf dem Server widerrufen (DELETE /api/consents/:kind) – was darauf beruht, löscht er dabei. Ein älterer Server ohne
 * Einwilligungen antwortet mit 404: „unsupported“. Andere Fehler gehen weiter.
 */
export async function withdrawOnServer(withdraw: () => Promise<unknown>): Promise<"deleted" | "unsupported"> {
  try {
    await withdraw();
    return "deleted";
  } catch (e) {
    if (unknownRoute(e)) return "unsupported";
    throw e;
  }
}

/**
 * „deleted“: aus und auf dem Server gelöscht; „local“: aus, aber der Server kann (noch) nicht löschen; „offline“ bzw.
 * „failed“: nicht geklappt, es gilt der vorige Stand.
 */
export type SwitchOffResult = "deleted" | "local" | "offline" | "failed";

/** Die Schritte, die der Store (lib/store.tsx) dafür ausführt. */
export interface SwitchOffSteps {
  /** Für diesen Besitzer ausschalten – ab jetzt beginnt kein Abgleich mehr. */
  switchOff: () => void;
  /** Wartet, bis ein gerade laufender Abgleich fertig ist. */
  idle: () => Promise<void>;
  /** Auf dem Server widerrufen und löschen; „unsupported“: ein älterer Server kann das nicht. */
  remove: () => Promise<"deleted" | "unsupported">;
  /** Gelöscht: die Marken des letzten Abgleichs vergessen – sie gehören zu Daten, die es nicht mehr gibt. */
  deleted: () => void;
  /** Nicht gelöscht: den vorigen Stand wiederherstellen – der Server hat die Daten ja noch. */
  restore: () => void;
}

/**
 * Ausschalten (und „Nein“, wenn es auf dem Server schon etwas geben kann): erst aus, dann warten, bis ein laufender
 * Abgleich fertig ist, und erst dann löschen – sonst legte ein Abgleich, der gerade unterwegs ist, die Daten gleich
 * wieder an. Klappt das Löschen nicht, gilt wieder der vorige Stand.
 */
export async function switchOffConsent(steps: SwitchOffSteps): Promise<SwitchOffResult> {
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
