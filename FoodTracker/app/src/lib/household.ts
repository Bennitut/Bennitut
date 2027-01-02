// Haushalt teilen (Backlog V5.8 Teil 3): Was die Karte „🏠 Haushalt“ im Profil vom Server liest und anbietet. Ein
// Haushalt teilt Plan mit Einkaufsliste, Vorrat und „Zusätzlich“ zwischen Konten (server/src/household/store.ts,
// sync/household.ts); Tagebuch, Gewicht und Essgewohnheiten bleiben persönlich. Die Verwaltung („owner“) lädt ein,
// entfernt Mitglieder und übergibt die Verwaltung; alle sehen, wer dazugehört, und können gehen. Anlegen und Beitreten
// gehen nur mit der Einwilligung in den Abgleich (Datenschutzerklärung B6). Ohne native Module, damit es in test/ läuft.
import type { TKey } from "../i18n";
import { isTime } from "./consent";
import type { SyncConsentStatus } from "./syncConsent";
import type { ServerHealth } from "./serverStatus";
import type { Recipe } from "./types";

export type HouseholdRole = "owner" | "member";

/**
 * Was beim Beitreten mit den eigenen Planungsdaten geschieht (server/src/household/store.ts, JOIN_MODES): „bring“ nimmt
 * sie mit (der neuere Plan gilt, Vorrat und „Zusätzlich“ kommen dazu), „replace“ übernimmt die des Haushalts.
 */
export type JoinMode = "bring" | "replace";
export const JOIN_MODES: readonly JoinMode[] = ["bring", "replace"];

export interface HouseholdMember {
  id: string;
  /** Anzeigename des Kontos – E-Mail-Adressen zeigt der Server den anderen nicht. */
  name: string;
  role: HouseholdRole;
  joinedAt: string;
  /** Das eigene Konto. */
  you: boolean;
}

export interface HouseholdInvite {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface Household {
  id: string;
  createdAt: string;
  /** Rolle des eigenen Kontos. */
  role: HouseholdRole;
  /** In der Reihenfolge des Servers: wer am längsten dabei ist, zuerst. */
  members: HouseholdMember[];
  /** Offene Einladungen – nur die Verwaltung sieht sie, sonst leer. */
  invites: HouseholdInvite[];
}

/** Grenzen, die der Server in /api/health nennt. */
export interface HouseholdLimits {
  maxMembers: number;
  /** So viele Tage gilt ein Einladungscode. */
  inviteDays: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;
const isRole = (value: unknown): value is HouseholdRole => value === "owner" || value === "member";

/** Grenzen aus /api/health; null, wenn der Server keine Haushalte kennt (ältere ohne Angabe) oder nicht antwortet. */
export function householdLimits(health: ServerHealth | null | undefined): HouseholdLimits | null {
  const limits: unknown = health?.household;
  if (!isObject(limits) || !isCount(limits.maxMembers) || !isCount(limits.inviteDays)) return null;
  return { maxMembers: limits.maxMembers, inviteDays: limits.inviteDays };
}

/**
 * Was die Karte zeigt: nichts ohne Server, ohne Konto und bei einem Server, der keine Haushalte kennt; ohne
 * Einwilligung in den Abgleich zuerst die Frage danach (die geteilten Daten liegen auf dem Server, der Server nimmt
 * Anlegen und Beitreten sonst nicht an); sonst alles.
 */
export function householdAccess(p: { server: boolean; signedIn: boolean; limits: HouseholdLimits | null; syncStatus: SyncConsentStatus }): "hidden" | "consent" | "ready" {
  if (!p.server || !p.signedIn || !p.limits) return "hidden";
  return p.syncStatus === "on" ? "ready" : "consent";
}

function readInviteRecord(raw: unknown): HouseholdInvite | null {
  if (!isObject(raw) || !isText(raw.id) || !isTime(raw.createdAt) || !isTime(raw.expiresAt)) return null;
  return { id: raw.id, createdAt: raw.createdAt, expiresAt: raw.expiresAt };
}

function readMember(raw: unknown): HouseholdMember | null {
  if (!isObject(raw) || !isText(raw.id) || typeof raw.name !== "string" || !isRole(raw.role) || !isTime(raw.joinedAt)) return null;
  return { id: raw.id, name: raw.name, role: raw.role, joinedAt: raw.joinedAt, you: raw.you === true };
}

/**
 * Antwort von GET und POST /api/household bzw. /api/household/join (`{ household }`): null ohne Haushalt. Passt sie
 * nicht – auch ohne eigenes Mitglied –, undefined: Dann meldet die Karte einen Fehler, statt das Anlegen anzubieten.
 */
export function readHousehold(raw: unknown): Household | null | undefined {
  if (!isObject(raw) || !("household" in raw)) return undefined;
  const h = raw.household;
  if (h === null) return null;
  if (!isObject(h) || !isText(h.id) || !isTime(h.createdAt) || !isRole(h.role) || !Array.isArray(h.members) || h.members.length === 0) return undefined;
  const members = h.members.map(readMember);
  if (members.some((m) => m === null) || !members.some((m) => m?.you)) return undefined;
  if (h.invites !== undefined && !Array.isArray(h.invites)) return undefined;
  const invites = (h.invites ?? []).map(readInviteRecord);
  if (invites.some((i) => i === null)) return undefined;
  return { id: h.id, createdAt: h.createdAt, role: h.role, members: members as HouseholdMember[], invites: invites as HouseholdInvite[] };
}

/** Antwort von POST /api/household/invites: der Code (nur in dieser Antwort) und die Einladung; null, wenn sie nicht passt. */
export function readInvite(raw: unknown): { code: string; invite: HouseholdInvite } | null {
  if (!isObject(raw) || typeof raw.code !== "string") return null;
  const code = normalizeInviteCode(raw.code);
  const invite = readInviteRecord(raw.invite);
  return code && invite ? { code, invite } : null;
}

/** Zeichen der Codes wie im Server (household/store.ts): ohne I, O, 0 und 1. */
const CODE = /^[A-HJ-NP-Z2-9]{10}$/;
/** Ein Code in einem längeren Text, so wie die App ihn teilt: „ABCDE-FGHJK“. */
const CODE_IN_TEXT = /(?:^|[^A-Za-z0-9])([A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5})(?![A-Za-z0-9])/;
/** Der Code als Angabe in einem Link (…/household?code=ABCDE-FGHJK). */
const CODE_PARAM = /[?&]code=([^&#\s]+)/i;

const compact = (text: string) => text.toUpperCase().replace(/[\s\-‐‑‒–—]+/g, "");

/**
 * Einladungscode, so wie ihn jemand eintippt oder einfügt: mit oder ohne Bindestrich, klein, mit Leerzeichen – auch
 * ein eingefügter Link zum Beitreten oder die ganze geteilte Nachricht. Ergebnis „ABCDE-FGHJK“; null, wenn kein Code
 * darin steckt.
 */
export function normalizeInviteCode(input: string): string | null {
  const format = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;
  const param = CODE_PARAM.exec(input)?.[1];
  if (param !== undefined) {
    let value = param;
    try {
      value = decodeURIComponent(param);
    } catch {
      // unlesbar kodiert: so nehmen, wie es ist
    }
    const code = compact(value);
    return CODE.test(code) ? format(code) : null;
  }
  const whole = compact(input);
  if (CODE.test(whole)) return format(whole);
  const found = CODE_IN_TEXT.exec(input)?.[1];
  return found ? found : null;
}

/** Pfad der Seite zum Beitreten (app/household.tsx) – in Links ohne führenden Schrägstrich. */
export const JOIN_PATH = "household";

/**
 * Link zum Beitreten in der Web-Version (V5.8 Teil 3b): die eigene Adresse samt Unterpfad (auf GitHub Pages „/Bennitut“,
 * `process.env.EXPO_BASE_URL`), dahinter /household?code=ABCDE-FGHJK. In der App baut ihn `Linking.createURL`
 * (components/HouseholdCard.tsx) – dort `foodtracker://…`, in Expo Go `exp://<Laptop>:8081/--/…`, das nur im selben WLAN
 * und bei laufendem Expo öffnet; deshalb nennt die Einladung auch den Code.
 */
export function webInviteLink(origin: string, baseUrl: string | undefined, code: string): string {
  const base = (baseUrl ?? "").trim().replace(/^\/+|\/+$/g, "");
  return `${origin.replace(/\/+$/, "")}${base ? `/${base}` : ""}/${JOIN_PATH}?code=${encodeURIComponent(code)}`;
}

/**
 * Code aus einem geöffneten Link (…/household?code=…, `useLocalSearchParams`): Anders als im Eingabefeld nur ein Code
 * allein – klein und mit Leerzeichen ja, aber kein Text drumherum und kein Link im Link. `invalid`: Der Link nennt etwas,
 * das kein Code ist; dann sagt die Seite es, statt etwas einzutragen. Beitreten muss man danach immer selbst.
 */
export function inviteFromLink(param: string | string[] | undefined): { code: string | null; invalid: boolean } {
  const value = Array.isArray(param) ? param[0] : param;
  if (value === undefined) return { code: null, invalid: false };
  const code = value.length <= 40 ? compact(value) : "";
  return CODE.test(code) ? { code: `${code.slice(0, 5)}-${code.slice(5)}`, invalid: false } : { code: null, invalid: true };
}

/**
 * Was die Seite zum Link zeigt: erst, wenn Server-Adresse und Anmeldung geladen sind (`ready` im Store); ohne Server
 * „Bald verfügbar“; dann, ob der Server antwortet und Haushalte kennt – vorher keine Anmeldung, die ins Leere führt;
 * ohne Konto „Anmelden oder registrieren“, sonst die Karte mit dem Code.
 */
export function joinLinkView(p: {
  ready: boolean;
  server: boolean;
  signedIn: boolean;
  health: ServerHealth | null | undefined;
}): "loading" | "noServer" | "checking" | "offline" | "unsupported" | "signIn" | "card" {
  if (!p.ready) return "loading";
  if (!p.server) return "noServer";
  if (p.health === undefined) return "checking";
  if (p.health === null) return "offline";
  if (!householdLimits(p.health)) return "unsupported";
  return p.signedIn ? "card" : "signIn";
}

/** Was man bei einem Mitglied tun kann: Nur die Verwaltung entfernt andere und übergibt an sie; sich selbst nie. */
export function memberActions(household: Household, member: HouseholdMember): { remove: boolean; handOver: boolean } {
  const allowed = household.role === "owner" && !member.you;
  return { remove: allowed, handOver: allowed };
}

/**
 * Was beim Verlassen geschieht (server/src/household/store.ts, leave): Geht das letzte Mitglied, ist der Haushalt weg;
 * geht die Verwaltung, übernimmt, wer am längsten dabei ist (`to`: dessen Name); sonst geht man einfach. Eine Kopie von
 * Plan, Einkaufsliste und Vorrat bekommt man in jedem Fall ins Konto.
 */
export function leaveOutcome(household: Household): { kind: "last" } | { kind: "handOver"; to: string } | { kind: "member" } {
  const others = household.members.filter((m) => !m.you);
  if (others.length === 0) return { kind: "last" };
  if (household.role !== "owner") return { kind: "member" };
  const next = [...others].sort((a, b) => Date.parse(a.joinedAt) - Date.parse(b.joinedAt))[0];
  return { kind: "handOver", to: next.name };
}

/**
 * Eigene Meldung beim Anlegen und Beitreten (`mode`), wo die allgemeine nicht reicht: Passen die mitgenommenen Daten
 * nicht mehr in den Haushalt (413 sync_full), geht es mit „ersetzen“; fehlt die Einwilligung in den Abgleich (etwa nach
 * einem Widerruf auf einem anderen Gerät), zuerst die. Sonst null – dann die allgemeine Meldung zum Fehler.
 */
export function householdErrorKey(code: string, mode?: JoinMode): TKey | null {
  if (code === "sync_full" && mode === "bring") return "household.joinTooMuch";
  if (code === "consent_required") return "household.consentMissing";
  return null;
}

/**
 * Vor dem Anlegen, Beitreten und Gehen gleicht die App einmal ab (V5.8 Teil 4a, lib/dataSync.ts) – hält ein Fehler dabei
 * die Aktion auf? `code`: Code des ApiError, null bei einem anderen Fehler (etwa einer unerwarteten Antwort). Ja ohne
 * Verbindung, bei zu vielen Anfragen und ohne Einwilligung bzw. Sitzung – dann ginge auch die Aktion nicht, oder gleich
 * danach ginge beides. Lehnt der Server den Abgleich selbst ab (etwa weil zu viel gespeichert ist), nein: Was auf dem
 * Gerät wartet, käme ohnehin nicht an, und man käme sonst nie mehr aus einem vollen Haushalt heraus.
 */
export function stopsHouseholdAction(code: string | null): boolean {
  return code === null || code === "network" || code === "consent_required" || code.startsWith("auth_") || code.endsWith("rate_limited");
}

/**
 * Welche Quelle ein Rezept nennt (`recipes.sources.*`): Ein eigenes Rezept, das nicht zu den eigenen gehört (`mine`),
 * kam im gemeinsamen Plan von jemand anderem im Haushalt (V5.8 Teil 4b, lib/dataSync.ts) – „Aus dem gemeinsamen Plan“
 * statt „Eigenes Rezept“. Importierte bleiben „Importiert“, mit dem Link zum Beitrag.
 */
export function recipeSourceKey(recipe: Pick<Recipe, "source">, mine: boolean): Recipe["source"]["kind"] | "shared" {
  return recipe.source.kind === "eigen" && !mine ? "shared" : recipe.source.kind;
}
