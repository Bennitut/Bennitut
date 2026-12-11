// Ende-zu-Ende-Test für „Mit Google anmelden“ im Browser (Backlog V3.3 Teil 2): headless Chromium über Playwright, echter
// Server mit leerer Datenbank in einem Temp-Ordner, nachgebautes Google.
//
//   - Das Skript von Google (https://accounts.google.com/gsi/client) beantwortet Playwright mit einem Nachbau, der wie
//     google.accounts.id einen Knopf zeigt und nach dem Klick ein ID-Token an die Seite gibt. Ins Internet geht nichts.
//   - Die ID-Tokens signiert dieser Test mit einem eigenen RSA-Schlüssel. Der Server prüft sie wie im Betrieb und holt
//     die Schlüssel dafür von https://www.googleapis.com/oauth2/v3/certs – darauf antwortet hier ein Vorlademodul
//     (NODE_OPTIONS --import), das nur diese eine Adresse umbiegt. Am Server selbst ändert sich nichts.
//
// Abläufe:
//   1. Vor dem Tippen keine einzige Anfrage an Google (überhaupt keine außerhalb des Testrechners). Lädt das Skript
//      nicht (Werbeblocker), kommt eine Meldung; beim nächsten Tippen ein neuer Versuch, dann der Knopf von Google.
//   2. Neue Google-Adresse: neues Konto, angemeldet „über Google“.
//   3. Adresse mit Konto mit Passwort: Frage nach dem Passwort statt eines zweiten Kontos; falsches Passwort meldet
//      einen Fehler, das richtige verknüpft und meldet im Konto mit Passwort an. Abmelden, Google noch einmal: ohne
//      Frage im selben Konto.
//   4. „Eigenes Konto nur für Google anlegen“: ein zweites Konto neben dem mit Passwort.
//
//   npm run web:google               # baut die Web-Version für diesen Server (dist-google/) und spielt alles durch
//   npm run web:google -- --no-build # mit dem vorhandenen dist-google/
//
// Braucht Playwright (wie web-smoke.cjs). Schlägt fehl (Exit-Code 1), sobald ein Schritt nicht klappt oder eine Seite
// einen JavaScript-Fehler wirft.
const { Buffer } = require("node:buffer");
const { spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const APP = path.resolve(__dirname, "..");
const SERVER = path.resolve(APP, "../server");
const DIST = path.join(APP, "dist-google");
const PORT = Number(process.env.E2E_SERVER_PORT ?? 3921);
const API = `http://127.0.0.1:${PORT}`;
const CLIENT_ID = "e2e-nachtschicht.apps.googleusercontent.com";
const GSI = "https://accounts.google.com/gsi/client";
const CERTS = "https://www.googleapis.com/oauth2/v3/certs";
/** Schlüssel unter dem die App die Anmeldung im Browser speichert (lib/session.ts, SESSION_KEY). */
const SESSION_KEY = "foodtracker.session.v1";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };

// Eigener Schlüssel statt der Schlüssel von Google – nur für diesen Test, der private Teil verlässt das Skript nicht.
const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const JWK = { ...keys.publicKey.export({ format: "jwk" }), kid: "e2e-nachtschicht-1", alg: "RS256", use: "sig" };

/** ID-Token, wie Google es nach dem Tippen auf seinen Knopf an die Seite gibt (JWT mit RS256). */
function googleToken({ sub, email, name }) {
  const now = Math.floor(Date.now() / 1000);
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const head = part({ alg: "RS256", kid: JWK.kid, typ: "JWT" });
  const body = part({ iss: "https://accounts.google.com", aud: CLIENT_ID, azp: CLIENT_ID, sub, email, email_verified: true, name, iat: now, exp: now + 3600 });
  const signature = crypto.createSign("RSA-SHA256").update(`${head}.${body}`).sign(keys.privateKey).toString("base64url");
  return `${head}.${body}.${signature}`;
}

/** Nachbau von google.accounts.id: merkt sich initialize, zeigt einen Knopf und gibt beim Klick window.__nextGoogleToken. */
const FAKE_GSI = `
window.__gsiLoads = (window.__gsiLoads || 0) + 1;
window.__gsiConfigs = window.__gsiConfigs || [];
window.google = { accounts: { id: {
  initialize: function (config) {
    window.__gsiConfigs.push({ client_id: config.client_id, ux_mode: config.ux_mode, auto_select: config.auto_select });
    window.__gsiCallback = config.callback;
  },
  renderButton: function (parent, options) {
    var button = document.createElement("button");
    button.textContent = "Google-Nachbau: Anmelden";
    button.setAttribute("data-locale", options.locale || "");
    button.onclick = function () { window.__gsiCallback({ credential: window.__nextGoogleToken, select_by: "btn" }); };
    parent.appendChild(button);
  },
} } };
`;

function build() {
  console.log(`Baue die Web-Version für ${API} …`);
  // --clear: sonst übernimmt Metro EXPO_PUBLIC_API_URL aus dem Zwischenspeicher nicht (siehe BACKLOG.md).
  const result = spawnSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", "dist-google"], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API, EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: "" },
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error("expo export ist fehlgeschlagen");
}

/** Statische Auslieferung von dist-google/ wie `npx expo serve`: unbekannte Pfade bekommen index.html. */
function serveDist() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let file = path.join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function startServer(dataDir) {
  // Vorlademodul: Nur die Adresse mit den Schlüsseln von Google antwortet mit dem Schlüssel dieses Tests.
  const preload = path.join(dataDir, "google-certs.mjs");
  fs.writeFileSync(
    preload,
    `const certs = ${JSON.stringify(JSON.stringify({ keys: [JWK] }))};\n` +
      "const original = globalThis.fetch;\n" +
      "globalThis.fetch = (input, init) => {\n" +
      "  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;\n" +
      `  if (url === ${JSON.stringify(CERTS)}) return Promise.resolve(new Response(certs, { status: 200, headers: { 'content-type': 'application/json' } }));\n` +
      "  return original(input, init);\n" +
      "};\n",
  );
  const child = spawn(process.execPath, [path.join(SERVER, "node_modules/tsx/dist/cli.mjs"), "src/index.ts"], {
    cwd: SERVER,
    env: {
      ...process.env,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${pathToFileURL(preload).href}`.trim(),
      PORT: String(PORT),
      // Eigene, leere Datenbank und eigene Ordner – nie die echten (server/data/, DATABASE_URL oder S3_* aus server/.env).
      DATABASE_FILE: path.join(dataDir, "foodtracker.db"),
      DATABASE_URL: "",
      USERS_FILE: path.join(dataDir, "users.json"),
      COMMUNITY_FILE: path.join(dataDir, "community.json"),
      FEEDBACK_FILE: path.join(dataDir, "feedback.json"),
      OVERRIDES_FILE: path.join(dataDir, "overrides.json"),
      DIARY_DIR: path.join(dataDir, "diary"),
      PHOTOS_DIR: path.join(dataDir, "photos"),
      S3_ENDPOINT: "",
      S3_BUCKET: "",
      GOOGLE_WEB_CLIENT_ID: CLIENT_ID,
      GOOGLE_CLIENT_IDS: "",
      APPLE_BUNDLE_IDS: "",
      // Ohne Mail-Dienst (kein „Passwort vergessen?“), ohne Dev-Login, ohne KI, ohne Proxy.
      SMTP_HOST: "",
      ALLOW_DEV_LOGIN: "",
      TRUST_PROXY: "",
      NODE_ENV: "",
      ANTHROPIC_API_KEY: "",
      OLLAMA_URL: "http://127.0.0.1:9",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error(`Server beendet:\n${log}`);
    try {
      const res = await fetch(`${API}/api/auth/config`);
      if (res.ok) return { child, log: () => log, config: await res.json() };
    } catch {
      // startet noch
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`Server antwortet nicht:\n${log}`);
}

/** Konto mit E-Mail und Passwort direkt beim Server (das Registrieren im Browser prüft web-account.cjs). */
async function register(email, password, name) {
  const res = await fetch(`${API}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, name }) });
  if (!res.ok) throw new Error(`Registrieren ${email}: HTTP ${res.status}`);
  return (await res.json()).user;
}

async function main() {
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch {
    console.error("Playwright fehlt: npm install --no-save playwright && npx playwright install chromium");
    process.exit(2);
  }
  if (!process.argv.includes("--no-build")) build();
  if (!fs.existsSync(path.join(DIST, "index.html"))) {
    console.error("Kein dist-google/ – ohne --no-build starten");
    process.exit(2);
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodtracker-google-"));
  const api = await startServer(dataDir);
  const web = await serveDist();
  const site = `http://127.0.0.1:${web.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  const page = await context.newPage();
  const failures = [];
  const step = (text) => console.log(`✓ ${text}`);
  page.on("pageerror", (e) => failures.push(`JavaScript-Fehler: ${e.message}`));
  // Erwartete Fehlerantworten (409 Frage nach dem Passwort, 401 falsches Passwort, das gesperrte Skript) meldet Chromium
  // als „Failed to load resource“.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && failures.push(`Konsole: ${m.text()}`));

  // Jede Anfrage, die den Testrechner verlässt, und jede an Google.
  const outside = [];
  page.on("request", (r) => {
    const { hostname } = new URL(r.url());
    if (hostname !== "127.0.0.1" && hostname !== "localhost") outside.push(r.url());
  });
  let blockGoogle = true;
  await context.route(`${GSI}*`, (route) => (blockGoogle ? route.abort("blockedbyclient") : route.fulfill({ status: 200, contentType: "text/javascript", body: FAKE_GSI })));

  const ourButton = () => page.getByRole("button", { name: /Mit Google anmelden/ });
  const googleButton = () => page.getByRole("button", { name: "Google-Nachbau: Anmelden", exact: true });
  const see = async (text, what, timeout = 10_000) => {
    try {
      await page.getByText(text, { exact: false }).first().waitFor({ timeout });
    } catch {
      throw new Error(`${what}: „${text}“ nicht gefunden`);
    }
  };
  /** Angemeldetes Konto laut gespeicherter Anmeldung im Browser. */
  const session = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), SESSION_KEY);
  const openLogin = async () => {
    await page.goto(`${site}/login`);
    await ourButton().waitFor({ timeout: 20_000 });
  };
  /** Vom Profil (abgemeldet) zur Anmeldung – ohne die Seite neu zu laden, das Skript von Google ist also schon da. */
  const signInWithGoogle = async (identity) => {
    await page.getByRole("button", { name: "Anmelden oder registrieren", exact: true }).click();
    await ourButton().waitFor({ timeout: 10_000 });
    await ourButton().click();
    await googleButton().waitFor({ timeout: 10_000 });
    await page.evaluate((token) => (window.__nextGoogleToken = token), googleToken(identity));
    await googleButton().click();
  };
  const signedInAs = async (name, what) => {
    await see(`Angemeldet als ${name}`, what);
    return session();
  };
  const signOut = async () => {
    await page.getByRole("button", { name: "Abmelden", exact: true }).first().click();
    await see("Nicht angemeldet", "Abmelden");
  };

  try {
    if (api.config.google !== true || api.config.googleWebClientId !== CLIENT_ID) throw new Error(`/api/auth/config: ${JSON.stringify(api.config)}`);

    // 1. Nichts von Google vor dem Tippen; gesperrtes Skript, dann neuer Versuch.
    await openLogin();
    // Das Tippen ist die Einwilligung ins Laden (Datenschutzerklärung B2): vorher steht da, was dabei passiert.
    await see("Erst wenn du tippst, lädt die App das Anmeldefenster von Google. Google erfährt dabei deine IP-Adresse.", "Hinweis unter dem Knopf");
    if (!(await page.getByRole("link", { name: "Datenschutzerklärung", exact: true }).count())) failures.push("Hinweis unter dem Knopf ohne Link zur Datenschutzerklärung");
    await page.waitForTimeout(1500);
    if (outside.length) failures.push(`Anfragen nach draußen vor dem Tippen: ${outside.join(", ")}`);
    step("Anmeldeseite mit „Mit Google anmelden“, vorher keine Anfrage an Google oder sonst nach draußen");

    await ourButton().click();
    await see("Google lässt sich gerade nicht laden.", "Gesperrtes Skript");
    if (await googleButton().count()) failures.push("Knopf von Google trotz gesperrtem Skript");
    step("Skript von Google gesperrt (wie mit Werbeblocker): Meldung statt Fehler");

    blockGoogle = false;
    await ourButton().click();
    await googleButton().waitFor({ timeout: 10_000 });
    await see("Weiter mit dem Knopf von Google:", "Zweiter Schritt");
    const gsi = await page.evaluate(() => ({ loads: window.__gsiLoads, configs: window.__gsiConfigs }));
    const locale = await googleButton().getAttribute("data-locale");
    if (gsi.loads !== 1 || gsi.configs.length !== 1) failures.push(`Skript bzw. initialize mehrfach: ${JSON.stringify(gsi)}`);
    const config = gsi.configs[0] ?? {};
    if (config.client_id !== CLIENT_ID || config.ux_mode !== "popup" || config.auto_select !== false) failures.push(`initialize: ${JSON.stringify(config)}`);
    if (locale !== "de") failures.push(`Sprache des Knopfs von Google: ${locale}`);
    const toGoogle = outside.filter((u) => !u.startsWith(GSI));
    if (toGoogle.length) failures.push(`Andere Anfragen nach draußen: ${toGoogle.join(", ")}`);
    step("Neuer Versuch: Skript von Google genau einmal geladen, Client-ID vom Server, Popup ohne automatische Anmeldung, Knopf auf Deutsch");

    // 2. Neue Google-Adresse: neues Konto.
    await page.evaluate((token) => (window.__nextGoogleToken = token), googleToken({ sub: "g-gerda", email: "gerda@example.org", name: "Gerda Google" }));
    await googleButton().click();
    const gerda = await signedInAs("Gerda Google", "Neues Konto mit Google");
    await see("über Google", "Anmeldeart im Profil");
    if (gerda?.user?.provider !== "google" || gerda.user.email !== "gerda@example.org") failures.push(`Konto mit Google: ${JSON.stringify(gerda?.user)}`);
    step("Neue Google-Adresse: neues Konto, angemeldet über Google");
    await signOut();

    // 3. Adresse mit Konto mit Passwort: verknüpfen statt zweites Konto.
    const anna = await register("anna@example.org", "Annas langes Passwort", "Anna");
    await signInWithGoogle({ sub: "g-anna", email: "anna@example.org", name: "Anna bei Google" });
    await see("Google mit deinem Konto verknüpfen", "Frage nach dem Passwort");
    await see("Zu anna@example.org gibt es schon ein Konto mit Passwort.", "Adresse in der Frage");
    const password = page.getByLabel("Passwort", { exact: true }).last();
    await password.fill("falsches Passwort 123");
    await page.getByRole("button", { name: "Verknüpfen und anmelden", exact: true }).click();
    await see("E-Mail-Adresse oder Passwort stimmt nicht.", "Falsches Passwort");
    if (await session()) failures.push("Nach falschem Passwort angemeldet");
    step("Konto mit Passwort zur Adresse: Frage nach dem Passwort statt eines zweiten Kontos, falsches Passwort abgelehnt");

    await password.fill("Annas langes Passwort");
    await page.getByRole("button", { name: "Verknüpfen und anmelden", exact: true }).click();
    const linked = await signedInAs("Anna", "Verknüpft");
    if (linked?.user?.id !== anna.id) failures.push(`Verknüpft, aber anderes Konto: ${linked?.user?.id} statt ${anna.id}`);
    step("Richtiges Passwort: Google verknüpft, angemeldet im Konto mit Passwort");

    await signOut();
    await signInWithGoogle({ sub: "g-anna", email: "anna@example.org", name: "Anna bei Google" });
    const again = await signedInAs("Anna", "Google nach dem Verknüpfen");
    if (again?.user?.id !== anna.id) failures.push(`Zweite Anmeldung mit Google in anderem Konto: ${again?.user?.id}`);
    step("Abmelden und Google noch einmal: ohne Frage im selben Konto");
    await signOut();

    // 4. Eigenes Konto nur für Google.
    const carla = await register("carla@example.org", "Carlas langes Passwort", "Carla");
    await signInWithGoogle({ sub: "g-carla", email: "carla@example.org", name: "Carla bei Google" });
    await see("Google mit deinem Konto verknüpfen", "Frage nach dem Passwort (Carla)");
    await page.getByRole("button", { name: "Eigenes Konto nur für Google anlegen", exact: true }).click();
    const separate = await signedInAs("Carla bei Google", "Eigenes Konto");
    if (!separate?.user?.id || separate.user.id === carla.id || separate.user.provider !== "google") failures.push(`Eigenes Konto: ${JSON.stringify(separate?.user)} (Passwort-Konto ${carla.id})`);
    step("„Eigenes Konto nur für Google anlegen“: zweites Konto neben dem mit Passwort");

    // Alles seit dem ersten Tippen auf derselben Seite: Skript einmal geladen, Google einmal eingerichtet – die Antwort
    // ging trotzdem jedes Mal an die gerade offene Anmeldeseite.
    const total = await page.evaluate(() => ({ loads: window.__gsiLoads, configs: window.__gsiConfigs.length }));
    if (total.loads !== 1 || total.configs !== 1) failures.push(`Skript von Google ${total.loads}-mal geladen, ${total.configs}-mal eingerichtet`);
    step("Auf derselben Seite: Skript von Google einmal geladen und eingerichtet, jede Anmeldeseite bekam ihre Antwort");
  } catch (e) {
    failures.push(e.message);
    await page.screenshot({ path: path.join(os.tmpdir(), "foodtracker-google-fehler.png") }).catch(() => {});
  } finally {
    await browser.close();
    web.close();
    api.child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures.length) {
    console.error(`\n${failures.length} Problem(e):\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log("\nAnmeldung mit Google im Browser: alles in Ordnung.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
