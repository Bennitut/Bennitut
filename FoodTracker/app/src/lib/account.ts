// Prüfungen fürs Konto mit E-Mail und Passwort, vor dem Absenden – dieselben Regeln wie im Server
// (server/src/auth/password.ts und z.email() bei der Registrierung). Ohne native Module, getestet in test/account.test.ts.
import type { Account } from "./types";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;

/** Länge in Zeichen nach NFKC (nicht in UTF-16-Einheiten), damit Emojis und Umlaute so zählen wie im Server. */
export const passwordLength = (password: string) => [...password.normalize("NFKC")].length;

export function passwordProblem(password: string, min = PASSWORD_MIN_LENGTH): "too_short" | "too_long" | null {
  const length = passwordLength(password);
  if (length < min) return "too_short";
  if (length > PASSWORD_MAX_LENGTH) return "too_long";
  return null;
}

/** Regel von Zod (z.email()), mit der der Server Adressen bei der Registrierung prüft. */
const EMAIL = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

export const looksLikeEmail = (email: string) => email.trim().length <= 254 && EMAIL.test(email.trim());

/** Dateiname für „Meine Daten exportieren“, wie ihn auch der Server vorschlägt. */
export const accountExportName = (date: string) => `foodtracker-konto-${date}.json`;

/** Standardgrenzen des Servers für Videos (VIDEO_MAX_MB, VIDEO_MAX_MINUTES), falls die Antwort keine nennt. */
const VIDEO_MAX_MB = 90;
const VIDEO_MAX_MINUTES = 10;
/** Standardplatz für Fotos je Konto auf dem Server (PHOTO_QUOTA_MB), falls die Antwort keinen nennt. */
const PHOTO_QUOTA_MB = 50;

/**
 * Werte für Fehlertexte aus der Antwort des Servers: Wartezeit nach zu vielen Versuchen in ganzen Minuten
 * (aufgerundet, mindestens 1), Mindestlänge des Passworts, die Grenzen für Videos beim Rezept-Import (`mb`, `max` in
 * Minuten) und der Platz für Fotos je Konto (`limit` in MB, bei 413 storage_full). Fehlen sie (älterer Server), gelten
 * Standardwerte.
 */
export function errorParams(details: Record<string, unknown>): { minutes: number; min: number; mb: number; max: number; limit: number } {
  const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
  const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / (1024 * 1024)));
  const retryAfter = positive(details.retryAfter) ? details.retryAfter : 60;
  const min = positive(details.minLength) ? details.minLength : PASSWORD_MIN_LENGTH;
  const mb = positive(details.maxBytes) ? megabytes(details.maxBytes) : VIDEO_MAX_MB;
  const max = positive(details.maxSeconds) ? Math.max(1, Math.round(details.maxSeconds / 60)) : VIDEO_MAX_MINUTES;
  const limit = positive(details.limitBytes) ? megabytes(details.limitBytes) : PHOTO_QUOTA_MB;
  return { minutes: Math.max(1, Math.ceil(retryAfter / 60)), min, mb, max, limit };
}

/**
 * Schlüssel für die Fehlermeldung: Nennt der Server einen Bereich (`scope`, z. B. beim aufgebrauchten KI-Budget
 * „account“ oder „anonymous“), zuerst der Text `errors.<code>_<scope>`, dann der allgemeine `errors.<code>`.
 */
export function errorKeys(code: string, details: Record<string, unknown>): string[] {
  const scope = typeof details.scope === "string" && /^[a-z]{1,20}$/.test(details.scope) ? details.scope : null;
  return [...(scope ? [`errors.${code}_${scope}`] : []), `errors.${code}`];
}

/**
 * Tag, ab dem es wieder geht (`resetAt` vom Server, z. B. beim aufgebrauchten KI-Budget), in der Sprache der App:
 * „1. Januar“, „January 1“. Der Server zählt Kalendermonate nach UTC, deshalb hier auch UTC. Fehlt die Angabe oder ist
 * sie unlesbar: der Erste des nächsten Monats.
 */
export function resetDate(details: Record<string, unknown>, language: string, now: Date = new Date()): string {
  const given = typeof details.resetAt === "string" ? new Date(details.resetAt) : null;
  const date = given && !Number.isNaN(given.getTime()) ? given : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  try {
    return date.toLocaleDateString(language, { day: "numeric", month: "long", timeZone: "UTC" });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

const PROVIDER_NAMES = { apple: "Apple", google: "Google", dev: "Test" } as const;

/** Name der Anmeldeart für „über …“; bei E-Mail und Passwort der übersetzte Text `emailLabel`. */
export const providerName = (provider: Account["provider"], emailLabel: string): string =>
  provider === "password" ? emailLabel : (PROVIDER_NAMES[provider] ?? provider);
