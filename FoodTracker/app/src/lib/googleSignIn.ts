// „Mit Google anmelden“ (Backlog V3.3 Teil 2). Im Browser über „Google Identity Services“, wie Google es für Websites
// empfiehlt: Knopf von Google, das ID-Token kommt direkt an die Seite und geht an POST /api/auth/google. Das Skript von
// Google lädt erst, wenn jemand auf den eigenen Knopf „Mit Google anmelden“ tippt – vorher erfährt Google nichts, wie bei
// den selbst ausgelieferten Rezeptfotos. In Expo Go geht die Anmeldung nicht (Expo: „Expo Go cannot be used for local
// development and testing of OAuth or OpenID Connect-enabled apps“), dort steht ein Satz statt des Knopfs.
// Ohne native Module und ohne DOM, getestet in test/googleSignIn.test.ts.

/** Skript von Google Identity Services. */
export const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client";

/** So lange darf das Skript von Google brauchen, dann gilt es als nicht erreichbar (Werbeblocker, keine Verbindung). */
export const GOOGLE_SCRIPT_TIMEOUT_MS = 20_000;

/** Antwort von Google nach dem Tippen auf seinen Knopf (CredentialResponse). */
export interface GoogleCredentialResponse {
  /** ID-Token (JWT), das der Server prüft. */
  credential?: string;
  select_by?: string;
}

/** Was die App an google.accounts.id.initialize übergibt (IdConfiguration). */
export interface GoogleIdConfig {
  client_id: string;
  callback: (response: GoogleCredentialResponse) => void;
  ux_mode: "popup";
  auto_select: boolean;
  context: "signin";
}

/** Aussehen des Knopfs von Google (GsiButtonConfiguration). */
export interface GoogleButtonOptions {
  type: "standard";
  theme: "outline";
  size: "large";
  text: "signin_with";
  shape: "pill";
  logo_alignment: "left";
  /** Sprache des Knopfs, z. B. "de". */
  locale: string;
  /** Breite in Pixeln, bei Google höchstens 400. */
  width: number;
}

/** Was die App von google.accounts.id braucht. */
export interface GoogleIdApi {
  initialize(config: GoogleIdConfig): void;
  renderButton(parent: unknown, options: GoogleButtonOptions): void;
}

/** Was die Anmeldeseite zu Google zeigt. */
export type GoogleOption =
  /** Server ohne Google oder keine Client-ID für Websites: nichts. */
  | { kind: "off" }
  /** Im Browser: der eigene Knopf, danach der von Google. */
  | { kind: "button"; clientId: string }
  /** Im Browser über http mit einer WLAN-Adresse: Google nimmt nur https oder localhost – ein Satz statt des Knopfs. */
  | { kind: "insecure" }
  /** In der App auf dem Handy (Expo Go): ein Satz, warum es hier nicht geht. */
  | { kind: "native" };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function googleOption(input: {
  /** Platform.OS */
  platform: string;
  /** /api/auth/config → google */
  serverGoogle: boolean;
  /** /api/auth/config → googleWebClientId */
  serverClientId?: string;
  /** EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID */
  envClientId?: string;
  /** window.location im Browser */
  page?: { protocol: string; hostname: string };
}): GoogleOption {
  if (!input.serverGoogle) return { kind: "off" };
  if (input.platform !== "web") return { kind: "native" };
  const clientId = input.serverClientId?.trim() || input.envClientId?.trim();
  if (!clientId) return { kind: "off" };
  const secure = input.page?.protocol === "https:" || LOCAL_HOSTS.has(input.page?.hostname ?? "");
  return secure ? { kind: "button", clientId } : { kind: "insecure" };
}

/** Knopf von Google in der Sprache der App (ohne Region), so breit wie Platz ist – zwischen 200 und 400 Pixeln. */
export function googleButtonOptions(language: string, width: number): GoogleButtonOptions {
  return {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "signin_with",
    shape: "pill",
    logo_alignment: "left",
    locale: language.split("-")[0],
    width: Math.min(400, Math.max(200, Math.round(width))),
  };
}

/**
 * Adresse aus der Antwort 409 `auth_link_required` (Server: LinkRequiredError): Zu dieser von Google bestätigten
 * Adresse gibt es schon ein Konto mit Passwort, die App fragt danach. "" ohne Adresse in der Antwort, null bei
 * jedem anderen Fehler.
 */
export function linkRequiredEmail(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const { code, details } = error as { code?: unknown; details?: Record<string, unknown> };
  if (code !== "auth_link_required") return null;
  return typeof details?.email === "string" ? details.email : "";
}

/** Fehler, wenn das Skript von Google nicht lädt; die App zeigt dazu einen eigenen Text. */
export class GoogleUnavailableError extends Error {
  readonly code = "google_unavailable";
  constructor() {
    super("google_unavailable");
  }
}

/** Zugriff auf den Browser (lib/googleSignIn.web.ts bzw. nachgebaut im Test). */
export interface ScriptHost {
  /** Hängt `<script src async>` an die Seite; danach kommt onLoad oder onError. */
  addScript(src: string, onLoad: () => void, onError: () => void): void;
  /** google.accounts.id, sobald das Skript geladen ist. */
  googleId(): GoogleIdApi | undefined;
}

/**
 * Lädt das Skript von Google beim ersten Aufruf und nur einmal, auch wenn mehrfach getippt wird. Lädt es nicht (Fehler
 * oder Zeitlimit), gibt es GoogleUnavailableError und beim nächsten Aufruf einen neuen Versuch – kommt das Skript doch
 * noch an, gilt es dann ohne neue Anfrage.
 */
export function googleScriptLoader(host: ScriptHost, timeoutMs = GOOGLE_SCRIPT_TIMEOUT_MS): () => Promise<GoogleIdApi> {
  let pending: Promise<GoogleIdApi> | null = null;
  let requested = false;
  return () => {
    const ready = host.googleId();
    if (ready) return Promise.resolve(ready);
    if (pending) return pending;
    const attempt = new Promise<GoogleIdApi>((resolve, reject) => {
      const timer = setTimeout(() => reject(new GoogleUnavailableError()), timeoutMs);
      const settle = () => {
        clearTimeout(timer);
        const api = host.googleId();
        if (api) resolve(api);
        else reject(new GoogleUnavailableError());
      };
      const fail = () => {
        clearTimeout(timer);
        reject(new GoogleUnavailableError());
      };
      // Nach einem Zeitlimit kann das erste Skript noch ankommen – dann kein zweites, nur neu nachsehen.
      if (requested) {
        settle();
        return;
      }
      requested = true;
      host.addScript(GOOGLE_SCRIPT_URL, settle, () => {
        requested = false;
        fail();
      });
    });
    pending = attempt;
    attempt.then(
      () => undefined,
      () => {
        if (pending === attempt) pending = null;
      },
    );
    return attempt;
  };
}

/** Bekommt das ID-Token nach dem Tippen auf den Knopf von Google; null, wenn Google keines mitschickt. */
export type GoogleTokenHandler = (idToken: string | null) => void;

/**
 * Knopf von Google zeigen: Skript laden (erst jetzt), Google einmal je Client-ID einrichten – Google will
 * `initialize` nur einmal je Seite – und die Antwort an den Bildschirm geben, der den Knopf zuletzt gezeigt hat.
 */
export function googleSignInSession(load: () => Promise<GoogleIdApi>) {
  let initializedFor: string | null = null;
  let current: GoogleTokenHandler | null = null;
  return {
    async show(clientId: string, parent: unknown, options: GoogleButtonOptions, onToken: GoogleTokenHandler): Promise<void> {
      const google = await load();
      current = onToken;
      if (initializedFor !== clientId) {
        google.initialize({
          client_id: clientId,
          callback: (response) => current?.(typeof response.credential === "string" && response.credential ? response.credential : null),
          ux_mode: "popup",
          auto_select: false,
          context: "signin",
        });
        initializedFor = clientId;
      }
      google.renderButton(parent, options);
    },
    /** Bildschirm verlassen: Späte Antworten von Google gehen ins Leere. */
    hide(onToken: GoogleTokenHandler): void {
      if (current === onToken) current = null;
    },
  };
}
