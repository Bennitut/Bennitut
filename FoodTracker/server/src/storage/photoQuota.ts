import { photoImageKey, recipeImageKey } from "../sync/userData.js";
import { batches, placeholders, type Db } from "./db.js";
import type { ImageStore } from "./images.js";

// Speicherplatz für Fotos je Konto (Backlog Aufgabe 19 = V0.3 Teil 1; Benjamins Antwort vom 11.12.2026: 50 MB). Konten
// sind kostenlos, und ohne Grenze könnte eines den Bildspeicher füllen (bei Neon gratis wenige GB für alle). Es zählen
// alle Dateien im Bildspeicher, die einem Besitzer („user:<Konto-ID>“, ohne Konto die Geräte-ID) gehören: Fotos eigener
// Rezepte und private Fotos der Galerie aus dem Abgleich (sync/userData.ts), Fotos in der Galerie eines Rezepts
// (recipe_photos) und Fotos geteilter Rezepte (community_recipes). Öffentliche Fotos im Abgleich zeigen auf die Datei
// der Galerie und zählen dort.
//
// Die Größe jeder Datei merkt sich die Tabelle image_sizes (Migration 10) – nur Schlüssel und Bytes, ohne Besitzer. Wem
// ein Foto gehört, steht weiter nur bei den Daten selbst; deshalb stimmt die Zählung nach Übernahme ins Konto, Löschen,
// Widerruf oder Ausblenden durch Admins ohne eigene Buchführung. Fotos von vor Migration 10 liest der Server beim ersten
// Zählen einmal aus dem Bildspeicher. Größen gelöschter Fotos bleiben stehen (ein zufälliger Schlüssel und eine Zahl,
// rund 60 Bytes je Foto, ohne Bezug zu einer Person).
//
// Was über die Grenze geht: Im Abgleich speichert der Server den Eintrag ohne das neue Foto (es bleibt auf dem Gerät,
// lib/dataSync.ts in der App) und sagt es in der Antwort – sonst stünde wegen eines Fotos der ganze Abgleich still.
// Fotos für die Galerie und geteilte Rezepte lehnt er mit 413 storage_full ab (die App zeigt die Meldung). Zwei
// Anfragen desselben Kontos genau gleichzeitig können die Grenze um ein paar Fotos überschreiten – sie schützt vor
// Missbrauch, sie rechnet nichts ab.

export const DEFAULT_PHOTO_QUOTA_MB = 50;
const MB = 1024 * 1024;
const MAX_QUOTA_MB = 1_000_000;

/** PHOTO_QUOTA_MB: ganze MB, Standard 50, 0 = keine Grenze. Unklare Werte lassen den Server nicht starten. */
export function photoQuotaFromEnv(env: NodeJS.ProcessEnv = process.env): { ok: true; bytes: number } | { ok: false; problem: string } {
  const raw = env.PHOTO_QUOTA_MB?.trim() ?? "";
  if (raw === "") return { ok: true, bytes: DEFAULT_PHOTO_QUOTA_MB * MB };
  const mb = /^\d{1,7}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(mb) || mb > MAX_QUOTA_MB) {
    return { ok: false, problem: `PHOTO_QUOTA_MB="${raw}" ist keine ganze Zahl von 0 bis ${MAX_QUOTA_MB} (MB je Konto, z. B. 50; 0 = keine Grenze).` };
  }
  return { ok: true, bytes: mb * MB };
}

/** Kein Platz mehr für ein Foto (Galerie, geteiltes Rezept) – die Schnittstelle antwortet mit 413 storage_full. */
export class PhotoQuotaError extends Error {
  constructor(
    readonly usedBytes: number,
    readonly limitBytes: number,
  ) {
    super("Kein Platz mehr für Fotos");
  }
}

export interface PhotoUsage {
  usedBytes: number;
  /** 0 = keine Grenze. */
  limitBytes: number;
}

/**
 * Platz für Fotos während eines Abgleichs (sync/userData.ts): vorher einmal gerechnet – in der Transaktion darf der
 * Server die Datenbank nicht anders fragen (storage/db.ts) –, dann je Foto gebucht bzw. freigegeben.
 */
export class PhotoSpace {
  /** Fotos, die keinen Platz mehr hatten (ihr Eintrag ist ohne sie gespeichert). */
  refused = 0;
  /** In diesem Abgleich neu gespeicherte Fotos mit ihrer Größe – zum Merken nach der Transaktion. */
  private readonly taken = new Map<string, number>();

  constructor(
    readonly limitBytes: number,
    private used: number,
    /** Größen der Fotos, die dem Besitzer schon gehören. */
    private readonly sizes: Map<string, number>,
    private readonly quota: PhotoQuota | null,
  ) {}

  get usedBytes(): number {
    return this.used;
  }

  /** Ein Foto des Besitzers fällt weg (ersetzt, entfernt oder gelöscht): Sein Platz ist gleich wieder frei. */
  release(key: string | null): void {
    if (key === null) return;
    const size = this.sizes.get(key);
    if (size === undefined) return;
    this.used -= size;
    this.sizes.delete(key);
  }

  /** Passt ein neues Foto noch? Dann ist sein Platz gebucht; sonst zählt es zu `refused`. */
  take(key: string, bytes: number): boolean {
    if (this.limitBytes > 0 && this.used + bytes > this.limitBytes) {
      this.refused++;
      return false;
    }
    this.used += bytes;
    this.sizes.set(key, bytes);
    this.taken.set(key, bytes);
    return true;
  }

  /** Nach der Transaktion: die Größen der dabei gespeicherten Fotos merken (`created`). */
  async remember(created: readonly string[]): Promise<void> {
    if (!this.quota) return;
    await this.quota.remember(created.flatMap((key) => (this.taken.has(key) ? [[key, this.taken.get(key)!] as const] : [])));
  }
}

export class PhotoQuota {
  constructor(
    private readonly db: Db,
    private readonly images: ImageStore,
    /** Höchstens so viele Bytes Fotos je Besitzer; 0 = keine Grenze. */
    readonly limitBytes: number,
  ) {}

  /** Belegter Platz eines Besitzers und die Grenze. */
  async usage(owner: string): Promise<PhotoUsage> {
    const sizes = await this.sizes(await this.keys(owner));
    return { usedBytes: sum(sizes), limitBytes: this.limitBytes };
  }

  /** Platz für einen Abgleich (siehe PhotoSpace); ohne Grenze wird nichts gezählt. */
  async space(owner: string): Promise<PhotoSpace> {
    if (this.limitBytes <= 0) return new PhotoSpace(0, 0, new Map(), null);
    const sizes = await this.sizes(await this.keys(owner));
    return new PhotoSpace(this.limitBytes, sum(sizes), sizes, this);
  }

  /** Vor einem neuen Foto für die Galerie bzw. ein geteiltes Rezept: wirft PhotoQuotaError, wenn es nicht mehr passt. */
  async requireRoom(owner: string, bytes: number): Promise<void> {
    if (this.limitBytes <= 0) return;
    const { usedBytes } = await this.usage(owner);
    if (usedBytes + bytes > this.limitBytes) throw new PhotoQuotaError(usedBytes, this.limitBytes);
  }

  /**
   * Größen neu gespeicherter Fotos merken (nicht in einer Transaktion aufrufen). Nur eine Abkürzung, deshalb ohne
   * Fehler: Klappt es nicht, liest der Server die Größe beim nächsten Zählen aus dem Bildspeicher – das gespeicherte Foto
   * soll deswegen nicht als gescheitert gelten.
   */
  async remember(sizes: readonly (readonly [string, number])[]): Promise<void> {
    try {
      for (const batch of batches(sizes)) {
        await this.db.run(
          `INSERT INTO image_sizes (image_key, bytes) VALUES ${batch.map(() => "(?, ?)").join(", ")} ON CONFLICT (image_key) DO NOTHING`,
          batch.flatMap(([key, bytes]) => [key, bytes]),
        );
      }
    } catch {
      // siehe oben
    }
  }

  /** Schlüssel aller Dateien im Bildspeicher, die einem Besitzer gehören. */
  private async keys(owner: string): Promise<string[]> {
    const keys = new Set<string>();
    const synced = await this.db.all<{ kind: string; data: string }>(
      "SELECT kind, data FROM sync_records WHERE owner = ? AND kind IN (?, ?) AND data IS NOT NULL",
      [owner, "recipes", "photos"],
    );
    for (const row of synced) {
      const data = JSON.parse(row.data) as unknown;
      const key = row.kind === "recipes" ? recipeImageKey(data) : photoImageKey(data);
      if (key) keys.add(key);
    }
    for (const row of await this.db.all<{ image_key: string }>("SELECT image_key FROM recipe_photos WHERE author = ?", [owner])) keys.add(row.image_key);
    const shared = await this.db.all<{ image_key: string | null }>("SELECT image_key FROM community_recipes WHERE author = ? AND image_key IS NOT NULL", [owner]);
    for (const row of shared) if (row.image_key) keys.add(row.image_key);
    return [...keys];
  }

  /**
   * Größe je Schlüssel: gemerkte aus image_sizes, die übrigen einmal aus dem Bildspeicher gelesen und gemerkt. Eine
   * fehlende Datei belegt keinen Platz; gemerkt wird sie nicht – nach einem Umzug des Bildspeichers kann sie noch kommen.
   */
  private async sizes(keys: readonly string[]): Promise<Map<string, number>> {
    const sizes = new Map<string, number>();
    for (const batch of batches(keys)) {
      const rows = await this.db.all<{ image_key: string; bytes: number | string }>(
        `SELECT image_key, bytes FROM image_sizes WHERE image_key IN (${placeholders(batch)})`,
        batch,
      );
      for (const row of rows) sizes.set(row.image_key, Number(row.bytes));
    }
    const found: [string, number][] = [];
    for (const key of keys) {
      if (sizes.has(key)) continue;
      const image = await this.images.get(key);
      sizes.set(key, image?.bytes.length ?? 0);
      if (image) found.push([key, image.bytes.length]);
    }
    await this.remember(found);
    return sizes;
  }
}

const sum = (sizes: Map<string, number>) => [...sizes.values()].reduce((total, bytes) => total + bytes, 0);
