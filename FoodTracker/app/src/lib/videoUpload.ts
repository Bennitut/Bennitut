import { File, UploadType } from "expo-file-system";
import { Platform } from "react-native";
import { ApiError, videoUploadTarget } from "./api";
import { VideoJobError, parseUploadResponse, uploadContentType, type VideoJobView } from "./videoJob";

/** Das gewählte Video zum Hochladen: `uri` (iPhone, Android) bzw. die Datei aus der Auswahl im Browser. */
export interface UploadableVideo {
  uri: string;
  /** Nur im Browser: die Datei aus expo-image-picker (`asset.file`). */
  file: Blob | null;
  mimeType: string | null;
}

/**
 * Lädt das Video eines Auftrags hoch (PUT, der Inhalt ist das Video selbst) und meldet den Fortschritt (0 bis 1).
 * Auf iPhone und Android mit dem Upload von expo-file-system (in Expo Go enthalten, liest die Datei selbst – das Video
 * geht nie ganz durch JavaScript), im Browser mit XMLHttpRequest (fetch kennt keinen Fortschritt beim Senden).
 * Liefert den Stand des Auftrags; Fehler als VideoJobError bzw. ApiError („network“), „cancelled“ nach `signal`.
 */
export async function uploadVideo(id: string, video: UploadableVideo, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<VideoJobView> {
  const { url, headers } = await videoUploadTarget(id);
  const contentType = uploadContentType(video.mimeType ?? video.file?.type);
  const response =
    Platform.OS === "web"
      ? await webUpload(url, { ...headers, "Content-Type": contentType }, video, onProgress, signal)
      : await nativeUpload(url, { ...headers, "Content-Type": contentType }, contentType, video.uri, onProgress, signal);
  return parseUploadResponse(response.status, response.body);
}

type RawResponse = { status: number; body: string };

async function nativeUpload(
  url: string,
  headers: Record<string, string>,
  mimeType: string,
  uri: string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<RawResponse> {
  if (signal.aborted) throw new VideoJobError("cancelled");
  const task = new File(uri).createUploadTask(url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    headers,
    mimeType,
    // Im Vordergrund: Hochgeladen wird meist im WLAN an den Laptop – berechenbarer als die Hintergrund-Sitzung von iOS.
    // Wechselt man währenddessen die App, kann das Hochladen scheitern; die App sagt es, man startet neu.
    sessionType: "foreground",
    signal,
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress(Math.min(1, bytesSent / totalBytes));
    },
  });
  try {
    return await task.uploadAsync();
  } catch {
    if (signal.aborted) throw new VideoJobError("cancelled");
    throw new ApiError("network");
  } finally {
    task.release();
  }
}

function webUpload(url: string, headers: Record<string, string>, video: UploadableVideo, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new VideoJobError("cancelled"));
      return;
    }
    const send = (body: Blob) => {
      const xhr = new XMLHttpRequest();
      const onAbort = () => xhr.abort();
      const done = () => signal.removeEventListener("abort", onAbort);
      xhr.open("PUT", url);
      for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
      };
      xhr.onload = () => {
        done();
        resolve({ status: xhr.status, body: xhr.responseText });
      };
      xhr.onerror = () => {
        done();
        reject(new ApiError("network"));
      };
      xhr.onabort = () => {
        done();
        reject(new VideoJobError("cancelled"));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      xhr.send(body);
    };
    if (video.file) send(video.file);
    else
      // Ohne Datei aus der Auswahl (sollte im Browser nicht vorkommen): die Adresse (blob:) selbst lesen.
      fetch(video.uri)
        .then((res) => res.blob())
        .then(send, () => reject(new ApiError("network")));
  });
}
