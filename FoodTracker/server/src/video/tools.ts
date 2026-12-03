import { execFile } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FetchedImage } from "../social/fetchPost.js";

// Rezept-Import aus hochgeladenen Videos (Vorrang 1, 9.4 Teil 3): Mit ffmpeg zieht der Server einige Standbilder (für
// Texteinblendungen und Zutaten im Bild) und den Ton (für die Spracherkennung, ai/whisper.ts) aus dem Video.
//
// Sicherheit: Hochgeladene Dateien sind fremde Daten. Der Server nimmt nur MP4/MOV/3GP und WebM/Matroska an (erkannt an
// den ersten Bytes, containerOf) und nennt ffmpeg das Format fest (-f). Sonst könnte eine als Video getarnte Playlist
// (HLS, concat) ffmpeg Dateien des Servers oder Adressen im Netz lesen lassen; dazu nur das Protokoll „file“, keine
// riesigen Bilder (-max_pixels) und ein Zeitlimit je Aufruf. ffmpeg läuft ohne Shell (execFile mit Liste), Dateinamen
// legt der Server selbst fest.

export interface VideoTools {
  /** Programm ffmpeg (FFMPEG_PATH, Standard: aus dem PATH). */
  ffmpeg: string;
  /** Programm ffprobe (FFPROBE_PATH, Standard: neben FFMPEG_PATH bzw. aus dem PATH). */
  ffprobe: string;
}

/** Containerformat für ffmpeg: „mov“ liest MP4, MOV, M4V und 3GP; „matroska“ liest MKV und WebM. */
export type Container = "mov" | "matroska";

export interface VideoInfo {
  durationSeconds: number;
  hasVideo: boolean;
  hasAudio: boolean;
  width: number | null;
  height: number | null;
}

/** Das Video lässt sich nicht lesen (kaputt, kein Video, anderes Format als angegeben). */
export class VideoToolError extends Error {
  constructor(
    readonly code: "unreadable",
    detail: string,
  ) {
    super(`${code}: ${detail}`);
  }
}

/** Lange Seite der Standbilder – Claude verkleinert größere Bilder ohnehin auf etwa 1568 Pixel. */
export const FRAME_MAX_SIDE = 1280;
/** Größtes Bild, das ffmpeg entschlüsseln darf (4096 × 4096) – 4K-Videos gehen, absichtlich riesige nicht. */
const MAX_PIXELS = String(4096 * 4096);
const PROBE_TIMEOUT_MS = 30_000;
const FRAME_TIMEOUT_MS = 60_000;
const AUDIO_TIMEOUT_MS = 180_000;
const VERSION_TIMEOUT_MS = 10_000;

/** Programme aus der Umgebung bzw. server/.env; ohne Angabe aus dem PATH (unter Windows z. B. nach winget install). */
export function videoToolsFromEnv(env: NodeJS.ProcessEnv = process.env): VideoTools {
  const ffmpeg = env.FFMPEG_PATH?.trim() || "ffmpeg";
  const ffprobe = env.FFPROBE_PATH?.trim();
  if (ffprobe) return { ffmpeg, ffprobe };
  // Nur FFMPEG_PATH gesetzt: ffprobe liegt bei allen üblichen Fassungen im selben Ordner.
  const slash = Math.max(ffmpeg.lastIndexOf("/"), ffmpeg.lastIndexOf("\\"));
  if (slash < 0) return { ffmpeg, ffprobe: "ffprobe" };
  const name = ffmpeg.slice(slash + 1);
  const probeName = /ffmpeg/i.test(name) ? name.replace(/ffmpeg/i, "ffprobe") : "ffprobe";
  return { ffmpeg, ffprobe: ffmpeg.slice(0, slash + 1) + probeName };
}

/** Führt ein Programm ohne Shell aus; ohne sichtbares Fenster unter Windows. */
function run(command: string, args: string[], timeoutMs: number, signal?: AbortSignal): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true, signal }, (error, stdout, stderr) => {
      if (error) reject(error);
      else resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

const where = (tool: "ffmpeg" | "ffprobe", path: string) =>
  path === tool ? `${tool} nicht gefunden (nicht im PATH)` : `${tool} nicht gefunden unter ${tool === "ffmpeg" ? "FFMPEG_PATH" : "FFPROBE_PATH"}=${path}`;

/** Ob ffmpeg und ffprobe laufen – beim Start des Servers; sonst gibt es keinen Video-Import. */
export async function checkVideoTools(tools: VideoTools): Promise<{ ok: true; version: string } | { ok: false; problem: string }> {
  let version: string;
  try {
    const { stdout } = await run(tools.ffmpeg, ["-version"], VERSION_TIMEOUT_MS);
    version = (stdout.match(/ffmpeg version (\S+)/)?.[1] ?? "?").replace(/^n(?=\d)/, "");
  } catch {
    return { ok: false, problem: where("ffmpeg", tools.ffmpeg) };
  }
  try {
    await run(tools.ffprobe, ["-version"], VERSION_TIMEOUT_MS);
  } catch {
    return { ok: false, problem: where("ffprobe", tools.ffprobe) };
  }
  return { ok: true, version };
}

/** Oberste Einträge einer QuickTime- bzw. MP4-Datei, die am Anfang stehen können. */
const MOV_ATOMS = new Set(["ftyp", "moov", "mdat", "wide", "free", "skip"]);

/**
 * Format an den ersten Bytes: MP4, MOV, M4V und 3GP (ein „ftyp“- oder anderer QuickTime-Eintrag ab Byte 4) bzw.
 * WebM und Matroska (EBML-Kennung 1A 45 DF A3). Alles andere – auch Playlists – ist kein Video für den Import.
 */
export function containerOf(head: Uint8Array): Container | null {
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return "matroska";
  if (head.length >= 12) {
    const atom = String.fromCharCode(head[4]!, head[5]!, head[6]!, head[7]!);
    if (MOV_ATOMS.has(atom)) return "mov";
  }
  return null;
}

/** Eingabe-Optionen für jeden Aufruf: festes Format, nur lokale Dateien. */
const inputOptions = (container: Container) => ["-f", container, "-protocol_whitelist", "file"];

const isAbort = (err: unknown, signal?: AbortSignal) => signal?.aborted === true || (err instanceof Error && err.name === "AbortError");

/** Dauer, Bildgröße und Tonspur (ffprobe). Wirft VideoToolError „unreadable“, wenn ffprobe die Datei nicht liest. */
export async function probeVideo(tools: VideoTools, file: string, container: Container, signal?: AbortSignal): Promise<VideoInfo> {
  let stdout: string;
  try {
    ({ stdout } = await run(
      tools.ffprobe,
      ["-v", "error", ...inputOptions(container), "-show_entries", "format=duration:stream=codec_type,width,height,duration", "-of", "json", file],
      PROBE_TIMEOUT_MS,
      signal,
    ));
  } catch (err) {
    if (isAbort(err, signal)) throw err;
    throw new VideoToolError("unreadable", "ffprobe kann die Datei nicht lesen");
  }
  let probe: { streams?: { codec_type?: string; width?: number; height?: number; duration?: string }[]; format?: { duration?: string } };
  try {
    probe = JSON.parse(stdout);
  } catch {
    throw new VideoToolError("unreadable", "ffprobe liefert kein JSON");
  }
  const streams = probe.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const durations = [probe.format?.duration, ...streams.map((s) => s.duration)].map(Number).filter((d) => Number.isFinite(d) && d > 0);
  if (durations.length === 0) throw new VideoToolError("unreadable", "keine Dauer");
  return {
    durationSeconds: Math.round(durations[0]! * 1000) / 1000,
    hasVideo: video !== undefined,
    hasAudio: streams.some((s) => s.codec_type === "audio"),
    width: video?.width ?? null,
    height: video?.height ?? null,
  };
}

/** Wie viele Standbilder: 6 für kurze Clips, 8 bis anderthalb Minuten, sonst 10 (Claude und Ollama nehmen bis zu 12 Bilder). */
export function frameCountFor(durationSeconds: number): number {
  if (durationSeconds < 20) return 6;
  if (durationSeconds < 90) return 8;
  return 10;
}

/** Zeitpunkte in Sekunden, gleichmäßig verteilt, ohne den ersten und letzten Augenblick (wie in der App). */
export function frameTimes(durationSeconds: number, count: number): number[] {
  if (!(durationSeconds > 0) || count <= 0) return [];
  return Array.from({ length: count }, (_, i) => Math.round(((durationSeconds * (i + 1)) / (count + 1)) * 1000) / 1000);
}

/** Verkleinert auf höchstens FRAME_MAX_SIDE an der langen Seite, vergrößert nie, Seitenverhältnis bleibt. */
const SCALE = `scale=w='min(${FRAME_MAX_SIDE},iw)':h='min(${FRAME_MAX_SIDE},ih)':force_original_aspect_ratio=decrease`;

/**
 * Standbilder an den Zeitpunkten `times` (Sekunden) als JPEG; ffmpeg dreht Hochkant-Videos vom Handy dabei richtig herum.
 * Stellen, die sich nicht lesen lassen (z. B. hinter dem Ende), fehlen einfach. Die Dateien landen in `dir`.
 */
export async function extractFrames(tools: VideoTools, file: string, container: Container, times: number[], dir: string, signal?: AbortSignal): Promise<FetchedImage[]> {
  const frames: FetchedImage[] = [];
  for (const [i, time] of times.entries()) {
    const out = join(dir, `frame-${i}.jpg`);
    try {
      await run(
        tools.ffmpeg,
        // -ss vor -i: springt direkt an die Stelle; -update 1: ein einzelnes Bild statt einer Bildfolge.
        ["-v", "error", "-nostdin", ...inputOptions(container), "-max_pixels", MAX_PIXELS, "-ss", time.toFixed(3), "-i", file, "-frames:v", "1", "-vf", SCALE, "-q:v", "5", "-update", "1", "-y", out],
        FRAME_TIMEOUT_MS,
        signal,
      );
      const jpeg = await readFile(out);
      if (jpeg.length > 0) frames.push({ data: jpeg.toString("base64"), mediaType: "image/jpeg" });
    } catch (err) {
      if (isAbort(err, signal)) throw err;
      // Diese Stelle fehlt eben.
    }
  }
  return frames;
}

/**
 * Ton als WAV (16 kHz, mono, 16 Bit – das, womit Whisper rechnet), höchstens `maxSeconds` lang. false = keine Tonspur
 * bzw. nicht lesbar.
 */
export async function extractAudio(tools: VideoTools, file: string, container: Container, outFile: string, maxSeconds: number, signal?: AbortSignal): Promise<boolean> {
  try {
    await run(
      tools.ffmpeg,
      ["-v", "error", "-nostdin", ...inputOptions(container), "-i", file, "-map", "0:a:0?", "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-t", String(maxSeconds), "-y", outFile],
      AUDIO_TIMEOUT_MS,
      signal,
    );
    // Mehr als der Kopf einer WAV-Datei (44 Bytes).
    return (await stat(outFile)).size > 44;
  } catch (err) {
    if (isAbort(err, signal)) throw err;
    return false;
  }
}
