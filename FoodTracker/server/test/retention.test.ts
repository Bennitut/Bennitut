import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { DiaryStore, type DiaryRecord } from "../src/diary/store.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";
import { DEVICE_BACKUP_KEEP_MONTHS, DeviceActivity, FLAG_KEEP_MONTHS, monthsBefore, purgeExpired, utcDay } from "../src/storage/retention.js";

// Speicherfristen (Backlog V0.1 Teil 2, Benjamins Antworten vom 10.12.2026 zu Teil B der Datenschutzerklärung):
// Sicherung des Tagebuchs ohne Konto nach 12 Monaten ohne Anfrage dieses Geräts (B6), Meldungen nach 12 Monaten (B4).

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

const DAY = 24 * 60 * 60_000;
/** 11.12.2026, 14 Uhr in Japan. */
const T0 = Date.parse("2026-12-11T05:00:00.000Z");

const entry = (id: string, updatedAt = "2026-12-01T08:00:00.000Z"): DiaryRecord => ({
  id,
  updatedAt,
  entry: { id, updatedAt, date: updatedAt.slice(0, 10), time: "12:30", title: "Linsen-Bolognese", nutrients: { kcal: 612, protein: 28, carbs: 80, fat: 15 }, source: "plan" },
});
const tombstone = (id: string, updatedAt = "2026-12-02T08:00:00.000Z"): DiaryRecord => ({ id, updatedAt, entry: null });

/** Tag der letzten Anfrage je Geräte-Kennung, wie ihn der Server gespeichert hat. */
async function lastSeen(db: Db): Promise<Record<string, string>> {
  const rows = await db.all<{ device: string; last_seen: string }>("SELECT device, last_seen FROM device_activity ORDER BY device");
  return Object.fromEntries(rows.map((r) => [r.device, r.last_seen]));
}

/** Was vom Tagebuch eines Besitzers in der Datenbank liegt: Einträge samt Löschmarken und die Zeile mit der Revision. */
async function stored(db: Db, owner: string) {
  const count = async (table: string) =>
    Number((await db.get<{ n: number | string }>(`SELECT COUNT(*) AS n FROM ${table} WHERE owner = ? AND kind = ?`, [owner, "diary"]))!.n);
  return { records: await count("sync_records"), revisions: await count("sync_revisions") };
}

describe("Zeitrechnung der Speicherfristen", () => {
  it("gilt 12 Monate für die Sicherung ohne Konto und für Meldungen", () => {
    expect(DEVICE_BACKUP_KEEP_MONTHS).toBe(12);
    expect(FLAG_KEEP_MONTHS).toBe(12);
  });

  it("rechnet Monate zurück – gibt es den Tag im Monat nicht, zählt der letzte Tag des Monats", () => {
    const back = (iso: string, months: number) => new Date(monthsBefore(Date.parse(iso), months)).toISOString();
    expect(back("2026-12-11T05:00:00.000Z", 12)).toBe("2025-12-11T05:00:00.000Z");
    expect(back("2028-02-29T23:30:00.000Z", 12)).toBe("2027-02-28T23:30:00.000Z");
    expect(back("2026-03-31T12:00:00.000Z", 1)).toBe("2026-02-28T12:00:00.000Z");
    expect(back("2026-01-15T00:00:00.000Z", 13)).toBe("2024-12-15T00:00:00.000Z");
  });

  it("nimmt den Tag in UTC", () => {
    expect(utcDay(Date.parse("2026-12-11T23:59:59.999Z"))).toBe("2026-12-11");
    expect(utcDay(Date.parse("2026-12-12T00:00:00.000Z"))).toBe("2026-12-12");
  });
});

describe.each(BACKENDS)("Speicherfristen mit %s", (_name, open) => {
  it("löscht die Sicherung eines Geräts ohne Konto nach 12 Monaten ohne Anfrage – samt Löschmarken und Revision", async () => {
    const db = await ready(open);
    const diary = new DiaryStore(db);
    await diary.sync("device:alt", 0, [entry("a1"), tombstone("a2")]);
    await diary.sync("device:aktiv", 0, [entry("b1")]);
    await diary.sync("user:konto", 0, [entry("c1")]);

    // Erster Lauf: merkt sich für jede Sicherung eines Geräts den heutigen Tag, löscht nichts.
    expect(await purgeExpired(db, T0)).toEqual({ devices: 0, flags: 0 });
    expect(await lastSeen(db)).toEqual({ aktiv: "2026-12-11", alt: "2026-12-11" });

    // Elf Monate später fragt eines der Geräte beim Server an.
    await new DeviceActivity(db, () => T0 + 330 * DAY).seen("aktiv");
    expect(await lastSeen(db)).toEqual({ aktiv: "2027-11-06", alt: "2026-12-11" });

    // Ein Jahr und einen Tag nach seiner letzten Anfrage ist die Sicherung des anderen Geräts weg, ganz.
    expect(await purgeExpired(db, T0 + 366 * DAY)).toEqual({ devices: 1, flags: 0 });
    expect(await stored(db, "device:alt")).toEqual({ records: 0, revisions: 0 });
    expect(await lastSeen(db)).toEqual({ aktiv: "2027-11-06" });
    expect(await diary.count("device:aktiv")).toBe(1);
    // Mit Konto gilt die Frist nicht: Die Sicherung bleibt, bis das Konto gelöscht wird.
    expect(await diary.count("user:konto")).toBe(1);
  });

  it("zählt ganze Tage: am Tag genau 12 Monate nach der letzten Anfrage bleibt die Sicherung noch", async () => {
    const db = await ready(open);
    await new DiaryStore(db).sync("device:grenze", 0, [entry("g1")]);
    await purgeExpired(db, T0);
    expect((await purgeExpired(db, Date.parse("2027-12-11T23:59:00.000Z"))).devices).toBe(0);
    expect(await stored(db, "device:grenze")).toEqual({ records: 1, revisions: 1 });
    expect((await purgeExpired(db, Date.parse("2027-12-12T00:01:00.000Z"))).devices).toBe(1);
    expect(await stored(db, "device:grenze")).toEqual({ records: 0, revisions: 0 });
  });

  it("merkt sich nichts für Geräte ohne Sicherung und vergisst Geräte, deren Sicherung gelöscht ist", async () => {
    const db = await ready(open);
    const diary = new DiaryStore(db);
    await new DeviceActivity(db, () => T0).seen("ohne-sicherung");
    await diary.sync("device:weg", 0, [entry("w1")]);
    await purgeExpired(db, T0);
    expect(await lastSeen(db)).toEqual({ weg: "2026-12-11" });
    await diary.remove("device:weg");
    await purgeExpired(db, T0 + DAY);
    expect(await lastSeen(db)).toEqual({});
  });

  it("löscht nach der Übernahme ins Konto auch die übrig gebliebene Revision des Geräts nach 12 Monaten", async () => {
    const db = await ready(open);
    const diary = new DiaryStore(db);
    await diary.sync("device:umzug", 0, [entry("u1")]);
    await purgeExpired(db, T0);
    expect(await diary.transfer("device:umzug", "user:neu")).toBe(1);
    expect(await stored(db, "device:umzug")).toEqual({ records: 0, revisions: 1 });
    expect((await purgeExpired(db, T0 + 366 * DAY)).devices).toBe(1);
    expect(await stored(db, "device:umzug")).toEqual({ records: 0, revisions: 0 });
    expect(await diary.count("user:neu")).toBe(1);
  });

  it("löscht Meldungen, die älter als 12 Monate sind – jüngere bleiben", async () => {
    const db = await ready(open);
    const flag = (id: string, createdAt: string) =>
      db.run("INSERT INTO recipe_flags (id, recipe_id, author, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
        id,
        "linsen_bolognese",
        "device-xyz12345",
        "text",
        "",
        createdAt,
      ]);
    await flag("alt", "2025-12-10T23:00:00.000Z");
    await flag("grenze", "2025-12-11T06:00:00.000Z");
    await flag("neu", "2026-12-01T08:00:00.000Z");
    expect(await purgeExpired(db, T0)).toEqual({ devices: 0, flags: 1 });
    expect((await db.all<{ id: string }>("SELECT id FROM recipe_flags ORDER BY id")).map((r) => r.id)).toEqual(["grenze", "neu"]);
  });

  it("schreibt je Gerät und Tag höchstens einmal in die Datenbank", async () => {
    const db = await ready(open);
    await new DiaryStore(db).sync("device:oft", 0, [entry("o1")]);
    await purgeExpired(db, T0);
    await db.run("UPDATE device_activity SET last_seen = ?", ["2026-01-01"]);
    const writes: string[] = [];
    const counting: Db = {
      dialect: db.dialect,
      description: db.description,
      all: (sql, params) => db.all(sql, params),
      get: (sql, params) => db.get(sql, params),
      run: (sql, params) => {
        writes.push(sql);
        return db.run(sql, params);
      },
      transaction: (fn) => db.transaction(fn),
      close: () => db.close(),
    };
    let now = T0;
    const activity = new DeviceActivity(counting, () => now);
    for (let i = 0; i < 3; i++) await activity.seen("oft");
    expect(writes).toHaveLength(1);
    expect(await lastSeen(db)).toEqual({ oft: "2026-12-11" });
    now += DAY;
    await activity.seen("oft");
    expect(writes).toHaveLength(2);
    expect(await lastSeen(db)).toEqual({ oft: "2026-12-12" });
  });
});

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

describe("Anfragen eines Geräts verlängern die Frist (app.ts)", () => {
  it("setzt bei jeder Anfrage mit Geräte-Kennung den Tag der letzten Anfrage – auch ohne Abgleich", async () => {
    const db = await ready(() => openSqlite(":memory:"));
    const app = createApp({ db, ai: noAi });
    // Die Sicherung stammt von früher; der Server kennt den Tag der letzten Anfrage aus einem älteren Lauf.
    await new DiaryStore(db).sync("device:device-frist01", 0, [entry("f1")]);
    await purgeExpired(db);
    await db.run("UPDATE device_activity SET last_seen = ?", ["2025-01-01"]);
    // Irgendeine Anfrage dieses Geräts, hier die Server-Infos; ohne Geräte-Kennung zählt sie nicht.
    expect((await app.request("/api/health")).status).toBe(200);
    expect(await lastSeen(db)).toEqual({ "device-frist01": "2025-01-01" });
    expect((await app.request("/api/health", { headers: { "X-Device-Id": "device-frist01" } })).status).toBe(200);
    expect(await lastSeen(db)).toEqual({ "device-frist01": utcDay(Date.now()) });
    expect((await purgeExpired(db)).devices).toBe(0);
    expect(await stored(db, "device:device-frist01")).toEqual({ records: 1, revisions: 1 });
  });

  it("hält keine Anfrage auf, wenn die Geräte-Kennung ungültig ist", async () => {
    const db = await ready(() => openSqlite(":memory:"));
    const app = createApp({ db, ai: noAi });
    expect((await app.request("/api/health", { headers: { "X-Device-Id": "user:123" } })).status).toBe(200);
    expect(await lastSeen(db)).toEqual({});
  });
});
