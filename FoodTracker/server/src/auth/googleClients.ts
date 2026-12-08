// „Mit Google anmelden“ (Backlog V3.3): Client-IDs aus GOOGLE_WEB_CLIENT_ID und GOOGLE_CLIENT_IDS (server/.env).
// Google vergibt Client-IDs in der Form „<Nummer>-<Zeichen>.apps.googleusercontent.com“ (docs/GOOGLE-ANMELDUNG.md) und
// zeigt beim Anlegen gleich daneben den Clientschlüssel („GOCSPX-…“). Der ist geheim und gehört nicht hierher: Die
// Web-Client-ID bekommt jede App über /api/auth/config – ein Schlüssel an ihrer Stelle wäre damit öffentlich. Der
// Server nimmt ihn deshalb nicht an, die Startmeldung sagt, was zu tun ist (startInfo.ts, googleLine).

export interface GoogleClients {
  /** Client-ID vom Typ „Webanwendung“ für den Knopf im Browser; fehlt, wenn keine eingetragen oder verworfen ist. */
  webClientId?: string;
  /** Weitere Client-IDs, z. B. für iOS und Android in einem eigenen Build. */
  otherClientIds: string[];
  /** In GOOGLE_WEB_CLIENT_ID steht der Clientschlüssel (verworfen) bzw. etwas in ungewohnter Form (trotzdem genutzt). */
  problem?: "secret" | "format";
}

const CLIENT_ID = /^\d+-[0-9a-z]+\.apps\.googleusercontent\.com$/;

export function parseGoogleClients(webClientId: string | undefined, otherClientIds: string | undefined): GoogleClients {
  const others = (otherClientIds ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const web = webClientId?.trim();
  if (!web) return { otherClientIds: others };
  if (web.startsWith("GOCSPX-")) return { otherClientIds: others, problem: "secret" };
  return CLIENT_ID.test(web) ? { webClientId: web, otherClientIds: others } : { webClientId: web, otherClientIds: others, problem: "format" };
}
