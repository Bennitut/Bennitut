import { execFile } from "node:child_process";

// Rezeptfotos selbst ausliefern (Vorrang 2, Antwort 2 vom 24.11.2026): Bausteine für `npm run photos:recipes`
// (scripts/recipe-photos.ts). Die frei lizenzierten Katalogfotos aus src/data/recipeImages.ts kommen einmalig in etwa
// 800 px Breite von der Quelle, werden verkleinert und liegen dann in app/assets/recipes/<rezept-id>.jpg. Die App zeigt
// diese Dateien (app/src/lib/recipePhotoFiles.ts) statt der Adressen bei Wikimedia oder Flickr; Bildnachweis und Link
// zur Quelle bleiben in recipeImages.ts.

/** Größte Breite der eigenen Fassungen – genug für das Foto über die ganze Breite im Rezept. */
export const PHOTO_MAX_WIDTH = 800;
/** Obergrenze für alle Fotos zusammen (Benjamins Ziel: höchstens etwa 15 MB). */
export const PHOTO_MAX_BYTES_TOTAL = 15 * 1024 * 1024;
/** JPEG-Qualität für ffmpeg (-q:v, 2 = beste … 31): 4 sieht bei 800 px aus wie das Original, rund 60–130 KB je Foto. */
const JPEG_QSCALE = 4;
/** Wikimedia liefert Vorschaubilder nur in festen Breiten (https://w.wiki/GHai); 960 ist die nächste über 800. */
const WIKIMEDIA_WIDTH = 960;
/** Versuche je Adresse bei HTTP 429 und 5xx bzw. Netzfehlern. */
const MAX_TRIES = 4;
/** Längste Wartezeit, die das Skript einer Quelle zugesteht. */
const MAX_WAIT_MS = 120_000;
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

/** Wikimedia verlangt einen Absender mit Kontakt (User-Agent-Richtlinie), sonst HTTP 403. */
export const USER_AGENT = "FoodTracker-Rezeptfotos/1.0 (https://github.com/Bennitut/Bennitut)";

/** Je Rezept: Adresse des Originals in recipeImages.ts und Größe der eigenen Datei (app/assets/recipes/quellen.json). */
export interface PhotoManifestEntry {
  original: string;
  width: number;
  height: number;
}
export type PhotoManifest = Record<string, PhotoManifestEntry>;

const WIKIMEDIA_THUMB = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/thumb\/([0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-([^/]+)$/;
const FLICKR = /^(https:\/\/live\.staticflickr\.com\/\d+\/\d+_[0-9a-f]+)(?:_[a-z0-9])?\.jpg$/;

/**
 * Adressen, von denen das Foto in etwa 800 px Breite kommt, in dieser Reihenfolge; die erste, die ein Bild liefert, gilt.
 * Flickr: Größe „c“ (800 px an der langen Seite), dann „z“ (640 px). Wikimedia: Vorschaubild in 960 px, dann das
 * Original (falls es schmaler ist, gibt es kein größeres Vorschaubild). Zuletzt immer die bisherige Adresse.
 */
export function downloadCandidates(uri: string): string[] {
  const candidates: string[] = [];
  const wikimedia = WIKIMEDIA_THUMB.exec(uri);
  if (wikimedia) {
    const [, base, path, thumbName] = wikimedia;
    candidates.push(`${base}/thumb/${path}/${WIKIMEDIA_WIDTH}px-${thumbName}`, `${base}/${path}`);
  }
  const flickr = FLICKR.exec(uri);
  if (flickr) candidates.push(`${flickr[1]}_c.jpg`, `${flickr[1]}_z.jpg`);
  return [...new Set([...candidates, uri])];
}

/**
 * Was zu tun ist: Fotos holen, deren Datei fehlt oder deren Original sich in recipeImages.ts geändert hat (ein anderes
 * Foto), und Dateien löschen, deren Rezept kein Foto mehr hat. `files` sind die Namen im Ordner app/assets/recipes.
 */
export function planPhotos(
  images: Readonly<Record<string, { uri: string }>>,
  manifest: PhotoManifest,
  files: readonly string[],
): { download: string[]; remove: string[] } {
  const present = new Set(files.filter((name) => name.endsWith(".jpg")));
  const download = Object.keys(images)
    .sort()
    .filter((id) => !present.has(`${id}.jpg`) || manifest[id]?.original !== images[id]!.uri);
  const remove = [...present].filter((name) => !Object.hasOwn(images, name.slice(0, -".jpg".length))).sort();
  return { download, remove };
}

/** Quelltext von app/src/lib/recipePhotoFiles.ts: je Original-Adresse die eigene Datei (Metro braucht feste require). */
export function renderPhotoModule(manifest: PhotoManifest): string {
  const entries = Object.keys(manifest)
    .sort()
    .map((id) => `  ${JSON.stringify(manifest[id]!.original)}: require(${JSON.stringify(`../../assets/recipes/${id}.jpg`)}),`);
  return [
    "// Automatisch erzeugt mit `cd server && npm run photos:recipes` (server/scripts/recipe-photos.ts) – nicht von Hand ändern.",
    "// Eigene, verkleinerte Fassungen der frei lizenzierten Katalogfotos (server/src/data/recipeImages.ts) in",
    "// app/assets/recipes/, damit App und Web-Version keine Anfragen an Wikimedia oder Flickr schicken. Schlüssel ist die",
    "// Adresse des Originals in recipeImages.ts; Bildnachweis und Link zur Quelle bleiben dort (lib/recipePhotos.ts).",
    "export const RECIPE_PHOTO_FILES: Readonly<Record<string, number>> = {",
    ...entries,
    "};",
    "",
  ].join("\n");
}

/** Breite und Höhe eines JPEG aus dem SOF-Eintrag; null, wenn es kein JPEG ist. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1]!;
    if (marker === 0xff) {
      i += 1; // Füllbyte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2; // Marken ohne Länge
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // Ende bzw. Bilddaten vor der Größe
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      if (i + 9 > bytes.length) return null;
      return { width: (bytes[i + 7]! << 8) | bytes[i + 8]!, height: (bytes[i + 5]! << 8) | bytes[i + 6]! };
    }
    i += 2 + ((bytes[i + 2]! << 8) | bytes[i + 3]!);
  }
  return null;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface FetchPhotoDeps {
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
}

/** Wartezeit vor dem nächsten Versuch: wie die Quelle verlangt (Retry-After), sonst 5, 10, 15 s. */
function waitMs(retryAfter: string | null, attempt: number): number {
  const seconds = retryAfter !== null && /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : NaN;
  if (Number.isFinite(seconds)) return Math.min(seconds * 1000, MAX_WAIT_MS);
  const date = retryAfter ? Date.parse(retryAfter) : NaN;
  if (Number.isFinite(date)) return Math.min(Math.max(date - Date.now(), 1000), MAX_WAIT_MS);
  return 5000 * attempt;
}

/**
 * Holt das Foto von der ersten Adresse, die direkt ein Bild liefert. Bei HTTP 429 (Wikimedia drosselt neue
 * Vorschaubilder), 5xx und Netzfehlern wartet es und versucht dieselbe Adresse noch einmal. Weiterleitungen gelten
 * nicht: Flickr leitet gelöschte Fotos auf einen Platzhalter um, Fehlerseiten kommen als HTML.
 */
export async function fetchPhoto(urls: readonly string[], deps: FetchPhotoDeps): Promise<{ url: string; bytes: Uint8Array }> {
  const problems: string[] = [];
  for (const url of urls) {
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await deps.fetch(url, { redirect: "manual", headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      } catch (e) {
        if (attempt < MAX_TRIES) {
          await deps.sleep(waitMs(null, attempt));
          continue;
        }
        problems.push(`${url}: ${(e as Error).message}`);
        break;
      }
      if (RETRY_STATUS.has(response.status) && attempt < MAX_TRIES) {
        await response.body?.cancel();
        await deps.sleep(waitMs(response.headers.get("retry-after"), attempt));
        continue;
      }
      const type = response.headers.get("content-type") ?? "";
      if (response.status === 200 && type.startsWith("image/")) return { url, bytes: new Uint8Array(await response.arrayBuffer()) };
      await response.body?.cancel();
      problems.push(`${url}: HTTP ${response.status}${response.status === 200 ? ` (${type || "ohne Typ"})` : ""}`);
      break;
    }
  }
  throw new Error(`Kein Foto bekommen – ${problems.join("; ")}`);
}

/**
 * Verkleinert auf höchstens PHOTO_MAX_WIDTH Pixel Breite (kleinere bleiben, wie sie sind) und speichert als JPEG ohne
 * Metadaten. ffmpeg liest JPEG und PNG aus der Pipe und läuft ohne Shell.
 */
export function shrinkPhoto(input: Uint8Array, ffmpeg: string): Promise<Uint8Array> {
  const args = [
    "-v", "error",
    "-i", "pipe:0",
    "-vf", `scale='min(${PHOTO_MAX_WIDTH},iw)':-2:flags=lanczos`,
    "-map_metadata", "-1",
    "-pix_fmt", "yuvj420p",
    "-q:v", String(JPEG_QSCALE),
    "-frames:v", "1",
    "-f", "image2pipe",
    "-c:v", "mjpeg",
    "pipe:1",
  ];
  return new Promise((resolve, reject) => {
    const child = execFile(ffmpeg, args, { encoding: "buffer", maxBuffer: 32 * 1024 * 1024, timeout: 60_000, windowsHide: true }, (error, stdout, stderr) => {
      if (error) reject(new Error(`ffmpeg: ${String(stderr).trim() || error.message}`));
      else resolve(new Uint8Array(stdout));
    });
    child.stdin?.on("error", () => {}); // Fehler meldet ffmpeg selbst über den Rückgabewert
    child.stdin?.end(input);
  });
}
