import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "../storage/db.js";

// Kontaktformular (Vorrang 2, Antwort 6 vom 24.11.2026): Nachrichten an den Betreiber. Der Server leitet sie per
// E-Mail an CONTACT_EMAIL weiter (braucht SMTP_*) und löscht sie danach; ohne Weiterleitung liegen sie zum Abholen im
// Admin-Bereich der App. So gibt es neben der E-Mail-Adresse einen zweiten Kontaktweg fürs Impressum (§ 5 ECG) – und
// die Telefonnummer kann dort raus.

export const CONTACT_TOPICS = ["question", "feedback", "bug", "privacy", "other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export const CONTACT_PLATFORMS = ["ios", "android", "web"] as const;
export type ContactPlatform = (typeof CONTACT_PLATFORMS)[number];

/** Länge der Nachricht in Zeichen (ohne Leerraum am Anfang und Ende); die App prüft dasselbe vor dem Absenden. */
export const CONTACT_MESSAGE_MIN_LENGTH = 10;
export const CONTACT_MESSAGE_MAX_LENGTH = 5000;
export const CONTACT_NAME_MAX_LENGTH = 80;
/** Nach so vielen Tagen löscht der Server Nachrichten, die niemand erledigt hat (so steht es in der Datenschutzerklärung). */
export const CONTACT_KEEP_DAYS = 180;
/** Höchstens so viele Nachrichten liegen auf dem Server; darüber antwortet er 503 `contact_full` (die App bietet die E-Mail an). */
export const CONTACT_MAX_STORED = 1000;

const DAY_MS = 24 * 60 * 60_000;

export interface NewContactMessage {
  topic: ContactTopic;
  /** Name zum Anreden, "" = keiner. */
  name: string;
  /** Adresse für die Antwort; null = keine angegeben (dann lässt sich nicht antworten). */
  email: string | null;
  message: string;
  /** Sprache der App, z. B. „de-AT“ – in dieser Sprache antworten. */
  language: string;
  platform: ContactPlatform | null;
  /** Konto, falls angemeldet; ohne Konto merkt sich der Server weder Geräte-ID noch IP-Adresse. */
  accountId: string | null;
}

export interface ContactMessage extends NewContactMessage {
  id: string;
  createdAt: string;
}

/** Für den Admin-Bereich: dazu Name und Adresse des Kontos, falls die Nachricht mit Konto kam. */
export interface ContactMessageView extends ContactMessage {
  account: { name: string; email: string | null } | null;
}

interface Row {
  id: string;
  created_at: string;
  topic: string;
  name: string;
  email: string | null;
  message: string;
  language: string;
  platform: string | null;
  account_id: string | null;
  account_name?: string | null;
  account_email?: string | null;
}

const COLUMNS = ["id", "created_at", "topic", "name", "email", "message", "language", "platform", "account_id"] as const;

const toMessage = (r: Row): ContactMessage => ({
  id: r.id,
  createdAt: r.created_at,
  topic: (CONTACT_TOPICS as readonly string[]).includes(r.topic) ? (r.topic as ContactTopic) : "other",
  name: r.name,
  email: r.email ?? null,
  message: r.message,
  language: r.language,
  platform: (CONTACT_PLATFORMS as readonly string[]).includes(r.platform ?? "") ? (r.platform as ContactPlatform) : null,
  accountId: r.account_id ?? null,
});

/** Ein Name in einer Zeile: Zeilenumbrüche und Steuerzeichen werden zu Leerzeichen (z. B. für die Mail). */
const oneLine = (text: string) => text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/ {2,}/g, " ").trim();
/** Die Nachricht behält ihre Zeilen; andere Steuerzeichen fallen weg. */
const multiLine = (text: string) => text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();

/**
 * Nachrichten aus dem Kontaktformular in der Tabelle contact_messages (Migration 4). Nachrichten, die älter als
 * CONTACT_KEEP_DAYS sind, löscht der Speicher bei jedem Zugriff und index.ts einmal am Tag.
 */
export class ContactStore {
  private readonly maxStored: number;
  private readonly keepDays: number;
  private readonly now: () => number;
  /** Zuletzt vergebener Zeitpunkt: streng steigend, damit „neueste zuerst“ auch bei gleicher Millisekunde stimmt. */
  private last = 0;

  constructor(
    private readonly db: Db,
    options: { maxStored?: number; keepDays?: number; now?: () => number } = {},
  ) {
    this.maxStored = options.maxStored ?? CONTACT_MAX_STORED;
    this.keepDays = options.keepDays ?? CONTACT_KEEP_DAYS;
    this.now = options.now ?? Date.now;
  }

  /** Speichert eine Nachricht – oder "full", wenn schon CONTACT_MAX_STORED Nachrichten auf dem Server liegen. */
  async add(input: NewContactMessage): Promise<ContactMessage | "full"> {
    await this.purge();
    this.last = Math.max(this.now(), this.last + 1);
    const message: ContactMessage = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(this.last).toISOString(),
      name: oneLine(input.name),
      message: multiLine(input.message),
    };
    return this.db.transaction(async (tx) => {
      const count = await tx.get<{ n: number | string }>("SELECT COUNT(*) AS n FROM contact_messages");
      if (Number(count?.n ?? 0) >= this.maxStored) return "full" as const;
      await tx.run(`INSERT INTO contact_messages (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")})`, [
        message.id,
        message.createdAt,
        message.topic,
        message.name,
        message.email,
        message.message,
        message.language,
        message.platform,
        message.accountId,
      ]);
      return message;
    });
  }

  /** Alle Nachrichten, die neueste zuerst, mit Name und Adresse des Kontos (Admin-Bereich). */
  async list(): Promise<ContactMessageView[]> {
    await this.purge();
    const rows = await this.db.all<Row>(
      `SELECT ${COLUMNS.map((c) => `c.${c}`).join(", ")}, u.name AS account_name, u.email AS account_email
       FROM contact_messages c LEFT JOIN users u ON u.id = c.account_id
       ORDER BY c.created_at DESC, c.id DESC`,
    );
    return rows.map((r) => ({
      ...toMessage(r),
      account: r.account_id && r.account_name != null ? { name: r.account_name, email: r.account_email ?? null } : null,
    }));
  }

  /** Erledigt bzw. weitergeleitet: weg damit. */
  async remove(id: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM contact_messages WHERE id = ?", [id])) > 0;
  }

  /** Nachrichten eines Kontos für „Meine Daten exportieren“ (beim Löschen des Kontos gehen sie per Fremdschlüssel mit). */
  async forAccount(accountId: string): Promise<ContactMessage[]> {
    await this.purge();
    const rows = await this.db.all<Row>(`SELECT ${COLUMNS.join(", ")} FROM contact_messages WHERE account_id = ? ORDER BY created_at, id`, [accountId]);
    return rows.map(toMessage);
  }

  /** Löscht Nachrichten, die älter als CONTACT_KEEP_DAYS sind; liefert ihre Zahl. */
  purge(): Promise<number> {
    const cutoff = new Date(this.now() - this.keepDays * DAY_MS).toISOString();
    return this.db.run("DELETE FROM contact_messages WHERE created_at < ?", [cutoff]);
  }
}

const TOPIC_LABELS: Record<ContactTopic, string> = {
  question: "Frage",
  feedback: "Rückmeldung",
  bug: "Fehler",
  privacy: "Datenschutz",
  other: "Sonstiges",
};

const PLATFORM_LABELS: Record<ContactPlatform, string> = {
  ios: "iPhone/iPad",
  android: "Android",
  web: "Web-Version",
};

/**
 * Mail an den Betreiber (auf Deutsch). Im Betreff steht nichts, was Absender:innen eingegeben haben; die Antwortadresse
 * kommt als Reply-To dazu (app.ts), damit „Antworten“ im Mailprogramm gleich an die richtige Adresse geht.
 */
export function contactMail(m: ContactMessage, { account }: { account: { name: string; email: string | null } | null }): { subject: string; text: string } {
  const lines = [
    "Neue Nachricht aus dem FoodTracker-Kontaktformular",
    "",
    `Thema: ${TOPIC_LABELS[m.topic]}`,
    `Name: ${oneLine(m.name) || "–"}`,
    `Antwort an: ${m.email ?? "keine Adresse angegeben"}`,
    `Konto: ${account ? `${oneLine(account.name)}${account.email ? ` <${account.email}>` : ""}` : "keins"}`,
    `Sprache der App: ${m.language}`,
    `Gerät: ${m.platform ? PLATFORM_LABELS[m.platform] : "unbekannt"}`,
    `Eingegangen: ${m.createdAt} (UTC)`,
    "",
    "Nachricht:",
    m.message,
    "",
    "–",
    m.email
      ? "Antworten: einfach auf diese E-Mail antworten – die Antwort geht an die angegebene Adresse."
      : "Ohne Adresse lässt sich auf diese Nachricht nicht antworten.",
    "Auf dem Server ist die Nachricht nach dem Weiterleiten gelöscht.",
  ];
  return { subject: `FoodTracker – Kontaktformular: ${TOPIC_LABELS[m.topic]}`, text: `${lines.join("\n")}\n` };
}

/** CONTACT_EMAIL aus der Umgebung: leer = keine Weiterleitung, sonst eine E-Mail-Adresse (die Meldung nennt sie nicht). */
export function parseContactEmail(value: string | undefined): { ok: true; email: string | null } | { ok: false; problem: string } {
  const v = value?.trim() ?? "";
  if (v === "") return { ok: true, email: null };
  if (z.email().safeParse(v).success) return { ok: true, email: v };
  return { ok: false, problem: "CONTACT_EMAIL ist keine gültige E-Mail-Adresse (z. B. kontakt@example.org) – bitte in server/.env korrigieren." };
}
