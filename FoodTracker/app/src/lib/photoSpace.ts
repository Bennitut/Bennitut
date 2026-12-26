// Platz für Fotos im Konto (Backlog V0.3 Teil 1b). Der Server zählt je Konto alle Fotos im Bildspeicher – eigene
// Rezepte, „Nur ich“-Fotos, Fotos in der Galerie und geteilte Rezepte – und nimmt über der Grenze keine neuen mehr an
// (server/src/storage/photoQuota.ts, PHOTO_QUOTA_MB, Standard 50 MB): Im Abgleich speichert er das Rezept bzw. Foto
// ohne das neue Bild und sagt es in der Antwort (`photoQuota`), die Galerie und das Teilen melden 413 storage_full.
// Die App zeigt im Profil, wie viel belegt ist (GET /api/storage), und nach einem Abgleich ohne Platz den Hinweis, dass
// neue Fotos vorerst nur auf dem Gerät bleiben (components/PhotoSpace.tsx).

const MB = 1024 * 1024;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const bytes = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Belegter Platz für Fotos im Konto und die Grenze in Bytes (0 = keine Grenze). */
export interface PhotoUsage {
  usedBytes: number;
  limitBytes: number;
}

/** Antwort von GET /api/storage (`{ photos: { usedBytes, limitBytes } }`); null, wenn sie nicht passt – dann keine Zeile. */
export function readPhotoUsage(raw: unknown): PhotoUsage | null {
  const photos = isObject(raw) ? raw.photos : undefined;
  if (!isObject(photos) || !bytes(photos.usedBytes) || !bytes(photos.limitBytes)) return null;
  return { usedBytes: photos.usedBytes, limitBytes: photos.limitBytes };
}

/**
 * Zahlen für „Fotos im Konto: 12,3 von 50 MB“: MB mit einer Nachkommastelle, belegt mit Fotos mindestens 0,1 (sonst sähe
 * es leer aus); `limit` null ohne Grenze. Mehr als die Grenze bleibt, wie es ist (zwei Anfragen gleichzeitig oder eine
 * kleiner gestellte Grenze).
 */
export function photoSpaceMb(usage: PhotoUsage): { used: number; limit: number | null } {
  const mb = (n: number) => Math.round((n / MB) * 10) / 10;
  const used = usage.usedBytes > 0 ? Math.max(0.1, mb(usage.usedBytes)) : 0;
  return { used, limit: usage.limitBytes > 0 ? mb(usage.limitBytes) : null };
}

/** Angabe des Servers in der Antwort des Abgleichs: Fotos ohne Platz (ihr Eintrag steht ohne sie im Konto). */
export interface PhotoQuotaReport {
  refused: number;
  usedBytes: number;
  limitBytes: number;
}

/** `photoQuota` aus der Antwort von POST /api/sync; null ohne Angabe oder wenn sie nicht passt. */
export function readPhotoQuota(raw: unknown): PhotoQuotaReport | null {
  if (!isObject(raw) || !Number.isInteger(raw.refused) || (raw.refused as number) < 1) return null;
  if (!bytes(raw.usedBytes) || !bytes(raw.limitBytes) || raw.limitBytes === 0) return null;
  return { refused: raw.refused as number, usedBytes: raw.usedBytes, limitBytes: raw.limitBytes };
}

/** Hinweis „Platz für Fotos voll“ – für das Konto, bei dessen Abgleich ein Foto keinen Platz hatte. */
export interface PhotoQuotaNotice {
  owner: string;
  limitBytes: number;
}

/**
 * Hinweis nach einem Abgleich mit dem Konto `owner` (lib/dataSync.ts, syncData): Hatte ein Foto keinen Platz, gilt er;
 * ging ein neues Foto mit und hatte Platz, ist wieder Platz frei – dann nicht mehr. Ein Abgleich ohne neue Fotos ändert
 * nichts. Für ein anderes Konto gilt ein Hinweis nicht.
 */
export function nextPhotoQuotaNotice(
  current: PhotoQuotaNotice | null,
  owner: string,
  sync: { photoQuota: PhotoQuotaReport | null; imagesSent: number },
): PhotoQuotaNotice | null {
  if (sync.photoQuota) return { owner, limitBytes: sync.photoQuota.limitBytes };
  if (current?.owner !== owner || sync.imagesSent > 0) return null;
  return current;
}

/**
 * Öffentliches Foto für die Galerie nicht angenommen (components/RecipeFeedback.tsx): ohne Verbindung („network“ in
 * lib/api.ts) der bisherige Satz, sonst die Meldung des Servers (z. B. kein Platz mehr, genug Fotos zum Rezept) – das
 * Foto ist dann nur privat gespeichert.
 */
export function publishFailure(error: unknown): "offline" | "refused" {
  return isObject(error) && error.code === "network" ? "offline" : "refused";
}
