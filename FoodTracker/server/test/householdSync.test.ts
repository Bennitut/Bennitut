import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { UserStore } from "../src/auth/users.js";
import { HouseholdStore } from "../src/household/store.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike, type Queryable, type SqlValue } from "../src/storage/db.js";
import { MemoryImageStore } from "../src/storage/images.js";
import { migrate } from "../src/storage/migrations.js";
import { SyncFullError, SyncStore, type SyncRecord } from "../src/storage/sync.js";
import { sharedPlanning } from "../src/sync/household.js";
import { USER_DATA, UserDataSyncBody, householdOwner, syncUserData, type UserDataSyncResponse } from "../src/sync/userData.js";

// Haushalt teilen, Teil 2 (Backlog V5.8, Server): Für Mitglieder liegen Plan mit Einkaufsliste, Vorrat und die Zeilen
// „Zusätzlich“ beim Haushalt („household:<ID>“), alles andere beim Konto. Beim Anlegen kommen diese Daten des Kontos in
// den Haushalt, beim Beitreten je nach Wahl dazu (die neuere Fassung gewinnt) oder gar nicht; wer geht bzw. entfernt
// wird, bekommt eine Kopie des Stands ins Konto; geht das letzte Mitglied, sind die Daten des Haushalts weg. Den
// Besitzer bestimmt immer der Server; die Antwort nennt ihn je Art (`owners`), damit die App einen Wechsel merkt.

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}
const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

/** Zeitpunkte am 2.1.2027 um 8:<n> Uhr (UTC). */
const T = (n: number) => new Date(Date.UTC(2027, 0, 2, 8, n)).toISOString();
const planData = (startDate: string, recipeName = "Shakshuka") => ({
  plan: { startDate, weeks: [{ startDay: 0, days: 7, meals: [{ day: 0, mealType: "lunch", recipeId: "shakshuka", recipeName }], shoppingList: [] }] },
  recipes: [],
});
const plan = (startDate: string, at: number, recipeName?: string) => ({ id: "plan", updatedAt: T(at), data: planData(startDate, recipeName) });
const mark = (id: string, at: number) => ({ id, updatedAt: T(at), data: {} });
const post = (id: string, amount: number, at: number) => ({ id, updatedAt: T(at), data: { amount } });
const extra = (id: string, at: number, data: Record<string, unknown> = {}) => ({ id, updatedAt: T(at), data: { needs: { shakshuka: 100 }, checked: false, addedAt: T(0), ...data } });
const gone = (id: string, at: number) => ({ id, updatedAt: T(at), data: null });
/** Zeitpunkt, zu dem im Test angelegt, beigetreten und gegangen wird – nach allen T(n). */
const AT = "2027-01-02T09:00:00.000Z";
const settings = (at: number) => ({ id: "settings", updatedAt: T(at), data: { onboarded: true } });
const ids = (records: readonly SyncRecord[] | undefined) => (records ?? []).map((r) => r.id).sort();
const amounts = (records: readonly SyncRecord[]) => Object.fromEntries(records.map((r) => [r.id, (r.data as { amount: number }).amount]));
const SHARED = ["plan", "pantry", "extras"] as const;
type Kind = "plan" | "pantry" | "extras" | "settings" | "history";

async function setup(open: () => Db) {
  const db = open();
  await migrate(db);
  const users = new UserStore(db);
  const synced = new SyncStore(db);
  const store = new HouseholdStore(db, () => Date.parse(AT), sharedPlanning);
  const images = new MemoryImageStore();
  const account = async (name: string) => (await users.login({ provider: "dev", sub: name.toLowerCase(), email: null, name })).user.id;
  /**
   * Abgleich wie POST /api/sync: Den Haushalt sucht der Server selbst heraus. Standard wie eine App ab V5.8 Teil 4
   * (`households`); ohne (`{}`) wie eine ältere App.
   */
  const sync = async (userId: string, kinds: Record<string, unknown>, extra: Record<string, unknown> = { households: true }) => {
    const home = await store.idOf(userId);
    return syncUserData(synced, `user:${userId}`, UserDataSyncBody.parse({ ...extra, kinds }), images, undefined, undefined, home ? householdOwner(home) : null);
  };
  const records = (kind: Kind, owner: string) => synced.records(USER_DATA[kind], owner);
  return { db, synced, store, account, sync, records };
}

describe.each(BACKENDS)("Planungsdaten im Haushalt mit %s", (name, open) => {
  it("bringt beim Anlegen Plan, Vorrat und „Zusätzlich“ des Kontos in den Haushalt – alles andere bleibt beim Konto", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    await sync(anna, {
      settings: { since: 0, changes: [settings(1)] },
      plan: { since: 0, changes: [plan("2027-01-04", 1), mark("c:2027-01-04:0:reis", 2)] },
      pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1), post("hafer@2027-01-02", 300, 1)] },
      extras: { since: 0, changes: [extra("spinat", 1)] },
      history: { since: 0, changes: [{ id: "2027-01-01", updatedAt: T(1), data: { meals: [] } }] },
    });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    expect(ids(await records("plan", shared))).toEqual(["c:2027-01-04:0:reis", "plan"]);
    expect(amounts(await records("pantry", shared))).toEqual({ "reis@2027-01-02": 500, "hafer@2027-01-02": 300 });
    expect(ids(await records("extras", shared))).toEqual(["spinat"]);
    for (const kind of SHARED) expect(await records(kind, `user:${anna}`), kind).toEqual([]);
    expect(ids(await records("settings", `user:${anna}`))).toEqual(["settings"]);
    expect(ids(await records("history", `user:${anna}`))).toEqual(["2027-01-01"]);
    expect(await store.idOf(anna)).toBe(home.id);
  });

  it("nimmt beim Beitreten mit „mitnehmen“ alles mit: der neuere Plan gilt samt Häkchen, derselbe Vorratsposten zählt zusammen", async () => {
    const { synced, store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, {
      plan: { since: 0, changes: [plan("2027-01-04", 1), mark("c:2027-01-04:0:reis", 2), mark("c:2027-01-04:0:milch", 2)] },
      pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1), post("nudeln@2027-01-02", 250, 8), post("hafer@2027-01-03", 100, 1)] },
    });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    // Im Haushalt ist der Hafer schon aufgebraucht.
    await sync(anna, { pantry: { since: 0, owner: shared, changes: [gone("hafer@2027-01-03", 8)] } });
    const { code } = await store.invite(anna);
    await sync(ben, {
      settings: { since: 0, changes: [settings(1)] },
      plan: { since: 0, changes: [plan("2027-01-04", 5, "Dal"), mark("c:2027-01-04:0:reis", 6)] },
      pantry: { since: 0, changes: [post("reis@2027-01-02", 900, 2), post("hafer@2027-01-03", 300, 1)] },
      extras: { since: 0, changes: [extra("spinat", 1)] },
    });
    await store.join(ben, code, "bring");
    // Bens Plan ist neuer und gilt mit seinen Häkchen. Annas „Milch“ gehörte zum alten Plan: Die Löschmarke sagt es ihren
    // Geräten (mit demselben Startdatum behielten sie es sonst).
    const planNow = (await synced.sync(USER_DATA.plan, shared, 0, [])).changes;
    expect(planNow.find((r) => r.id === "plan")!.data).toEqual(planData("2027-01-04", "Dal"));
    expect(ids(planNow.filter((r) => r.data !== null))).toEqual(["c:2027-01-04:0:reis", "plan"]);
    expect(planNow.find((r) => r.id === "c:2027-01-04:0:milch")).toEqual({ id: "c:2027-01-04:0:milch", updatedAt: AT, data: null });
    expect(planNow.find((r) => r.id === "plan")!.updatedAt).toBe(AT);
    // Vorrat: Bens Reis kommt zu Annas dazu, sein Hafer über die Löschmarke – mit einem neueren Zeitpunkt, damit alle
    // Geräte des Haushalts beides übernehmen.
    const pantry = await records("pantry", shared);
    expect(amounts(pantry)).toEqual({ "reis@2027-01-02": 1400, "nudeln@2027-01-02": 250, "hafer@2027-01-03": 300 });
    expect(Object.fromEntries(pantry.map((r) => [r.id, r.updatedAt]))).toEqual({ "reis@2027-01-02": AT, "nudeln@2027-01-02": T(8), "hafer@2027-01-03": AT });
    // Neues ohne Gegenstück behält seinen Zeitpunkt.
    expect(await records("extras", shared)).toEqual([extra("spinat", 1)]);
    for (const kind of SHARED) expect(await records(kind, `user:${ben}`), kind).toEqual([]);
    expect(ids(await records("settings", `user:${ben}`))).toEqual(["settings"]);
  });

  it("bringt beim Mitnehmen keine Löschungen mit und lässt den neueren Plan des Haushalts samt Häkchen stehen", async () => {
    const { synced, store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    await sync(anna, {
      plan: { since: 0, changes: [plan("2027-01-04", 9), mark("c:2027-01-04:0:reis", 9)] },
      pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] },
      extras: { since: 0, changes: [extra("spinat", 1)] },
    });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    // Ben hat einen älteren Plan; Cleo hat ihren Plan, ihren Reis und ihren Spinat gelöscht – später als Annas Stand.
    await sync(ben, { plan: { since: 0, changes: [plan("2027-01-11", 3, "Dal"), mark("c:2027-01-11:0:linsen", 3)] } });
    await sync(cleo, { plan: { since: 0, changes: [plan("2027-01-11", 3)] }, pantry: { since: 0, changes: [post("reis@2027-01-02", 900, 2)] }, extras: { since: 0, changes: [extra("spinat", 1)] } });
    await sync(cleo, { plan: { since: 1, changes: [gone("plan", 10)] }, pantry: { since: 1, changes: [gone("reis@2027-01-02", 8)] }, extras: { since: 1, changes: [gone("spinat", 8)] } });
    await store.join(ben, (await store.invite(anna)).code, "bring");
    await store.join(cleo, (await store.invite(anna)).code, "bring");
    const planNow = (await synced.sync(USER_DATA.plan, shared, 0, [])).changes;
    expect(planNow.map((r) => r.id).sort()).toEqual(["c:2027-01-04:0:reis", "plan"]);
    expect(planNow.find((r) => r.id === "plan")).toEqual(plan("2027-01-04", 9));
    expect(amounts(await records("pantry", shared))).toEqual({ "reis@2027-01-02": 500 });
    expect(ids(await records("extras", shared))).toEqual(["spinat"]);
  });

  it("führt beim Mitnehmen dieselbe Zeile „Zusätzlich“ zusammen: je Rezept die größere Menge, abgehakt nur, wenn beide es waren", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { extras: { since: 0, changes: [extra("spinat", 2, { needs: { shakshuka: 100 }, checked: true, addedAt: T(1) })] } });
    const home = await store.create(anna);
    await sync(ben, { extras: { since: 0, changes: [extra("spinat", 4, { needs: { shakshuka: 150, dal: 200 }, checked: false, addedAt: T(3) })] } });
    await store.join(ben, (await store.invite(anna)).code, "bring");
    expect(await records("extras", householdOwner(home.id))).toEqual([
      { id: "spinat", updatedAt: AT, data: { needs: { shakshuka: 150, dal: 200 }, checked: false, addedAt: T(1) } },
    ]);
  });

  it("lässt beim Beitreten mit „ersetzen“ den Haushalt, wie er ist – beim Konto bleibt davon nichts", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    const home = await store.create(anna);
    const { code } = await store.invite(anna);
    await sync(ben, { plan: { since: 0, changes: [plan("2027-01-11", 5)] }, pantry: { since: 0, changes: [post("reis@2027-01-02", 900, 9)] }, extras: { since: 0, changes: [extra("spinat", 1)] } });
    await store.join(ben, code, "replace");
    const shared = householdOwner(home.id);
    expect(await records("plan", shared)).toEqual([]);
    expect(amounts(await records("pantry", shared))).toEqual({ "reis@2027-01-02": 500 });
    expect(await records("extras", shared)).toEqual([]);
    for (const kind of SHARED) expect(await records(kind, `user:${ben}`), kind).toEqual([]);
  });

  it("gibt beim Gehen eine Kopie des Stands ins Konto – ohne Löschmarken; ältere Stände des Kontos gleichen von vorn ab", async () => {
    const { synced, store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { plan: { since: 0, changes: [plan("2027-01-04", 1), mark("c:2027-01-04:0:reis", 2)] }, pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1), post("hafer@2027-01-02", 300, 1)] } });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    // Bens Laptop hat sein Konto zuletzt vor dem Beitreten abgeglichen.
    const laptop = (await sync(ben, { pantry: { since: 0, changes: [post("tofu@2027-01-01", 200, 1)] } })).kinds.pantry!.rev;
    await store.join(ben, (await store.invite(anna)).code, "replace");
    // Im Haushalt: Anna streicht den Hafer, Ben kauft Linsen.
    const inHousehold = await sync(anna, { pantry: { since: 0, owner: shared, changes: [{ id: "hafer@2027-01-02", updatedAt: T(5), data: null }] } });
    await sync(ben, { pantry: { since: inHousehold.kinds.pantry!.rev, owner: shared, changes: [post("linsen@2027-01-02", 400, 6)] } });

    expect(await store.leave(ben, { copy: true })).toEqual({ householdId: home.id, deleted: false });
    expect(amounts(await records("pantry", `user:${ben}`))).toEqual({ "reis@2027-01-02": 500, "linsen@2027-01-02": 400 });
    expect(ids(await records("plan", `user:${ben}`))).toEqual(["c:2027-01-04:0:reis", "plan"]);
    // Der Haushalt behält seinen Stand.
    expect(amounts(await records("pantry", shared))).toEqual({ "reis@2027-01-02": 500, "linsen@2027-01-02": 400 });
    // Vom Konto aus von vorn: die Kopie, keine Löschmarke für den Hafer.
    const fresh = await synced.sync(USER_DATA.pantry, `user:${ben}`, 0, []);
    expect(fresh.changes.every((c) => c.data !== null)).toBe(true);
    expect(ids(fresh.changes)).toEqual(["linsen@2027-01-02", "reis@2027-01-02"]);
    // Der Laptop kennt nur Revisionen von vor dem Beitreten: von vorn abgleichen.
    expect(await synced.stale(`user:${ben}`, { pantry: laptop })).toBe(true);
    expect(await store.idOf(ben)).toBeNull();
  });

  it("gibt dem letzten Mitglied den Stand mit – danach hat der Haushalt keine Daten mehr", async () => {
    const { db, store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    await sync(anna, { plan: { since: 0, changes: [plan("2027-01-04", 1)] }, pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] }, extras: { since: 0, changes: [extra("spinat", 1)] } });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    expect(await store.leave(anna, { copy: true })).toEqual({ householdId: home.id, deleted: true });
    expect(ids(await records("plan", `user:${anna}`))).toEqual(["plan"]);
    expect(amounts(await records("pantry", `user:${anna}`))).toEqual({ "reis@2027-01-02": 500 });
    expect(ids(await records("extras", `user:${anna}`))).toEqual(["spinat"]);
    expect(await db.all("SELECT owner FROM sync_records WHERE owner = ?", [shared])).toEqual([]);
    expect(await db.all("SELECT owner FROM sync_revisions WHERE owner = ?", [shared])).toEqual([]);
  });

  it("gibt ohne Kopie (Widerruf, Konto löschen) dem Konto nichts; geht das letzte Mitglied, sind die Daten des Haushalts weg", async () => {
    const { db, store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    await store.join(ben, (await store.invite(anna)).code, "replace");
    await store.leave(ben);
    for (const kind of SHARED) expect(await records(kind, `user:${ben}`), kind).toEqual([]);
    expect(amounts(await records("pantry", shared))).toEqual({ "reis@2027-01-02": 500 });
    await store.leave(anna);
    for (const kind of SHARED) expect(await records(kind, `user:${anna}`), kind).toEqual([]);
    expect(await db.all("SELECT owner FROM sync_records WHERE owner = ?", [shared])).toEqual([]);
  });

  it("zählt beim erneuten Beitreten mit „mitnehmen“ die unveränderte Kopie vom Gehen nicht doppelt", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] }, extras: { since: 0, changes: [extra("spinat", 1)] } });
    const home = await store.create(anna);
    await store.join(ben, (await store.invite(anna)).code, "replace");
    await store.leave(ben, { copy: true });
    await store.join(ben, (await store.invite(anna)).code, "bring");
    expect(await records("pantry", householdOwner(home.id))).toEqual([post("reis@2027-01-02", 500, 1)]);
    expect(await records("extras", householdOwner(home.id))).toEqual([extra("spinat", 1)]);
  });

  it("gibt wer entfernt wird eine Kopie des Stands ins Konto", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await sync(anna, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    const home = await store.create(anna);
    await store.join(ben, (await store.invite(anna)).code, "replace");
    await store.remove(anna, ben);
    expect(await store.idOf(ben)).toBeNull();
    expect(amounts(await records("pantry", `user:${ben}`))).toEqual({ "reis@2027-01-02": 500 });
    expect(amounts(await records("pantry", householdOwner(home.id)))).toEqual({ "reis@2027-01-02": 500 });
  });

  it("zählt die Grenzen je Haushalt: passt, was jemand mitbringt, nicht mehr hinein, scheitert das Beitreten", async () => {
    const { store, account, sync, records } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const home = await store.create(anna);
    const shared = householdOwner(home.id);
    const rows = Array.from({ length: USER_DATA.extras.maxRecords - 1 }, (_, i) => extra(`z${i}`, 1));
    await sync(anna, { extras: { since: 0, owner: shared, changes: rows } });
    const { code } = await store.invite(anna);
    await sync(ben, { extras: { since: 0, changes: [extra("spinat", 1), extra("kale", 1)] } });
    await expect(store.join(ben, code, "bring")).rejects.toBeInstanceOf(SyncFullError);
    // Dass dabei alles bleibt, wie es war, zeigt nur SQLite: pg-mem rollt Transaktionen nicht zurück (Idee „Postgres nur
    // mit pg-mem getestet“).
    if (name !== "SQLite") return;
    expect(await store.idOf(ben)).toBeNull();
    expect(ids(await records("extras", `user:${ben}`))).toEqual(["kale", "spinat"]);
    expect((await records("extras", shared)).length).toBe(USER_DATA.extras.maxRecords - 1);
    // Mit „ersetzen“ geht es – der Code gilt noch.
    await store.join(ben, code, "replace");
    expect(await store.idOf(ben)).toBe(home.id);
  });
});

describe.each(BACKENDS)("Abgleich über den Haushalt mit %s", (_name, open) => {
  /** Anna legt mit etwas Vorrat einen Haushalt an, Ben tritt bei (ersetzen), Cleo bleibt allein. */
  async function household() {
    const s = await setup(open);
    const anna = await s.account("Anna");
    const ben = await s.account("Ben");
    const cleo = await s.account("Cleo");
    await s.sync(anna, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1), post("hafer@2027-01-02", 300, 1)] } });
    const home = await s.store.create(anna);
    await s.store.join(ben, (await s.store.invite(anna)).code, "replace");
    return { ...s, anna, ben, cleo, shared: householdOwner(home.id) };
  }

  it("gleicht für Mitglieder Plan, Vorrat und „Zusätzlich“ über den Haushalt ab und nennt ihn – die übrigen Arten mit dem Konto", async () => {
    const { anna, ben, cleo, shared, sync, records } = await household();
    const res = await sync(ben, { settings: { since: 0, changes: [settings(3)] }, pantry: { since: 0, owner: shared, changes: [post("linsen@2027-01-02", 400, 3)] } });
    expect(res.owner).toBe(`user:${ben}`);
    expect(res.owners).toEqual({ pantry: shared });
    expect(ids(res.kinds.pantry!.changes)).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
    expect(ids(await records("settings", `user:${ben}`))).toEqual(["settings"]);
    expect(await records("pantry", `user:${ben}`)).toEqual([]);
    // Anna sieht die Linsen, die Ben eingetragen hat.
    const mine = await sync(anna, { pantry: { since: 0, owner: shared } });
    expect(mine.owners).toEqual({ pantry: shared });
    expect(amounts(mine.kinds.pantry!.changes)).toEqual({ "reis@2027-01-02": 500, "hafer@2027-01-02": 300, "linsen@2027-01-02": 400 });
    // Ohne Haushalt wie bisher.
    const alone = await sync(cleo, { pantry: { since: 0, changes: [post("tofu@2027-01-02", 200, 1)] } });
    expect(alone).not.toHaveProperty("owners");
    expect(amounts(await records("pantry", `user:${cleo}`))).toEqual({ "tofu@2027-01-02": 200 });
  });

  it("gleicht mit einer App ohne Haushalte Plan, Vorrat und „Zusätzlich“ eines Mitglieds nicht ab – die übrigen Arten schon", async () => {
    const { ben, shared, sync, records } = await household();
    const before = await records("pantry", shared);
    const res = await sync(
      ben,
      {
        settings: { since: 0, changes: [settings(3)] },
        plan: { since: 0, changes: [plan("2027-01-11", 3)] },
        pantry: { since: 4, changes: [post("tofu@2027-01-02", 200, 3)] },
        extras: { since: 0, changes: [extra("spinat", 3)] },
      },
      {},
    );
    expect(Object.keys(res.kinds)).toEqual(["settings"]);
    expect(res).not.toHaveProperty("owners");
    expect(await records("pantry", shared)).toEqual(before);
    for (const kind of SHARED) expect(await records(kind, `user:${ben}`), kind).toEqual([]);
    expect(await records("plan", shared)).toEqual([]);
  });

  it("übernimmt nichts, wenn die App zuletzt mit einem anderen Besitzer abgeglichen hat, und schickt den Stand von vorn", async () => {
    const { ben, shared, sync, records } = await household();
    const res = await sync(ben, { pantry: { since: 7, owner: `user:${ben}`, changes: [post("tofu@2027-01-02", 200, 9)] } });
    expect(res.owners).toEqual({ pantry: shared });
    expect(amounts(res.kinds.pantry!.changes)).toEqual({ "reis@2027-01-02": 500, "hafer@2027-01-02": 300 });
    expect(res.kinds.pantry!.more).toBe(false);
    expect(ids(await records("pantry", shared))).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
    expect(await records("pantry", `user:${ben}`)).toEqual([]);
    // Mit dem Haushalt als Besitzer geht es weiter wie gewohnt.
    const next = await sync(ben, { pantry: { since: res.kinds.pantry!.rev, owner: shared, changes: [post("tofu@2027-01-02", 200, 9)] } });
    expect(next.kinds.pantry!.changes).toEqual([]);
    expect(ids(await records("pantry", shared))).toEqual(["hafer@2027-01-02", "reis@2027-01-02", "tofu@2027-01-02"]);
  });

  it("nimmt an, dass eine Revision ohne Besitzer zum Konto gehört – wie bei Apps vor den Haushalten", async () => {
    const { ben, shared, sync, records } = await household();
    const res = await sync(ben, { pantry: { since: 3, changes: [post("tofu@2027-01-02", 200, 9)] } });
    expect(res.owners).toEqual({ pantry: shared });
    expect(amounts(res.kinds.pantry!.changes)).toEqual({ "reis@2027-01-02": 500, "hafer@2027-01-02": 300 });
    expect(ids(await records("pantry", shared))).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
    expect(await records("pantry", `user:${ben}`)).toEqual([]);
  });

  it("bestimmt den Besitzer selbst – ein fremder Haushalt in der Anfrage bringt weder Lesen noch Schreiben", async () => {
    const { cleo, shared, sync, records } = await household();
    const res = await sync(cleo, { pantry: { since: 0, owner: shared, changes: [post("tofu@2027-01-02", 200, 9)] } });
    expect(res).not.toHaveProperty("owners");
    expect(res.kinds.pantry!.changes).toEqual([]);
    expect(ids(await records("pantry", shared))).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
    expect(await records("pantry", `user:${cleo}`)).toEqual([]);
  });

  it("gleicht nach dem Gehen gleich mit dem Konto ab – mit der Kopie des Stands", async () => {
    const { ben, shared, store, sync } = await household();
    const rev = (await sync(ben, { pantry: { since: 0, owner: shared } })).kinds.pantry!.rev;
    await store.leave(ben, { copy: true });
    const res: UserDataSyncResponse = await sync(ben, { pantry: { since: rev, owner: shared, changes: [post("tofu@2027-01-02", 200, 9)] } });
    expect(res).not.toHaveProperty("owners");
    expect(amounts(res.kinds.pantry!.changes)).toEqual({ "reis@2027-01-02": 500, "hafer@2027-01-02": 300 });
  });

  it("prüft veraltete Revisionen beim Besitzer, zu dem sie gehören", async () => {
    const { ben, shared, synced, sync } = await household();
    const database = await synced.databaseId();
    const rev = (await sync(ben, { pantry: { since: 0, owner: shared } })).kinds.pantry!.rev;
    expect(rev).toBeGreaterThan(0);
    // Dieselbe Revision gilt beim Haushalt …
    const ok = await sync(ben, { settings: { since: 0, owner: `user:${ben}` }, pantry: { since: rev, owner: shared } }, { households: true, database });
    expect(ok).not.toHaveProperty("reset");
    // … eine, die der Haushalt nicht hat, heißt: von vorn.
    const stale = await sync(ben, { pantry: { since: rev + 50, owner: shared } }, { households: true, database });
    expect(stale).toEqual({ owner: `user:${ben}`, database, reset: true, kinds: {} });
    // Eine Revision eines anderen Besitzers prüft der Server nicht – er fängt ohnehin von vorn an.
    const moved = await sync(ben, { pantry: { since: rev + 50, owner: `user:${ben}` } }, { households: true, database });
    expect(moved).not.toHaveProperty("reset");
    expect(moved.owners).toEqual({ pantry: shared });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Über die Schnittstelle
// --------------------------------------------------------------------------------------------------------------

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

/**
 * Datenbank, die nach einer Transaktion mit einer bestimmten Anweisung vor der nächsten Transaktion etwas anderes
 * erledigt – so fällt z. B. das Entfernen durch die Verwaltung genau zwischen zwei Schritte eines Widerrufs.
 */
function tapped(db: Db) {
  let trap: { matches: (sql: string, params: readonly SqlValue[]) => boolean; run: () => Promise<void> } | null = null;
  let armed = false;
  const fire = async () => {
    const pending = armed ? trap : null;
    if (!pending) return;
    trap = null;
    armed = false;
    await pending.run();
  };
  const watch = (tx: Queryable): Queryable => ({
    dialect: tx.dialect,
    all: (sql, params) => tx.all(sql, params),
    get: (sql, params) => tx.get(sql, params),
    run: async (sql, params = []) => {
      if (trap?.matches(sql, params)) armed = true;
      return tx.run(sql, params);
    },
  });
  const wrapped = new Proxy(db, {
    get(target, prop) {
      if (prop === "transaction") {
        return async (fn: (tx: Queryable) => Promise<unknown>) => {
          await fire();
          return target.transaction((tx) => fn(watch(tx)));
        };
      }
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  return {
    db: wrapped as Db,
    afterStatement: (matches: (sql: string, params: readonly SqlValue[]) => boolean, run: () => Promise<void>) => void (trap = { matches, run }),
    /** Was noch aussteht, jetzt erledigen (falls die Anweisung kam, aber keine Transaktion mehr). */
    flush: fire,
  };
}

function server(database?: Db) {
  const db = database ?? openSqlite(":memory:");
  const app = createApp({ db, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
  const request = (method: string, path: string, token?: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { "Content-Type": "application/json", "X-Device-Id": "device-haushalt-2", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const member = async (name: string) => {
    const { token, user } = (await (await request("POST", "/api/auth/dev", undefined, { name })).json()) as { token: string; user: { id: string } };
    expect((await request("PUT", "/api/consents/sync", token, { version: 1 })).status).toBe(200);
    return { token, id: user.id };
  };
  const sync = async (token: string, kinds: Record<string, unknown>) => {
    const res = await request("POST", "/api/sync", token, { households: true, kinds });
    expect(res.status).toBe(200);
    return (await res.json()) as UserDataSyncResponse;
  };
  const create = async (token: string) => {
    const res = await request("POST", "/api/household", token);
    expect(res.status).toBe(201);
    return ((await res.json()) as { household: { id: string } }).household.id;
  };
  const code = async (token: string) => ((await (await request("POST", "/api/household/invites", token)).json()) as { code: string }).code;
  return { db, request, member, sync, create, code };
}

describe("Haushalt und Abgleich über die Schnittstelle", () => {
  it("nimmt beim Beitreten mit „mitnehmen“ den Vorrat mit, gleicht gemeinsam ab und gibt beim Gehen eine Kopie", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.sync(anna.token, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    const id = await s.create(anna.token);
    await s.sync(ben.token, { pantry: { since: 0, changes: [post("hafer@2027-01-02", 300, 1)] } });
    expect((await s.request("POST", "/api/household/join", ben.token, { code: await s.code(anna.token), mode: "bring" })).status).toBe(200);
    const together = await s.sync(ben.token, { pantry: { since: 0 } });
    expect(together.owners).toEqual({ pantry: `household:${id}` });
    expect(ids(together.kinds.pantry!.changes)).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);

    expect((await s.request("POST", "/api/household/leave", ben.token)).status).toBe(204);
    const alone = await s.sync(ben.token, { pantry: { since: 0 } });
    expect(alone).not.toHaveProperty("owners");
    expect(ids(alone.kinds.pantry!.changes)).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
    expect(ids((await s.sync(anna.token, { pantry: { since: 0 } })).kinds.pantry!.changes)).toEqual(["hafer@2027-01-02", "reis@2027-01-02"]);
  });

  it("gibt beim Entfernen eine Kopie ins Konto, beim Widerruf und beim Löschen des Kontos nicht; das letzte Mitglied nimmt die Daten des Haushalts mit", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    const cleo = await s.member("Cleo");
    await s.sync(anna.token, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    const id = await s.create(anna.token);
    for (const m of [ben, cleo]) await s.request("POST", "/api/household/join", m.token, { code: await s.code(anna.token), mode: "replace" });

    expect((await s.request("DELETE", `/api/household/members/${ben.id}`, anna.token)).status).toBe(204);
    expect(ids((await s.sync(ben.token, { pantry: { since: 0 } })).kinds.pantry!.changes)).toEqual(["reis@2027-01-02"]);

    expect((await s.request("DELETE", "/api/consents/sync", cleo.token)).status).toBe(200);
    expect((await s.request("PUT", "/api/consents/sync", cleo.token, { version: 1 })).status).toBe(200);
    const cleoAlone = await s.sync(cleo.token, { pantry: { since: 0 } });
    expect(cleoAlone).not.toHaveProperty("owners");
    expect(cleoAlone.kinds.pantry!.changes).toEqual([]);

    expect((await s.request("DELETE", "/api/auth/me", anna.token, {})).status).toBe(204);
    expect(await s.db.all("SELECT owner FROM sync_records WHERE owner = ?", [`household:${id}`])).toEqual([]);
  });

  it("lässt nach einem Widerruf nichts beim Konto, auch wenn die Verwaltung das Mitglied im selben Moment entfernt", async () => {
    const tap = tapped(openSqlite(":memory:"));
    const s = server(tap.db);
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.sync(anna.token, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] }, extras: { since: 0, changes: [extra("spinat", 1)] } });
    await s.create(anna.token);
    await s.request("POST", "/api/household/join", ben.token, { code: await s.code(anna.token), mode: "replace" });
    // Gleich nachdem der Widerruf Bens „Zusätzlich“ gelöscht hat (die letzte Art), entfernt Anna ihn.
    let removal = 0;
    tap.afterStatement(
      (sql, params) => sql.startsWith("DELETE FROM sync_records") && params[0] === `user:${ben.id}` && params[1] === "extras",
      async () => void (removal = (await s.request("DELETE", `/api/household/members/${ben.id}`, anna.token)).status),
    );
    expect((await s.request("DELETE", "/api/consents/sync", ben.token)).status).toBe(200);
    await tap.flush();
    expect(removal).toBe(404);
    expect(await s.db.all("SELECT kind, id FROM sync_records WHERE owner = ?", [`user:${ben.id}`])).toEqual([]);
  });

  it("lässt nach dem Löschen des Kontos nichts zurück, auch wenn die Verwaltung das Mitglied im selben Moment entfernt", async () => {
    const tap = tapped(openSqlite(":memory:"));
    const s = server(tap.db);
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.sync(anna.token, { pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] } });
    await s.create(anna.token);
    await s.request("POST", "/api/household/join", ben.token, { code: await s.code(anna.token), mode: "replace" });
    let removal = 0;
    tap.afterStatement(
      (sql, params) => sql.startsWith("DELETE FROM sync_records") && params.length === 1 && params[0] === `user:${ben.id}`,
      async () => void (removal = (await s.request("DELETE", `/api/household/members/${ben.id}`, anna.token)).status),
    );
    expect((await s.request("DELETE", "/api/auth/me", ben.token, {})).status).toBe(204);
    await tap.flush();
    expect(removal).toBe(404);
    expect(await s.db.all("SELECT kind, id FROM sync_records WHERE owner = ?", [`user:${ben.id}`])).toEqual([]);
  });

  it("nennt im Datenexport den gemeinsamen Stand als eigenen Abschnitt", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.sync(anna.token, {
      plan: { since: 0, changes: [plan("2027-01-04", 1), mark("c:2027-01-04:0:reis", 2)] },
      pantry: { since: 0, changes: [post("reis@2027-01-02", 500, 1)] },
      extras: { since: 0, changes: [extra("spinat", 1)] },
    });
    await s.create(anna.token);
    await s.request("POST", "/api/household/join", ben.token, { code: await s.code(anna.token), mode: "replace" });
    const exported = (await (await s.request("GET", "/api/auth/export", ben.token)).json()) as Record<string, unknown> & {
      household: { role: string; shared: Record<string, unknown> };
    };
    expect(exported.plan).toBeNull();
    expect(exported.pantry).toEqual([]);
    expect(exported.shoppingExtras).toEqual([]);
    expect(exported.household.role).toBe("member");
    expect(exported.household.shared).toEqual({
      plan: { ...planData("2027-01-04"), eaten: [], checked: ["0:reis"], booked: [] },
      pantry: [{ ingredientId: "reis", addedAt: "2027-01-02", amount: 500 }],
      shoppingExtras: [{ ingredientId: "spinat", needs: { shakshuka: 100 }, checked: false, addedAt: T(0) }],
    });
  });

  it("antwortet mit 413 sync_full, wenn beim Beitreten mit „mitnehmen“ zu viel zusammenkäme", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.create(anna.token);
    await s.sync(anna.token, { extras: { since: 0, changes: Array.from({ length: USER_DATA.extras.maxRecords }, (_, i) => extra(`z${i}`, 1)) } });
    await s.sync(ben.token, { extras: { since: 0, changes: [extra("spinat", 1)] } });
    const code = await s.code(anna.token);
    const full = await s.request("POST", "/api/household/join", ben.token, { code, mode: "bring" });
    expect(full.status).toBe(413);
    expect(await full.json()).toEqual({ error: "sync_full" });
    expect((await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" })).status).toBe(200);
  });
});
