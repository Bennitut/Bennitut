// Nutzerverzeichnis nur mit Zustimmung (Backlog V0.2 Teil 5, Aufgabe 18 c; Datenschutzerklärung B2): Ins Verzeichnis
// kommt ein Konto nur, wenn es zustimmt – bei der Registrierung mit „Im Nutzerverzeichnis zeigen“
// (components/PasswordSignIn.tsx) oder später im Profil bzw. im Verzeichnis selbst (components/DirectoryListing.tsx),
// voreingestellt aus. Anders als bei Tagebuch und Abgleich schickt die App dafür keine Daten: Wer im Verzeichnis steht,
// entscheidet der Server anhand der Einwilligung `directory` (server/src/consent/store.ts), die er zum Nachweis
// speichert. Die App merkt sich deshalb nichts auf dem Gerät, nur was der Server zuletzt dazu gesagt hat. Ohne native
// Module, damit es in test/ läuft.
import type { ConsentEvent } from "./consent";
import type { ServerHealth } from "./serverStatus";

/**
 * Fassung des Texts „Im Nutzerverzeichnis zeigen“ (i18n „account.directoryShow…“). Erhöhen, wenn sich wesentlich
 * ändert, was das Verzeichnis von einem Konto zeigt oder wer es sieht.
 * 1 (18.12.2026): Name, Rolle, seit wann dabei, Zahl der geteilten Fotos und Rezepte – für alle Angemeldeten, ohne
 * E-Mail-Adresse.
 */
export const DIRECTORY_CONSENT_VERSION = 1;

/** Was die App vom Server zum Verzeichnis weiß: für welches Konto und dessen letztes Ereignis (null: nie zugestimmt). */
export interface DirectoryConsent {
  owner: string;
  event: ConsentEvent | null;
}

/** „unknown“, solange der Server für dieses Konto nicht geantwortet hat – dann zeigt die App keinen Schalter. */
export type DirectoryStatus = "on" | "off" | "unknown";

/**
 * Aus GET /api/consents bzw. der Antwort auf PUT und DELETE /api/consents/directory. Das Verzeichnis gibt es nur mit
 * Konto; ohne Konto null.
 */
export function fromServerDirectory(owner: string, event: ConsentEvent | null | undefined): DirectoryConsent | null {
  return owner.startsWith("user:") ? { owner, event: event ?? null } : null;
}

/** Steht das angemeldete Konto im Verzeichnis? Es zählt die letzte Antwort des Servers – gleich welcher Fassung. */
export function directoryStatus(known: DirectoryConsent | null, owner: string): DirectoryStatus {
  if (!owner.startsWith("user:") || known?.owner !== owner) return "unknown";
  return known.event?.action === "given" ? "on" : "off";
}

/**
 * Kennt der Server die Zustimmung zum Verzeichnis (/api/health nennt sie unter `consents`)? Ältere Server (bis V0.2
 * Teil 5) zeigen alle Konten und lehnen die Art ab – dort zeigt die App weder Haken noch Schalter.
 */
export function serverHasDirectoryConsent(health: ServerHealth | null | undefined): boolean {
  return Array.isArray(health?.consents) && health.consents.includes("directory");
}

/** Was die App beim Registrieren schickt (POST /api/auth/register); mit Haken die Fassung des Texts unter `directory`. */
export function registrationBody(
  email: string,
  password: string,
  name: string | undefined,
  listInDirectory: boolean,
): { email: string; password: string; name?: string; directory?: number } {
  return { email, password, ...(name ? { name } : {}), ...(listInDirectory ? { directory: DIRECTORY_CONSENT_VERSION } : {}) };
}
