import { createHash } from "node:crypto";
import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp, defaultAuthLimits } from "../src/app.js";
import { UserStore } from "../src/auth/users.js";
import { HOUSEHOLD_MAX_INVITES, HOUSEHOLD_MAX_MEMBERS, HouseholdError, HouseholdStore, INVITE_DAYS, normalizeInviteCode } from "../src/household/store.js";
import { RateLimiter } from "../src/http/rateLimit.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";

// Haushalt teilen (Backlog V5.8 Teil 1, Server): Ein Konto legt einen Haushalt an und lädt per Code ein (7 Tage gültig,
// einmal verwendbar, nur als Prüfsumme gespeichert); Mitglieder sehen einander, die Verwaltung entfernt Mitglieder und
// übergibt die Verwaltung, jede:r kann gehen. Ein Konto ist höchstens in einem Haushalt. Hier nur die Mitgliedschaft; was
// Mitglieder teilen (Plan, Einkaufsliste, Vorrat – Teil 2), prüft householdSync.test.ts.

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}
const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

/** 2. Jänner 2027, 13 Uhr in Japan. */
const T0 = "2027-01-02T04:00:00.000Z";
const DAY = 86_400_000;
function clock(start = T0) {
  let t = Date.parse(start);
  return { now: () => t, advance: (ms: number) => void (t += ms) };
}
const CODE = /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/;
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

async function setup(open: () => Db) {
  const db = open();
  await migrate(db);
  const c = clock();
  const users = new UserStore(db);
  const store = new HouseholdStore(db, c.now);
  const account = async (name: string) => (await users.login({ provider: "dev", sub: name.toLowerCase(), email: null, name })).user.id;
  return { db, c, store, account };
}

const householdError = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (e) {
    if (e instanceof HouseholdError) return e.code;
    throw e;
  }
  throw new Error("Kein HouseholdError");
};

describe("Einladungscode lesen", () => {
  it("nimmt Groß- und Kleinschreibung, Bindestriche und Leerzeichen", () => {
    expect(normalizeInviteCode("abcde-fghjk")).toBe("ABCDEFGHJK");
    expect(normalizeInviteCode("  ABCDE FGHJK ")).toBe("ABCDEFGHJK");
    expect(normalizeInviteCode("K7QM2-XPA9D")).toBe("K7QM2XPA9D");
  });

  it("lehnt falsche Länge und Zeichen ab, die in keinem Code vorkommen", () => {
    for (const bad of ["", "ABCDE-FGHJ", "ABCDE-FGHJKL", "ABCDE-FGHJ0", "ABCDE-FGHJ1", "ABCDE-FGHJO", "ABCDE-FGHJI", "ÄBCDE-FGHJK", "ABCDE_FGHJK"]) {
      expect(normalizeInviteCode(bad), bad).toBeNull();
    }
  });
});

describe.each(BACKENDS)("Haushalte speichern mit %s", (_name, open) => {
  it("kennt ohne Haushalt nichts", async () => {
    const { store, account } = await setup(open);
    const anna = await account("Anna");
    expect(await store.of(anna)).toBeNull();
    expect(await store.leave(anna)).toBeNull();
    expect(await store.exportFor(anna)).toBeNull();
    expect(await householdError(store.invite(anna))).toBe("not_found");
  });

  it("legt einen Haushalt mit dem Konto als Verwaltung an", async () => {
    const { store, account } = await setup(open);
    const anna = await account("Anna");
    const created = await store.create(anna);
    expect(created).toEqual({
      id: expect.any(String),
      createdAt: T0,
      role: "owner",
      members: [{ id: anna, name: "Anna", role: "owner", joinedAt: T0 }],
      invites: [],
    });
    expect(await store.of(anna)).toEqual(created);
  });

  it("nimmt ein Konto höchstens in einen Haushalt auf", async () => {
    const { store, account } = await setup(open);
    const anna = await account("Anna");
    await store.create(anna);
    expect(await householdError(store.create(anna))).toBe("exists");
  });

  it("lädt mit einem Code ein, der 7 Tage gilt und nur als Prüfsumme gespeichert ist", async () => {
    const { db, store, account } = await setup(open);
    const anna = await account("Anna");
    await store.create(anna);
    const { code, invite } = await store.invite(anna);
    expect(code).toMatch(CODE);
    expect(invite).toEqual({ id: expect.any(String), createdAt: T0, expiresAt: new Date(Date.parse(T0) + INVITE_DAYS * DAY).toISOString() });
    expect((await store.of(anna))!.invites).toEqual([invite]);
    const rows = await db.all<{ code_hash: string }>("SELECT code_hash FROM household_invites");
    expect(rows).toEqual([{ code_hash: sha256(code.replace("-", "")) }]);
    expect(JSON.stringify(rows)).not.toContain(code.replace("-", ""));
  });

  it("nimmt mit einem Code ein weiteres Konto auf – einmal", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    const home = await store.create(anna);
    const { code } = await store.invite(anna);
    c.advance(60_000);
    const joined = await store.join(ben, code.toLowerCase());
    const benJoined = new Date(Date.parse(T0) + 60_000).toISOString();
    expect(joined).toEqual({
      id: home.id,
      createdAt: T0,
      role: "member",
      members: [
        { id: anna, name: "Anna", role: "owner", joinedAt: T0 },
        { id: ben, name: "Ben", role: "member", joinedAt: benJoined },
      ],
    });
    // Mitglieder sehen keine offenen Einladungen, die Verwaltung schon – die benutzte ist weg.
    expect(await store.of(ben)).toEqual(joined);
    expect((await store.of(anna))!.invites).toEqual([]);
    expect((await store.of(anna))!.members).toEqual(joined.members);
    expect(await householdError(store.join(cleo, code))).toBe("invalid_code");
    expect(await store.of(cleo)).toBeNull();
  });

  it("lehnt unbekannte, falsch geschriebene und abgelaufene Codes ab", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    await store.create(anna);
    const { code } = await store.invite(anna);
    expect(await householdError(store.join(ben, "ABCDE-FGHJK"))).toBe("invalid_code");
    expect(await householdError(store.join(ben, "kein Code"))).toBe("invalid_code");
    c.advance(INVITE_DAYS * DAY);
    expect(await householdError(store.join(ben, code))).toBe("invalid_code");
    expect((await store.of(anna))!.invites).toEqual([]);
  });

  it("lässt einen Code gültig, wenn das Konto schon in einem Haushalt ist", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    await store.create(anna);
    await store.create(ben);
    const { code } = await store.invite(anna);
    expect(await householdError(store.join(ben, code))).toBe("exists");
    c.advance(1000);
    expect((await store.join(cleo, code)).members.map((m) => m.name)).toEqual(["Anna", "Cleo"]);
  });

  it(`nimmt höchstens ${HOUSEHOLD_MAX_MEMBERS} Mitglieder auf – ein Code bleibt dann gültig`, async () => {
    const { store, account } = await setup(open);
    const owner = await account("Anna");
    await store.create(owner);
    const members: string[] = [];
    for (let i = 1; i < HOUSEHOLD_MAX_MEMBERS; i++) {
      const id = await account(`Mitglied ${i}`);
      await store.join(id, (await store.invite(owner)).code);
      members.push(id);
    }
    const late = await account("Zu spät");
    const { code } = await store.invite(owner);
    expect(await householdError(store.join(late, code))).toBe("full");
    await store.leave(members[0]!);
    expect((await store.join(late, code)).members).toHaveLength(HOUSEHOLD_MAX_MEMBERS);
  });

  it(`hat höchstens ${HOUSEHOLD_MAX_INVITES} offene Einladungen; abgelaufene und zurückgezogene zählen nicht`, async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    await store.create(anna);
    const first = await store.invite(anna);
    for (let i = 1; i < HOUSEHOLD_MAX_INVITES; i++) await store.invite(anna);
    expect(await householdError(store.invite(anna))).toBe("invites_full");
    await store.revokeInvite(anna, first.invite.id);
    await store.invite(anna);
    expect((await store.of(anna))!.invites).toHaveLength(HOUSEHOLD_MAX_INVITES);
    c.advance(INVITE_DAYS * DAY);
    expect((await store.of(anna))!.invites).toEqual([]);
    await store.invite(anna);
    expect((await store.of(anna))!.invites).toHaveLength(1);
  });

  it("zieht Einladungen nur in der Verwaltung zurück – ein zurückgezogener Code gilt nicht mehr", async () => {
    const { store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    await store.create(anna);
    await store.join(ben, (await store.invite(anna)).code);
    const { code, invite } = await store.invite(anna);
    expect(await householdError(store.revokeInvite(ben, invite.id))).toBe("forbidden");
    expect(await householdError(store.invite(ben))).toBe("forbidden");
    await store.revokeInvite(anna, invite.id);
    // Noch einmal bzw. eine unbekannte ID: nichts mehr zu tun.
    await store.revokeInvite(anna, invite.id);
    await store.revokeInvite(anna, "unbekannt");
    expect(await householdError(store.join(cleo, code))).toBe("invalid_code");
  });

  it("entfernt Mitglieder nur durch die Verwaltung und nur aus dem eigenen Haushalt", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    const dora = await account("Dora");
    await store.create(anna);
    c.advance(1000);
    await store.join(ben, (await store.invite(anna)).code);
    c.advance(1000);
    await store.join(cleo, (await store.invite(anna)).code);
    await store.create(dora);
    expect(await householdError(store.remove(ben, cleo))).toBe("forbidden");
    expect(await householdError(store.remove(anna, dora))).toBe("member_not_found");
    expect(await householdError(store.remove(dora, ben))).toBe("member_not_found");
    // Sich selbst entfernt die Verwaltung nicht (dafür gibt es „Haushalt verlassen“).
    expect(await householdError(store.remove(anna, anna))).toBe("member_not_found");
    await store.remove(anna, cleo);
    expect(await store.of(cleo)).toBeNull();
    expect((await store.of(anna))!.members.map((m) => m.name)).toEqual(["Anna", "Ben"]);
    expect((await store.of(dora))!.members.map((m) => m.name)).toEqual(["Dora"]);
  });

  it("zieht beim Entfernen alle offenen Einladungen zurück – wer entfernt wurde, kommt mit keinem bekannten Code zurück", async () => {
    const { store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const dora = await account("Dora");
    await store.create(anna);
    await store.join(ben, (await store.invite(anna)).code);
    // Ben war Verwaltung und hat noch Codes, die er kennt; die neue Verwaltung entfernt ihn.
    await store.handOver(anna, ben);
    const known = [await store.invite(ben), await store.invite(ben)];
    await store.handOver(ben, anna);
    await store.create(dora);
    await store.invite(dora);
    await store.remove(anna, ben);
    expect((await store.of(anna))!.invites).toEqual([]);
    for (const { code } of known) expect(await householdError(store.join(ben, code))).toBe("invalid_code");
    // Andere Haushalte behalten ihre Einladungen.
    expect((await store.of(dora))!.invites).toHaveLength(1);
  });

  it("übergibt die Verwaltung an ein Mitglied", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const dora = await account("Dora");
    await store.create(anna);
    c.advance(1000);
    await store.join(ben, (await store.invite(anna)).code);
    await store.create(dora);
    expect(await householdError(store.handOver(ben, anna))).toBe("forbidden");
    expect(await householdError(store.handOver(anna, dora))).toBe("member_not_found");
    expect(await householdError(store.handOver(anna, anna))).toBe("member_not_found");
    await store.handOver(anna, ben);
    expect((await store.of(anna))!.members.map((m) => [m.name, m.role])).toEqual([
      ["Anna", "member"],
      ["Ben", "owner"],
    ]);
    expect((await store.of(anna))!.role).toBe("member");
    expect((await store.of(ben))!.invites).toEqual([]);
    expect(await householdError(store.invite(anna))).toBe("forbidden");
  });

  it("gibt die Verwaltung beim Gehen an das Mitglied, das am längsten dabei ist", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const cleo = await account("Cleo");
    const home = await store.create(anna);
    c.advance(1000);
    await store.join(cleo, (await store.invite(anna)).code);
    c.advance(1000);
    await store.join(ben, (await store.invite(anna)).code);
    const open1 = await store.invite(anna);
    expect(await store.leave(anna)).toEqual({ householdId: home.id, deleted: false });
    expect(await store.of(anna)).toBeNull();
    const after = (await store.of(cleo))!;
    expect(after.members.map((m) => [m.name, m.role])).toEqual([
      ["Cleo", "owner"],
      ["Ben", "member"],
    ]);
    // Offene Einladungen bleiben beim Haushalt – die neue Verwaltung sieht sie.
    expect(after.invites).toEqual([open1.invite]);
  });

  it("löscht den Haushalt samt Einladungen, wenn das letzte Mitglied geht", async () => {
    const { db, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const home = await store.create(anna);
    await store.join(ben, (await store.invite(anna)).code);
    const { code } = await store.invite(anna);
    expect(await store.leave(ben)).toEqual({ householdId: home.id, deleted: false });
    expect(await store.leave(anna)).toEqual({ householdId: home.id, deleted: true });
    for (const table of ["households", "household_members", "household_invites"]) {
      expect(Number((await db.get<{ n: number | string }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n), table).toBe(0);
    }
    expect(await householdError(store.join(ben, code))).toBe("invalid_code");
  });

  it("nennt für den Datenexport die eigene Mitgliedschaft", async () => {
    const { c, store, account } = await setup(open);
    const anna = await account("Anna");
    const ben = await account("Ben");
    const home = await store.create(anna);
    c.advance(5000);
    await store.join(ben, (await store.invite(anna)).code);
    expect(await store.exportFor(ben)).toEqual({
      id: home.id,
      createdAt: T0,
      role: "member",
      joinedAt: new Date(Date.parse(T0) + 5000).toISOString(),
      members: 2,
    });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Schnittstelle: /api/household …
// --------------------------------------------------------------------------------------------------------------

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

/** Datenbank, die vor der nächsten Transaktion etwas anderes erledigt – so fällt ein Widerruf mitten in eine Anfrage. */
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

function server(options: { failures?: RateLimiter; db?: Db } = {}) {
  const app = createApp({
    db: options.db ?? openSqlite(":memory:"),
    auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true },
    ai: noAi,
    authLimits: { ...defaultAuthLimits(), ...(options.failures ? { failures: options.failures } : {}) },
  });
  const request = (method: string, path: string, token?: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { "Content-Type": "application/json", "X-Device-Id": "device-haushalt-1", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  /** Neues Konto mit Einwilligung in den Abgleich (die braucht ein Haushalt). */
  const member = async (name: string, consent = true) => {
    const { token, user } = (await (await request("POST", "/api/auth/dev", undefined, { name })).json()) as { token: string; user: { id: string } };
    if (consent) expect((await request("PUT", "/api/consents/sync", token, { version: 1 })).status).toBe(200);
    return { token, id: user.id };
  };
  const household = async (token: string) => ((await (await request("GET", "/api/household", token)).json()) as { household: Record<string, unknown> | null }).household;
  const invite = async (token: string) => {
    const res = await request("POST", "/api/household/invites", token);
    expect(res.status).toBe(201);
    return (await res.json()) as { code: string; invite: { id: string; expiresAt: string } };
  };
  return { app, request, member, household, invite };
}

describe("Haushalt über die Schnittstelle (/api/household)", () => {
  it("geht nur mit Konto; ohne Haushalt ist household null", async () => {
    const s = server();
    expect((await s.request("GET", "/api/household")).status).toBe(401);
    expect((await s.request("POST", "/api/household")).status).toBe(401);
    expect((await s.request("POST", "/api/household/join", undefined, { code: "ABCDE-FGHJK", mode: "replace" })).status).toBe(401);
    const anna = await s.member("Anna");
    expect(await s.household(anna.token)).toBeNull();
  });

  it("legt einen Haushalt nur mit Einwilligung in den Abgleich an", async () => {
    const s = server();
    const anna = await s.member("Anna", false);
    const refused = await s.request("POST", "/api/household", anna.token);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "consent_required", kind: "sync", consent: null });
    expect((await s.request("PUT", "/api/consents/sync", anna.token, { version: 1 })).status).toBe(200);
    const created = await s.request("POST", "/api/household", anna.token);
    expect(created.status).toBe(201);
    const body = (await created.json()) as { household: { role: string; members: { id: string; name: string; role: string; you?: boolean }[]; invites: unknown[] } };
    expect(body.household).toMatchObject({ role: "owner", invites: [] });
    expect(body.household.members).toEqual([{ id: anna.id, name: "Anna", role: "owner", joinedAt: expect.any(String), you: true }]);
    expect((await s.request("POST", "/api/household", anna.token)).status).toBe(409);
    expect(await (await s.request("POST", "/api/household", anna.token)).json()).toEqual({ error: "household_exists" });
  });

  it("lädt ein, nimmt auf und zeigt Mitgliedern keine Einladungen", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    const { code, invite } = await s.invite(anna.token);
    expect(code).toMatch(CODE);
    // Der Code steht nur in der Antwort auf das Einladen, nie in der Übersicht.
    const overview = await s.household(anna.token);
    expect(overview!.invites).toEqual([{ id: invite.id, createdAt: expect.any(String), expiresAt: invite.expiresAt }]);
    expect(JSON.stringify(overview)).not.toContain(code.replace("-", ""));

    const joined = await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" });
    expect(joined.status).toBe(200);
    const mine = ((await joined.json()) as { household: Record<string, unknown> }).household;
    expect(mine.role).toBe("member");
    expect(mine.invites).toBeUndefined();
    expect(mine.members).toEqual([
      { id: anna.id, name: "Anna", role: "owner", joinedAt: expect.any(String) },
      { id: ben.id, name: "Ben", role: "member", joinedAt: expect.any(String), you: true },
    ]);
    expect(await s.household(ben.token)).toEqual(mine);
    const forbidden = await s.request("POST", "/api/household/invites", ben.token);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "household_forbidden" });
  });

  it("prüft Code und Wahl beim Beitreten und braucht die Einwilligung in den Abgleich", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben", false);
    await s.request("POST", "/api/household", anna.token);
    const { code } = await s.invite(anna.token);
    expect((await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" })).status).toBe(403);
    await s.request("PUT", "/api/consents/sync", ben.token, { version: 1 });
    for (const body of [{ code }, { code, mode: "alles" }, { mode: "bring" }, { code: 12345, mode: "bring" }, { code: "x".repeat(200), mode: "bring" }]) {
      expect((await s.request("POST", "/api/household/join", ben.token, body)).status, JSON.stringify(body)).toBe(400);
    }
    const wrong = await s.request("POST", "/api/household/join", ben.token, { code: "ABCDE-FGHJK", mode: "bring" });
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({ error: "household_invalid_code" });
    expect((await s.request("POST", "/api/household/join", ben.token, { code, mode: "bring" })).status).toBe(200);
  });

  it("bremst das Durchprobieren von Codes je Konto", async () => {
    const s = server({ failures: new RateLimiter(3, 15 * 60_000) });
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    const { code } = await s.invite(anna.token);
    for (let i = 0; i < 3; i++) expect((await s.request("POST", "/api/household/join", ben.token, { code: "ABCDE-FGHJK", mode: "replace" })).status).toBe(400);
    const limited = await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" });
    expect(limited.status).toBe(429);
    expect((await limited.json()) as { error: string }).toMatchObject({ error: "auth_rate_limited" });
    expect(await s.household(ben.token)).toBeNull();
  });

  it("entfernt Mitglieder, übergibt die Verwaltung und lässt Mitglieder gehen", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    const cleo = await s.member("Cleo");
    await s.request("POST", "/api/household", anna.token);
    for (const m of [ben, cleo]) await s.request("POST", "/api/household/join", m.token, { code: (await s.invite(anna.token)).code, mode: "replace" });

    expect((await s.request("DELETE", `/api/household/members/${cleo.id}`, ben.token)).status).toBe(403);
    expect((await s.request("DELETE", `/api/household/members/${cleo.id}`, anna.token)).status).toBe(204);
    expect(await s.household(cleo.token)).toBeNull();
    expect((await s.request("DELETE", `/api/household/members/${cleo.id}`, anna.token)).status).toBe(404);

    expect((await s.request("PATCH", `/api/household/members/${ben.id}`, anna.token, { role: "member" })).status).toBe(400);
    expect((await s.request("PATCH", `/api/household/members/${ben.id}`, anna.token, { role: "owner" })).status).toBe(204);
    expect((await s.household(anna.token))!.role).toBe("member");

    expect((await s.request("POST", "/api/household/leave", anna.token)).status).toBe(204);
    expect(await s.household(anna.token)).toBeNull();
    expect((await s.request("POST", "/api/household/leave", anna.token)).status).toBe(404);
    expect((await s.household(ben.token))!.members).toEqual([{ id: ben.id, name: "Ben", role: "owner", joinedAt: expect.any(String), you: true }]);
  });

  it("zieht Einladungen zurück", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    const { code, invite } = await s.invite(anna.token);
    expect((await s.request("DELETE", `/api/household/invites/${invite.id}`, anna.token)).status).toBe(204);
    expect((await s.household(anna.token))!.invites).toEqual([]);
    expect((await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" })).status).toBe(400);
  });

  it("nimmt ein gelöschtes Konto aus dem Haushalt – die Verwaltung geht weiter", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    await s.request("POST", "/api/household/join", ben.token, { code: (await s.invite(anna.token)).code, mode: "replace" });
    expect((await s.request("DELETE", "/api/auth/me", anna.token, {})).status).toBe(204);
    expect((await s.household(ben.token))!.members).toEqual([{ id: ben.id, name: "Ben", role: "owner", joinedAt: expect.any(String), you: true }]);
  });

  it("lässt niemanden ohne Einwilligung im Haushalt, wenn der Widerruf mitten ins Beitreten bzw. Anlegen fällt", async () => {
    const { db, beforeNextTransaction } = interruptible(openSqlite(":memory:"));
    const s = server({ db });
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    const { code } = await s.invite(anna.token);
    // Ben tritt auf dem Handy bei; nach der Prüfung, vor dem Schreiben schaltet er den Abgleich auf dem Laptop aus.
    let withdrawal = 0;
    beforeNextTransaction(async () => void (withdrawal = (await s.request("DELETE", "/api/consents/sync", ben.token)).status));
    const joined = await s.request("POST", "/api/household/join", ben.token, { code, mode: "replace" });
    expect(withdrawal).toBe(200);
    expect(joined.status).toBe(403);
    expect(await joined.json()).toMatchObject({ error: "consent_required", kind: "sync", consent: { action: "withdrawn" } });
    expect(await s.household(ben.token)).toBeNull();
    expect((await s.household(anna.token))!.members).toHaveLength(1);

    const cleo = await s.member("Cleo");
    beforeNextTransaction(async () => void (withdrawal = (await s.request("DELETE", "/api/consents/sync", cleo.token)).status));
    expect((await s.request("POST", "/api/household", cleo.token)).status).toBe(403);
    expect(await s.household(cleo.token)).toBeNull();
  });

  it("verlässt den Haushalt mit dem Widerruf der Einwilligung in den Abgleich", async () => {
    const s = server();
    const anna = await s.member("Anna");
    const ben = await s.member("Ben");
    await s.request("POST", "/api/household", anna.token);
    await s.request("POST", "/api/household/join", ben.token, { code: (await s.invite(anna.token)).code, mode: "replace" });
    expect((await s.request("DELETE", "/api/consents/sync", ben.token)).status).toBe(200);
    expect(await s.household(ben.token)).toBeNull();
    expect((await s.household(anna.token))!.members).toHaveLength(1);
  });

  it("nennt die Mitgliedschaft im Datenexport und den Haushalt in /api/health", async () => {
    const s = server();
    const anna = await s.member("Anna");
    await s.request("POST", "/api/household", anna.token);
    const exported = (await (await s.request("GET", "/api/auth/export", anna.token)).json()) as { household: unknown };
    // Dazu der gemeinsame Stand (V5.8 Teil 2, householdSync.test.ts) – hier noch leer.
    expect(exported.household).toEqual({
      id: expect.any(String),
      createdAt: expect.any(String),
      role: "owner",
      joinedAt: expect.any(String),
      members: 1,
      shared: { plan: null, pantry: [], shoppingExtras: [] },
    });
    const health = (await (await s.request("GET", "/api/health")).json()) as { household?: unknown };
    expect(health.household).toEqual({ maxMembers: HOUSEHOLD_MAX_MEMBERS, inviteDays: INVITE_DAYS });
  });
});
