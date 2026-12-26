import { networkInterfaces } from "node:os";
import type { AiBudgetSettings, AiMonthSpend } from "./ai/budget.js";
import type { AiCacheSettings } from "./ai/cache.js";
import { formatBudgetUsd } from "./ai/models.js";
import { MOSTLY_GPU_SHARE, gpuShare } from "./ai/ollama.js";
import type { AiStatus } from "./ai/provider.js";
import type { WhisperSettings } from "./ai/whisper.js";
import type { GoogleClients } from "./auth/googleClients.js";
import { trustProxyLine, type TrustProxy } from "./http/proxy.js";
import { displayUrl } from "./urls.js";
import type { VideoToolSource } from "./video/tools.js";

export { displayUrl };

// Was der Server beim Start ins Fenster schreibt: Adressen, aktive KI und die Firewall-Regel fürs iPhone.

const isPrivate = (address: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address);

/** IPv4-Adressen dieses Rechners im lokalen Netz (WLAN/LAN), private zuerst; ohne 169.254.x.x (kein Netz). */
export function lanAddresses(interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces()): string[] {
  const all = Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((i) => (i.family === "IPv4" || (i.family as unknown) === 4) && !i.internal && !i.address.startsWith("169.254."))
    .map((i) => i.address);
  return [...new Set([...all.filter(isPrivate), ...all.filter((a) => !isPrivate(a))])];
}

/**
 * Eine Zeile zur KI – mit dem nächsten Schritt, falls noch etwas fehlt. Im Container (`container`) läuft Ollama nicht
 * mit, sondern höchstens auf einem anderen Rechner (OLLAMA_URL); die Einstellungen sind Umgebungsvariablen.
 */
export function aiLine(status: AiStatus, ollama: { url: string; model: string }, container = false): string {
  if (status.provider === "claude") {
    if (status.state === "ready") return `KI: Claude (${status.model}) – kostet API-Guthaben bei Anthropic.`;
    return container
      ? "KI: Claude gewählt (AI_PROVIDER=claude), aber die Umgebungsvariable ANTHROPIC_API_KEY fehlt."
      : "KI: Claude gewählt (AI_PROVIDER=claude), aber ANTHROPIC_API_KEY fehlt in server/.env.";
  }
  if (status.provider === "ollama") {
    if (status.state === "ready") return container ? `KI: Ollama mit ${status.model} unter ${displayUrl(ollama.url)} – kostenlos.` : `KI: Ollama mit ${status.model} – kostenlos auf diesem Rechner.`;
    if (status.state === "model_missing") {
      return `KI: Ollama läuft, aber das Modell fehlt. Einmal ${container ? "auf dem Rechner mit Ollama " : ""}ausführen: ollama pull ${status.model}`;
    }
    if (status.reason === "unauthorized") {
      return `KI: Ollama unter ${displayUrl(ollama.url)} lehnt den Schlüssel ab – OLLAMA_API_KEY muss gleich OLLAMA_RELAY_KEY der Weiterleitung sein.`;
    }
    return `KI: Ollama gewählt, antwortet aber nicht unter ${displayUrl(ollama.url)}. Läuft Ollama${container ? " (bzw. die Weiterleitung und der Tunnel auf dem Rechner mit Ollama)" : ""}?`;
  }
  return (
    "KI: keine – Foto, Kassenbon, Import, Übersetzen und KI-Wünsche melden „KI nicht eingerichtet“.\n" +
    (container
      ? "    Im Container: ANTHROPIC_API_KEY setzen (kostet API-Guthaben) oder OLLAMA_URL und OLLAMA_API_KEY auf die Weiterleitung\n" +
        "    zu Ollama auf einem anderen Rechner (docs/SERVER-HOSTING.md)."
      : `    Kostenlos: winget install Ollama.Ollama, dann ollama pull ${ollama.model} – der Server merkt es ohne Neustart.`)
  );
}

const oneDecimal = (n: number) => n.toLocaleString("de-AT", { maximumFractionDigits: 1 });

/** Speicherplatz für Fotos je Konto (storage/photoQuota.ts) für die Zeile „Fotos“. */
export const photoQuotaLine = (bytes: number) =>
  bytes > 0 ? `je Konto höchstens ${oneDecimal(bytes / (1024 * 1024))} MB (PHOTO_QUOTA_MB)` : "ohne Grenze je Konto (PHOTO_QUOTA_MB=0)";
/** Gigabyte wie bei `ollama ps` (1 GB = 10⁹ Byte), eine Nachkommastelle. */
const gb = (bytes: number) => (bytes > 0 && bytes < 50_000_000 ? "unter 0,1" : oneDecimal(bytes / 1e9));

/**
 * Was helfen kann, wenn Ollama auf dem Prozessor rechnet – nach der Ollama-Doku (FAQ: `ollama ps`, Spalte PROCESSOR;
 * Windows: Treiber ab 551.61, Protokoll in %LOCALAPPDATA%\Ollama). Einzelheiten im README unter „KI ist langsam“.
 */
const CPU_HINTS = [
  "    Antworten dauern so oft Minuten statt Sekunden. „ollama ps“ zeigt dasselbe in der Spalte PROCESSOR. Was oft hilft:",
  "    · Ollama und NVIDIA-Treiber aktualisieren: winget upgrade Ollama.Ollama; Ollama braucht Treiber 551.61 oder neuer.",
  "    · Laptop ans Netzteil, Grafikkarte nicht abschalten (Energiesparmodus), Programme mit viel Grafikspeicher schließen.",
  "    · Welche Grafikkarte Ollama nutzt, steht in %LOCALAPPDATA%\\Ollama\\server.log – mehr im README unter „KI ist langsam“.",
];

/**
 * Zeile fürs Serverfenster, sobald Ollama das Modell geladen hat (ai/provider.ts): wie lange es gedauert hat und ob es
 * auf der Grafikkarte oder dem Prozessor rechnet (GET /api/ps: size_vram gegenüber size, wie die Spalte PROCESSOR von
 * `ollama ps`). Rechnet es größtenteils auf dem Prozessor, mit `hints` darunter, was helfen kann.
 */
export function modelLoadedLine({
  model,
  seconds,
  memory,
  hints,
}: {
  model: string;
  seconds: number | null;
  memory: { size: number; vram: number } | null;
  hints: boolean;
}): string {
  const after = seconds === null ? "" : ` (nach ${oneDecimal(seconds)} s)`;
  const share = memory ? gpuShare(memory) : null;
  if (!memory || share === null) return `KI: ${model} ist geladen${after}.`;
  if (share >= 1) return `KI: ${model} ist geladen${after} und rechnet ganz auf der Grafikkarte.`;
  if (share >= MOSTLY_GPU_SHARE) {
    return `KI: ${model} ist geladen${after} und rechnet auf der Grafikkarte (${gb(memory.vram)} von ${gb(memory.size)} GB im Grafikspeicher).`;
  }
  const line =
    share === 0
      ? `KI: ${model} ist geladen${after}, rechnet aber ganz auf dem Prozessor – Ollama nutzt keine Grafikkarte.`
      : `KI: ${model} ist geladen${after}, rechnet aber größtenteils auf dem Prozessor: nur ${gb(memory.vram)} von ${gb(memory.size)} GB im Grafikspeicher.`;
  return hints ? [line, ...CPU_HINTS].join("\n") : line;
}

/** Welche Websites den Server aus dem Browser nutzen dürfen (CORS, http/cors.ts); `extra` aus CORS_ORIGINS. */
export function corsLine(extra: readonly string[]): string {
  return extra.length > 0
    ? `localhost und eigenes Netz, dazu ${extra.join(", ")}`
    : "localhost und eigenes Netz (weitere Websites mit CORS_ORIGINS, z. B. https://bennitut.github.io)";
}

/**
 * Video-Import beim Start: ffmpeg gefunden (mit Fassung und Ort), nicht gefunden (mit Grund; `explicit`: FFMPEG_PATH
 * stimmt nicht) oder abgeschaltet.
 */
export interface VideoStartInfo {
  tools: { ok: true; version: string; source?: VideoToolSource } | { ok: false; problem: string; explicit?: boolean } | "off";
  whisper: WhisperSettings | null;
  maxBytes: number;
  maxSeconds: number;
}

/** Ob der Server hochgeladene Videos auswertet, ob er das Gesprochene erkennt und bis zu welcher Größe – mit nächstem Schritt. */
export function videoLine(video: VideoStartInfo, container = false): string {
  if (video.tools === "off") return "aus (VIDEO_MAX_MB=0)";
  if (!video.tools.ok) {
    if (container) return `aus – ${video.tools.problem}. Im Image gehört ffmpeg dazu (Dockerfile); sonst FFMPEG_PATH setzen.`;
    return video.tools.explicit
      ? `aus – ${video.tools.problem}. FFMPEG_PATH in server/.env prüfen oder löschen, dann den Server neu starten.`
      : `aus – ${video.tools.problem}. start-test.cmd installiert es beim nächsten Start; von Hand: winget install --id Gyan.FFmpeg -e, dann den Server neu starten.`;
  }
  const limits = `Videos bis ${Math.round(video.maxBytes / (1024 * 1024))} MB und ${Math.round(video.maxSeconds / 60)} Minuten`;
  const speech = video.whisper
    ? `Gesprochenes mit Whisper unter ${displayUrl(video.whisper.url)}`
    : "ohne Spracherkennung – nur Bilder und Beschreibung (WHISPER_URL, siehe README)";
  const from = video.tools.source === "winget" ? " aus dem Ordner von winget" : "";
  return `an (ffmpeg ${video.tools.version}${from}), ${speech}; ${limits}`;
}

/** Woher die Adresse für die Rate-Limits kommt und wie viele KI-Anfragen gehen (TRUST_PROXY, AI_REQUESTS_PER_HOUR). */
export function limitsLine({ trustProxy, aiPerHour }: { trustProxy: TrustProxy; aiPerHour: number }): string {
  const ai = aiPerHour > 0 ? `KI höchstens ${aiPerHour} Anfragen pro Stunde je Adresse bzw. Konto` : "KI ohne Grenze (AI_REQUESTS_PER_HOUR=0)";
  return `${trustProxyLine(trustProxy)}; ${ai}`;
}

/** Wie lange gleiche KI-Anfragen ohne neue Anfrage an die KI beantwortet werden (ai/cache.ts, AI_CACHE_HOURS). */
export function aiCacheLine({ ttlMs, maxEntries }: AiCacheSettings): string {
  if (ttlMs <= 0) return "aus (AI_CACHE_HOURS=0)";
  const hours = ttlMs / 3_600_000;
  const duration = `${hours.toLocaleString("de-AT", { maximumFractionDigits: 2 })} ${hours === 1 ? "Stunde" : "Stunden"}`;
  return `gleiche Anfragen ${duration} lang ohne neue Anfrage an die KI (höchstens ${maxEntries} Antworten, nur im Arbeitsspeicher)`;
}

/**
 * Monatsdeckel für die Kosten bei Claude (ai/budget.ts, AI_BUDGET_USD_PER_MONTH und AI_BUDGET_USD_PER_ACCOUNT) und was
 * der laufende Monat bisher gekostet hat.
 */
export function aiBudgetLine({ totalUsd, perAccountUsd }: AiBudgetSettings, spent: AiMonthSpend): string {
  const anonymous = "(ohne Konto alle zusammen wie ein Konto)";
  const caps =
    totalUsd > 0 && perAccountUsd > 0
      ? `höchstens ${formatBudgetUsd(totalUsd)} im Monat für alle zusammen und ${formatBudgetUsd(perAccountUsd)} je Konto ${anonymous}`
      : totalUsd > 0
        ? `höchstens ${formatBudgetUsd(totalUsd)} im Monat für alle zusammen, je Konto kein Deckel`
        : perAccountUsd > 0
          ? `für alle zusammen kein Deckel, höchstens ${formatBudgetUsd(perAccountUsd)} im Monat je Konto ${anonymous}`
          : "kein Deckel (AI_BUDGET_USD_PER_MONTH=0, AI_BUDGET_USD_PER_ACCOUNT=0)";
  return `${caps} – diesen Monat bisher ${formatBudgetUsd(spent.usd)} für ${spent.requests} ${spent.requests === 1 ? "Anfrage" : "Anfragen"}`;
}

/**
 * Wohin Nachrichten aus dem Kontaktformular gehen (contact/messages.ts): per E-Mail an CONTACT_EMAIL (braucht SMTP_*)
 * oder in den Admin-Bereich der App. Die Adresse selbst steht nicht in der Startmeldung (Protokoll ohne E-Mail-Adressen).
 */
export function contactLine({ mail, address }: { mail: boolean; address: boolean }, container = false): string {
  if (mail && address) return "per E-Mail an CONTACT_EMAIL, danach auf dem Server gelöscht";
  const where = container ? "als Umgebungsvariablen" : "in server/.env";
  if (address) return `im Admin-Bereich der App – zum Weiterleiten an CONTACT_EMAIL fehlt SMTP_* ${where}`;
  return `im Admin-Bereich der App – per E-Mail weiterleiten: ${mail ? "CONTACT_EMAIL" : "SMTP_* und CONTACT_EMAIL"} ${where}`;
}

/**
 * Lieferdienste für „Liefern lassen“ (delivery/providers.ts): Ohne Anbieter blendet die App die Karte aus; den
 * Demo-Anbieter gibt es nur zum Testen mit DELIVERY_DEMO=1 (Backlog V0.1 Teil 3).
 */
export function deliveryLine(providers: readonly { id: string; name: string }[], container = false): string {
  if (providers.length === 0) {
    return `keiner – „Liefern lassen“ ist in der App ausgeblendet (Demo zum Testen: DELIVERY_DEMO=1 ${container ? "als Umgebungsvariable" : "in server/.env"})`;
  }
  return providers.map((p) => (p.id === "demo" ? `${p.name} (DELIVERY_DEMO=1) – nur zum Testen, bestellt und liefert nichts wirklich` : p.name)).join(", ");
}

/**
 * „Mit Google anmelden“ beim Start (auth/googleClients.ts): an im Browser, nur für eigene Builds oder aus – mit dem
 * nächsten Schritt. Steht der Clientschlüssel statt der Client-ID in GOOGLE_WEB_CLIENT_ID, nennt die Zeile ihn nicht.
 */
export function googleLine(google: GoogleClients, container = false): string {
  const where = container ? "als Umgebungsvariable" : "in server/.env";
  if (google.problem === "secret") {
    return (
      "aus – in GOOGLE_WEB_CLIENT_ID steht der Clientschlüssel (GOCSPX-…), nicht die Client-ID. Den Schlüssel dort " +
      "löschen (er ist geheim) und die Client-ID eintragen, die auf .apps.googleusercontent.com endet (docs/GOOGLE-ANMELDUNG.md)."
    );
  }
  if (google.webClientId) {
    const line = "an – im Browser über https oder http://localhost:8081, nicht in Expo Go";
    return google.problem === "format" ? `${line}. GOOGLE_WEB_CLIENT_ID sieht nicht wie eine Client-ID aus (sie endet auf .apps.googleusercontent.com).` : line;
  }
  if (google.otherClientIds.length > 0) {
    // Die Vorlage vor dem 09.12.2026 hatte die Client-ID „Webanwendung“ unter GOOGLE_CLIENT_IDS – dann reicht der Name.
    return (
      `nur für eigene Builds (GOOGLE_CLIENT_IDS) – für den Knopf im Browser die Client-ID „Webanwendung“ unter ` +
      `GOOGLE_WEB_CLIENT_ID ${where} eintragen (steht sie unter GOOGLE_CLIENT_IDS, genügt es, den Namen zu ändern; ` +
      `docs/GOOGLE-ANMELDUNG.md)`
    );
  }
  return `aus – für den Knopf im Browser GOOGLE_WEB_CLIENT_ID ${where} eintragen (kostenlos, Anleitung: docs/GOOGLE-ANMELDUNG.md)`;
}

export function startupMessage(input: {
  port: number;
  addresses: string[];
  ai: AiStatus;
  ollama: { url: string; model: string };
  envFile: string | null;
  platform: NodeJS.Platform;
  /** Ob ein Mail-Dienst (SMTP_*) eingerichtet ist – nur dann gibt es „Passwort vergessen?“. */
  mail?: boolean;
  /** Kontaktformular: ob CONTACT_EMAIL gesetzt ist (zusammen mit `mail`); ohne Angabe keine Zeile dazu. */
  contact?: { address: boolean };
  /** „Mit Google anmelden“ (auth/googleClients.ts); ohne Angabe keine Zeile dazu. */
  google?: GoogleClients;
  /** Wo Konten und Sitzungen liegen (Db.description), z. B. „SQLite-Datei data/foodtracker.db“. */
  storage?: string;
  /** Wo die Fotos liegen (ImageStore.description), z. B. „Ordner data/photos“. */
  photos?: string;
  /** Speicherplatz für Fotos je Konto in Bytes (PHOTO_QUOTA_MB, 0 = keine Grenze); steht hinter `photos`. */
  photoQuotaBytes?: number;
  /** Weitere Websites aus CORS_ORIGINS (schon vereinheitlicht); ohne Angabe keine Zeile dazu. */
  corsOrigins?: readonly string[];
  /** Im Container (Dockerfile): Port statt WLAN-Adressen, Einstellungen als Umgebungsvariablen, kein Test am iPhone. */
  container?: boolean;
  /** TRUST_PROXY und AI_REQUESTS_PER_HOUR (http/proxy.ts, http/rateLimit.ts); ohne Angabe keine Zeile dazu. */
  limits?: { trustProxy: TrustProxy; aiPerHour: number };
  /** Zwischenspeicher für gleiche KI-Anfragen (ai/cache.ts); ohne Angabe keine Zeile dazu. */
  aiCache?: AiCacheSettings;
  /** Monatsdeckel und Stand des Monats (ai/budget.ts) – nur, wenn Claude die KI ist; ohne Angabe keine Zeile dazu. */
  aiBudget?: { settings: AiBudgetSettings; spent: AiMonthSpend };
  /** Rezept-Import aus hochgeladenen Videos (ffmpeg, Whisper); ohne Angabe keine Zeile dazu. */
  video?: VideoStartInfo;
  /** Lieferdienste für „Liefern lassen“ (delivery/providers.ts); ohne Angabe keine Zeile dazu. */
  delivery?: readonly { id: string; name: string }[];
}): string {
  const { port, addresses, container = false } = input;
  const lines = [
    "",
    "FoodTracker-Server läuft.",
    ...(container
      ? [`  Im Container:        Port ${port} – von außen über die Adresse des Hosters (bzw. docker run -p ${port}:${port})`]
      : [
          `  Auf diesem Rechner:  http://localhost:${port}`,
          addresses.length > 0
            ? `  Im WLAN:             ${addresses.map((a) => `http://${a}:${port}`).join("  ")}`
            : "  Im WLAN:             keine Netzwerkadresse gefunden – ist der Rechner mit dem WLAN verbunden?",
        ]),
    `  ${aiLine(input.ai, input.ollama, container)}`,
    ...(input.video ? [`  Video-Import:        ${videoLine(input.video, container)}`] : []),
    ...(input.mail === undefined
      ? []
      : [
          input.mail
            ? "  E-Mail:              eingerichtet – „Passwort vergessen?“ schickt einen Code."
            : `  E-Mail:              nicht eingerichtet – „Passwort vergessen?“ ist ausgeblendet (SMTP_* ${container ? "als Umgebungsvariablen" : "in server/.env"}).`,
        ]),
    ...(input.google ? [`  Google-Anmeldung:    ${googleLine(input.google, container)}`] : []),
    ...(input.contact ? [`  Kontaktformular:     ${contactLine({ mail: input.mail === true, address: input.contact.address }, container)}`] : []),
    ...(input.delivery ? [`  Lieferdienst:        ${deliveryLine(input.delivery, container)}`] : []),
    ...(input.storage ? [`  Daten:               ${input.storage}`] : []),
    ...(input.photos ? [`  Fotos:               ${input.photos}${input.photoQuotaBytes === undefined ? "" : ` – ${photoQuotaLine(input.photoQuotaBytes)}`}`] : []),
    ...(input.corsOrigins ? [`  Browser (CORS):      ${corsLine(input.corsOrigins)}`] : []),
    ...(input.limits ? [`  Rate-Limit:          ${limitsLine(input.limits)}`] : []),
    ...(input.aiCache ? [`  KI-Zwischenspeicher: ${aiCacheLine(input.aiCache)}`] : []),
    ...(input.aiBudget ? [`  KI-Monatsdeckel:     ${aiBudgetLine(input.aiBudget.settings, input.aiBudget.spent)}`] : []),
    `  Einstellungen:       ${input.envFile ?? (container ? "Umgebungsvariablen (alle erklärt in .env.example)" : "keine server/.env (Vorlage: server/.env.example)")}`,
  ];
  if (container) return lines.join("\n");
  if (input.platform === "win32") {
    lines.push(
      "",
      "  Fürs iPhone muss die Windows-Firewall die Ports 3000 (Server) und 8081 (Expo) im privaten Netz erlauben.",
      "  Einmalig in PowerShell als Administrator:",
      '    New-NetFirewallRule -DisplayName "FoodTracker Test" -Direction Inbound -Protocol TCP -LocalPort 3000,8081 -Profile Private -Action Allow',
      "  Das WLAN muss in Windows als „Privates Netzwerk“ eingestellt sein.",
    );
  }
  if (addresses[0]) lines.push("", `  Test am iPhone: in Safari http://${addresses[0]}:${port}/api/health öffnen – erscheint {"ok":true,…}, passt alles.`);
  return lines.join("\n");
}
