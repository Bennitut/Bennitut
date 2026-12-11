import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { ConsentStore } from "../src/consent/store.js";
import { DiaryStore } from "../src/diary/store.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { MemoryImageStore } from "../src/storage/images.js";
import { migrate } from "../src/storage/migrations.js";
import { purgeExpired } from "../src/storage/retention.js";

// Einwilligungen nachweisen (Backlog V0.2 Teil 1, Aufgabe 18 b; Art. 7 Abs. 1 DSGVO): je Konto bzw. Gerät und Art –
// Sicherung des Tagebuchs (Datenschutzerklärung B5), Abgleich mit dem Konto (B6), KI-Funktionen (B3) – Fassung des
// Texts, Zeitpunkt der Einwilligung und des Widerrufs, ohne Inhalte. Ein Widerruf beendet, was darauf beruht: Die
// Sicherung des Tagebuchs bzw. der Abgleich wird auf dem Server gelöscht.

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}
const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];
const ready = async (open: () => Db) => {
  const db = open();
  await migrate(db);
  return db;
};

/** 11.12.2026, 17 Uhr in Japan. */
const T0 = "2026-12-11T08:00:00.000Z";
/** Uhr zum Stellen: steht, bis man sie stellt. */
function clock(start = T0) {
  let t = Date.parse(start);
  return { now: () => t, set: (iso: string) => void (t = Date.parse(iso)) };
}
const given = (kind: string, version: number, at: string) => ({ kind, action: "given", version, at });
const withdrawn = (kind: string, version: number, at: string) => ({ kind, action: "withdrawn", version, at });

describe.each(BACKENDS)("Einwilligungen speichern mit %s", (_name, open) => {
  it("kennt für einen neuen Besitzer keine Einwilligung", async () => {
    const store = new ConsentStore(await ready(open));
    expect(await store.current("device:neugeraet")).toEqual({});
    expect(await store.history("device:neugeraet")).toEqual([]);
  });

  it("speichert Fassung und Zeitpunkt je Besitzer und Art", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    expect(await store.give("user:u1", "diary", 1)).toEqual({ changed: true, consent: given("diary", 1, T0) });
    c.set("2026-12-11T09:30:00.000Z");
    await store.give("user:u1", "ai", 3);
    await store.give("device:geraet01", "diary", 1);
    expect(await store.current("user:u1")).toEqual({
      diary: given("diary", 1, T0),
      ai: given("ai", 3, "2026-12-11T09:30:00.000Z"),
    });
    expect(await store.current("device:geraet01")).toEqual({ diary: given("diary", 1, "2026-12-11T09:30:00.000Z") });
  });

  it("schreibt dieselbe oder eine ältere Fassung nicht noch einmal, eine neuere schon", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    await store.give("user:u1", "ai", 2);
    c.set("2026-12-12T08:00:00.000Z");
    expect(await store.give("user:u1", "ai", 2)).toEqual({ changed: false, consent: given("ai", 2, T0) });
    expect(await store.give("user:u1", "ai", 1)).toEqual({ changed: false, consent: given("ai", 2, T0) });
    expect(await store.give("user:u1", "ai", 3)).toEqual({ changed: true, consent: given("ai", 3, "2026-12-12T08:00:00.000Z") });
    expect(await store.history("user:u1")).toEqual([given("ai", 2, T0), given("ai", 3, "2026-12-12T08:00:00.000Z")]);
  });

  it("merkt sich den Widerruf mit der Fassung, der zugestimmt war – ohne Einwilligung ändert er nichts", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    expect(await store.withdraw("user:u1", "diary")).toEqual({ changed: false, consent: null });
    expect(await store.history("user:u1")).toEqual([]);
    await store.give("user:u1", "diary", 1);
    c.set("2026-12-11T09:00:00.000Z");
    expect(await store.withdraw("user:u1", "diary")).toEqual({ changed: true, consent: withdrawn("diary", 1, "2026-12-11T09:00:00.000Z") });
    c.set("2026-12-11T10:00:00.000Z");
    // Schon widerrufen: kein zweites Ereignis.
    expect(await store.withdraw("user:u1", "diary")).toEqual({ changed: false, consent: withdrawn("diary", 1, "2026-12-11T09:00:00.000Z") });
    expect(await store.current("user:u1")).toEqual({ diary: withdrawn("diary", 1, "2026-12-11T09:00:00.000Z") });
    // Wieder zugestimmt: gilt wieder, der Widerruf bleibt im Verlauf.
    expect(await store.give("user:u1", "diary", 1)).toEqual({ changed: true, consent: given("diary", 1, "2026-12-11T10:00:00.000Z") });
    expect(await store.history("user:u1")).toEqual([
      given("diary", 1, T0),
      withdrawn("diary", 1, "2026-12-11T09:00:00.000Z"),
      given("diary", 1, "2026-12-11T10:00:00.000Z"),
    ]);
  });

  it("hält die Reihenfolge auch in derselben Millisekunde – jedes Ereignis mindestens eine nach dem vorigen", async () => {
    const store = new ConsentStore(await ready(open), () => Date.parse(T0));
    await store.give("user:u1", "diary", 1);
    await store.withdraw("user:u1", "diary");
    await store.give("user:u1", "diary", 1);
    expect(await store.history("user:u1")).toEqual([
      given("diary", 1, "2026-12-11T08:00:00.000Z"),
      withdrawn("diary", 1, "2026-12-11T08:00:00.001Z"),
      given("diary", 1, "2026-12-11T08:00:00.002Z"),
    ]);
    expect(await store.current("user:u1")).toEqual({ diary: given("diary", 1, "2026-12-11T08:00:00.002Z") });
  });

  it("geht die Uhr zurück, kommt ein neues Ereignis trotzdem nach dem letzten", async () => {
    const c = clock("2026-12-11T09:00:00.000Z");
    const store = new ConsentStore(await ready(open), c.now);
    await store.give("user:u1", "ai", 3);
    c.set("2026-12-11T08:59:00.000Z");
    expect(await store.withdraw("user:u1", "ai")).toEqual({ changed: true, consent: withdrawn("ai", 3, "2026-12-11T09:00:00.001Z") });
  });

  it("behält je Besitzer und Art nur die neuesten Ereignisse – gegen endloses Ein- und Ausschalten", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now, 3);
    const owner = "device:viel1234";
    await store.give(owner, "diary", 1);
    c.set("2026-12-11T08:01:00.000Z");
    await store.give(owner, "ai", 3);
    c.set("2026-12-11T08:02:00.000Z");
    await store.withdraw(owner, "ai");
    c.set("2026-12-11T08:03:00.000Z");
    await store.give(owner, "ai", 3);
    c.set("2026-12-11T08:04:00.000Z");
    await store.withdraw(owner, "ai");
    c.set("2026-12-11T08:05:00.000Z");
    await store.give(owner, "ai", 3);
    // KI: 5 Ereignisse, die neuesten 3 bleiben; das Tagebuch zählt für sich und bleibt.
    expect(await store.history(owner)).toEqual([
      given("diary", 1, T0),
      given("ai", 3, "2026-12-11T08:03:00.000Z"),
      withdrawn("ai", 3, "2026-12-11T08:04:00.000Z"),
      given("ai", 3, "2026-12-11T08:05:00.000Z"),
    ]);
  });

  it("übernimmt beim Anmelden die Einwilligungen des Geräts ins Konto – das neueste Ereignis je Art gilt", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    await store.give("device:geraet01", "diary", 1);
    await store.give("device:geraet01", "ai", 3);
    // Im Konto auf einem anderen Gerät der KI zugestimmt und danach widerrufen – später als dieses Gerät.
    c.set("2026-12-11T10:00:00.000Z");
    await store.give("user:u1", "ai", 3);
    c.set("2026-12-11T11:00:00.000Z");
    await store.withdraw("user:u1", "ai");
    await store.give("device:anderes1", "diary", 1);

    await store.transfer("device:geraet01", "user:u1");
    expect(await store.current("device:geraet01")).toEqual({});
    expect(await store.current("user:u1")).toEqual({ diary: given("diary", 1, T0), ai: withdrawn("ai", 3, "2026-12-11T11:00:00.000Z") });
    expect(await store.history("user:u1")).toEqual([
      given("ai", 3, T0),
      given("diary", 1, T0),
      given("ai", 3, "2026-12-11T10:00:00.000Z"),
      withdrawn("ai", 3, "2026-12-11T11:00:00.000Z"),
    ]);
    // Andere Geräte behalten ihre.
    expect(await store.current("device:anderes1")).toEqual({ diary: given("diary", 1, "2026-12-11T11:00:00.000Z") });
    // Ein zweites Übernehmen findet nichts mehr.
    await store.transfer("device:geraet01", "user:u1");
    expect(await store.history("user:u1")).toHaveLength(4);
  });

  it("löscht die Einwilligungen eines Besitzers, die anderer bleiben", async () => {
    const store = new ConsentStore(await ready(open), clock().now);
    await store.give("user:u1", "diary", 1);
    await store.give("user:u2", "diary", 1);
    await store.remove("user:u1");
    expect(await store.history("user:u1")).toEqual([]);
    expect(await store.current("user:u2")).toEqual({ diary: given("diary", 1, T0) });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Schnittstelle: GET /api/consents, PUT und DELETE /api/consents/:kind
// --------------------------------------------------------------------------------------------------------------

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

function server() {
  const db = openSqlite(":memory:");
  const images = new MemoryImageStore();
  const app = createApp({ db, images, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
  const headers = (device: string, token?: string) => ({
    "Content-Type": "application/json",
    "X-Device-Id": device,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });
  const request = (method: string, path: string, device: string, token?: string, body?: unknown) =>
    app.request(path, { method, headers: headers(device, token), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return {
    db,
    images,
    app,
    request,
    login: async (name: string, device: string) =>
      (await (await request("POST", "/api/auth/dev", device, undefined, { name })).json()) as { token: string; user: { id: string } },
    give: (kind: string, device: string, token?: string, version: unknown = 1) => request("PUT", `/api/consents/${kind}`, device, token, { version }),
    withdraw: (kind: string, device: string, token?: string) => request("DELETE", `/api/consents/${kind}`, device, token),
    current: async (device: string, token?: string) => (await (await request("GET", "/api/consents", device, token)).json()) as { owner: string; consents: Record<string, unknown> },
    diarySync: (device: string, token: string | undefined, changes: unknown[]) => request("POST", "/api/diary/sync", device, token, { since: 0, changes }),
  };
}
const diaryEntry = (id: string, updatedAt = "2026-12-10T08:00:00.000Z") => ({
  id,
  updatedAt,
  entry: { date: updatedAt.slice(0, 10), time: "12:30", title: "Linsen-Bolognese", nutrients: { kcal: 612, protein: 28, carbs: 80, fat: 15 }, source: "plan" },
});
const at = (value: unknown) => (value as { at: string }).at;

describe("Einwilligungen über die Schnittstelle", () => {
  it("speichert ohne Konto beim Gerät und angemeldet beim Konto", async () => {
    const s = server();
    const res = await s.give("diary", "device-ohnekonto");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { changed: boolean; consent: { kind: string; action: string; version: number; at: string } };
    expect(body).toMatchObject({ changed: true, consent: { kind: "diary", action: "given", version: 1 } });
    expect(Number.isNaN(Date.parse(body.consent.at))).toBe(false);
    expect(await s.current("device-ohnekonto")).toEqual({ owner: "device:device-ohnekonto", consents: { diary: body.consent } });

    const { token, user } = await s.login("Benjamin", "device-mitkonto1");
    await s.give("ai", "device-mitkonto1", token, 3);
    const mine = await s.current("device-mitkonto1", token);
    expect(mine.owner).toBe(`user:${user.id}`);
    expect(mine.consents).toEqual({ ai: { kind: "ai", action: "given", version: 3, at: at(mine.consents.ai) } });
    // Das Gerät selbst hat dabei nichts bekommen.
    expect((await s.current("device-mitkonto1")).consents).toEqual({});
  });

  it("nimmt den Abgleich mit dem Konto nur angemeldet an", async () => {
    const s = server();
    expect((await s.give("sync", "device-ohnekonto")).status).toBe(401);
    expect((await s.withdraw("sync", "device-ohnekonto")).status).toBe(401);
    const { token } = await s.login("Benjamin", "device-mitkonto1");
    expect((await s.give("sync", "device-mitkonto1", token)).status).toBe(200);
  });

  it("lehnt unbekannte Arten, ungültige Fassungen und fehlende Geräte-Kennungen ab", async () => {
    const s = server();
    expect((await s.give("werbung", "device-ohnekonto")).status).toBe(400);
    for (const version of [0, 1.5, "1", -2, null]) expect((await s.give("diary", "device-ohnekonto", undefined, version)).status).toBe(400);
    expect((await s.app.request("/api/consents/diary", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: 1 }) })).status).toBe(400);
    expect((await s.current("device-ohnekonto")).consents).toEqual({});
  });

  it("speichert mit abgelaufener Sitzung nichts beim Gerät, sondern meldet es", async () => {
    const s = server();
    expect((await s.give("diary", "device-ohnekonto", "abgelaufenes-token")).status).toBe(401);
    expect((await s.request("GET", "/api/consents", "device-ohnekonto", "abgelaufenes-token")).status).toBe(401);
    expect((await s.current("device-ohnekonto")).consents).toEqual({});
  });

  it("löscht mit dem Widerruf für das Tagebuch die Sicherung des Geräts samt Tag der letzten Anfrage", async () => {
    const s = server();
    await s.give("diary", "device-loeschen1");
    expect((await s.diarySync("device-loeschen1", undefined, [diaryEntry("e1")])).status).toBe(200);
    await s.give("diary", "device-bleibt001");
    await s.diarySync("device-bleibt001", undefined, [diaryEntry("e2")]);
    await purgeExpired(s.db);

    const res = await s.withdraw("diary", "device-loeschen1");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ changed: true, consent: { kind: "diary", action: "withdrawn", version: 1 } });
    const diary = new DiaryStore(s.db);
    expect(await diary.count("device:device-loeschen1")).toBe(0);
    expect(await diary.count("device:device-bleibt001")).toBe(1);
    expect(await s.db.all("SELECT device FROM device_activity ORDER BY device")).toEqual([{ device: "device-bleibt001" }]);
  });

  it("löscht mit dem Widerruf für das Tagebuch auch ohne gespeicherte Einwilligung die Sicherung", async () => {
    // Sicherungen von vor dem Speichern der Einwilligungen (bis V0.2) haben keine – „Sicherung aus“ löscht sie trotzdem.
    const s = server();
    const { token, user } = await s.login("Altbestand", "device-mitkonto1");
    await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")]);
    const res = await s.withdraw("diary", "device-mitkonto1", token);
    expect(await res.json()).toEqual({ changed: false, consent: null });
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(0);
  });

  it("löscht mit dem Widerruf für den Abgleich die abgeglichenen Daten samt Fotos – das Tagebuch bleibt", async () => {
    const s = server();
    const { token, user } = await s.login("Abgleich", "device-mitkonto1");
    await s.give("sync", "device-mitkonto1", token);
    await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")]);
    const jpeg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 1, 2, 3, 4, 5]).toString("base64")}`;
    const recipe = {
      id: "eigen_spaetzle",
      language: "de",
      name: "Bärlauch-Spätzle",
      steps: ["Spätzle kochen"],
      otherIngredients: [],
      mealTypes: ["dinner"],
      ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
      cookMinutes: 25,
      tags: [],
      source: { kind: "eigen" },
      media: { image: { uri: jpeg } },
    };
    const synced = await s.request("POST", "/api/sync", "device-mitkonto1", token, {
      kinds: {
        settings: { since: 0, changes: [{ id: "settings", updatedAt: "2026-12-10T08:00:00.000Z", data: { onboarded: true, allergens: ["nuesse"] } }] },
        recipes: { since: 0, changes: [{ id: "eigen_spaetzle", updatedAt: "2026-12-10T08:00:00.000Z", data: { recipe } }] },
      },
    });
    expect(synced.status).toBe(200);
    expect(s.images.keys()).toHaveLength(1);

    const res = await s.withdraw("sync", "device-mitkonto1", token);
    expect(await res.json()).toMatchObject({ changed: true, consent: { kind: "sync", action: "withdrawn" } });
    expect(await s.db.all("SELECT kind FROM sync_records WHERE owner = ? ORDER BY kind", [`user:${user.id}`])).toEqual([{ kind: "diary" }]);
    expect(s.images.keys()).toEqual([]);
  });

  it("ändert beim Widerruf für die KI nichts an den Daten", async () => {
    const s = server();
    const { token, user } = await s.login("KI", "device-mitkonto1");
    await s.give("ai", "device-mitkonto1", token, 3);
    await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")]);
    expect(await (await s.withdraw("ai", "device-mitkonto1", token)).json()).toMatchObject({ changed: true, consent: { kind: "ai", action: "withdrawn", version: 3 } });
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(1);
  });

  it("zählt „Sicherung auf dem Server löschen“ älterer Apps als Widerruf für das Tagebuch", async () => {
    const s = server();
    await s.give("diary", "device-altapp01");
    expect((await s.request("DELETE", "/api/diary/device", "device-altapp01")).status).toBe(204);
    expect((await s.current("device-altapp01")).consents).toMatchObject({ diary: { action: "withdrawn", version: 1 } });
  });

  it("übernimmt beim Anmelden die Einwilligungen des Geräts ins Konto", async () => {
    const s = server();
    await s.give("diary", "device-uebernahm");
    await s.give("ai", "device-uebernahm", undefined, 3);
    const { token } = await s.login("Übernahme", "device-uebernahm");
    expect((await s.request("POST", "/api/auth/claim-device", "device-uebernahm", token)).status).toBe(200);
    expect(Object.keys((await s.current("device-uebernahm", token)).consents).sort()).toEqual(["ai", "diary"]);
    expect((await s.current("device-uebernahm")).consents).toEqual({});
  });

  it("nennt die Einwilligungen in „Meine Daten exportieren“ und löscht sie mit dem Konto", async () => {
    const s = server();
    const { token, user } = await s.login("Export", "device-mitkonto1");
    await s.give("diary", "device-mitkonto1", token);
    await s.withdraw("diary", "device-mitkonto1", token);
    const exported = (await (await s.request("GET", "/api/auth/export", "device-mitkonto1", token)).json()) as { consents: unknown[] };
    expect(exported.consents).toMatchObject([
      { kind: "diary", action: "given", version: 1 },
      { kind: "diary", action: "withdrawn", version: 1 },
    ]);
    expect((await s.request("DELETE", "/api/auth/me", "device-mitkonto1", token, {})).status).toBe(204);
    expect(await new ConsentStore(s.db).history(`user:${user.id}`)).toEqual([]);
  });

  it("nennt in /api/health, welche Einwilligungen der Server speichert", async () => {
    const s = server();
    const health = (await (await s.app.request("/api/health")).json()) as { consents?: unknown };
    expect(health.consents).toEqual(["diary", "sync", "ai"]);
  });
});

describe.each(BACKENDS)("Speicherfrist der Einwilligungen eines Geräts mit %s", (_name, open) => {
  it("löscht sie nach 12 Monaten ohne Anfrage dieses Geräts – auch ohne Sicherung des Tagebuchs, nie die eines Kontos", async () => {
    const db = await ready(open);
    const t0 = Date.parse(T0);
    const store = new ConsentStore(db, () => t0);
    await store.give("device:nurki123", "ai", 3);
    await store.give("user:konto1", "ai", 3);
    // Erster Lauf: merkt sich das Gerät mit Einwilligung, löscht nichts.
    expect(await purgeExpired(db, t0)).toEqual({ devices: 0, flags: 0 });
    expect(await db.all("SELECT device, last_seen FROM device_activity")).toEqual([{ device: "nurki123", last_seen: "2026-12-11" }]);
    const later = Date.parse("2027-12-12T08:00:00.000Z");
    expect(await purgeExpired(db, later)).toEqual({ devices: 1, flags: 0 });
    expect(await store.history("device:nurki123")).toEqual([]);
    expect(await store.current("user:konto1")).toEqual({ ai: given("ai", 3, T0) });
    expect(await db.all("SELECT device FROM device_activity")).toEqual([]);
  });
});
