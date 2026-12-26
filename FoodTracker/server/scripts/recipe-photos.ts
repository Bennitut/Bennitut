// Rezeptfotos selbst ausliefern (Vorrang 2, Antwort 2 vom 24.11.2026): holt die frei lizenzierten Katalogfotos aus
// src/data/recipeImages.ts einmalig von Wikimedia bzw. Flickr, verkleinert sie auf höchstens 800 px Breite und legt sie
// in app/assets/recipes/<rezept-id>.jpg ab, dazu app/assets/recipes/quellen.json (Original-Adresse und Größe je Rezept)
// und app/src/lib/recipePhotoFiles.ts, über das die App die Dateien findet.
//
//   cd server && npm run photos:recipes
//
// Holt nur, was fehlt oder in recipeImages.ts ein anderes Foto bekommen hat, löscht die Dateien von Rezepten ohne Foto
// und kann beliebig oft laufen – also nach jeder Änderung an recipeImages.ts (ein Server-Test erinnert daran). Braucht
// ffmpeg (PATH bzw. FFMPEG_PATH in server/.env). Zwischen den Anfragen macht es Pausen, bei HTTP 429 wartet es.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import "../src/env.js";
import { RECIPE_IMAGES } from "../src/data/recipeImages.js";
import { videoToolsFromEnv } from "../src/video/tools.js";
import { downloadCandidates, fetchPhoto, jpegSize, planPhotos, renderPhotoModule, shrinkPhoto, type PhotoManifest } from "./recipePhotos.js";

const PHOTO_DIR = fileURLToPath(new URL("../../app/assets/recipes/", import.meta.url));
const MANIFEST_FILE = `${PHOTO_DIR}quellen.json`;
const MODULE_FILE = fileURLToPath(new URL("../../app/src/lib/recipePhotoFiles.ts", import.meta.url));
/** Pause nach jedem Foto: Wikimedia drosselt schnelle Abfragen (HTTP 429), Flickr ist großzügiger. */
const PAUSE_MS = { wikimedia: 1500, other: 300 };

const ffmpeg = videoToolsFromEnv(process.env).ffmpeg;
mkdirSync(PHOTO_DIR, { recursive: true });
const manifest: PhotoManifest = existsSync(MANIFEST_FILE) ? JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) : {};
const plan = planPhotos(RECIPE_IMAGES, manifest, readdirSync(PHOTO_DIR));

/** Sortiert speichern, damit Änderungen im Diff klein bleiben. */
function save(): void {
  const sorted = Object.fromEntries(
    Object.keys(manifest)
      .filter((id) => Object.hasOwn(RECIPE_IMAGES, id))
      .sort()
      .map((id) => [id, manifest[id]!]),
  );
  writeFileSync(MANIFEST_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
  writeFileSync(MODULE_FILE, renderPhotoModule(sorted));
}

for (const name of plan.remove) {
  rmSync(`${PHOTO_DIR}${name}`);
  console.log(`gelöscht: ${name} (Rezept ohne Foto)`);
}

const failed: string[] = [];
let done = 0;
for (const id of plan.download) {
  const original = RECIPE_IMAGES[id]!.uri;
  try {
    const { url, bytes } = await fetchPhoto(downloadCandidates(original), { fetch, sleep: (ms) => sleep(ms) });
    const small = await shrinkPhoto(bytes, ffmpeg);
    const size = jpegSize(small);
    if (!size) throw new Error("ffmpeg lieferte kein JPEG");
    writeFileSync(`${PHOTO_DIR}${id}.jpg`, small);
    manifest[id] = { original, width: size.width, height: size.height };
    done++;
    console.log(`${String(done).padStart(3)}/${plan.download.length} ${id}: ${size.width}×${size.height}, ${Math.round(small.length / 1024)} KB (von ${url})`);
  } catch (e) {
    failed.push(id);
    console.error(`FEHLER ${id}: ${(e as Error).message}`);
  }
  // Zwischendurch speichern, damit ein Abbruch nichts Geholtes verliert.
  if (done % 20 === 0) save();
  await sleep(original.includes("wikimedia.org") ? PAUSE_MS.wikimedia : PAUSE_MS.other);
}
save();

const files = readdirSync(PHOTO_DIR).filter((name) => name.endsWith(".jpg"));
const total = files.reduce((sum, name) => sum + statSync(`${PHOTO_DIR}${name}`).size, 0);
console.log(
  `\n${plan.download.length - failed.length} geholt, ${plan.remove.length} gelöscht; ${files.length} Fotos, zusammen ` +
    `${(total / 1024 / 1024).toFixed(1)} MB.`,
);
if (failed.length > 0) {
  console.error(`Nicht bekommen (${failed.length}): ${failed.join(", ")} – die App zeigt diese weiter von der Quelle.`);
  process.exit(1);
}
