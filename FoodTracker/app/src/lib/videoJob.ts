// Rezept-Import aus einem hochgeladenen Video (Vorrang 1, 9.4 Teil 3, App): Meldet der Server `import.video` in
// GET /api/health, lädt die App das gewählte Video selbst hoch (mit Ton) statt der 6 Einzelbilder, die sie sonst
// herauszieht (lib/videoFrames.ts). Ablauf wie im Server (server/src/video/jobs.ts):
//   1. Auftrag anlegen (POST /api/recipes/import/video – nur mit Einwilligung in Fassung 3, lib/aiConsent.ts)
//   2. Video hochladen (PUT …/<id>, mit Fortschritt; lib/videoUpload.ts)
//   3. alle paar Sekunden nachfragen (GET …/<id>), bis das Rezept fertig ist oder die Auswertung scheitert
// „Abbrechen“ und Fehler beim Hochladen löschen den Auftrag (DELETE …/<id>) – sonst belegte er auf dem Server bis zu
// 15 Minuten einen der zwei Plätze dieses Geräts. Ohne native Module, damit es in test/ läuft.

/** Was der Server unter `import.video` in GET /api/health meldet (server/src/app.ts). */
export interface VideoImportSupport {
  /** Größtes Video in Bytes (VIDEO_MAX_MB). */
  maxBytes: number;
  /** Längstes Video in Sekunden (VIDEO_MAX_MINUTES). */
  maxSeconds: number;
  /** Ob der Server das Gesprochene erkennt (Whisper unter WHISPER_URL). */
  transcription: boolean;
}

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Ob und bis zu welcher Größe bzw. Dauer der Server Videos annimmt; null = ältere Server, keine Antwort. */
export function videoImportSupport(health: { import?: unknown } | null | undefined): VideoImportSupport | null {
  const info = health?.import;
  const video = info && typeof info === "object" ? (info as { video?: unknown }).video : undefined;
  if (!video || typeof video !== "object") return null;
  const { maxBytes, maxSeconds, transcription } = video as Record<string, unknown>;
  if (!positive(maxBytes) || !positive(maxSeconds)) return null;
  return { maxBytes, maxSeconds, transcription: transcription === true };
}

/** Video hochladen oder – älterer Server, zu groß, zu lang – wie bisher Einzelbilder schicken. */
export type VideoPlan = { mode: "upload" } | { mode: "frames"; reason: "server" | "too_large" | "too_long" };

/** Größe bzw. Dauer unbekannt (null): hochladen – der Server prüft selbst und lehnt zu Großes ab. */
export function videoPlan(support: VideoImportSupport | null, sizeBytes: number | null, durationMs: number | null): VideoPlan {
  if (!support) return { mode: "frames", reason: "server" };
  if (sizeBytes !== null && sizeBytes > support.maxBytes) return { mode: "frames", reason: "too_large" };
  if (durationMs !== null && durationMs > support.maxSeconds * 1000) return { mode: "frames", reason: "too_long" };
  return { mode: "upload" };
}

/** Content-Type beim Hochladen: der Typ des Videos; der Server nimmt sonst nur application/octet-stream an. */
export function uploadContentType(mimeType: string | null | undefined): string {
  return mimeType && /^video\//i.test(mimeType) ? mimeType : "application/octet-stream";
}

/** Bytes in MB wie im Server (1 MB = 1024 × 1024 Bytes): unter 10 MB mit einer Nachkommastelle, mindestens 0,1. */
export function megabytes(bytes: number): number {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? Math.round(mb) : Math.max(0.1, Math.round(mb * 10) / 10);
}

/** Fehler des Video-Imports mit Code für die App (`errors.<code>`, z. B. video_too_large mit `maxBytes`). */
export class VideoJobError extends Error {
  constructor(
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** Code eines Fehlers (ApiError aus lib/api.ts oder VideoJobError); sonst „internal“. */
const codeOf = (e: unknown): string => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "internal";
};
const detailsOf = (e: unknown): Record<string, unknown> => {
  const details = (e as { details?: unknown } | null)?.details;
  return details && typeof details === "object" ? (details as Record<string, unknown>) : {};
};

/**
 * Codes des Servers, die beim Video etwas anderes heißen: 413 meint das Video (nicht Fotos), 404 heißt, der Server
 * kennt den Auftrag nicht mehr (neu gestartet bzw. abgelaufen).
 */
function videoCode(code: string): string {
  if (code === "payload_too_large") return "video_too_large";
  if (code === "not_found") return "video_job_lost";
  return code;
}

/** Nur die Angaben, die die Fehlermeldung braucht (ohne `error` selbst). */
function errorDetails(body: Record<string, unknown>): Record<string, unknown> {
  const { error: _error, id: _id, status: _status, progress: _progress, ...rest } = body;
  return rest;
}

/** Fehler weiterreichen – mit den Namen, die beim Video gelten (videoCode). */
function asVideoError(e: unknown): unknown {
  const code = codeOf(e);
  const renamed = videoCode(code);
  return renamed === code ? e : new VideoJobError(renamed, detailsOf(e));
}

export type JobStatus = "uploading" | "queued" | "processing" | "done" | "failed";
export type JobStep = "probe" | "frames" | "audio" | "transcribe" | "recipe";

/** Stand eines Auftrags, wie ihn der Server meldet; fertig mit `recipe`, `author`, `transcript`, `frames`. */
export interface VideoJobView {
  id: string;
  status: JobStatus;
  progress?: number;
  step?: JobStep;
  position?: number;
  error?: string;
  [key: string]: unknown;
}

/**
 * Antwort auf das Hochladen (Status und Text; lib/videoUpload.ts): 2xx mit dem Stand des Auftrags, sonst ein
 * VideoJobError mit dem Code des Servers bzw. – ohne lesbares JSON, z. B. von einem Proxy – nach dem Status.
 */
export function parseUploadResponse(status: number, body: string): VideoJobView {
  let json: unknown = null;
  try {
    json = JSON.parse(body);
  } catch {
    // Kein JSON – unten nach dem Status.
  }
  const parsed = json && typeof json === "object" ? (json as Record<string, unknown>) : null;
  if (status >= 200 && status < 300) {
    if (parsed && typeof parsed.id === "string" && typeof parsed.status === "string") return parsed as VideoJobView;
    throw new VideoJobError("internal");
  }
  if (parsed && typeof parsed.error === "string") throw new VideoJobError(videoCode(parsed.error), errorDetails(parsed));
  const byStatus: Record<number, string> = { 404: "video_job_lost", 409: "video_upload_conflict", 413: "video_too_large", 415: "video_unsupported" };
  throw new VideoJobError(byStatus[status] ?? "internal");
}

/** Was die App gerade anzeigt. */
export type VideoJobPhase =
  | { phase: "creating" }
  | { phase: "uploading"; fraction: number }
  | { phase: "queued"; position: number }
  | { phase: "processing"; step: JobStep | null; progress: number };

/** Die Schnittstellen zum Server (in der App aus lib/api.ts und lib/videoUpload.ts, im Test nachgebaut). */
export interface VideoJobClient {
  create(): Promise<VideoJobView>;
  /** Lädt das Video hoch; `onProgress` mit 0 bis 1. */
  upload(id: string, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<VideoJobView>;
  status(id: string): Promise<VideoJobView>;
  cancel(id: string): Promise<void>;
  sleep(ms: number, signal: AbortSignal): Promise<void>;
}

/** So oft hintereinander darf das Nachfragen an der Verbindung scheitern (WLAN-Aussetzer), bevor die App aufgibt. */
const MAX_NETWORK_ERRORS = 4;

function phaseOf(view: VideoJobView): VideoJobPhase {
  if (view.status === "processing") return { phase: "processing", step: view.step ?? null, progress: view.progress ?? 0 };
  return { phase: "queued", position: view.position ?? 0 };
}

/**
 * Der ganze Ablauf: Auftrag anlegen, Video hochladen, nachfragen, bis das Rezept fertig ist. Liefert den fertigen
 * Stand (mit `recipe`, `author`, `transcript`, `frames`); Fehler als ApiError bzw. VideoJobError mit Code –
 * „cancelled“ nach dem Abbrechen über `signal`. Scheitert etwas, bevor der Server fertig ist, löscht die App den
 * Auftrag (außer der Server kennt ihn ohnehin nicht mehr).
 */
export async function runVideoJob(
  client: VideoJobClient,
  { signal, onPhase, pollMs = 2000 }: { signal: AbortSignal; onPhase: (phase: VideoJobPhase) => void; pollMs?: number },
): Promise<VideoJobView> {
  const checkAborted = () => {
    if (signal.aborted) throw new VideoJobError("cancelled");
  };
  checkAborted();
  onPhase({ phase: "creating" });
  let job: VideoJobView;
  try {
    job = await client.create();
  } catch (e) {
    throw asVideoError(e);
  }
  const id = job.id;
  let finished = false;
  try {
    checkAborted();
    onPhase({ phase: "uploading", fraction: 0 });
    let view = await client.upload(id, (fraction) => onPhase({ phase: "uploading", fraction }), signal);
    let networkErrors = 0;
    for (;;) {
      if (view.status === "done") {
        finished = true;
        return view;
      }
      if (view.status === "failed") {
        finished = true;
        throw new VideoJobError(view.error ?? "internal", errorDetails(view));
      }
      onPhase(phaseOf(view));
      await client.sleep(pollMs, signal);
      checkAborted();
      try {
        view = await client.status(id);
        networkErrors = 0;
      } catch (e) {
        if (codeOf(e) !== "network" || ++networkErrors >= MAX_NETWORK_ERRORS) throw e;
      }
    }
  } catch (e) {
    const error = signal.aborted ? new VideoJobError("cancelled") : asVideoError(e);
    // Den Auftrag kennt der Server dann nicht mehr bzw. er ist erledigt – sonst aufräumen (ohne auf Fehler zu achten).
    if (!finished && codeOf(error) !== "video_job_lost") await client.cancel(id).catch(() => undefined);
    throw error;
  }
}

/** Texte zu den Schritten (app/src/i18n, Bereich `import`). */
export const PHASE_KEYS = [
  "import.phaseCreating",
  "import.phaseUploading",
  "import.phaseQueued",
  "import.phaseStarting",
  "import.phaseFrames",
  "import.phaseAudio",
  "import.phaseTranscribe",
  "import.phaseRecipe",
] as const;
type PhaseKey = (typeof PHASE_KEYS)[number];

/** Text zum Stand (Schlüssel mit Platzhaltern). */
export function phaseText(phase: VideoJobPhase): { key: PhaseKey; params: Record<string, number> } {
  switch (phase.phase) {
    case "creating":
      return { key: "import.phaseCreating", params: {} };
    case "uploading":
      return { key: "import.phaseUploading", params: { percent: Math.round(Math.min(1, Math.max(0, phase.fraction)) * 100) } };
    case "queued":
      return phase.position > 0 ? { key: "import.phaseQueued", params: { n: phase.position } } : { key: "import.phaseStarting", params: {} };
    case "processing":
      switch (phase.step) {
        case "probe":
        case "frames":
          return { key: "import.phaseFrames", params: {} };
        case "audio":
          return { key: "import.phaseAudio", params: {} };
        case "transcribe":
          return { key: "import.phaseTranscribe", params: {} };
        case "recipe":
          return { key: "import.phaseRecipe", params: {} };
        default:
          return { key: "import.phaseStarting", params: {} };
      }
  }
}

/** Hinweise nach der Auswertung je Stand des Tons (`transcript` des Servers, server/src/video/pipeline.ts). */
export const TRANSCRIPT_KEYS = {
  ok: "import.transcriptOk",
  not_configured: "import.transcriptNotConfigured",
  no_audio: "import.transcriptNoAudio",
  empty: "import.transcriptEmpty",
  failed: "import.transcriptFailed",
} as const;

/** Hinweis nach der Auswertung, was mit dem Ton war (`transcript` des Servers); null bei Unbekanntem. */
export function transcriptNote(transcript: unknown, frames: number): { key: (typeof TRANSCRIPT_KEYS)[keyof typeof TRANSCRIPT_KEYS]; params: { n: number } } | null {
  if (typeof transcript !== "string" || !Object.hasOwn(TRANSCRIPT_KEYS, transcript)) return null;
  return { key: TRANSCRIPT_KEYS[transcript as keyof typeof TRANSCRIPT_KEYS], params: { n: frames } };
}

/** Warten zwischen zwei Abfragen; „Abbrechen“ beendet das Warten sofort (VideoJobError „cancelled“). */
export function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new VideoJobError("cancelled"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new VideoJobError("cancelled"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
