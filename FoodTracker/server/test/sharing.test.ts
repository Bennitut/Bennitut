import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { FeedbackStore, type PhotoView } from "../src/community/feedback.js";
import { CommunityStore } from "../src/community/store.js";
import { openSqlite } from "../src/storage/db.js";
import { MemoryImageStore } from "../src/storage/images.js";
import { migrate } from "../src/storage/migrations.js";
import type { Recipe } from "../src/types.js";

// Öffentliche Fotos und geteilte Rezepte nur mit Konto (Backlog V0.3 Teil 2b, Datenschutzerklärung B4): Löschen von
// jedem Gerät, Moderation und der Platz für Fotos (V0.3 Teil 1) hängen dann an einem Konto statt an einer frei
// erfindbaren Geräte-Kennung. Was ein Gerät früher ohne Konto geteilt hat, lässt sich weiter ohne Konto löschen und kommt
// beim Anmelden ins Konto (claim.test.ts).

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

const DEVICE = "geraet0teilen01";
/** Kleinstes „JPEG“: die ersten Bytes, an denen der Server das Format erkennt, plus eine Kennung. */
const JPEG = (n: number) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, n]).toString("base64")}`;
const ownRecipe = (imageUri?: string) => ({
  id: "eigen_1",
  language: "de",
  name: "Omas Kartoffelsalat",
  steps: ["Kartoffeln kochen"],
  otherIngredients: [],
  mealTypes: ["lunch"],
  ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
  cookMinutes: 30,
  tags: [],
  source: { kind: "eigen" },
  ...(imageUri ? { media: { image: { uri: imageUri } } } : {}),
});

async function setup() {
  const db = openSqlite(":memory:");
  await migrate(db);
  const images = new MemoryImageStore();
  const app = createApp({ db, images, ai: noAi, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true } });
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await app.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Device-Id": DEVICE, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as any) };
  };
  const login = async (name: string) => (await call("POST", "/api/auth/dev", { name })).body as { token: string };
  // Dieselbe Datenbank wie der Server – für Altes, das ein Gerät vor V0.3 Teil 2 ohne Konto geteilt hat.
  return { images, call, login, feedback: new FeedbackStore(db, images), community: new CommunityStore(db, images) };
}

describe("Öffentliche Fotos und geteilte Rezepte nur mit Konto", () => {
  it("lehnt ein Foto für die Galerie ohne Konto ab (401 account_required) und speichert nichts", async () => {
    const { call, images } = await setup();
    expect(await call("POST", "/api/recipes/shakshuka/photos", { authorName: "Lena", uri: JPEG(1) })).toEqual({ status: 401, body: { error: "account_required" } });
    expect((await call("GET", "/api/recipes/shakshuka/photos")).body).toEqual([]);
    expect(images.keys()).toEqual([]);
  });

  it("lehnt ein geteiltes Rezept ohne Konto ab (401 account_required) und speichert nichts", async () => {
    const { call, images } = await setup();
    expect(await call("POST", "/api/community/recipes", { authorName: "Lena", recipe: ownRecipe(JPEG(2)) })).toEqual({ status: 401, body: { error: "account_required" } });
    expect((await call("GET", "/api/community/recipes?sort=new")).body).toEqual([]);
    expect(images.keys()).toEqual([]);
  });

  it("meldet eine abgelaufene Sitzung (auth_invalid_token), statt unter der Geräte-Kennung zu speichern", async () => {
    const { call, images, login } = await setup();
    const { token } = await login("Abgemeldet");
    expect((await call("POST", "/api/auth/logout", undefined, token)).status).toBe(204);
    expect(await call("POST", "/api/recipes/shakshuka/photos", { uri: JPEG(3) }, token)).toEqual({ status: 401, body: { error: "auth_invalid_token" } });
    expect(await call("POST", "/api/community/recipes", { authorName: "Weg", recipe: ownRecipe(JPEG(4)) }, token)).toEqual({ status: 401, body: { error: "auth_invalid_token" } });
    expect((await call("GET", "/api/recipes/shakshuka/photos")).body).toEqual([]);
    expect((await call("GET", "/api/community/recipes?sort=new")).body).toEqual([]);
    expect(images.keys()).toEqual([]);
  });

  it("nimmt beides mit Konto an – es gehört dem Konto und trägt dessen Namen", async () => {
    const { call, login } = await setup();
    const { token } = await login("Mia");
    const photo = await call("POST", "/api/recipes/shakshuka/photos", { authorName: "Anderer Name", uri: JPEG(5) }, token);
    expect(photo.status).toBe(201);
    expect(photo.body).toMatchObject({ authorName: "Mia", mine: true });
    const shared = await call("POST", "/api/community/recipes", { authorName: "Anderer Name", recipe: ownRecipe(JPEG(6)) }, token);
    expect(shared.status).toBe(201);
    expect(shared.body).toMatchObject({ authorName: "Mia", mine: true });
    // Dasselbe Gerät ohne Anmeldung ist nicht der Besitzer.
    expect((await call("DELETE", `/api/photos/${photo.body.id}`)).status).toBe(404);
    expect((await call("DELETE", `/api/community/recipes/${shared.body.id}`)).status).toBe(404);
  });

  it("lässt Älteres unter der Geräte-Kennung weiter ohne Konto löschen – Foto und geteiltes Rezept samt Bild", async () => {
    const { call, images, feedback, community } = await setup();
    // So hat ein Gerät vor V0.3 Teil 2 ohne Konto geteilt.
    const photo = (await feedback.addPhoto(DEVICE, "shakshuka", "Lena", JPEG(7))) as PhotoView;
    const shared = await community.publish(DEVICE, "Lena", ownRecipe(JPEG(8)) as unknown as Recipe);
    expect(images.keys()).toHaveLength(2);
    const mine = (await call("GET", "/api/community/recipes?sort=new")).body as { id: string; mine: boolean }[];
    expect(mine).toEqual([expect.objectContaining({ id: shared.id, mine: true })]);
    expect((await call("DELETE", `/api/photos/${photo.id}`)).status).toBe(204);
    expect((await call("DELETE", `/api/community/recipes/${shared.id}`)).status).toBe(204);
    expect(images.keys()).toEqual([]);
  });
});
