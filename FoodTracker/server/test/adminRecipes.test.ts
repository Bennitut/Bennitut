import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { openSqlite } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";

// Fremde Bildadressen in Admin-Änderungen ablehnen (Backlog V0.3 Teil 4, Idee „Katalogfotos nur über recipeImages.ts
// ändern“): Ein Katalogrezept zeigt nur Fotos, für die die App eine eigene Datei hat (recipeImages.ts →
// app/src/lib/recipePhotoFiles.ts), oder ein eigenes Foto, das ein Admin im Editor aufnimmt bzw. auswählt (data-URI). Ein
// Foto von einer anderen Adresse lüde die App von dort – der Anbieter erführe die IP-Adresse aller, die das Rezept öffnen,
// und Abschnitt 4 der Datenschutzerklärung („Beim Anzeigen geht keine Anfrage an Wikimedia oder Flickr“) stimmte nicht mehr.

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

/** Kleinstes „JPEG“: die ersten Bytes, an denen der Server das Format erkennt. */
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]).toString("base64")}`;
/** Das Foto der Armen Ritter aus recipeImages.ts, von Hand abgeschrieben. */
const ARME_RITTER = {
  uri: "https://live.staticflickr.com/2034/2306605339_3a51097b84_z.jpg",
  credit: "avlxyz · CC BY-SA 2.0 · Flickr",
  source: "https://www.flickr.com/photos/10559879@N00/2306605339",
};

async function setup() {
  const db = openSqlite(":memory:");
  await migrate(db);
  const app = createApp({ db, ai: noAi, auth: { appleAudiences: [], googleAudiences: [], adminEmails: ["chefin@example.com"], allowDevLogin: true } });
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await app.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Device-Id": "geraet0admin001", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  const { token } = (await call("POST", "/api/auth/dev", { name: "Chefin", email: "chefin@example.com" })).body as { token: string };
  return {
    save: (recipeId: string, patch: unknown) => call("PUT", `/api/admin/recipes/${recipeId}`, patch, token),
    /** Was der Server allen Apps als Änderungen am Katalog gibt. */
    stored: async () => (await call("GET", "/api/recipes/overrides")).body,
  };
}

describe("Fotos in Admin-Änderungen an Katalogrezepten", () => {
  it("lehnt ein Foto von einer fremden Adresse ab (400 foreign_image) und speichert nichts von der Änderung", async () => {
    const { save, stored } = await setup();
    const patch = { name: "Shakshuka (neu)", media: { image: { uri: "https://example.org/shakshuka.jpg", credit: "Jemand" } } };
    expect(await save("shakshuka", patch)).toEqual({ status: 400, body: { error: "foreign_image" } });
    expect(await stored()).toEqual({});
  });

  it("lehnt auch Pfade im Bildspeicher, Adressen im eigenen Netz, andere Schemata und Abwandlungen von Katalogfotos ab", async () => {
    const { save, stored } = await setup();
    for (const uri of [
      "/api/images/0b6a1d3e-8c1f-4e8a-9d2b-1f2e3d4c5b6a.jpg",
      "http://192.168.1.23:3000/foto.jpg",
      "//example.org/foto.jpg",
      "javascript:alert(1)",
      "file:///foto.jpg",
      // Dasselbe Foto bei Flickr, aber in einer anderen Größe: dafür hat die App keine eigene Datei.
      "https://live.staticflickr.com/2034/2306605339_3a51097b84_b.jpg",
    ]) {
      expect(await save("shakshuka", { media: { image: { uri } } }), uri).toEqual({ status: 400, body: { error: "foreign_image" } });
    }
    expect(await stored()).toEqual({});
  });

  it("nimmt ein Katalogfoto mit dessen Bildnachweis und Quelle an, auch das eines anderen Rezepts", async () => {
    const { save, stored } = await setup();
    expect((await save("shakshuka", { media: { image: { uri: ARME_RITTER.uri, credit: "Ich" } } })).status).toBe(200);
    expect((await stored()).shakshuka.patch).toEqual({ media: { image: ARME_RITTER } });
  });

  it("nimmt ein eigenes Foto an, wie es der Editor schickt (data-URI)", async () => {
    const { save, stored } = await setup();
    expect((await save("shakshuka", { media: { image: { uri: JPEG } } })).status).toBe(200);
    expect((await stored()).shakshuka.patch).toEqual({ media: { image: { uri: JPEG } } });
  });

  it("lehnt eine data-URI ohne Bild darin ab (400 invalid_image)", async () => {
    const { save, stored } = await setup();
    const notAnImage = `data:image/jpeg;base64,${Buffer.from("<html>kein Bild</html>").toString("base64")}`;
    expect(await save("shakshuka", { media: { image: { uri: notAnImage } } })).toEqual({ status: 400, body: { error: "invalid_image" } });
    expect(await stored()).toEqual({});
  });

  it("lässt Änderungen ohne Foto wie bisher zu", async () => {
    const { save, stored } = await setup();
    const videos = [{ platform: "youtube", url: "https://www.youtube.com/watch?v=abc", language: "de" }];
    expect((await save("shakshuka", { cookMinutes: 20, media: { videos } })).status).toBe(200);
    expect((await stored()).shakshuka.patch).toEqual({ cookMinutes: 20, media: { videos } });
  });
});
