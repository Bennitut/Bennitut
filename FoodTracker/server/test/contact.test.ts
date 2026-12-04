import { newDb } from "pg-mem";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp, defaultAuthLimits } from "../src/app.js";
import {
  CONTACT_KEEP_DAYS,
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  ContactStore,
  contactMail,
  parseContactEmail,
  type ContactMessage,
  type NewContactMessage,
} from "../src/contact/messages.js";
import { RateLimiter, type RequestLimits } from "../src/http/rateLimit.js";
import type { Mailer } from "../src/mail/mailer.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";

// Kontaktformular (Vorrang 2, Antwort 6): Nachrichten an den Server, von dort per E-Mail weiter (SMTP_* und
// CONTACT_EMAIL) oder zum Abholen im Admin-Bereich abgelegt – damit die Telefonnummer aus dem Impressum kann.

const FAST = { N: 1024, r: 8, p: 1 };
const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});
const DAY = 24 * 60 * 60_000;

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}

const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

const message = (overrides: Partial<NewContactMessage> = {}): NewContactMessage => ({
  topic: "question",
  name: "Anna",
  email: "anna@example.com",
  message: "Wie stelle ich die Portionen auf zwei Personen um?",
  language: "de-AT",
  platform: "web",
  accountId: null,
  ...overrides,
});

describe.each(BACKENDS)("Nachrichten aus dem Kontaktformular mit %s", (_name, open) => {
  const ready = async () => {
    const db = open();
    await migrate(db);
    return db;
  };

  it("speichert Nachrichten und zeigt die neueste zuerst", async () => {
    const store = new ContactStore(await ready());
    const first = await store.add(message());
    const second = await store.add(message({ topic: "bug", name: "", email: null, message: "Die Einkaufsliste springt nach oben.", platform: null }));
    expect(first).not.toBe("full");
    expect(second).not.toBe("full");
    const list = await store.list();
    expect(list.map((m) => m.message)).toEqual(["Die Einkaufsliste springt nach oben.", "Wie stelle ich die Portionen auf zwei Personen um?"]);
    expect(list[1]).toMatchObject({ topic: "question", name: "Anna", email: "anna@example.com", language: "de-AT", platform: "web", accountId: null });
    expect(list[0]).toMatchObject({ topic: "bug", name: "", email: null, platform: null });
    expect(list[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(list[0]!.createdAt)).toBeGreaterThanOrEqual(Date.parse(list[1]!.createdAt));
  });

  it("löscht einzelne Nachrichten (Erledigt)", async () => {
    const store = new ContactStore(await ready());
    const saved = (await store.add(message())) as ContactMessage;
    expect(await store.remove(saved.id)).toBe(true);
    expect(await store.remove(saved.id)).toBe(false);
    expect(await store.list()).toEqual([]);
  });

  it(`löscht Nachrichten nach ${CONTACT_KEEP_DAYS} Tagen von selbst`, async () => {
    let now = Date.parse("2026-01-01T10:00:00Z");
    const store = new ContactStore(await ready(), { now: () => now });
    await store.add(message({ message: "Alte Nachricht vom Neujahrstag." }));
    now += 10 * DAY;
    await store.add(message({ message: "Neuere Nachricht zehn Tage später." }));
    now = Date.parse("2026-01-01T10:00:00Z") + CONTACT_KEEP_DAYS * DAY + 60_000;
    expect((await store.list()).map((m) => m.message)).toEqual(["Neuere Nachricht zehn Tage später."]);
    now += 10 * DAY;
    expect(await store.purge()).toBe(1);
    expect(await store.list()).toEqual([]);
  });

  it("nimmt nur eine Höchstzahl an Nachrichten an, damit niemand die Datenbank füllt", async () => {
    const store = new ContactStore(await ready(), { maxStored: 2 });
    expect(await store.add(message())).not.toBe("full");
    expect(await store.add(message())).not.toBe("full");
    expect(await store.add(message())).toBe("full");
    expect(await store.list()).toHaveLength(2);
  });

  it("liefert die Nachrichten eines Kontos für „Meine Daten exportieren“", async () => {
    const db = await ready();
    await db.run(
      "INSERT INTO users (id, provider, provider_sub, email, name, role, blocked, created_at, last_login_at) VALUES (?, 'password', ?, ?, 'Nora', 'user', 0, ?, ?)",
      ["konto-1", "nora@example.com", "nora@example.com", "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z"],
    );
    const store = new ContactStore(db);
    await store.add(message({ accountId: "konto-1", message: "Bitte löscht meine Fotos aus der Galerie." }));
    await store.add(message({ message: "Nachricht ohne Konto, gehört niemandem." }));
    expect((await store.forAccount("konto-1")).map((m) => m.message)).toEqual(["Bitte löscht meine Fotos aus der Galerie."]);
    // Wird das Konto gelöscht, gehen seine Nachrichten mit (Fremdschlüssel mit ON DELETE CASCADE).
    await db.run("DELETE FROM users WHERE id = ?", ["konto-1"]);
    expect((await store.list()).map((m) => m.message)).toEqual(["Nachricht ohne Konto, gehört niemandem."]);
  });
});

describe("Mail mit einer Nachricht aus dem Kontaktformular", () => {
  const saved: ContactMessage = { ...message(), id: "0b9c7a52-6f1e-4f63-9d5e-8f3c1a2b4c5d", createdAt: "2026-12-04T03:30:00.000Z" };

  it("nennt Thema, Absender:in, Antwortadresse, Gerät und die Nachricht – Nutzereingaben nicht im Betreff", () => {
    const mail = contactMail({ ...saved, name: "Anna\r\nBcc: alle@example.com" }, { account: null });
    expect(mail.subject).toBe("FoodTracker – Kontaktformular: Frage");
    expect(mail.text).toContain("Thema: Frage");
    expect(mail.text).toContain("Name: Anna Bcc: alle@example.com");
    expect(mail.text).toContain("Antwort an: anna@example.com");
    expect(mail.text).toContain("Sprache der App: de-AT");
    expect(mail.text).toContain("Gerät: Web-Version");
    expect(mail.text).toContain("Konto: keins");
    expect(mail.text).toContain("Wie stelle ich die Portionen auf zwei Personen um?");
    expect(mail.text).toContain("2026-12-04T03:30:00.000Z");
  });

  it("sagt, wenn keine Antwortadresse angegeben ist, und nennt das Konto", () => {
    const mail = contactMail({ ...saved, topic: "privacy", name: "", email: null, platform: "ios", accountId: "konto-1" }, { account: { name: "Nora", email: "nora@example.com" } });
    expect(mail.subject).toBe("FoodTracker – Kontaktformular: Datenschutz");
    expect(mail.text).toContain("Name: –");
    expect(mail.text).toContain("Antwort an: keine Adresse angegeben");
    expect(mail.text).toContain("Gerät: iPhone/iPad");
    expect(mail.text).toContain("Konto: Nora <nora@example.com>");
  });
});

describe("CONTACT_EMAIL", () => {
  it("ist optional und muss eine E-Mail-Adresse sein", () => {
    expect(parseContactEmail(undefined)).toEqual({ ok: true, email: null });
    expect(parseContactEmail("  ")).toEqual({ ok: true, email: null });
    expect(parseContactEmail(" benjamin@example.com ")).toEqual({ ok: true, email: "benjamin@example.com" });
    const bad = parseContactEmail("benjamin(at)example.com");
    expect(bad.ok).toBe(false);
    expect(bad.ok ? "" : bad.problem).toContain("CONTACT_EMAIL");
    expect(bad.ok ? "" : bad.problem).not.toContain("benjamin");
  });
});

interface Sent {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

function fakeMailer(fail?: Error) {
  const sent: Sent[] = [];
  const mailer: Mailer = {
    send: async (m) => {
      if (fail) throw fail;
      sent.push(m);
    },
  };
  return { sent, mailer };
}

function setup(options: { mailer?: Mailer | null; contactEmail?: string | null; limits?: Partial<RequestLimits> } = {}) {
  const app = createApp({
    auth: { appleAudiences: [], googleAudiences: [], adminEmails: ["chefin@example.com"], allowDevLogin: true },
    ai: noAi,
    mailer: options.mailer ?? null,
    contactEmail: options.contactEmail ?? null,
    passwordCost: FAST,
    authLimits: defaultAuthLimits(),
    trustProxy: true,
    limits: options.limits,
  });
  // Wie hinter einem Proxy (TRUST_PROXY): die Adresse fürs Rate-Limit im Header – außer `direct` (eigenes Netz, Dev-Login).
  const call = (method: string, path: string, body?: unknown, extra: { token?: string; ip?: string; direct?: boolean } = {}) =>
    app.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        "X-Device-Id": "device-kontakt-1",
        ...(extra.direct ? {} : { "X-Forwarded-For": extra.ip ?? "203.0.113.7" }),
        ...(extra.token ? { Authorization: `Bearer ${extra.token}` } : {}),
      },
    });
  const account = async (email: string, name: string) => {
    const res = await call("POST", "/api/auth/register", { email, password: "Kaiserschmarrn 2026", name }, { ip: `198.51.100.${email.length}` });
    return ((await res.json()) as { token: string }).token;
  };
  /** Admin über den Dev-Login mit einer Adresse aus ADMIN_EMAILS (Passwort-Konten werden erst mit bestätigter Adresse Admin). */
  const admin = async () => ((await (await call("POST", "/api/auth/dev", { name: "Chefin", email: "chefin@example.com" }, { direct: true })).json()) as { token: string }).token;
  const send = (body: Record<string, unknown>, extra: { token?: string; ip?: string } = {}) =>
    call("POST", "/api/contact", { topic: "question", message: "Wie stelle ich die Portionen auf zwei Personen um?", language: "de", ...body }, extra);
  return { app, call, account, admin, send };
}

describe("POST /api/contact", () => {
  afterEach(() => vi.restoreAllMocks());

  it("nimmt Nachrichten an; im Admin-Bereich liegen sie zum Abholen, nur für Admins", async () => {
    const { call, account, admin: adminToken, send } = setup();
    const res = await send({ name: "Anna", email: "anna@example.com", platform: "android" });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { id: string; createdAt: string };
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);

    expect((await call("GET", "/api/admin/contact")).status).toBe(401);
    const user = await account("nutzer@example.com", "Nutzer");
    expect((await call("GET", "/api/admin/contact", undefined, { token: user })).status).toBe(403);
    const admin = await adminToken();
    const list = (await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()) as Array<Record<string, unknown>>;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: body.id, topic: "question", name: "Anna", email: "anna@example.com", platform: "android", language: "de", account: null });

    expect((await call("DELETE", `/api/admin/contact/${body.id}`, undefined, { token: user })).status).toBe(403);
    expect((await call("DELETE", `/api/admin/contact/${body.id}`, undefined, { token: admin })).status).toBe(204);
    expect((await call("DELETE", `/api/admin/contact/${body.id}`, undefined, { token: admin })).status).toBe(404);
    expect(await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()).toEqual([]);
  });

  it("prüft die Eingaben: Nachricht mit Mindest- und Höchstlänge, gültige Adresse oder keine, bekanntes Thema", async () => {
    const { send } = setup();
    expect((await send({ message: "x".repeat(CONTACT_MESSAGE_MIN_LENGTH - 1) })).status).toBe(400);
    expect((await send({ message: `   ${"kurz"}   ` })).status).toBe(400);
    expect((await send({ message: "x".repeat(CONTACT_MESSAGE_MAX_LENGTH + 1) })).status).toBe(400);
    expect((await send({ email: "anna(at)example.com" })).status).toBe(400);
    expect((await send({ topic: "werbung" })).status).toBe(400);
    expect((await send({ platform: "toaster" })).status).toBe(400);
    expect((await send({ name: "N".repeat(81) })).status).toBe(400);
    expect((await send({ email: "" })).status).toBe(201);
    expect((await send({})).status).toBe(201);
  });

  it("merkt sich das Konto angemeldeter Absender:innen; eine abgelaufene Anmeldung hält nichts auf", async () => {
    const { call, account, admin: adminToken, send } = setup();
    const nora = await account("nora@example.com", "Nora");
    expect((await send({ topic: "privacy", message: "Bitte schickt mir eine Kopie meiner Daten." }, { token: nora })).status).toBe(201);
    expect((await send({ message: "Abgelaufene Sitzung, trotzdem angekommen?" }, { token: "abgelaufen-oder-falsch" })).status).toBe(201);
    const admin = await adminToken();
    const list = (await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()) as Array<{ message: string; account: unknown }>;
    expect(list.find((m) => m.message.startsWith("Bitte schickt"))?.account).toEqual({ name: "Nora", email: "nora@example.com" });
    expect(list.find((m) => m.message.startsWith("Abgelaufene"))?.account).toBeNull();

    // „Meine Daten exportieren“ enthält die eigenen Nachrichten, „Konto löschen“ löscht sie mit.
    const exported = (await (await call("GET", "/api/auth/export", undefined, { token: nora })).json()) as { contact: Array<{ message: string }> };
    expect(exported.contact.map((m) => m.message)).toEqual(["Bitte schickt mir eine Kopie meiner Daten."]);
    expect((await call("DELETE", "/api/auth/me", { password: "Kaiserschmarrn 2026" }, { token: nora })).status).toBe(204);
    const after = (await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()) as Array<{ message: string }>;
    expect(after.map((m) => m.message)).toEqual(["Abgelaufene Sitzung, trotzdem angekommen?"]);
  });

  it("begrenzt Nachrichten je Adresse und insgesamt (429 contact_rate_limited)", async () => {
    const { send } = setup({ limits: { contact: new RateLimiter(2, 60 * 60_000), contactTotal: new RateLimiter(3, 24 * 60 * 60_000) } });
    expect((await send({}, { ip: "203.0.113.10" })).status).toBe(201);
    expect((await send({}, { ip: "203.0.113.10" })).status).toBe(201);
    const limited = await send({}, { ip: "203.0.113.10" });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await limited.json()).toMatchObject({ error: "contact_rate_limited" });
    // Ungültige Eingaben zählen nicht mit.
    expect((await send({ message: "kurz" }, { ip: "203.0.113.11" })).status).toBe(400);
    expect((await send({}, { ip: "203.0.113.11" })).status).toBe(201);
    // Insgesamt höchstens drei am Tag – auch aus vielen Adressen.
    const total = await send({}, { ip: "203.0.113.12" });
    expect(total.status).toBe(429);
    expect(await total.json()).toMatchObject({ error: "contact_rate_limited" });
  });

  it("leitet mit Mail-Dienst und CONTACT_EMAIL per E-Mail weiter und löscht die Nachricht danach auf dem Server", async () => {
    const { sent, mailer } = fakeMailer();
    const { call, admin: adminToken, send } = setup({ mailer, contactEmail: "kontakt@example.org" });
    expect((await send({ name: "Anna", email: "anna@example.com", topic: "feedback", message: "Die Einkaufsliste ist super übersichtlich!" })).status).toBe(201);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ to: "kontakt@example.org", replyTo: "anna@example.com", subject: "FoodTracker – Kontaktformular: Rückmeldung" });
    expect(sent[0]!.text).toContain("Die Einkaufsliste ist super übersichtlich!");
    const admin = await adminToken();
    await vi.waitFor(async () => expect(await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()).toEqual([]));

    // Ohne Antwortadresse keine Reply-To-Zeile.
    expect((await send({ message: "Anonyme Rückmeldung ohne Adresse." })).status).toBe(201);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.replyTo).toBeUndefined();
  });

  it("ohne CONTACT_EMAIL bleibt die Nachricht im Admin-Bereich, auch wenn es einen Mail-Dienst gibt", async () => {
    const { sent, mailer } = fakeMailer();
    const { call, admin: adminToken, send } = setup({ mailer, contactEmail: null });
    expect((await send({})).status).toBe(201);
    const admin = await adminToken();
    expect(await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it("scheitert die Mail, bleibt die Nachricht liegen; ins Protokoll kommen weder Adressen noch Text", async () => {
    const failure = Object.assign(new Error("Invalid login for kontakt@example.org: 535 Authentication failed"), { code: "EAUTH", responseCode: 535 });
    const { mailer } = fakeMailer(failure);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { call, admin: adminToken, send } = setup({ mailer, contactEmail: "kontakt@example.org" });
    expect((await send({ email: "anna@example.com", message: "Geheime Nachricht an den Betreiber." })).status).toBe(201);
    await vi.waitFor(() => expect(errors).toHaveBeenCalled());
    const logged = errors.mock.calls.flat().join(" ");
    expect(logged).toContain("EAUTH");
    expect(logged).not.toContain("@");
    expect(logged).not.toContain("Geheime Nachricht");
    const admin = await adminToken();
    expect(await (await call("GET", "/api/admin/contact", undefined, { token: admin })).json()).toHaveLength(1);
  });

  it("meldet in /api/health, dass es das Kontaktformular gibt", async () => {
    const { call } = setup();
    expect(await (await call("GET", "/api/health")).json()).toMatchObject({ contact: true });
  });
});
