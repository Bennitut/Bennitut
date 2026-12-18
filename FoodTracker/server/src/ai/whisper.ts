import { z } from "zod";
import { displayUrl, isLocalNetworkHost } from "../urls.js";

// Spracherkennung für den Rezept-Import aus hochgeladenen Videos (Vorrang 1, 9.4 Teil 3): Der Server zieht mit ffmpeg
// den Ton aus dem Video (video/tools.ts) und schickt ihn als WAV an einen Whisper-Server unter WHISPER_URL – die
// austauschbare Stelle für das Gesprochene. Ohne WHISPER_URL liest der Import nur Bilder und Beschreibung.
//
// Zwei Arten von Servern, beide kostenlos und quelloffen auf dem eigenen Rechner möglich:
// - whisper.cpp (`whisper-server`, Standard-Pfad /inference): läuft unter Windows auch auf der Grafikkarte.
// - OpenAI-kompatibel (`/v1/audio/transcriptions`, z. B. Speaches/faster-whisper oder LocalAI) – oder die
//   kostenpflichtige Schnittstelle von OpenAI selbst (dann mit WHISPER_API_KEY).
// Warum kein Whisper im Node-Server selbst (transformers.js): Das braucht onnxruntime-node (native Pakete, mehrere
// hundert MB), lädt das Modell beim ersten Mal von Hugging Face und braucht mehr Arbeitsspeicher, als ein kostenloser
// Cloud-Dienst hat (Render: 512 MB) – ein eigener Whisper-Server läuft dagegen auf der Grafikkarte des Laptops.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface WhisperSettings {
  /** Vollständige Adresse der Schnittstelle, z. B. http://127.0.0.1:8080/inference. */
  url: string;
  /** whisper.cpp (Pfad /inference): Sprache „auto“; OpenAI-kompatibel: mit Modellname, erkennt die Sprache selbst. */
  kind: "whisper.cpp" | "openai";
  /** Modellname für OpenAI-kompatible Server (WHISPER_MODEL, Standard whisper-1); whisper.cpp nimmt sein geladenes. */
  model: string;
  /** Schlüssel (WHISPER_API_KEY), geht als „Authorization: Bearer …“ mit – nur über https bzw. im eigenen Netz. */
  apiKey?: string;
  /** Zeitlimit pro Video (WHISPER_TIMEOUT_SECONDS, Standard 300) – auf dem Prozessor dauert es länger als das Video. */
  timeoutMs: number;
}

/** Pfad der Schnittstelle von whisper.cpp, wenn WHISPER_URL keinen nennt. */
export const WHISPER_CPP_PATH = "/inference";
const DEFAULT_TIMEOUT_SECONDS = 300;

const positiveInt = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Einstellungen aus der Umgebung bzw. server/.env; null = keine Spracherkennung (WHISPER_URL fehlt). */
export function whisperSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): WhisperSettings | null {
  const raw = env.WHISPER_URL?.trim();
  if (!raw) return null;
  let url = raw;
  let kind: WhisperSettings["kind"] = "openai";
  try {
    const parsed = new URL(raw);
    if (parsed.pathname === "/" || parsed.pathname === "") parsed.pathname = WHISPER_CPP_PATH;
    url = parsed.toString();
    if (parsed.pathname.replace(/\/+$/, "").endsWith(WHISPER_CPP_PATH)) kind = "whisper.cpp";
  } catch {
    // Bleibt, wie es ist – whisperConfigProblem meldet es beim Start.
  }
  return {
    url,
    kind,
    model: env.WHISPER_MODEL?.trim() || "whisper-1",
    ...(env.WHISPER_API_KEY?.trim() ? { apiKey: env.WHISPER_API_KEY.trim() } : {}),
    timeoutMs: positiveInt(env.WHISPER_TIMEOUT_SECONDS?.trim(), DEFAULT_TIMEOUT_SECONDS) * 1000,
  };
}

/** Was an den Einstellungen so falsch ist, dass der Server lieber nicht startet – sonst null (wie bei OLLAMA_URL). */
export function whisperConfigProblem(settings: Pick<WhisperSettings, "url" | "apiKey">): string | null {
  let url: URL;
  try {
    url = new URL(settings.url);
  } catch {
    return "WHISPER_URL ist keine gültige Adresse – z. B. http://127.0.0.1:8080 für whisper.cpp.";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "WHISPER_URL muss mit http:// oder https:// beginnen.";
  if (url.username || url.password) {
    return "WHISPER_URL enthält Zugangsdaten – die gehören in WHISPER_API_KEY (geht als „Authorization: Bearer …“ mit), nicht in die Adresse.";
  }
  if (settings.apiKey && url.protocol === "http:" && !isLocalNetworkHost(url.hostname)) {
    return `WHISPER_API_KEY ginge unverschlüsselt über http an ${displayUrl(settings.url)} – für Adressen im Internet https:// nehmen.`;
  }
  return null;
}

/**
 * Spracherkennung gescheitert: unavailable – Server nicht erreichbar oder Fehler; timeout – zu lange;
 * unreadable – Antwort ohne Text. Der Import läuft dann ohne das Gesprochene weiter (video/pipeline.ts).
 */
export class WhisperError extends Error {
  constructor(
    readonly code: "unavailable" | "timeout" | "unreadable",
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

const TranscriptResponse = z.object({ text: z.string() });

/**
 * Text ohne Markierungen, die Whisper statt Sprache schreibt ([BLANK_AUDIO], [MUSIC] …), und ohne Zeilenumbrüche
 * zwischen den Abschnitten.
 */
export function cleanTranscript(text: string): string {
  return text
    .replace(/\[[A-Z][A-Z_ ]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const isTimeout = (err: unknown) => err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");

/**
 * Ton (WAV, 16 kHz mono) → gesprochener Text; leer, wenn niemand spricht. Mit `signal` („Abbrechen“) trennt es die
 * Verbindung zum Whisper-Server und endet mit dem Grund des Signals statt mit WhisperError.
 */
export async function transcribe(
  settings: WhisperSettings,
  wav: Uint8Array<ArrayBuffer>,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
  signal?: AbortSignal,
): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav");
  form.append("response_format", "json");
  form.append("temperature", "0");
  // whisper.cpp nähme sonst die Sprache, mit der er gestartet wurde (Standard: Englisch); OpenAI-kompatible Server
  // erkennen sie ohne Angabe selbst, verlangen aber den Namen des Modells.
  if (settings.kind === "whisper.cpp") form.append("language", "auto");
  else form.append("model", settings.model);
  const where = displayUrl(settings.url);
  const timeout = AbortSignal.timeout(settings.timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(settings.url, {
      method: "POST",
      body: form,
      headers: settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {},
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (err) {
    if (signal?.aborted) throw signal.reason;
    if (isTimeout(err)) throw new WhisperError("timeout", `Whisper unter ${where} nach ${Math.round(settings.timeoutMs / 1000)} s`);
    throw new WhisperError("unavailable", `Whisper unter ${where} nicht erreichbar`);
  }
  if (!res.ok) throw new WhisperError("unavailable", `Whisper unter ${where} antwortet mit ${res.status}`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new WhisperError("unreadable", `Whisper unter ${where}: Antwort ist kein JSON`);
  }
  const parsed = TranscriptResponse.safeParse(body);
  if (!parsed.success) throw new WhisperError("unreadable", `Whisper unter ${where}: Antwort ohne „text“`);
  return cleanTranscript(parsed.data.text);
}
