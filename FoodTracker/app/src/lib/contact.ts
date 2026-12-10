// Kontaktformular (Vorrang 2, Antwort 6 vom 24.11.2026): Prüfen wie der Server (server/src/contact/messages.ts), was
// an den Server geht, und der Weg über die E-Mail-App, wenn es keinen Server gibt oder er das Formular nicht kennt.
// Ohne native Module, damit die Tests in test/ laufen.

import type { TKey } from "../i18n";
import { looksLikeEmail } from "./account";
import type { ServerHealth } from "./serverStatus";

export const CONTACT_TOPICS = ["question", "feedback", "bug", "privacy", "other"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export type ContactPlatform = "ios" | "android" | "web";

/** Text zum Thema (Auswahl im Formular, Betreff der E-Mail, Admin-Bereich). */
export const CONTACT_TOPIC_KEYS: Record<ContactTopic, TKey> = {
  question: "contact.topicQuestion",
  feedback: "contact.topicFeedback",
  bug: "contact.topicBug",
  privacy: "contact.topicPrivacy",
  other: "contact.topicOther",
};

/** Wie im Server: Länge der Nachricht ohne Leerraum am Anfang und Ende. */
export const CONTACT_MESSAGE_MIN_LENGTH = 10;
export const CONTACT_MESSAGE_MAX_LENGTH = 5000;
export const CONTACT_NAME_MAX_LENGTH = 80;

export interface ContactDraft {
  topic: ContactTopic;
  name: string;
  /** Adresse für die Antwort; "" = keine. */
  email: string;
  message: string;
}

export type ContactProblem = "tooShort" | "tooLong" | "invalidEmail" | "nameTooLong";

/** Nachricht aus dem Kontaktformular im Admin-Bereich (GET /api/admin/contact). */
export interface ContactMessageView {
  id: string;
  createdAt: string;
  topic: ContactTopic;
  name: string;
  email: string | null;
  message: string;
  language: string;
  platform: ContactPlatform | null;
  account: { name: string; email: string | null } | null;
}

/** Was vor dem Absenden noch nicht passt (null = alles gut). */
export function contactProblem(draft: ContactDraft): ContactProblem | null {
  const message = draft.message.trim();
  if (message.length < CONTACT_MESSAGE_MIN_LENGTH) return "tooShort";
  if (message.length > CONTACT_MESSAGE_MAX_LENGTH) return "tooLong";
  const email = draft.email.trim();
  // Dieselbe Regel wie der Server (z.email()), siehe lib/account.ts.
  if (email && !looksLikeEmail(email)) return "invalidEmail";
  if (draft.name.trim().length > CONTACT_NAME_MAX_LENGTH) return "nameTooLong";
  return null;
}

/** Inhalt von POST /api/contact; `platform` nur, wenn der Server sie kennt (iOS, Android, Web). */
export function contactPayload(draft: ContactDraft, language: string, platform: string) {
  return {
    topic: draft.topic,
    name: draft.name.trim(),
    email: draft.email.trim(),
    message: draft.message.trim(),
    language,
    ...(platform === "ios" || platform === "android" || platform === "web" ? { platform: platform as ContactPlatform } : {}),
  };
}

/**
 * Wohin die Nachricht geht: „server“, wenn der Server das Formular kennt (`contact` in /api/health), „checking“, solange
 * die Antwort aussteht, sonst „email“ – ohne Server, wenn er nicht antwortet oder ein älterer Server ist.
 * `health`: undefined = wird noch geprüft, null = keine Antwort.
 */
export function contactRoute(hasServer: boolean, health: ServerHealth | null | undefined): "server" | "checking" | "email" {
  if (!hasServer) return "email";
  if (health === undefined) return "checking";
  return health?.ok && health.contact === true ? "server" : "email";
}

/** mailto-Adresse mit Betreff und Text – Leerzeichen als %20 (manche Mail-Apps zeigen „+“ sonst wörtlich). */
function mailto(to: string, fields: Record<string, string>): string {
  const query = Object.entries(fields)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `mailto:${to}?${query}`;
}

/** Die Nachricht als E-Mail an den Betreiber (Weg ohne Server): Text und – falls angegeben – der Name darunter. */
export function contactMailto(draft: ContactDraft, { to, subject }: { to: string; subject: string }): string {
  const name = draft.name.trim();
  const body = draft.message.trim() + (name ? `\n\n– ${name}` : "");
  return mailto(to, { subject, body });
}

/** „Antworten“ im Admin-Bereich: neue E-Mail an die Antwortadresse. */
export function replyMailto(to: string, subject: string): string {
  return mailto(to, { subject });
}
