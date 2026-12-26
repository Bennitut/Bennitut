import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { FeedbackStore, type PhotoView } from "../src/community/feedback.js";
import { CommunityStore } from "../src/community/store.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { MemoryImageStore, type StoredImage } from "../src/storage/images.js";
import { migrate } from "../src/storage/migrations.js";
import { PhotoQuota, photoQuotaFromEnv } from "../src/storage/photoQuota.js";
import { SyncStore, type SyncRecord } from "../src/storage/sync.js";
import { USER_DATA, UserDataSyncBody, syncUserData, type UserDataSyncResponse } from "../src/sync/userData.js";
import type { Recipe } from "../src/types.js";

// Speicherplatz für Fotos je Konto (Backlog Aufgabe 19 = V0.3 Teil 1; Benjamins Antwort vom 11.12.2026: 50 MB): Fotos
// eigener Rezepte und private Fotos aus dem Abgleich, Fotos in der Galerie und Fotos geteilter Rezepte zählen zusammen.

/** „JPEG“ mit genau `bytes` Bytes (an den ersten vier erkennt der Server das Format); `n` macht es eindeutig. */
const jpegOf = (bytes: number, n = 1) => {
  const b = Buffer.alloc(bytes, n);
  b.set([0xff, 0xd8, 0xff, 0xe0], 0);
  return b;
};
const dataUri = (bytes: number, n = 1) => `data:image/jpeg;base64,${jpegOf(bytes, n).toString("base64")}`;
const stored = (bytes: number): StoredImage => ({ type: "image/jpeg", bytes: new Uint8Array(jpegOf(bytes)) });

/** Zeitpunkte am 18.12.2026 um 8:<n> Uhr (UTC). */
const T = (n: number) => new Date(Date.UTC(2026, 11, 18, 8, n)).toISOString();
const ownRecipe = (id: string, imageUri?: string) => ({
  id,
  language: "de",
  name: "Kaspressknödel",
  steps: ["Knödel formen", "Anbraten"],
  otherIngredients: [],
  mealTypes: ["dinner"],
  ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
  cookMinutes: 30,
  tags: [],
  source: { kind: "eigen" },
  ...(imageUri ? { media: { image: { uri: imageUri } } } : {}),
});
const privatePhoto = (uri: string) => ({ recipeId: "linsen_dal", createdAt: T(0), public: false, uri });
const request = (kinds: unknown) => UserDataSyncBody.parse({ kinds });
const imageOf = (r: SyncRecord | undefined) =>
  (r?.data as { recipe?: { media?: { image?: { uri: string } } }; uri?: string } | undefined)?.recipe?.media?.image?.uri ??
  (r?.data as { uri?: string } | undefined)?.uri;
const byId = (records: SyncRecord[] | undefined) => new Map((records ?? []).map((r) => [r.id, r]));
const SERVER_PATH = /^\/api\/images\/[0-9a-f-]{36}\.jpg$/;

/** Bildspeicher, der mitzählt, wie oft ein Bild gelesen wird. */
class CountingImages extends MemoryImageStore {
  reads = 0;
  override async get(key: string) {
    this.reads++;
    return super.get(key);
  }
}

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}
const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

describe.each(BACKENDS)("Speicherplatz für Fotos je Konto mit %s", (_name, open) => {
  const setup = async (limitBytes: number) => {
    const db = open();
    await migrate(db);
    const images = new CountingImages();
    const quota = new PhotoQuota(db, images, limitBytes);
    return { images, quota, synced: new SyncStore(db), feedback: new FeedbackStore(db, images, quota), community: new CommunityStore(db, images, quota) };
  };

  it("zählt Fotos eigener Rezepte, private Fotos, Fotos der Galerie und geteilter Rezepte – nur die eigenen, öffentliche nicht doppelt", async () => {
    const { images, quota, synced, feedback, community } = await setup(100_000);
    const shown = (await feedback.addPhoto("user:1", "linsen_dal", "Anna", dataUri(3000, 3))) as PhotoView;
    await syncUserData(
      synced,
      "user:1",
      request({
        recipes: { since: 0, changes: [{ id: "eigen_1", updatedAt: T(1), data: { recipe: ownRecipe("eigen_1", dataUri(1000, 1)) } }] },
        photos: {
          since: 0,
          changes: [
            { id: "p1", updatedAt: T(1), data: privatePhoto(dataUri(2000, 2)) },
            // Das öffentliche Foto liegt schon in der Galerie (3000 Bytes oben) – der Eintrag zeigt nur darauf.
            { id: "p2", updatedAt: T(1), data: { recipeId: "linsen_dal", createdAt: T(0), public: true, remoteId: shown.id } },
          ],
        },
      }),
      images,
      (ids) => feedback.galleryPhotos(ids),
      quota,
    );
    await community.publish("user:1", "Anna", ownRecipe("eigen_1", dataUri(4000, 4)) as unknown as Recipe);
    // Fotos anderer zählen nicht.
    await feedback.addPhoto("user:2", "linsen_dal", "Ben", dataUri(5000, 5));
    await community.publish("user:2", "Ben", ownRecipe("eigen_9", dataUri(6000, 6)) as unknown as Recipe);
    expect(await quota.usage("user:1")).toEqual({ usedBytes: 10_000, limitBytes: 100_000 });
    expect(await quota.usage("user:2")).toEqual({ usedBytes: 11_000, limitBytes: 100_000 });
    expect(await quota.usage("user:3")).toEqual({ usedBytes: 0, limitBytes: 100_000 });
  });

  it("merkt sich die Größe neuer Fotos und liest ältere nur einmal aus dem Bildspeicher", async () => {
    const { images, quota, synced, feedback, community } = await setup(100_000);
    // Ein Foto von vor der Zählung (Datei und Eintrag, aber keine gemerkte Größe) und eines, dessen Datei fehlt.
    const older = "aaaaaaaa-1111-4222-8333-444455556666.jpg";
    const missing = "bbbbbbbb-1111-4222-8333-444455556666.jpg";
    await images.put(older, stored(1500));
    await synced.sync(USER_DATA.recipes, "user:1", 0, [
      { id: "eigen_alt", updatedAt: T(1), data: { recipe: ownRecipe("eigen_alt", `/api/images/${older}`) } },
      { id: "eigen_weg", updatedAt: T(1), data: { recipe: ownRecipe("eigen_weg", `/api/images/${missing}`) } },
    ]);
    images.reads = 0;
    expect((await quota.usage("user:1")).usedBytes).toBe(1500);
    expect(images.reads).toBe(2);
    // Neue Fotos aus dem Abgleich, für die Galerie und in geteilten Rezepten: Ihre Größe kennt der Server schon.
    await syncUserData(
      synced,
      "user:1",
      request({ recipes: { since: 2, changes: [{ id: "eigen_neu", updatedAt: T(2), data: { recipe: ownRecipe("eigen_neu", dataUri(700, 7)) } }] } }),
      images,
      undefined,
      quota,
    );
    await feedback.addPhoto("user:1", "linsen_dal", "", dataUri(300, 3));
    await community.publish("user:1", "Anna", ownRecipe("eigen_neu", dataUri(500, 5)) as unknown as Recipe);
    images.reads = 0;
    expect((await quota.usage("user:1")).usedBytes).toBe(3000);
    // Gelesen wird nur noch die fehlende Datei (sie könnte mit einem Umzug noch kommen).
    expect(images.reads).toBe(1);
  });

  it("speichert Einträge ohne die Fotos, die keinen Platz mehr haben, und sagt es in der Antwort", async () => {
    const { images, quota, synced } = await setup(2500);
    const result = await syncUserData(
      synced,
      "user:1",
      request({
        recipes: {
          since: 0,
          changes: [
            { id: "eigen_1", updatedAt: T(1), data: { recipe: ownRecipe("eigen_1", dataUri(1000, 1)) } },
            { id: "eigen_2", updatedAt: T(1), data: { recipe: ownRecipe("eigen_2", dataUri(1000, 2)) } },
            { id: "eigen_3", updatedAt: T(1), data: { recipe: ownRecipe("eigen_3", dataUri(1000, 3)) } },
          ],
        },
        photos: { since: 0, changes: [{ id: "p1", updatedAt: T(1), data: privatePhoto(dataUri(400, 4)) }] },
      }),
      images,
      undefined,
      quota,
    );
    // 1000 + 1000 passen, das dritte Rezeptfoto nicht mehr (3000 > 2500), das private Foto schon (2400).
    const recipes = byId(result.kinds.recipes?.changes);
    expect(imageOf(recipes.get("eigen_1"))).toMatch(SERVER_PATH);
    expect(imageOf(recipes.get("eigen_2"))).toMatch(SERVER_PATH);
    // Das Rezept selbst ist gespeichert, nur ohne Foto – die App bekommt diese Fassung und behält ihr Foto (lib/dataSync.ts).
    expect(recipes.get("eigen_3")).toEqual({ id: "eigen_3", updatedAt: T(1), data: { recipe: ownRecipe("eigen_3") } });
    expect(imageOf(byId(result.kinds.photos?.changes).get("p1"))).toMatch(SERVER_PATH);
    expect(result.photoQuota).toEqual({ refused: 1, usedBytes: 2400, limitBytes: 2500 });
    expect(images.keys()).toHaveLength(3);
    const saved = byId(await synced.records(USER_DATA.recipes, "user:1"));
    expect(saved.get("eigen_3")?.data).toEqual({ recipe: ownRecipe("eigen_3") });
    expect(await quota.usage("user:1")).toEqual({ usedBytes: 2400, limitBytes: 2500 });
    // Ohne abgelehntes Foto keine Angabe.
    const quiet = await syncUserData(synced, "user:1", request({ recipes: { since: 3 } }), images, undefined, quota);
    expect(quiet.photoQuota).toBeUndefined();
  });

  it("rechnet ersetzte und gelöschte Fotos gleich heraus", async () => {
    const { images, quota, synced } = await setup(2500);
    await syncUserData(
      synced,
      "user:1",
      request({
        recipes: {
          since: 0,
          changes: [
            { id: "eigen_1", updatedAt: T(1), data: { recipe: ownRecipe("eigen_1", dataUri(1000, 1)) } },
            { id: "eigen_2", updatedAt: T(1), data: { recipe: ownRecipe("eigen_2", dataUri(1000, 2)) } },
          ],
        },
      }),
      images,
      undefined,
      quota,
    );
    // Neues Foto für eigen_1: 2000 − 1000 + 1400 = 2400 passt.
    const replaced = await syncUserData(
      synced,
      "user:1",
      request({ recipes: { since: 2, changes: [{ id: "eigen_1", updatedAt: T(2), data: { recipe: ownRecipe("eigen_1", dataUri(1400, 5)) } }] } }),
      images,
      undefined,
      quota,
    );
    expect(imageOf(byId(replaced.kinds.recipes?.changes).get("eigen_1"))).toMatch(SERVER_PATH);
    expect(replaced.photoQuota).toBeUndefined();
    expect((await quota.usage("user:1")).usedBytes).toBe(2400);
    // eigen_2 gelöscht, eigen_3 dazu: 2400 − 1000 + 1100 = 2500 passt genau.
    const swapped = await syncUserData(
      synced,
      "user:1",
      request({
        recipes: {
          since: 3,
          changes: [
            { id: "eigen_2", updatedAt: T(3), data: null },
            { id: "eigen_3", updatedAt: T(3), data: { recipe: ownRecipe("eigen_3", dataUri(1100, 6)) } },
          ],
        },
      }),
      images,
      undefined,
      quota,
    );
    expect(imageOf(byId(swapped.kinds.recipes?.changes).get("eigen_3"))).toMatch(SERVER_PATH);
    expect(swapped.photoQuota).toBeUndefined();
    expect(images.keys()).toHaveLength(2);
    expect(await quota.usage("user:1")).toEqual({ usedBytes: 2500, limitBytes: 2500 });
  });

  it("ohne Grenze (0) nimmt es alle Fotos und zählt trotzdem", async () => {
    const { images, quota, synced } = await setup(0);
    const result = await syncUserData(
      synced,
      "user:1",
      request({
        recipes: {
          since: 0,
          changes: [1, 2, 3].map((n) => ({ id: `eigen_${n}`, updatedAt: T(1), data: { recipe: ownRecipe(`eigen_${n}`, dataUri(1000, n)) } })),
        },
      }),
      images,
      undefined,
      quota,
    );
    expect(result.photoQuota).toBeUndefined();
    expect(images.keys()).toHaveLength(3);
    expect(await quota.usage("user:1")).toEqual({ usedBytes: 3000, limitBytes: 0 });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Über die Schnittstelle: Galerie, geteilte Rezepte, Abgleich und GET /api/storage
// --------------------------------------------------------------------------------------------------------------

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

describe("Platz für Fotos über die Schnittstelle", () => {
  const images = new MemoryImageStore();
  const app = createApp({ db: openSqlite(":memory:"), images, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi, photoQuotaBytes: 2500 });
  const headers = (token?: string) => ({ "Content-Type": "application/json", "X-Device-Id": "device-quota-1", ...(token ? { Authorization: `Bearer ${token}` } : {}) });
  const login = async (name: string) => {
    const res = await app.request("/api/auth/dev", { method: "POST", body: JSON.stringify({ name }), headers: headers() });
    return ((await res.json()) as { token: string }).token;
  };
  const post = (path: string, body: unknown, token?: string) => app.request(path, { method: "POST", body: JSON.stringify(body), headers: headers(token) });

  it("lehnt ein Foto für die Galerie ab, wenn es keinen Platz mehr hat (413 storage_full), und speichert nichts", async () => {
    const token = await login("Galerie voll");
    expect((await post("/api/recipes/linsen_dal/photos", { uri: dataUri(2000, 1) }, token)).status).toBe(201);
    const before = images.keys();
    const refused = await post("/api/recipes/linsen_dal/photos", { uri: dataUri(1000, 2) }, token);
    expect(refused.status).toBe(413);
    expect(await refused.json()).toEqual({ error: "storage_full", usedBytes: 2000, limitBytes: 2500 });
    expect(images.keys()).toEqual(before);
    expect(await (await app.request("/api/recipes/linsen_dal/photos", { headers: headers(token) })).json()).toHaveLength(1);
  });

  it("lehnt ein geteiltes Rezept mit neuem Foto ab, ohne Foto geht es weiter", async () => {
    const token = await login("Community voll");
    expect((await post("/api/community/recipes", { authorName: "Cora", recipe: ownRecipe("eigen_1", dataUri(2000, 3)) }, token)).status).toBe(201);
    const before = images.keys();
    const refused = await post("/api/community/recipes", { authorName: "Cora", recipe: ownRecipe("eigen_2", dataUri(1000, 4)) }, token);
    expect(refused.status).toBe(413);
    expect(await refused.json()).toEqual({ error: "storage_full", usedBytes: 2000, limitBytes: 2500 });
    expect(images.keys()).toEqual(before);
    expect((await post("/api/community/recipes", { authorName: "Cora", recipe: ownRecipe("eigen_3") }, token)).status).toBe(201);
    const mine = ((await (await app.request("/api/community/recipes?sort=new", { headers: headers(token) })).json()) as { mine: boolean }[]).filter((r) => r.mine);
    expect(mine).toHaveLength(2);
  });

  it("schickt beim Abgleich mit, wie viele Fotos keinen Platz hatten", async () => {
    const token = await login("Abgleich voll");
    expect((await app.request("/api/consents/sync", { method: "PUT", body: JSON.stringify({ version: 1 }), headers: headers(token) })).status).toBe(200);
    const res = await post(
      "/api/sync",
      {
        kinds: {
          recipes: {
            since: 0,
            changes: [
              { id: "eigen_1", updatedAt: T(1), data: { recipe: ownRecipe("eigen_1", dataUri(2000, 5)) } },
              { id: "eigen_2", updatedAt: T(1), data: { recipe: ownRecipe("eigen_2", dataUri(1000, 6)) } },
            ],
          },
        },
      },
      token,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as UserDataSyncResponse;
    expect(body.photoQuota).toEqual({ refused: 1, usedBytes: 2000, limitBytes: 2500 });
    expect(byId(body.kinds.recipes?.changes).get("eigen_2")?.data).toEqual({ recipe: ownRecipe("eigen_2") });
  });

  it("nennt den belegten Platz nur mit Konto (GET /api/storage)", async () => {
    const token = await login("Platz");
    await post("/api/recipes/linsen_dal/photos", { uri: dataUri(1200, 7) }, token);
    const res = await app.request("/api/storage", { headers: headers(token) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ photos: { usedBytes: 1200, limitBytes: 2500 } });
    expect((await app.request("/api/storage", { headers: headers() })).status).toBe(401);
  });
});

describe("PHOTO_QUOTA_MB", () => {
  it("liest ganze MB, 0 heißt ohne Grenze, Unklares lässt den Server nicht starten", () => {
    expect(photoQuotaFromEnv({})).toEqual({ ok: true, bytes: 52_428_800 });
    expect(photoQuotaFromEnv({ PHOTO_QUOTA_MB: "" })).toEqual({ ok: true, bytes: 52_428_800 });
    expect(photoQuotaFromEnv({ PHOTO_QUOTA_MB: " 200 " })).toEqual({ ok: true, bytes: 209_715_200 });
    expect(photoQuotaFromEnv({ PHOTO_QUOTA_MB: "0" })).toEqual({ ok: true, bytes: 0 });
    for (const bad of ["50 MB", "-1", "1,5", "abc", "1000001"]) {
      const result = photoQuotaFromEnv({ PHOTO_QUOTA_MB: bad });
      expect(result.ok, bad).toBe(false);
      if (!result.ok) expect(result.problem).toContain("PHOTO_QUOTA_MB");
    }
  });
});
