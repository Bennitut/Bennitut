import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newDb } from "pg-mem";
import { afterAll, describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { DiaryFullError, DiaryStore, WEIGHT_CONSENT_VERSION, diarySourcesFor, type DiaryRecord } from "../src/diary/store.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { importLegacyDiary } from "../src/storage/legacy.js";
import { migrate } from "../src/storage/migrations.js";
import { purgeExpired } from "../src/storage/retention.js";
import { SyncStore } from "../src/storage/sync.js";

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});
const dir = mkdtempSync(join(tmpdir(), "foodtracker-diary-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const app = createApp({
  auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true },
  ai: noAi,
});

const DEVICE_A = "device-aaaaaaaa";
const DEVICE_B = "device-bbbbbbbb";
const sync = (body: unknown, device = DEVICE_A, token?: string) =>
  app.request("/api/diary/sync", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Device-Id": device, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
const devLogin = async (name: string) =>
  ((await (
    await app.request("/api/auth/dev", { method: "POST", body: JSON.stringify({ name }), headers: { "Content-Type": "application/json", "X-Device-Id": DEVICE_A } })
  ).json()) as { token: string; user: { id: string } });

/** Einwilligung in die Sicherung (seit V0.2 Teil 2b nimmt der Server das Tagebuch nur damit an, test/consents.test.ts). */
const consent = (device: string, token?: string, target = app) =>
  target.request("/api/consents/diary", {
    method: "PUT",
    body: JSON.stringify({ version: 1 }),
    headers: { "Content-Type": "application/json", "X-Device-Id": device, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });

const entry = (id: string, updatedAt: string, title = "Linsen-Bolognese") => ({
  id,
  updatedAt,
  entry: { date: updatedAt.slice(0, 10), time: "12:30", title, nutrients: { kcal: 612, protein: 28, carbs: 80, fat: 15 }, source: "plan" },
});
const tombstone = (id: string, updatedAt: string) => ({ id, updatedAt, entry: null });
/** Wie der Server Einträge zurückgibt: mit ID und Zeitpunkt im Eintrag. */
const stored = (r: ReturnType<typeof entry>): DiaryRecord => ({ ...r, entry: { ...r.entry, id: r.id, updatedAt: r.updatedAt } as DiaryRecord["entry"] });
type SyncBody = { owner: string; rev: number; changes: DiaryRecord[]; more: boolean };

describe("Sicherung der Ernährungshistorie (/api/diary/sync)", () => {
  it("bringt die Historie eines Kontos auf ein zweites Gerät, Gelöschtes kommt nicht zurück", async () => {
    const { token, user } = await devLogin("Benjamin");
    await consent(DEVICE_A, token);
    const first = await sync({ since: 0, changes: [entry("e1", "2026-11-20T08:00:00.000Z"), entry("e2", "2026-11-21T08:00:00.000Z")] }, DEVICE_A, token);
    expect(first.status).toBe(200);
    const a = (await first.json()) as SyncBody;
    expect(a.owner).toBe(`user:${user.id}`);
    expect(a.changes).toEqual([]); // nichts Neues außer dem gerade Geschickten

    // Neues Gerät (oder Browserdaten gelöscht): mit demselben Konto kommt alles zurück.
    const b = (await (await sync({ since: 0, changes: [] }, DEVICE_B, token)).json()) as SyncBody;
    expect(b.changes.map((r) => r.id).sort()).toEqual(["e1", "e2"]);
    expect(b.changes.find((r) => r.id === "e1")?.entry).toMatchObject({ id: "e1", title: "Linsen-Bolognese", updatedAt: "2026-11-20T08:00:00.000Z" });

    // Gerät A löscht e1; Gerät B bekommt die Löschmarke, ein späteres Hochladen der alten Fassung bringt e1 nicht zurück.
    await sync({ since: a.rev, changes: [tombstone("e1", "2026-11-22T09:00:00.000Z")] }, DEVICE_A, token);
    const b2 = (await (await sync({ since: b.rev, changes: [] }, DEVICE_B, token)).json()) as SyncBody;
    expect(b2.changes).toEqual([{ id: "e1", updatedAt: "2026-11-22T09:00:00.000Z", entry: null }]);
    const stale = (await (await sync({ since: b2.rev, changes: [entry("e1", "2026-11-20T08:00:00.000Z")] }, DEVICE_B, token)).json()) as SyncBody;
    expect(stale.changes).toEqual([{ id: "e1", updatedAt: "2026-11-22T09:00:00.000Z", entry: null }]);
  });

  it("speichert ohne Konto pro Gerät", async () => {
    await consent("device-only-a1");
    await consent("device-only-b1");
    await sync({ since: 0, changes: [entry("nur-a", "2026-11-23T10:00:00.000Z")] }, "device-only-a1");
    const other = (await (await sync({ since: 0, changes: [] }, "device-only-b1")).json()) as SyncBody;
    expect(other.owner).toBe("device:device-only-b1");
    expect(other.changes).toEqual([]);
    const same = (await (await sync({ since: 0, changes: [] }, "device-only-a1")).json()) as SyncBody;
    expect(same.changes.map((r) => r.id)).toEqual(["nur-a"]);
  });

  it("meldet abgelaufene Sitzungen, statt still unter der Geräte-ID zu speichern", async () => {
    const res = await sync({ since: 0, changes: [] }, DEVICE_A, "abgelaufen");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "auth_invalid_token" });
  });

  it("vereinheitlicht Zeitpunkte und lehnt Ungültiges ab", async () => {
    for (const device of ["device-zeit-001", "device-zeit-002", DEVICE_A]) await consent(device);
    const res = (await (await sync({ since: 0, changes: [entry("z1", "2026-11-23T10:00:00Z")] }, "device-zeit-001")).json()) as SyncBody;
    expect(res.rev).toBe(1);
    const back = (await (await sync({ since: 0, changes: [] }, "device-zeit-002")).json()) as SyncBody;
    expect(back.changes).toEqual([]);
    const again = (await (await sync({ since: 0, changes: [] }, "device-zeit-001")).json()) as SyncBody;
    expect(again.changes[0]?.updatedAt).toBe("2026-11-23T10:00:00.000Z");
    expect((await sync({ since: 0, changes: [{ ...entry("x", "2026-11-23T10:00:00.000Z"), entry: { ...entry("x", "2026-11-23T10:00:00.000Z").entry, date: "gestern" } }] })).status).toBe(400);
    expect((await sync({ since: 0, changes: [entry("x", "irgendwann")] })).status).toBe(400);
    expect((await sync({ since: 0, changes: Array.from({ length: 5001 }, (_, i) => entry(`v${i}`, "2026-11-23T10:00:00.000Z")) })).status).toBe(400);
    // Größer als jede Revision, die Postgres speichern kann.
    expect((await sync({ since: 2 ** 31, changes: [] })).status).toBe(400);
    expect((await app.request("/api/diary/sync", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } })).status).toBe(400);
  });
});

describe("Wasser im Tagebuch (/api/diary/sync, Backlog V5.5)", () => {
  /** Ein Glas, wie es die App schickt (app/src/lib/water.ts, waterEntry); `ml` undefined: ohne Menge. */
  const water = (id: string, updatedAt: string, ml: unknown) => ({
    id,
    updatedAt,
    entry: {
      date: updatedAt.slice(0, 10),
      time: "08:15",
      title: "💧 250 ml",
      nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      source: "wasser",
      ...(ml === undefined ? {} : { water: ml }),
    },
  });

  it("nimmt Gläser mit ihrer Menge an und nennt in jeder Antwort die Quellen, die er annimmt", async () => {
    const device = "device-wasser001";
    await consent(device);
    const res = await sync({ since: 0, changes: [water("w1", "2026-12-27T08:15:00.000Z", 330), entry("m1", "2026-12-27T12:30:00.000Z")] }, device);
    expect(res.status).toBe(200);
    // Ältere Server nennen keine Quellen – die App schickt ihnen dann kein Wasser (app/src/lib/diary.ts).
    expect(((await res.json()) as { sources?: string[] }).sources).toEqual(["foto", "plan", "manuell", "wasser"]);
    const back = (await (await sync({ since: 0, changes: [] }, device)).json()) as SyncBody & { sources?: string[] };
    expect(back.sources).toEqual(["foto", "plan", "manuell", "wasser"]);
    expect(back.changes.find((r) => r.id === "w1")?.entry).toMatchObject({ id: "w1", source: "wasser", water: 330, title: "💧 250 ml" });
    expect(back.changes.find((r) => r.id === "m1")?.entry).not.toHaveProperty("water");
  });

  it("lehnt Gläser ohne ganze Menge von 50 bis 2000 ml ab, ebenso eine Menge bei einer Mahlzeit", async () => {
    const device = "device-wasser002";
    await consent(device);
    for (const ml of [undefined, 0, 49, 2001, 12.5, "250"]) {
      expect((await sync({ since: 0, changes: [water("w2", "2026-12-27T08:15:00.000Z", ml)] }, device)).status, String(ml)).toBe(400);
    }
    const meal = entry("m2", "2026-12-27T12:30:00.000Z");
    expect((await sync({ since: 0, changes: [{ ...meal, entry: { ...meal.entry, water: 250 } }] }, device)).status).toBe(400);
    expect((await sync({ since: 0, changes: [{ ...meal, entry: { ...meal.entry, source: "saft" } }] }, device)).status).toBe(400);
    // Nichts davon ist gespeichert.
    expect(((await (await sync({ since: 0, changes: [] }, device)).json()) as SyncBody).changes).toEqual([]);
  });

  it("gibt Gläser bei „Meine Daten exportieren“ mit Menge aus", async () => {
    const { token } = await devLogin("Wassertrinkerin");
    await consent(DEVICE_A, token);
    await sync({ since: 0, changes: [water("w3", "2026-12-27T08:15:00.000Z", 500)] }, DEVICE_A, token);
    const exported = (await (await app.request("/api/auth/export", { headers: { Authorization: `Bearer ${token}`, "X-Device-Id": DEVICE_A } })).json()) as {
      diary: { id: string; source: string; water?: number }[];
    };
    expect(exported.diary.find((e) => e.id === "w3")).toMatchObject({ source: "wasser", water: 500 });
  });
});

describe("Gewicht im Tagebuch (/api/diary/sync, Backlog V5.6)", () => {
  /** Ein Wiegen, wie es die App schickt (app/src/lib/weight.ts, weightEntry); `kg` undefined: ohne Gewicht. */
  const weighed = (id: string, updatedAt: string, kg: unknown) => ({
    id,
    updatedAt,
    entry: {
      date: updatedAt.slice(0, 10),
      time: "07:10",
      title: "⚖️ 72.5 kg",
      nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 },
      source: "gewicht",
      ...(kg === undefined ? {} : { weight: kg }),
    },
  });
  const consentTo = (version: number, device: string, token?: string) =>
    app.request("/api/consents/diary", {
      method: "PUT",
      body: JSON.stringify({ version }),
      headers: { "Content-Type": "application/json", "X-Device-Id": device, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  type Answer = SyncBody & { sources?: string[] };

  it("nimmt das Gewicht nur mit Konto an, das der Sicherung in Fassung 2 zugestimmt hat (Gesundheitsdaten)", () => {
    expect(WEIGHT_CONSENT_VERSION).toBe(2);
    expect(diarySourcesFor("device:abcd1234", 2)).toEqual(["foto", "plan", "manuell", "wasser"]);
    expect(diarySourcesFor("user:1", 1)).toEqual(["foto", "plan", "manuell", "wasser"]);
    expect(diarySourcesFor("user:1", 2)).toEqual(["foto", "plan", "manuell", "wasser", "gewicht"]);
    expect(diarySourcesFor("user:1", 3)).toContain("gewicht");
  });

  it("lehnt ein Gewicht ohne Konto ab – auch mit der neuen Einwilligung – und nennt es nicht in den Quellen", async () => {
    const device = "device-gewicht01";
    for (const version of [1, 2]) {
      await consentTo(version, device);
      const res = await sync({ since: 0, changes: [weighed("g1", "2026-12-31T06:10:00.000Z", 72.5)] }, device);
      expect(res.status, `Fassung ${version}`).toBe(400);
      const answer = (await (await sync({ since: 0, changes: [] }, device)).json()) as Answer;
      expect(answer.sources).toEqual(["foto", "plan", "manuell", "wasser"]);
      expect(answer.changes).toEqual([]);
    }
  });

  it("nimmt es mit Konto erst nach der Einwilligung in Fassung 2 an und gibt es samt Gewicht zurück", async () => {
    const { token } = await devLogin("Waage");
    await consentTo(1, DEVICE_A, token);
    expect((await sync({ since: 0, changes: [weighed("g2", "2026-12-31T06:10:00.000Z", 72.5)] }, DEVICE_A, token)).status).toBe(400);
    expect(((await (await sync({ since: 0, changes: [] }, DEVICE_A, token)).json()) as Answer).sources).not.toContain("gewicht");
    await consentTo(2, DEVICE_A, token);
    const res = await sync({ since: 0, changes: [weighed("g2", "2026-12-31T06:10:00.000Z", 72.76)] }, DEVICE_A, token);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Answer).sources).toEqual(["foto", "plan", "manuell", "wasser", "gewicht"]);
    const back = (await (await sync({ since: 0, changes: [] }, DEVICE_B, token)).json()) as Answer;
    expect(back.changes.find((r) => r.id === "g2")?.entry).toMatchObject({ id: "g2", source: "gewicht", weight: 72.76, title: "⚖️ 72.5 kg" });
    const exported = (await (await app.request("/api/auth/export", { headers: { Authorization: `Bearer ${token}`, "X-Device-Id": DEVICE_A } })).json()) as {
      diary: { id: string; source: string; weight?: number }[];
    };
    expect(exported.diary.find((e) => e.id === "g2")).toMatchObject({ source: "gewicht", weight: 72.76 });
  });

  it("prüft das Gewicht: 20 bis 400 kg, höchstens zwei Nachkommastellen, nur und immer bei „gewicht“", async () => {
    const { token } = await devLogin("Waage 2");
    await consentTo(2, DEVICE_A, token);
    for (const kg of [undefined, 19.99, 400.01, 72.555, "72.5", null]) {
      expect((await sync({ since: 0, changes: [weighed("g3", "2026-12-31T06:10:00.000Z", kg)] }, DEVICE_A, token)).status, String(kg)).toBe(400);
    }
    const meal = entry("m3", "2026-12-31T12:30:00.000Z");
    expect((await sync({ since: 0, changes: [{ ...meal, entry: { ...meal.entry, weight: 72.5 } }] }, DEVICE_A, token)).status).toBe(400);
    const glass = { ...meal, entry: { ...meal.entry, source: "wasser", water: 250, weight: 72.5 } };
    expect((await sync({ since: 0, changes: [glass] }, DEVICE_A, token)).status).toBe(400);
    // Nichts davon ist gespeichert.
    expect(((await (await sync({ since: 0, changes: [] }, DEVICE_A, token)).json()) as SyncBody).changes).toEqual([]);
  });
});

// Dieselben Tests für SQLite und Postgres (pg-mem, eine nachgebaute Postgres-Datenbank im Speicher).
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

describe("Kennung der Datenbank beim Abgleich des Tagebuchs (/api/diary/sync)", () => {
  it("nennt sie in jeder Antwort; mit einer anderen übernimmt der Server nichts und sagt reset", async () => {
    const device = "device-kennung1";
    await consent(device);
    const first = (await (await sync({ since: 0, changes: [entry("k1", "2026-11-27T08:00:00.000Z")] }, device)).json()) as SyncBody & { database: string };
    expect(first.database).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.rev).toBe(1);
    // Dieselbe Kennung: wie bisher.
    const same = (await (await sync({ database: first.database, since: first.rev, changes: [entry("k2", "2026-11-27T09:00:00.000Z")] }, device)).json()) as SyncBody & { database: string };
    expect(same).toMatchObject({ database: first.database, rev: 2, changes: [], more: false });
    expect(same).not.toHaveProperty("reset");
    // Eine andere Kennung (die App kennt eine andere Datenbank): nichts übernehmen, die App gleicht von vorn ab.
    const other = await sync({ database: "11111111-2222-4333-8444-555555555555", since: 7, changes: [entry("k3", "2026-11-27T10:00:00.000Z")] }, device);
    expect(other.status).toBe(200);
    expect(await other.json()).toEqual({ owner: `device:${device}`, database: first.database, reset: true, rev: 0, changes: [], more: false });
    const all = (await (await sync({ since: 0, changes: [] }, device)).json()) as SyncBody;
    expect(all.changes.map((r) => r.id).sort()).toEqual(["k1", "k2"]);
    // Ältere Apps schicken keine Kennung; zu lange lehnt der Server ab.
    expect((await sync({ database: "x".repeat(101), since: 0, changes: [] }, device)).status).toBe(400);
    expect((await sync({ database: "", since: 0, changes: [] }, device)).status).toBe(400);
  });
});

describe("Sicherung des Geräts löschen (DELETE /api/diary/device)", () => {
  const db = openSqlite(":memory:");
  const local = createApp({ db, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
  const headers = (device?: string, token?: string) => ({
    "Content-Type": "application/json",
    ...(device ? { "X-Device-Id": device } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });
  const localSync = async (body: unknown, device: string, token?: string) =>
    (await (await local.request("/api/diary/sync", { method: "POST", body: JSON.stringify(body), headers: headers(device, token) })).json()) as SyncBody & {
      database: string;
      reset?: true;
    };
  const remove = (device?: string, token?: string) => local.request("/api/diary/device", { method: "DELETE", headers: headers(device, token) });

  it("löscht die Sicherung dieses Geräts samt Tag der letzten Anfrage – andere Geräte behalten ihre", async () => {
    await consent("device-loeschen1", undefined, local);
    await consent("device-bleibt001", undefined, local);
    const first = await localSync({ since: 0, changes: [entry("l1", "2026-12-10T08:00:00.000Z")] }, "device-loeschen1");
    await localSync({ since: 0, changes: [entry("l2", "2026-12-10T08:00:00.000Z")] }, "device-bleibt001");
    await purgeExpired(db);
    expect((await remove("device-loeschen1")).status).toBe(204);
    expect(await db.all("SELECT device FROM device_activity ORDER BY device")).toEqual([{ device: "device-bleibt001" }]);
    // Wieder eingeschaltet (das Löschen zählt als Widerruf): Die App kannte Revision 1, die der Server nicht mehr hat –
    // reset, sonst ginge schon Gesichertes nie wieder hoch.
    await consent("device-loeschen1", undefined, local);
    expect(await localSync({ database: first.database, since: first.rev, changes: [entry("l3", "2026-12-11T08:00:00.000Z")] }, "device-loeschen1")).toEqual({
      owner: "device:device-loeschen1",
      database: first.database,
      reset: true,
      rev: 0,
      changes: [],
      more: false,
    });
    expect((await localSync({ since: 0, changes: [] }, "device-loeschen1")).changes).toEqual([]);
    expect((await localSync({ since: 0, changes: [] }, "device-bleibt001")).changes.map((r) => r.id)).toEqual(["l2"]);
    // Ein zweites Mal ist nichts mehr da – auch gut.
    expect((await remove("device-loeschen1")).status).toBe(204);
  });

  it("löscht auch angemeldet nur, was unter der Geräte-Kennung liegt – nie die Sicherung des Kontos", async () => {
    const login = (await (await local.request("/api/auth/dev", { method: "POST", body: JSON.stringify({ name: "Mira" }), headers: headers("device-mira0001") })).json()) as {
      token: string;
    };
    await consent("device-mira0001", login.token, local);
    await localSync({ since: 0, changes: [entry("konto1", "2026-12-10T08:00:00.000Z")] }, "device-mira0001", login.token);
    expect((await remove("device-mira0001", login.token)).status).toBe(204);
    expect((await localSync({ since: 0, changes: [] }, "device-mira0002", login.token)).changes.map((r) => r.id)).toEqual(["konto1"]);
  });

  it("verlangt eine gültige Geräte-Kennung", async () => {
    expect((await remove()).status).toBe(400);
    expect((await remove("user:123")).status).toBe(400);
  });

  it("steht in /api/health – nur dann zeigt die App „Sicherung auf dem Server löschen“ (ältere Server kennen es nicht)", async () => {
    expect(await (await local.request("/api/health")).json()).toMatchObject({ diary: { deleteDevice: true } });
  });
});

describe.each(BACKENDS)("DiaryStore mit %s", (_name, open) => {
  it("sagt reset, wenn die App eine Revision kennt, die der Server nicht mehr hat – danach geht alles wieder hoch", async () => {
    const store = new DiaryStore(await ready(open));
    const z = (id: string, day: string) => entry(id, `2026-12-${day}T08:00:00.000Z`) as DiaryRecord;
    const first = await store.sync("device:zurueck", 0, [z("z1", "01"), z("z2", "02")]);
    expect(first.rev).toBe(2);
    await store.remove("device:zurueck");
    expect(await store.sync("device:zurueck", first.rev, [z("z3", "03")], first.database)).toEqual({
      rev: 0,
      changes: [],
      more: false,
      database: first.database,
      reset: true,
    });
    expect(await store.count("device:zurueck")).toBe(0);
    // Ältere Apps ohne Kennung der Datenbank kennen reset nicht: für sie wie bisher.
    expect(await store.sync("device:zurueck", first.rev, [])).toEqual({ rev: 0, changes: [], more: false, database: first.database });
    expect(await store.sync("device:zurueck", 0, [z("z1", "01"), z("z2", "02"), z("z3", "03")], first.database)).toEqual({
      rev: 3,
      changes: [],
      more: false,
      database: first.database,
    });
  });

  it("sagt nach dem Löschen mit Konto reset, auch wenn ein anderes Gerät inzwischen mehr hochgeladen hat", async () => {
    // V0.2 Teil 3a: „Sicherung ausschalten“ mit Konto löscht die Sicherung, behält aber den Zähler (clear). Der Laptop
    // kannte Revision 2; nach dem erneuten Ja lädt das Handy vier Einträge hoch – mit dem bisherigen Vergleich (nur
    // „größer als die Revision des Servers“) bekäme der Laptop davon nur die letzten und lüde seine nie wieder hoch.
    const store = new DiaryStore(await ready(open));
    const z = (id: string, day: string) => entry(id, `2026-12-${day}T08:00:00.000Z`) as DiaryRecord;
    const laptop = await store.sync("user:zwei", 0, [z("z1", "01"), z("z2", "02")], undefined);
    await store.clear("user:zwei");
    expect(await store.count("user:zwei")).toBe(0);
    const phone = await store.sync("user:zwei", 0, [z("z1", "01"), z("z2", "02"), z("z3", "03"), z("z4", "04")], laptop.database);
    expect(phone).not.toHaveProperty("reset");
    expect(await store.sync("user:zwei", laptop.rev, [z("z5", "05")], laptop.database)).toEqual({ rev: 0, changes: [], more: false, database: laptop.database, reset: true });
    expect(await store.count("user:zwei")).toBe(4);
    // Von vorn bekommt er alles, was der Server vorher hatte; danach gilt sein neuer Stand – auch ohne neue Einträge kein
    // zweites reset.
    const fresh = await store.sync("user:zwei", 0, [z("z1", "01"), z("z2", "02"), z("z5", "05")], laptop.database);
    expect(fresh.changes.map((r) => r.id).sort()).toEqual(["z1", "z2", "z3", "z4"]);
    expect(await store.count("user:zwei")).toBe(5);
    expect(await store.sync("user:zwei", fresh.rev, [], laptop.database)).toEqual({ rev: fresh.rev, changes: [], more: false, database: laptop.database });
    // Nach dem Löschen ohne Einträge: einmal von vorn, danach nicht wieder.
    await store.clear("user:zwei");
    const empty = await store.sync("user:zwei", 0, [], laptop.database);
    expect(empty).not.toHaveProperty("reset");
    expect(await store.sync("user:zwei", empty.rev, [], laptop.database)).not.toHaveProperty("reset");
  });

  it("liefert in Seiten und schickt bei älteren Fassungen die eigene zurück", async () => {
    const store = new DiaryStore(await ready(open), 3);
    const records = Array.from({ length: 7 }, (_, i) => entry(`p${i}`, `2026-11-0${i + 1}T08:00:00.000Z`));
    await store.sync("user:1", 0, records as DiaryRecord[]);
    const seen: string[] = [];
    let since = 0;
    for (let round = 0; round < 5; round++) {
      const page = await store.sync("user:1", since, []);
      seen.push(...page.changes.map((r) => r.id));
      since = page.rev;
      if (!page.more) break;
    }
    expect(seen).toEqual(records.map((r) => r.id));
    expect(since).toBe(7);
    // Eine ältere Fassung von p0 wird nicht übernommen; der Server schickt seine zurück.
    const older = await store.sync("user:1", since, [{ ...records[0]!, updatedAt: "2026-10-01T08:00:00.000Z" } as DiaryRecord]);
    expect(older.changes).toEqual([stored(records[0]!)]);
    expect(older.rev).toBe(7);
    // Gleicher Zeitpunkt: Löschen gewinnt.
    const tie = await store.sync("user:1", older.rev, [{ id: "p1", updatedAt: records[1]!.updatedAt, entry: null }]);
    expect(tie.changes).toEqual([]);
    expect(tie.rev).toBe(8);
    expect(await store.count("user:1")).toBe(6);
    // Dieselbe Fassung noch einmal ändert nichts und kommt nicht zurück.
    const same = await store.sync("user:1", tie.rev, [records[2] as DiaryRecord]);
    expect(same).toEqual({ rev: 8, changes: [], more: false, database: expect.any(String) });
  });

  it("übernimmt mit der Kennung einer anderen Datenbank nichts und sagt reset", async () => {
    const db = await ready(open);
    const store = new DiaryStore(db);
    const first = await store.sync("user:1", 0, [entry("r1", "2026-11-27T08:00:00.000Z") as DiaryRecord]);
    expect(first.database).toBe(await new SyncStore(db).databaseId());
    expect(await ready(open).then((other) => new SyncStore(other).databaseId())).not.toBe(first.database);
    const reset = await store.sync("user:1", first.rev, [entry("r2", "2026-11-27T09:00:00.000Z") as DiaryRecord], "eine-andere-datenbank");
    expect(reset).toEqual({ rev: 0, changes: [], more: false, database: first.database, reset: true });
    expect(await store.count("user:1")).toBe(1);
    const again = await store.sync("user:1", first.rev, [entry("r2", "2026-11-27T09:00:00.000Z") as DiaryRecord], first.database);
    expect(again).toEqual({ rev: 2, changes: [], more: false, database: first.database });
  });

  it("begrenzt die Zahl der Einträge pro Besitzer – ohne halbe Änderungen", async () => {
    const store = new DiaryStore(await ready(open), 100, 2);
    await store.sync("device:x", 0, [entry("a", "2026-11-23T10:00:00.000Z"), entry("b", "2026-11-23T10:00:00.000Z")] as DiaryRecord[]);
    await expect(
      store.sync("device:x", 0, [tombstone("a", "2026-11-24T10:00:00.000Z"), entry("c", "2026-11-23T10:00:00.000Z")] as DiaryRecord[]),
    ).rejects.toBeInstanceOf(DiaryFullError);
    // Nichts von der abgelehnten Anfrage ist gespeichert, auch nicht die Löschmarke davor.
    expect(await store.count("device:x")).toBe(2);
    expect((await store.sync("device:x", 2, [])).rev).toBe(2);
    // Ändern und Löschen vorhandener Einträge geht weiter.
    expect((await store.sync("device:x", 2, [tombstone("a", "2026-11-24T10:00:00.000Z")])).rev).toBe(3);
  });

  it("nimmt bei mehrfach geschickter ID die neueste Fassung", async () => {
    const store = new DiaryStore(await ready(open));
    const res = await store.sync("user:dup", 0, [
      entry("d", "2026-11-24T10:00:00.000Z", "zweite"),
      entry("d", "2026-11-24T09:00:00.000Z", "erste, älter"),
      entry("d", "2026-11-24T11:00:00.000Z", "dritte"),
    ] as DiaryRecord[]);
    expect(res.rev).toBe(2);
    const all = await store.sync("user:dup", 0, []);
    expect(all.changes.map((r) => r.entry?.title)).toEqual(["dritte"]);
  });

  it("speichert und liest viele Einträge auf einmal (in Paketen)", async () => {
    const store = new DiaryStore(await ready(open));
    const many = Array.from({ length: 437 }, (_, i) => entry(`m${String(i).padStart(3, "0")}`, `2026-0${1 + (i % 9)}-15T08:00:00.000Z`));
    expect((await store.sync("user:viele", 0, many as DiaryRecord[])).rev).toBe(437);
    const back = await store.sync("user:viele", 0, []);
    expect(back.changes).toHaveLength(437);
    expect(back.changes.map((r) => r.id)).toEqual(many.map((r) => r.id));
    // Ein zweites Mal dieselben plus ein neuer: Nur der neue bekommt eine Revision.
    expect((await store.sync("user:viele", 437, [...many, entry("neu", "2026-11-24T08:00:00.000Z")] as DiaryRecord[])).rev).toBe(438);
    const exported = await store.entries("user:viele");
    expect(exported).toHaveLength(438);
    expect(exported[0]).toMatchObject({ id: "m000", date: "2026-01-15", updatedAt: "2026-01-15T08:00:00.000Z" });
    expect(exported.at(-1)?.id).toBe("neu");
  });

  it("exportiert ohne Löschmarken und löscht die ganze Sicherung", async () => {
    const db = await ready(open);
    const store = new DiaryStore(db);
    await store.sync("user:weg", 0, [entry("b", "2026-11-24T08:00:00.000Z"), entry("a", "2026-11-23T08:00:00.000Z"), tombstone("c", "2026-11-24T08:00:00.000Z")] as DiaryRecord[]);
    await store.sync("user:bleibt", 0, [entry("x", "2026-11-24T08:00:00.000Z")] as DiaryRecord[]);
    expect((await store.entries("user:weg")).map((e) => e.id)).toEqual(["a", "b"]);
    await new SyncStore(db).remove("user:weg");
    expect(await store.entries("user:weg")).toEqual([]);
    expect(await db.all("SELECT * FROM sync_records WHERE owner = ?", ["user:weg"])).toEqual([]);
    expect(await db.all("SELECT * FROM sync_revisions WHERE owner = ?", ["user:weg"])).toEqual([]);
    expect(await store.count("user:bleibt")).toBe(1);
  });
});

describe("DiaryStore mit SQLite-Datei", () => {
  it("behält die Sicherung nach einem Neustart", async () => {
    const file = join(dir, "neustart.db");
    const first = openSqlite(file);
    await migrate(first);
    await new DiaryStore(first).sync("device:../../etc/passwd", 0, [entry("f1", "2026-11-23T10:00:00.000Z")] as DiaryRecord[]);
    await first.close();
    const second = openSqlite(file);
    await migrate(second);
    const again = await new DiaryStore(second).sync("device:../../etc/passwd", 0, []);
    expect(again.changes.map((r) => r.id)).toEqual(["f1"]);
    expect(again.rev).toBe(1);
    await second.close();
  });

  it("behält die Kennung der Datenbank nach einem Neustart – eine neue Datenbank hat eine andere", async () => {
    const file = join(dir, "kennung.db");
    const first = openSqlite(file);
    await migrate(first);
    const id = (await new DiaryStore(first).sync("device:kennung", 0, [])).database;
    // Gleichzeitige erste Abfragen legen nur eine Kennung an.
    const store = new SyncStore(first);
    expect(new Set(await Promise.all([store.databaseId(), new SyncStore(first).databaseId(), store.databaseId()]))).toEqual(new Set([id]));
    await first.close();
    const second = openSqlite(file);
    await migrate(second);
    expect((await new DiaryStore(second).sync("device:kennung", 0, [])).database).toBe(id);
    await second.close();
    const fresh = openSqlite(join(dir, "kennung-neu.db"));
    await migrate(fresh);
    expect(await new SyncStore(fresh).databaseId()).not.toBe(id);
    await fresh.close();
  });

  it("vergibt bei gleichzeitigen Abgleichen jede Revision genau einmal", async () => {
    const store = new DiaryStore(await ready(() => openSqlite(":memory:")));
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => store.sync("user:parallel", 0, [entry(`g${i}`, "2026-11-24T08:00:00.000Z")] as DiaryRecord[])));
    expect(new Set(results.map((r) => r.rev)).size).toBe(20);
    expect(Math.max(...results.map((r) => r.rev))).toBe(20);
    expect(await store.count("user:parallel")).toBe(20);
  });
});

// Bis 27.11.2026: eine Datei pro Besitzer unter data/diary/ – so, wie die alte Fassung sie schrieb.
function writeLegacyDiary(folder: string, owner: string, records: { id: string; updatedAt: string; rev: number; entry: object | null }[]) {
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${createHash("sha256").update(owner).digest("hex").slice(0, 40)}.json`);
  const byId = Object.fromEntries(
    records.map((r) => [r.id, { id: r.id, updatedAt: r.updatedAt, entry: r.entry ? { ...r.entry, id: r.id, updatedAt: r.updatedAt } : null, rev: r.rev }]),
  );
  writeFileSync(file, JSON.stringify({ owner, rev: Math.max(0, ...records.map((r) => r.rev)) + 1, records: byId }));
  return file;
}
const legacy = (id: string, rev: number, updatedAt = "2026-11-20T08:00:00.000Z") => ({ id, rev, updatedAt, entry: entry(id, updatedAt).entry });

describe.each(BACKENDS)("Umzug aus data/diary/ mit %s", (name, open) => {
  it("übernimmt jede Sicherung mit ihren Revisionen und löscht die Dateien", async () => {
    const db = await ready(open);
    const folder = join(dir, `umzug-${name}`);
    const konto = writeLegacyDiary(folder, "user:konto-1", [legacy("a", 1), legacy("b", 4), { id: "c", rev: 6, updatedAt: "2026-11-21T08:00:00.000Z", entry: null }]);
    writeFileSync(`${konto}.tmp`, "{halb geschrieben");
    writeLegacyDiary(folder, "device:geraet-01", [legacy("x", 2)]);
    const broken = join(folder, "0000000000000000000000000000000000000000.json");
    writeFileSync(broken, "{kaputt");

    expect(await importLegacyDiary(db, folder)).toEqual({ owners: 2, records: 4, unreadable: 1 });
    expect(readdirSync(folder)).toEqual(["0000000000000000000000000000000000000000.json"]);
    const store = new DiaryStore(db);
    // Ein Gerät, das schon bis Revision 4 abgeglichen hatte, bekommt genau das Neuere – wie vorher von der Datei.
    const next = await store.sync("user:konto-1", 4, []);
    expect(next.changes).toEqual([{ id: "c", updatedAt: "2026-11-21T08:00:00.000Z", entry: null }]);
    expect(next.rev).toBe(7);
    // Neue Einträge zählen danach weiter, statt Revisionen doppelt zu vergeben.
    expect((await store.sync("user:konto-1", 7, [entry("d", "2026-11-24T08:00:00.000Z")] as DiaryRecord[])).rev).toBe(8);
    expect((await store.entries("user:konto-1")).map((e) => e.id)).toEqual(["a", "b", "d"]);
    expect((await store.entries("device:geraet-01"))[0]).toMatchObject({ id: "x", title: "Linsen-Bolognese", updatedAt: "2026-11-20T08:00:00.000Z" });
    expect((await db.get<{ value: string }>("SELECT value FROM storage_meta WHERE key = ?", ["imported:diary"]))?.value).toContain('"owners":2');

    // Beim nächsten Start bleibt die unlesbare Datei liegen; ist sie weg, verschwindet auch der Ordner.
    expect(await importLegacyDiary(db, folder)).toEqual({ owners: 0, records: 0, unreadable: 1 });
    rmSync(broken);
    expect(await importLegacyDiary(db, folder)).toBeNull();
    expect(existsSync(folder)).toBe(false);
    expect(await importLegacyDiary(db, folder)).toBeNull();
  });

  it("führt zusammen, wenn die Datenbank schon etwas hat: Neueres gewinnt", async () => {
    const db = await ready(open);
    const store = new DiaryStore(db);
    await store.sync("user:schon-da", 0, [entry("a", "2026-11-22T08:00:00.000Z", "aus der Datenbank, neuer")] as DiaryRecord[]);
    const folder = join(dir, `zusammen-${name}`);
    writeLegacyDiary(folder, "user:schon-da", [legacy("a", 1, "2026-11-20T08:00:00.000Z"), legacy("b", 2)]);
    expect(await importLegacyDiary(db, folder)).toEqual({ owners: 1, records: 1, unreadable: 0 });
    const all = await store.sync("user:schon-da", 0, []);
    expect(all.changes.map((r) => [r.id, r.entry?.title])).toEqual([
      ["a", "aus der Datenbank, neuer"],
      ["b", "Linsen-Bolognese"],
    ]);
    // Übernommenes bekommt eine Revision über allem, was Geräte von der Datei oder der Datenbank kennen könnten.
    expect(all.rev).toBe(4);
  });
});
