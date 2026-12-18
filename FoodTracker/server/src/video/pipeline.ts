import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { AiBudgetError } from "../ai/budget.js";
import type { AiClient } from "../ai/provider.js";
import { importRecipe } from "../ai/tasks.js";
import { AiError, AnalysisError } from "../ai/types.js";
import { transcribe, type FetchLike, type WhisperSettings } from "../ai/whisper.js";
import { logError } from "../log.js";
import { detectPlatform, fetchSocialPost, postUrl, type SocialFetchOptions, type SocialPost } from "../social/fetchPost.js";
import type { Recipe } from "../types.js";
import type { JobContext, JobFailure } from "./jobs.js";
import { VideoToolError, extractAudio, extractFrames, frameCountFor, frameTimes, probeVideo, type VideoTools } from "./tools.js";

// Auswertung eines hochgeladenen Videos für den Rezept-Import (Vorrang 1, 9.4 Teil 3): Dauer prüfen → Standbilder →
// Ton → Spracherkennung (falls eingerichtet) → KI mit demselben Schema wie beim Import aus einem Link (ai/tasks.ts).
// Läuft als Hintergrundauftrag (video/jobs.ts); Video und Zwischendateien löscht der Auftrag danach.

/** Einstellungen für den Video-Import (index.ts aus der Umgebung; ohne sie gibt es keinen). */
export interface VideoImportSettings {
  tools: VideoTools;
  /** Spracherkennung (WHISPER_URL); null = nur Bilder und Beschreibung. */
  whisper: WhisperSettings | null;
  /** Größtes Video in Bytes (VIDEO_MAX_MB). */
  maxBytes: number;
  /** Längstes Video in Sekunden (VIDEO_MAX_MINUTES). */
  maxSeconds: number;
  /** Ordner für Videos und Zwischendateien (Standard: der Ordner für temporäre Dateien des Systems). */
  tmpDir?: string;
  /** Zum Testen: nachgebautes fetch für Whisper. */
  whisperFetch?: FetchLike;
}

export interface VideoImportInput {
  language: string;
  /** Beschreibung bzw. Caption, falls in der App eingefügt. */
  caption: string | null;
  /** Link zum Beitrag (Instagram, TikTok, YouTube), falls bekannt – kommt als Quelle ins Rezept. */
  url: string | null;
  /** Konto, dem die Kosten bei Claude zählen (Monatsdeckel, ai/budget.ts); null bzw. ohne Angabe = ohne Konto. */
  account?: string | null;
}

/**
 * Was aus dem Ton wurde – die App sagt es dazu: ok – Gesprochenes ging an die KI; empty – niemand spricht;
 * no_audio – das Video hat keine Tonspur; not_configured – keine Spracherkennung eingerichtet; failed – sie hat nicht
 * geklappt (das Rezept kommt dann aus Bildern und Beschreibung).
 */
export type TranscriptState = "ok" | "empty" | "no_audio" | "not_configured" | "failed";

export interface VideoImportResult {
  recipe: Recipe;
  author: string | null;
  transcript: TranscriptState;
  /** Wie viele Standbilder an die KI gingen. */
  frames: number;
}

/** Das Video taugt nicht: unreadable – nicht lesbar bzw. ohne Bild; too_long – länger als VIDEO_MAX_MINUTES. */
export class VideoImportError extends Error {
  constructor(
    readonly code: "unreadable" | "too_long",
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** Link zum Beitrag ohne Tracking, auch wenn sich der Beitrag selbst nicht lesen lässt (z. B. Anmeldeseite). */
function linkOnly(url: string): SocialPost | null {
  const platform = detectPlatform(url);
  return platform ? { platform, url: postUrl(url), title: null, caption: null, author: null, thumbnail: null } : null;
}

export async function recipeFromVideo(
  settings: VideoImportSettings,
  deps: { ai: AiClient; social: SocialFetchOptions },
  { input, file, dir, container, signal, report }: JobContext<VideoImportInput>,
): Promise<VideoImportResult> {
  report("probe", 0.02);
  let info;
  try {
    info = await probeVideo(settings.tools, file, container, signal);
  } catch (err) {
    if (err instanceof VideoToolError) throw new VideoImportError("unreadable");
    throw err;
  }
  if (!info.hasVideo) throw new VideoImportError("unreadable");
  if (info.durationSeconds > settings.maxSeconds) throw new VideoImportError("too_long", { maxSeconds: settings.maxSeconds });

  report("frames", 0.08);
  const frames = await extractFrames(settings.tools, file, container, frameTimes(info.durationSeconds, frameCountFor(info.durationSeconds)), dir, signal);
  if (frames.length === 0) throw new VideoImportError("unreadable");

  let transcript: string | null = null;
  let state: TranscriptState;
  if (!info.hasAudio) state = "no_audio";
  else if (!settings.whisper) state = "not_configured";
  else {
    report("audio", 0.25);
    const wav = join(dir, "audio.wav");
    if (!(await extractAudio(settings.tools, file, container, wav, settings.maxSeconds, signal))) state = "failed";
    else {
      report("transcribe", 0.3);
      try {
        transcript = await transcribe(settings.whisper, new Uint8Array(await readFile(wav)), settings.whisperFetch, signal);
        state = transcript ? "ok" : "empty";
      } catch (err) {
        // „Abbrechen“: nicht ohne Ton weitermachen, sondern aufhören.
        if (signal.aborted) throw err;
        // Ohne das Gesprochene weiter – Bilder und Beschreibung reichen oft (Texteinblendungen mit Zutaten).
        console.warn(`Video-Import: Spracherkennung fehlgeschlagen – weiter ohne Ton (${err instanceof Error ? err.message : String(err)})`);
        state = "failed";
      } finally {
        await rm(wav, { force: true });
      }
    }
  }
  signal.throwIfAborted();

  // Mit Link: öffentliche Angaben zum Beitrag (Beschreibung, Autor:in, Vorschaubild) wie beim Import aus einem Link –
  // klappt das nicht, bleibt wenigstens der Link als Quelle.
  let post: SocialPost | null = null;
  if (input.url) {
    try {
      post = await fetchSocialPost(input.url, deps.social);
    } catch {
      post = linkOnly(input.url);
    }
  }

  report("recipe", 0.6);
  // Mit dem Signal: „Abbrechen“ trennt auch die Verbindung zur KI (V0.3 Teil 5).
  const recipe = await importRecipe(deps.ai, { post, caption: input.caption, frames, language: input.language, transcript, signal });
  return { recipe, author: post?.author ?? null, transcript: state, frames: frames.length };
}

/** Fehler einer Auswertung → Code für die App (dieselben wie beim Import aus einem Link, dazu video_*). */
export function videoJobFailure(err: unknown): JobFailure {
  if (err instanceof VideoImportError) return { error: `video_${err.code}`, ...(Object.keys(err.details).length > 0 ? { details: err.details } : {}) };
  // Monatsdeckel erreicht (ai/budget.ts): wie bei den anderen KI-Funktionen mit Bereich und dem Tag, ab dem es wieder geht.
  if (err instanceof AiBudgetError) return { error: "ai_budget_exceeded", details: { scope: err.scope, resetAt: err.resetAt } };
  if (err instanceof AiError) return { error: `ai_${err.code}` };
  if (err instanceof AnalysisError) return { error: `analysis_${err.code}` };
  logError("Fehler beim Video-Import", err);
  return { error: "internal" };
}
