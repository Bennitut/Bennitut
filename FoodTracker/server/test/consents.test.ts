import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { UserStore } from "../src/auth/users.js";
import { ConsentStore } from "../src/consent/store.js";
import { DiaryStore, type DiaryRecord } from "../src/diary/store.js";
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

  it("sagt vor der Übernahme, was danach im Konto gälte – ohne etwas zu ändern", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    await store.give("device:geraet01", "diary", 1);
    await store.give("user:u1", "ai", 3);
    c.set("2026-12-11T10:00:00.000Z");
    await store.withdraw("user:u1", "ai");
    c.set("2026-12-11T10:30:00.000Z");
    await store.give("device:geraet01", "ai", 3);
    c.set("2026-12-11T11:00:00.000Z");
    await store.give("user:u1", "sync", 1);
    // Je Art das neueste Ereignis: Tagebuch und KI vom Gerät, Abgleich vom Konto.
    const expected = { diary: given("diary", 1, T0), ai: given("ai", 3, "2026-12-11T10:30:00.000Z"), sync: given("sync", 1, "2026-12-11T11:00:00.000Z") };
    expect(await store.merged("device:geraet01", "user:u1")).toEqual(expected);
    expect(await store.history("device:geraet01")).toHaveLength(2);
    await store.transfer("device:geraet01", "user:u1");
    expect(await store.current("user:u1")).toEqual(expected);
  });

  it("löscht die Einwilligungen eines Besitzers, die anderer bleiben", async () => {
    const store = new ConsentStore(await ready(open), clock().now);
    await store.give("user:u1", "diary", 1);
    await store.give("user:u2", "diary", 1);
    await store.remove("user:u1");
    expect(await store.history("user:u1")).toEqual([]);
    expect(await store.current("user:u2")).toEqual({ diary: given("diary", 1, T0) });
  });

  it("nennt alle Besitzer, für die eine Einwilligung gilt – je Besitzer zählt das neueste Ereignis (Nutzerverzeichnis)", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    expect(await store.consenting("directory")).toEqual(new Set());
    await store.give("user:u1", "directory", 1);
    await store.give("user:u2", "directory", 1);
    await store.give("user:u3", "diary", 1);
    c.set("2026-12-11T09:00:00.000Z");
    await store.withdraw("user:u2", "directory");
    await store.give("user:u4", "directory", 1);
    await store.withdraw("user:u4", "directory");
    c.set("2026-12-11T10:00:00.000Z");
    await store.give("user:u4", "directory", 2);
    expect(await store.consenting("directory")).toEqual(new Set(["user:u1", "user:u4"]));
    expect(await store.consenting("diary")).toEqual(new Set(["user:u3"]));
  });
});

// V0.2 Teil 2b: Was auf einer Einwilligung beruht, läuft nur, solange sie gilt – auch gegen einen Widerruf, der
// mitten in einen Abgleich fällt (etwa auf einem anderen Gerät des Kontos).
describe.each(BACKENDS)("Nur mit Einwilligung (whileConsented) mit %s", (_name, open) => {
  const calls = () => {
    const log: string[] = [];
    return { log, run: async () => (log.push("run"), "ergebnis"), undo: async () => void log.push("undo") };
  };

  it("führt ohne Einwilligung nichts aus und nennt das letzte Ereignis – nach einem Widerruf diesen", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    const { log, run, undo } = calls();
    expect(await store.whileConsented("device:geraet01", "diary", run, undo)).toEqual({ allowed: false, consent: null });
    await store.give("device:geraet01", "diary", 1);
    c.set("2026-12-11T09:00:00.000Z");
    await store.withdraw("device:geraet01", "diary");
    expect(await store.whileConsented("device:geraet01", "diary", run, undo)).toEqual({
      allowed: false,
      consent: withdrawn("diary", 1, "2026-12-11T09:00:00.000Z"),
    });
    // Eine Einwilligung einer anderen Art oder eines anderen Besitzers zählt nicht.
    await store.give("device:geraet01", "ai", 3);
    await store.give("user:u1", "diary", 1);
    expect(await store.whileConsented("device:geraet01", "diary", run, undo)).toMatchObject({ allowed: false });
    expect(log).toEqual([]);
  });

  it("führt mit geltender Einwilligung aus", async () => {
    const store = new ConsentStore(await ready(open), clock().now);
    const { log, run, undo } = calls();
    await store.give("user:u1", "diary", 1);
    expect(await store.whileConsented("user:u1", "diary", run, undo)).toEqual({ allowed: true, value: "ergebnis" });
    expect(log).toEqual(["run"]);
  });

  it("macht rückgängig, was während eines Widerrufs noch geschrieben wurde", async () => {
    // Der Widerruf (auf einem anderen Gerät) löscht die Sicherung, nachdem der Abgleich geprüft, aber bevor er
    // geschrieben hat – ohne zweiten Blick läge danach wieder eine Sicherung ohne Einwilligung auf dem Server.
    const c = clock();
    const db = await ready(open);
    const store = new ConsentStore(db, c.now);
    const diary = new DiaryStore(db);
    await store.give("user:u1", "diary", 1);
    const result = await store.whileConsented(
      "user:u1",
      "diary",
      async () => {
        c.set("2026-12-11T09:00:00.000Z");
        await store.withdraw("user:u1", "diary");
        await diary.remove("user:u1");
        return diary.sync("user:u1", 0, [record("e1")]);
      },
      () => diary.remove("user:u1"),
    );
    expect(result).toEqual({ allowed: false, consent: withdrawn("diary", 1, "2026-12-11T09:00:00.000Z") });
    expect(await diary.count("user:u1")).toBe(0);
  });

  it("lässt stehen, was nach einem erneuten Ja während des Abgleichs geschrieben wurde", async () => {
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    const { log, undo } = calls();
    await store.give("user:u1", "diary", 1);
    const result = await store.whileConsented(
      "user:u1",
      "diary",
      async () => {
        c.set("2026-12-11T09:00:00.000Z");
        await store.withdraw("user:u1", "diary");
        await store.give("user:u1", "diary", 1);
        return "ergebnis";
      },
      undo,
    );
    expect(result).toEqual({ allowed: true, value: "ergebnis" });
    expect(log).toEqual([]);
  });

  it("gibt Fehler beim Ausführen weiter, ohne rückgängig zu machen", async () => {
    const store = new ConsentStore(await ready(open), clock().now);
    const { log, undo } = calls();
    await store.give("user:u1", "diary", 1);
    await expect(store.whileConsented("user:u1", "diary", async () => Promise.reject(new Error("voll")), undo)).rejects.toThrow("voll");
    expect(log).toEqual([]);
  });

  it("macht auch rückgängig, wenn das Ausführen nach einem Widerruf scheitert – es kann vorher schon geschrieben haben", async () => {
    // Der Abgleich mit dem Konto schreibt Art für Art (sync/userData.ts): Ist das Konto bei einer späteren Art voll
    // (SyncFullError), sind die früheren schon gespeichert. Fiel währenddessen ein Widerruf, muss das trotzdem weg.
    const c = clock();
    const store = new ConsentStore(await ready(open), c.now);
    const { log, undo } = calls();
    await store.give("user:u1", "sync", 1);
    const result = await store.whileConsented(
      "user:u1",
      "sync",
      async () => {
        c.set("2026-12-11T09:00:00.000Z");
        await store.withdraw("user:u1", "sync");
        throw new Error("voll");
      },
      undo,
    );
    expect(result).toEqual({ allowed: false, consent: withdrawn("sync", 1, "2026-12-11T09:00:00.000Z") });
    expect(log).toEqual(["undo"]);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Schnittstelle: GET /api/consents, PUT und DELETE /api/consents/:kind
// --------------------------------------------------------------------------------------------------------------

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

function server(db: Db = openSqlite(":memory:")) {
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
/** Derselbe Eintrag, wie ihn DiaryStore direkt nimmt (mit ID im Eintrag). */
const record = (id: string): DiaryRecord => {
  const r = diaryEntry(id);
  return { ...r, entry: { ...r.entry, id, source: "plan" } };
};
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
    await new DiaryStore(s.db).sync(`user:${user.id}`, 0, [record("e1")]);
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(1);
    const res = await s.withdraw("diary", "device-mitkonto1", token);
    expect(await res.json()).toEqual({ changed: false, consent: null });
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(0);
  });

  it("löscht mit dem Widerruf für den Abgleich die abgeglichenen Daten samt Fotos – das Tagebuch bleibt", async () => {
    const s = server();
    const { token, user } = await s.login("Abgleich", "device-mitkonto1");
    await s.give("sync", "device-mitkonto1", token);
    await s.give("diary", "device-mitkonto1", token);
    expect((await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")])).status).toBe(200);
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
    await s.give("diary", "device-mitkonto1", token);
    expect((await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")])).status).toBe(200);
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
    expect(health.consents).toEqual(["diary", "sync", "ai", "directory"]);
  });
});

// V0.2 Teil 5 (Aufgabe 18 c, Datenschutzerklärung B2): Ins Nutzerverzeichnis kommt ein Konto nur mit seiner Zustimmung –
// bei der Registrierung oder später im Profil, voreingestellt aus. Ein Widerruf nimmt es sofort heraus; außer dem
// Nachweis speichert der Server dazu nichts.
describe("Nutzerverzeichnis nur mit Zustimmung (/api/users)", () => {
  const PASSWORD = "ein langes Passwort";
  const names = async (s: ReturnType<typeof server>, token: string, query = "") =>
    ((await (await s.request("GET", `/api/users?q=${encodeURIComponent(query)}`, "device-leserin01", token)).json()) as { name: string }[]).map((u) => u.name);
  const register = (s: ReturnType<typeof server>, body: Record<string, unknown>) =>
    s.request("POST", "/api/auth/register", "device-neu00001", undefined, { password: PASSWORD, ...body });

  it("zeigt nur Konten, die zugestimmt haben – ein Widerruf nimmt sie sofort heraus", async () => {
    const s = server();
    const mia = await s.login("Mia", "device-mia00001");
    const paul = await s.login("Paul", "device-paul0001");
    expect(await names(s, paul.token)).toEqual([]);
    expect((await s.give("directory", "device-mia00001", mia.token)).status).toBe(200);
    expect(await names(s, paul.token)).toEqual(["Mia"]);
    expect(await (await s.withdraw("directory", "device-mia00001", mia.token)).json()).toMatchObject({ changed: true, consent: { kind: "directory", action: "withdrawn", version: 1 } });
    expect(await names(s, paul.token)).toEqual([]);
  });

  it("nimmt die Zustimmung nur mit Konto an", async () => {
    const s = server();
    expect((await s.give("directory", "device-ohnekonto")).status).toBe(401);
    expect((await s.withdraw("directory", "device-ohnekonto")).status).toBe(401);
    expect((await s.current("device-ohnekonto")).consents).toEqual({});
  });

  it("nimmt die Zustimmung schon bei der Registrierung an – ohne bleibt das Konto draußen", async () => {
    const s = server();
    const lena = (await (await register(s, { email: "lena@example.org", name: "Lena", directory: 1 })).json()) as { token: string };
    const tom = (await (await register(s, { email: "tom@example.org", name: "Tom" })).json()) as { token: string };
    expect(await names(s, tom.token)).toEqual(["Lena"]);
    expect((await s.current("device-neu00001", lena.token)).consents).toMatchObject({ directory: { kind: "directory", action: "given", version: 1 } });
    expect((await s.current("device-neu00001", tom.token)).consents).toEqual({});
  });

  it("legt mit einer ungültigen Fassung kein Konto an", async () => {
    const s = server();
    for (const directory of [0, 1.5, "1", true]) {
      expect((await register(s, { email: "lena@example.org", name: "Lena", directory })).status).toBe(400);
    }
    expect((await register(s, { email: "lena@example.org", name: "Lena" })).status).toBe(201);
  });

  it("zeigt gesperrte Konten auch mit Zustimmung nicht", async () => {
    const s = server();
    const mia = await s.login("Mia", "device-mia00001");
    const paul = await s.login("Paul", "device-paul0001");
    await s.give("directory", "device-mia00001", mia.token);
    await new UserStore(s.db).update(mia.user.id, { blocked: true });
    expect(await names(s, paul.token)).toEqual([]);
  });

  it("sucht nur nach Namen – über eine E-Mail-Adresse findet man niemanden", async () => {
    const s = server();
    const lena = (await (await register(s, { email: "lena.berger@example.org", name: "Lena", directory: 1 })).json()) as { token: string };
    expect(await names(s, lena.token, "len")).toEqual(["Lena"]);
    expect(await names(s, lena.token, "berger")).toEqual([]);
    expect(await names(s, lena.token, "lena.berger@example.org")).toEqual([]);
  });
});

/** Datenbank, die vor der nächsten Transaktion etwas anderes erledigt – so fällt ein Widerruf mitten in einen Abgleich. */
function interruptible(db: Db) {
  let before: (() => Promise<void>) | null = null;
  const wrapped = new Proxy(db, {
    get(target, prop) {
      if (prop === "transaction") {
        return async (fn: Parameters<Db["transaction"]>[0]) => {
          const hook = before;
          before = null;
          if (hook) await hook();
          return target.transaction(fn);
        };
      }
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  return { db: wrapped, beforeNextTransaction: (hook: () => Promise<void>) => void (before = hook) };
}

// V0.2 Teil 2b (Benjamins Antwort 1 zu Teil B vom 10.12.2026): Die Sicherung des Tagebuchs (B5) nimmt der Server nur
// mit geltender Einwilligung an – mit Konto die des Kontos, sonst die des Geräts.
describe("Sicherung des Tagebuchs nur mit Einwilligung (/api/diary/sync)", () => {
  it("nimmt ohne Einwilligung nichts an – 403 consent_required mit dem letzten Ereignis", async () => {
    const s = server();
    const diary = new DiaryStore(s.db);
    const res = await s.diarySync("device-fragen001", undefined, [diaryEntry("e1")]);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required", kind: "diary", consent: null });
    expect(await diary.count("device:device-fragen001")).toBe(0);

    await s.give("diary", "device-fragen001");
    expect((await s.diarySync("device-fragen001", undefined, [diaryEntry("e1")])).status).toBe(200);
    expect(await diary.count("device:device-fragen001")).toBe(1);

    await s.withdraw("diary", "device-fragen001");
    const after = await s.diarySync("device-fragen001", undefined, [diaryEntry("e2")]);
    expect(after.status).toBe(403);
    expect(await after.json()).toMatchObject({ error: "consent_required", kind: "diary", consent: { kind: "diary", action: "withdrawn", version: 1 } });
    expect(await diary.count("device:device-fragen001")).toBe(0);
  });

  it("verlangt mit Konto die Einwilligung des Kontos – die des Geräts zählt dort nicht", async () => {
    const s = server();
    await s.give("diary", "device-mitkonto1");
    const { token, user } = await s.login("Konto", "device-mitkonto1");
    const res = await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")]);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required", kind: "diary", consent: null });
    await s.give("diary", "device-mitkonto1", token);
    expect((await s.diarySync("device-mitkonto1", token, [diaryEntry("e1")])).status).toBe(200);
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(1);
  });

  it("prüft die Einwilligung vor der abgelaufenen Sitzung nicht – die meldet er wie bisher", async () => {
    const s = server();
    expect((await s.diarySync("device-ohnekonto", "abgelaufenes-token", [diaryEntry("e1")])).status).toBe(401);
  });

  it("löscht, was ein Abgleich während des Widerrufs auf einem anderen Gerät noch geschrieben hat", async () => {
    const { db, beforeNextTransaction } = interruptible(openSqlite(":memory:"));
    const s = server(db);
    const { token, user } = await s.login("Zwei Geräte", "device-handy0001");
    await s.give("diary", "device-handy0001", token);
    expect((await s.diarySync("device-handy0001", token, [diaryEntry("e1")])).status).toBe(200);

    // Das Handy gleicht ab; nach der Prüfung, vor dem Schreiben widerruft der Laptop (und löscht die Sicherung).
    let withdrawal = 0;
    beforeNextTransaction(async () => void (withdrawal = (await s.withdraw("diary", "device-laptop001", token)).status));
    const res = await s.diarySync("device-handy0001", token, [diaryEntry("e2")]);
    expect(withdrawal).toBe(200);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "consent_required", consent: { action: "withdrawn" } });
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(0);
    // Vom Konto bleibt nur der Zähler ohne Inhalt (V0.2 Teil 3a, storage/sync.ts clear) – andere Geräte des Kontos
    // gleichen damit nach einem erneuten Ja von vorn ab.
    expect(await s.db.all("SELECT owner FROM sync_records WHERE owner = ?", [`user:${user.id}`])).toEqual([]);
    const counters = await s.db.all<{ rev: number; cleared_rev: number }>("SELECT rev, cleared_rev FROM sync_revisions WHERE owner = ?", [`user:${user.id}`]);
    expect(counters).toHaveLength(1);
    expect(Number(counters[0]!.cleared_rev)).toBe(Number(counters[0]!.rev));
  });

  it("lässt nach Widerruf und erneutem Ja ein Gerät des Kontos mit altem Stand von vorn abgleichen", async () => {
    const s = server();
    const { token, user } = await s.login("Laptop und Handy", "device-laptop001");
    await s.give("diary", "device-laptop001", token);
    const sync = async (device: string, body: unknown) => (await s.request("POST", "/api/diary/sync", device, token, body)).json() as Promise<Record<string, unknown>>;
    const laptop = (await sync("device-laptop001", { since: 0, changes: [diaryEntry("e1")] })) as { rev: number; database: string };
    expect(laptop.rev).toBe(1);
    // Am Handy: ausschalten (der Server löscht die Sicherung des Kontos), später wieder ein – und es lädt mehr hoch.
    expect((await s.withdraw("diary", "device-handy0001", token)).status).toBe(200);
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(0);
    await s.give("diary", "device-handy0001", token);
    const phoneEntries = [diaryEntry("e1"), diaryEntry("e2", "2026-12-11T08:00:00.000Z"), diaryEntry("e3", "2026-12-12T08:00:00.000Z")];
    expect(await sync("device-handy0001", { since: 0, database: laptop.database, changes: phoneEntries })).not.toHaveProperty("reset");
    // Der Laptop mit seinem Stand von vor dem Ausschalten: von vorn.
    expect(await sync("device-laptop001", { since: laptop.rev, database: laptop.database, changes: [] })).toMatchObject({ reset: true, changes: [] });
    // Ohne Konto bleibt es beim Löschen samt Zähler (nur ein Gerät, das seinen Stand selbst vergisst).
    await s.give("diary", "device-ohnekonto");
    expect((await s.diarySync("device-ohnekonto", undefined, [diaryEntry("e1")])).status).toBe(200);
    await s.withdraw("diary", "device-ohnekonto");
    expect(await s.db.all("SELECT owner FROM sync_revisions WHERE owner = ?", ["device:device-ohnekonto"])).toEqual([]);
  });
});

// V0.2 Teil 3c (Benjamins Antwort 1 zu Teil B vom 10.12.2026): Den Abgleich mit dem Konto (B6) nimmt der Server nur mit
// geltender Einwilligung des Kontos an – wie die Sicherung des Tagebuchs (Teil 2b).
describe("Abgleich mit dem Konto nur mit Einwilligung (/api/sync)", () => {
  const settings = (updatedAt = "2026-12-17T08:00:00.000Z") => ({
    kinds: { settings: { since: 0, changes: [{ id: "settings", updatedAt, data: { onboarded: true, allergens: ["nuesse"] } }] } },
  });
  const dataSync = (s: ReturnType<typeof server>, device: string, token: string, body: unknown) => s.request("POST", "/api/sync", device, token, body);
  const syncedKinds = (s: ReturnType<typeof server>, userId: string) => s.db.all("SELECT DISTINCT kind FROM sync_records WHERE owner = ? ORDER BY kind", [`user:${userId}`]);

  it("nimmt ohne Einwilligung nichts an – 403 consent_required mit dem letzten Ereignis", async () => {
    const s = server();
    const { token, user } = await s.login("Ohne Ja", "device-mitkonto1");
    const res = await dataSync(s, "device-mitkonto1", token, settings());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required", kind: "sync", consent: null });
    expect(await syncedKinds(s, user.id)).toEqual([]);

    await s.give("sync", "device-mitkonto1", token);
    expect((await dataSync(s, "device-mitkonto1", token, settings())).status).toBe(200);
    expect(await syncedKinds(s, user.id)).toEqual([{ kind: "settings" }]);

    await s.withdraw("sync", "device-mitkonto1", token);
    const after = await dataSync(s, "device-mitkonto1", token, settings("2026-12-17T09:00:00.000Z"));
    expect(after.status).toBe(403);
    expect(await after.json()).toMatchObject({ error: "consent_required", kind: "sync", consent: { kind: "sync", action: "withdrawn", version: 1 } });
    expect(await syncedKinds(s, user.id)).toEqual([]);
  });

  it("verlangt die Einwilligung in den Abgleich – die zum Tagebuch oder zur KI zählt dort nicht", async () => {
    const s = server();
    const { token, user } = await s.login("Nur Tagebuch", "device-mitkonto1");
    await s.give("diary", "device-mitkonto1", token);
    await s.give("ai", "device-mitkonto1", token, 3);
    const res = await dataSync(s, "device-mitkonto1", token, settings());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required", kind: "sync", consent: null });
    expect(await syncedKinds(s, user.id)).toEqual([]);
  });

  it("löscht, was ein Abgleich während des Widerrufs auf einem anderen Gerät noch geschrieben hat – samt Fotos", async () => {
    const { db, beforeNextTransaction } = interruptible(openSqlite(":memory:"));
    const s = server(db);
    const { token, user } = await s.login("Zwei Geräte", "device-handy0001");
    await s.give("sync", "device-handy0001", token);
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
    const body = { kinds: { ...settings().kinds, recipes: { since: 0, changes: [{ id: "eigen_spaetzle", updatedAt: "2026-12-17T08:00:00.000Z", data: { recipe } }] } } };

    // Das Handy gleicht ab; nach der Prüfung, vor dem ersten Schreiben schaltet der Laptop den Abgleich aus (und der
    // Server löscht, was es bis dahin gab) – danach schreibt das Handy noch Einstellungen und Rezept samt Foto.
    let withdrawal = 0;
    beforeNextTransaction(async () => void (withdrawal = (await s.withdraw("sync", "device-laptop001", token)).status));
    const res = await dataSync(s, "device-handy0001", token, body);
    expect(withdrawal).toBe(200);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "consent_required", kind: "sync", consent: { action: "withdrawn" } });
    expect(await syncedKinds(s, user.id)).toEqual([]);
    expect(s.images.keys()).toEqual([]);
  });
});

// V0.2 Teil 2b: Beim Anmelden kommt die Sicherung des Geräts nur ins Konto, wenn danach dort eine Einwilligung gilt
// (je Art das neueste Ereignis aus Gerät und Konto) – sonst löscht der Server sie; das Gerät hat ja alles.
describe("Sicherung des Geräts beim Anmelden (/api/auth/claim-device)", () => {
  const claim = async (s: ReturnType<typeof server>, device: string, token: string) =>
    (await (await s.request("POST", "/api/auth/claim-device", device, token)).json()) as { diary: number };
  /** Sicherung aus der Zeit vor V0.2 – ohne Einwilligung, direkt im Speicher. */
  const oldBackup = async (s: ReturnType<typeof server>, device: string) => {
    await s.current(device); // wartet, bis der Server die Datenbank eingerichtet hat
    await new DiaryStore(s.db).sync(`device:${device}`, 0, [record("alt1")]);
  };

  it("nimmt sie mit, wenn das Gerät eingewilligt hat", async () => {
    const s = server();
    await s.give("diary", "device-geraet001");
    await s.diarySync("device-geraet001", undefined, [diaryEntry("e1")]);
    const { token, user } = await s.login("Mit Ja", "device-geraet001");
    expect((await claim(s, "device-geraet001", token)).diary).toBe(1);
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(1);
  });

  it("nimmt sie mit, wenn das Konto schon eingewilligt hat (z. B. auf einem anderen Gerät)", async () => {
    const s = server();
    await oldBackup(s, "device-geraet001");
    const { token, user } = await s.login("Konto mit Ja", "device-anderes01");
    await s.give("diary", "device-anderes01", token);
    expect((await claim(s, "device-geraet001", token)).diary).toBe(1);
    expect(await new DiaryStore(s.db).count(`user:${user.id}`)).toBe(1);
  });

  it("löscht sie ohne Einwilligung – auch eine Sicherung aus der Zeit vor der Frage", async () => {
    const s = server();
    await oldBackup(s, "device-geraet001");
    const { token, user } = await s.login("Ohne Ja", "device-geraet001");
    expect((await claim(s, "device-geraet001", token)).diary).toBe(0);
    const diary = new DiaryStore(s.db);
    expect(await diary.count(`user:${user.id}`)).toBe(0);
    expect(await diary.count("device:device-geraet001")).toBe(0);
    expect(await s.db.all("SELECT owner FROM sync_revisions")).toEqual([]);
  });

  it("löscht sie, wenn das Konto später widerrufen hat als das Gerät zugestimmt", async () => {
    const s = server();
    await s.give("diary", "device-geraet001");
    await s.diarySync("device-geraet001", undefined, [diaryEntry("e1")]);
    const { token, user } = await s.login("Widerrufen", "device-anderes01");
    await s.give("diary", "device-anderes01", token);
    await s.withdraw("diary", "device-anderes01", token);
    expect((await claim(s, "device-geraet001", token)).diary).toBe(0);
    const diary = new DiaryStore(s.db);
    expect(await diary.count(`user:${user.id}`)).toBe(0);
    expect(await diary.count("device:device-geraet001")).toBe(0);
    // Die Einwilligungen des Geräts kommen trotzdem ins Konto (Nachweis); es gilt der Widerruf.
    expect((await s.current("device-geraet001", token)).consents).toMatchObject({ diary: { action: "withdrawn" } });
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
