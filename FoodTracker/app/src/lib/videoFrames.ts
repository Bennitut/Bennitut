import { File } from "expo-file-system";
import * as VideoThumbnails from "expo-video-thumbnails";
import { Platform } from "react-native";
import type { ImagePayload } from "./api";
import { FRAME_COUNT, fitWithin, frameTimes } from "./videoImport";

/** So lange wartet der Browser höchstens auf das Video bzw. auf ein Bild an einer Stelle. */
const WEB_TIMEOUT_MS = 15_000;
/** JPEG-Qualität der Einzelbilder im Browser (auf dem Handy wie bisher 0,5 bei voller Größe). */
const WEB_QUALITY = 0.7;

/**
 * Einzelbilder aus einem gewählten Video (gespeichertes Reel, Bildschirmaufnahme, Video-Datei) für den Rezept-Import:
 * auf iPhone und Android mit expo-video-thumbnails (in Expo Go enthalten), im Browser über `<video>` und `<canvas>` –
 * expo-video-thumbnails gibt es dort nicht. Stellen, die sich nicht lesen lassen, fehlen einfach; eine leere Liste
 * heißt: Das Video ließ sich gar nicht lesen (im Browser z. B. HEVC/H.265 ohne passenden Decoder).
 * `durationMs`: Dauer laut Auswahl (lib/videoImport.ts, pickedDurationMs); im Browser liest die App sie selbst.
 */
export function extractFrames(uri: string, durationMs: number | null, count = FRAME_COUNT): Promise<ImagePayload[]> {
  return Platform.OS === "web" ? webFrames(uri, count) : nativeFrames(uri, durationMs, count);
}

async function nativeFrames(uri: string, durationMs: number | null, count: number): Promise<ImagePayload[]> {
  const frames: ImagePayload[] = [];
  for (const time of frameTimes(durationMs, count)) {
    try {
      const thumb = await VideoThumbnails.getThumbnailAsync(uri, { time, quality: 0.5 });
      frames.push({ data: await new File(thumb.uri).base64(), mediaType: "image/jpeg" });
    } catch {
      // Einzelne Bilder dürfen fehlen.
    }
  }
  return frames;
}

/** Wartet auf ein Ereignis des Videos; Fehler des Videos oder Zeitüberschreitung lehnen ab. */
function next(video: HTMLVideoElement, event: "loadeddata" | "seeked"): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error("timeout")), WEB_TIMEOUT_MS);
    const onEvent = () => finish();
    const onError = () => finish(new Error("video"));
    function finish(error?: Error) {
      clearTimeout(timer);
      video.removeEventListener(event, onEvent);
      video.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    }
    video.addEventListener(event, onEvent);
    video.addEventListener("error", onError);
  });
}

async function webFrames(uri: string, count: number): Promise<ImagePayload[]> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const loaded = next(video, "loadeddata");
  video.src = uri;
  video.load();
  try {
    await loaded;
    if (!video.videoWidth || !video.videoHeight) return [];
    const { width, height } = fitWithin(video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return [];
    // Ohne Angabe im Video (z. B. manche WebM-Aufnahmen) ist die Dauer „Infinity“ – dann wie auf dem Handy 60 Sekunden.
    const durationMs = Number.isFinite(video.duration) ? video.duration * 1000 : null;
    const frames: ImagePayload[] = [];
    for (const time of frameTimes(durationMs, count)) {
      const seeked = next(video, "seeked");
      video.currentTime = time / 1000;
      try {
        await seeked;
      } catch {
        continue;
      }
      context.drawImage(video, 0, 0, width, height);
      const data = canvas.toDataURL("image/jpeg", WEB_QUALITY).split(",")[1];
      if (data) frames.push({ data, mediaType: "image/jpeg" });
    }
    return frames;
  } catch {
    return [];
  } finally {
    // Gibt den Decoder sofort frei; die Adresse (blob:) gehört der Auswahl und bleibt gültig.
    video.removeAttribute("src");
    video.load();
  }
}
