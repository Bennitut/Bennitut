import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp, defaultAuthLimits, type AuthLimits } from "../src/app.js";
import { parseGoogleClients } from "../src/auth/googleClients.js";
import { RateLimiter } from "../src/http/rateLimit.js";
import { openSqlite, type Db } from "../src/storage/db.js";

// „Mit Google anmelden“ (Backlog V3.3): ID-Tokens wie von Google, aber mit einem eigenen Schlüssel signiert – der Server
// prüft sie in diesen Tests mit diesem Schlüssel statt mit den öffentlichen Schlüsseln von Google. Hat die von Google
// bestätigte Adresse schon ein Konto mit Passwort, legt der Server nicht still ein zweites Konto an: Wer das Passwort
// kennt, verknüpft Google mit diesem Konto; wer es nicht kennt, legt bewusst ein eigenes Konto an.

const WEB_ID = "1234-web.apps.googleusercontent.com";
const FAST = { N: 1024, r: 8, p: 1 };
const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});

const { privateKey, publicKey } = await generateKeyPair("RS256");
const googleKeys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256" }] });

interface Claims {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

/** Ein ID-Token, wie es Google nach der Anmeldung ausstellt (Aussteller, Empfänger, Ablauf nach einer Stunde). */
const idToken = (claims: Claims, audience = WEB_ID) =>
  new SignJWT({ email: claims.email, email_verified: claims.email_verified, name: claims.name })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer("https://accounts.google.com")
    .setAudience(audience)
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);

const NORA = { sub: "google-nora", email: "Nora@example.com", email_verified: true, name: "Nora G." };

interface LoginBody {
  token: string;
  user: { id: string; email: string | null; provider: string; name: string };
}

function setup(options: { limits?: Partial<AuthLimits>; db?: Db; webClientId?: string | null; adminEmails?: string[] } = {}) {
  const db = options.db ?? openSqlite(":memory:");
  const webClientId = options.webClientId === undefined ? WEB_ID : options.webClientId;
  const app = createApp({
    db,
    auth: {
      appleAudiences: [],
      googleAudiences: [],
      ...(webClientId ? { googleWebClientId: webClientId } : {}),
      googleKeys,
      adminEmails: options.adminEmails ?? [],
      allowDevLogin: false,
    },
    ai: noAi,
    mailer: null,
    passwordCost: FAST,
    authLimits: { ...defaultAuthLimits(), ...options.limits },
    trustProxy: true,
  });
  const call = (method: string, path: string, body?: unknown, token?: string) =>
    app.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        "X-Device-Id": "device-google-1",
        "X-Forwarded-For": "203.0.113.7",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  const google = async (claims: Claims, extra: { password?: string; separate?: boolean } = {}) =>
    call("POST", "/api/auth/google", { idToken: await idToken(claims), ...extra });
  const register = async (email: string, password: string) => (await (await call("POST", "/api/auth/register", { email, password })).json()) as LoginBody;
  const userCount = async () => Number((await db.get<{ n: number }>("SELECT COUNT(*) AS n FROM users"))!.n);
  return { db, call, google, register, userCount };
}

describe("Mit Google anmelden", () => {
  it("legt beim ersten Mal ein Konto an und meldet danach dasselbe Konto an", async () => {
    const { google } = setup();
    const first = await google(NORA);
    expect(first.status).toBe(200);
    const body = (await first.json()) as LoginBody;
    expect(body.user).toMatchObject({ provider: "google", email: "nora@example.com", name: "Nora G." });
    const again = (await (await google(NORA)).json()) as LoginBody;
    expect(again.user.id).toBe(body.user.id);
    expect(again.token).not.toBe(body.token);
  });

  it("nimmt nur Tokens für die eigene Client-ID an", async () => {
    const { call } = setup();
    const res = await call("POST", "/api/auth/google", { idToken: await idToken(NORA, "fremde-app.apps.googleusercontent.com") });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "auth_invalid_token" });
  });

  it("ist ohne Client-ID aus und sagt der App, welche Client-ID die Web-Version nimmt", async () => {
    const off = setup({ webClientId: null });
    expect((await off.google(NORA)).status).toBe(501);
    const offConfig = (await (await off.call("GET", "/api/auth/config")).json()) as Record<string, unknown>;
    expect(offConfig.google).toBe(false);
    expect(offConfig).not.toHaveProperty("googleWebClientId");
    const on = setup();
    expect(await (await on.call("GET", "/api/auth/config")).json()).toMatchObject({ google: true, googleWebClientId: WEB_ID });
  });
});

describe("Google und ein Konto mit Passwort zur selben Adresse", () => {
  it("legt nicht still ein zweites Konto an, sondern fragt nach dem Passwort", async () => {
    const { google, register, userCount } = setup();
    await register("nora@example.com", "Kaiserschmarrn!");
    const res = await google(NORA);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "auth_link_required", email: "nora@example.com" });
    expect(await userCount()).toBe(1);
  });

  it("verknüpft Google mit dem Konto, wenn das Passwort stimmt – danach ohne Passwort", async () => {
    const { google, register, userCount } = setup();
    const account = await register("nora@example.com", "Kaiserschmarrn!");
    const linked = await google(NORA, { password: "Kaiserschmarrn!" });
    expect(linked.status).toBe(200);
    expect(((await linked.json()) as LoginBody).user).toMatchObject({ id: account.user.id, provider: "password", email: "nora@example.com" });
    const later = await google(NORA);
    expect(later.status).toBe(200);
    expect(((await later.json()) as LoginBody).user.id).toBe(account.user.id);
    expect(await userCount()).toBe(1);
  });

  it("bestätigt mit dem Verknüpfen die Adresse – ADMIN_EMAILS gilt dann auch für das Konto mit Passwort", async () => {
    const { call, google, register } = setup({ adminEmails: ["nora@example.com"] });
    const account = await register("nora@example.com", "Kaiserschmarrn!");
    // Ohne bestätigte Adresse wird ein Konto mit Passwort nicht Admin – sonst könnte sich jede:r so registrieren.
    expect(account.user).toMatchObject({ role: "user" });
    const linked = (await (await google(NORA, { password: "Kaiserschmarrn!" })).json()) as LoginBody;
    expect(linked.user).toMatchObject({ id: account.user.id, role: "admin" });
    expect(await (await call("POST", "/api/auth/login", { email: "nora@example.com", password: "Kaiserschmarrn!" })).json()).toMatchObject({
      user: { role: "admin" },
    });
  });

  it("verknüpft mit falschem Passwort nicht und sperrt nach zu vielen Fehlversuchen", async () => {
    const { google, register } = setup({ limits: { failures: new RateLimiter(2, 15 * 60_000) } });
    await register("nora@example.com", "Kaiserschmarrn!");
    const wrong = await google(NORA, { password: "Palatschinken!" });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "auth_invalid_credentials" });
    expect((await google(NORA)).status).toBe(409);
    expect((await google(NORA, { password: "Germknödel!!" })).status).toBe(401);
    // Zwei Fehlversuche für diese Adresse: Auch das richtige Passwort wartet jetzt, wie bei der Anmeldung mit Passwort.
    const blocked = await google(NORA, { password: "Kaiserschmarrn!" });
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: "auth_rate_limited" });
  });

  it("legt auf Wunsch ein eigenes Konto nur für Google an, das danach erhalten bleibt", async () => {
    const { google, register, userCount } = setup();
    const account = await register("nora@example.com", "Kaiserschmarrn!");
    const separate = await google(NORA, { separate: true });
    expect(separate.status).toBe(200);
    const own = ((await separate.json()) as LoginBody).user;
    expect(own).toMatchObject({ provider: "google", email: "nora@example.com" });
    expect(own.id).not.toBe(account.user.id);
    expect(((await (await google(NORA)).json()) as LoginBody).user.id).toBe(own.id);
    expect(await userCount()).toBe(2);
  });

  it("nimmt nicht Passwort und eigenes Konto zugleich", async () => {
    const { google, register } = setup();
    await register("nora@example.com", "Kaiserschmarrn!");
    expect((await google(NORA, { password: "Kaiserschmarrn!", separate: true })).status).toBe(400);
  });

  it("fragt ohne von Google bestätigte Adresse nicht nach dem fremden Konto", async () => {
    const { google, register } = setup();
    await register("nora@example.com", "Kaiserschmarrn!");
    const res = await google({ ...NORA, sub: "google-unbestaetigt", email_verified: false });
    expect(res.status).toBe(200);
    expect(((await res.json()) as LoginBody).user).toMatchObject({ provider: "google", email: null });
  });

  it("führt die Verknüpfung in „Meine Daten exportieren“ auf und löscht sie mit dem Konto", async () => {
    const { db, call, google, register } = setup();
    const account = await register("nora@example.com", "Kaiserschmarrn!");
    await google(NORA, { password: "Kaiserschmarrn!" });
    const exported = (await (await call("GET", "/api/auth/export", undefined, account.token)).json()) as { account: Record<string, unknown> };
    expect(exported.account.linkedLogins).toEqual([{ provider: "google", sub: "google-nora", linkedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) }]);
    expect((await call("DELETE", "/api/auth/me", { password: "Kaiserschmarrn!" }, account.token)).status).toBe(204);
    expect(await db.all("SELECT * FROM user_logins")).toEqual([]);
    // Ohne das alte Konto ist Google wieder eine ganz neue Anmeldung.
    const fresh = await google(NORA);
    expect(fresh.status).toBe(200);
    expect(((await fresh.json()) as LoginBody).user).toMatchObject({ provider: "google" });
  });
});

describe("Client-IDs aus server/.env (GOOGLE_WEB_CLIENT_ID, GOOGLE_CLIENT_IDS)", () => {
  const ID = "123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com";

  it("liest die Client-ID für den Browser und weitere Client-IDs, ohne Leerzeichen", () => {
    expect(parseGoogleClients(undefined, undefined)).toEqual({ otherClientIds: [] });
    expect(parseGoogleClients("  ", " , ")).toEqual({ otherClientIds: [] });
    expect(parseGoogleClients(` ${ID} `, "1-ios.apps.googleusercontent.com, 2-android.apps.googleusercontent.com")).toEqual({
      webClientId: ID,
      otherClientIds: ["1-ios.apps.googleusercontent.com", "2-android.apps.googleusercontent.com"],
    });
  });

  it("gibt den Clientschlüssel nicht als Client-ID an die App weiter – er ist geheim", () => {
    // Google zeigt beim Anlegen Client-ID und Clientschlüssel („GOCSPX-…“) nebeneinander; die Web-Client-ID bekommt jede
    // App über /api/auth/config.
    expect(parseGoogleClients("GOCSPX-geheim123", undefined)).toEqual({ otherClientIds: [], problem: "secret" });
  });

  it("nimmt eine Client-ID in ungewohnter Form trotzdem, meldet sie aber", () => {
    expect(parseGoogleClients("meine-client-id", undefined)).toEqual({ webClientId: "meine-client-id", otherClientIds: [], problem: "format" });
  });
});
