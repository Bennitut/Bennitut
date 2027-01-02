// Rauchtest der Karte „🏠 Haushalt“ im Profil (Backlog V5.8 Teil 3) im Browser (headless Chromium über Playwright)
// mit echtem Server und zwei Konten – Anna hell, Ben dunkel:
//
//   1. Anna registriert sich: Ohne Einwilligung in den Abgleich sagt die Karte, dass sie die braucht (die Frage steht
//      oben, kein zweiter Knopf); nach „Ja, abgleichen“ legt sie den Haushalt an und lädt ein – Code, „Code kopieren“
//      und „Einladung teilen“ (ohne Teilen-Menü im Browser in die Zwischenablage), offene Einladung in der Liste,
//      zurückziehen (Code und Einladung weg) und neu einladen.
//   2. Ben sagt oben erst Nein, schaltet den Abgleich über die Karte ein, tippt einen falschen Code, dann den richtigen
//      klein und mit Leerzeichen, wählt „Mitnehmen“ und tritt bei: Er sieht Anna als Verwaltung, selbst nichts zum
//      Einladen oder Entfernen.
//   3. Anna sieht Ben, bricht „Entfernen“ in der Rückfrage ab, übergibt die Verwaltung; Ben entfernt Anna; Annas alter
//      Code gilt nicht mehr; Ben verlässt den Haushalt als letztes Mitglied (Rückfrage sagt, dass er gelöscht wird).
//   Dazu Kontrast nach WCAG AA in beiden Schemata und keine JavaScript-Fehler.
//
//   npm run web:household                  # baut die Web-Version für diesen Server (dist-household/) und spielt alles durch
//   npm run web:household -- --no-build    # mit dem vorhandenen dist-household/
//   npm run web:household -- --screens ../reports/screens/2027-01-02 --first 61   # dazu Screenshots für den Tagesbericht
//
// Der Server läuft auf Port 3923 (E2E_SERVER_PORT) mit leerer Datenbank in einem Temp-Ordner – nie mit der echten.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { contrastScan } = require("./contrast-scan.cjs");

const APP = path.resolve(__dirname, "..");
const SERVER = path.resolve(APP, "../server");
const DIST = path.join(APP, "dist-household");
const PORT = Number(process.env.E2E_SERVER_PORT ?? 3923);
const API = `http://127.0.0.1:${PORT}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
const CODE = /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/;

function build() {
  console.log(`Baue die Web-Version für ${API} …`);
  // --clear: sonst übernimmt Metro EXPO_PUBLIC_API_URL aus dem Zwischenspeicher nicht (siehe BACKLOG.md).
  const result = spawnSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", "dist-household"], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API },
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error("expo export ist fehlgeschlagen");
}

/** Statische Auslieferung von dist-household/ wie `npx expo serve`: unbekannte Pfade bekommen index.html. */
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
  const child = spawn(process.execPath, [path.join(SERVER, "node_modules/tsx/dist/cli.mjs"), "src/index.ts"], {
    cwd: SERVER,
    env: {
      ...process.env,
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
      // Keine KI, kein Proxy, kein Mail-Dienst, kein Dev-Login.
      ANTHROPIC_API_KEY: "",
      AI_PROVIDER: "",
      OLLAMA_URL: "http://127.0.0.1:9",
      TRUST_PROXY: "",
      SMTP_HOST: "",
      ALLOW_DEV_LOGIN: "",
      NODE_ENV: "",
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
      if (res.ok) return { child, log: () => log };
    } catch {
      // startet noch
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`Server antwortet nicht:\n${log}`);
}

const argValue = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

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
    console.error("Kein dist-household/ – ohne --no-build starten");
    process.exit(2);
  }
  const screens = argValue("--screens");
  let shotNumber = Number(argValue("--first") ?? 1);
  if (screens) fs.mkdirSync(screens, { recursive: true });

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodtracker-household-"));
  const api = await startServer(dataDir);
  const web = await serveDist();
  const site = `http://127.0.0.1:${web.address().port}`;
  const browser = await chromium.launch();
  const failures = [];
  const step = (text) => console.log(`✓ ${text}`);

  /** Eine Person in einem eigenen Browser: eigene Daten, eigenes Schema, Rückfragen werden mitgeschrieben. */
  const person = async (name, scheme) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", colorScheme: scheme });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: site });
    // Wie auf den meisten Rechnern: ohne Teilen-Menü des Browsers – dann kommt die Einladung in die Zwischenablage.
    await context.addInitScript(() => {
      try {
        delete Navigator.prototype.share;
      } catch {
        // gibt es nicht
      }
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => failures.push(`${name}: JavaScript-Fehler: ${e.message}`));
    // Erwartete Fehlerantworten (falscher Code) meldet Chromium als „Failed to load resource“.
    page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && failures.push(`${name}: Konsole: ${m.text()}`));
    const dialogs = [];
    let answer = "accept";
    page.on("dialog", async (dialog) => {
      dialogs.push(dialog.message());
      await (answer === "accept" ? dialog.accept() : dialog.dismiss());
    });
    const button = (label) => page.getByRole("button", { name: label, exact: true });
    const see = async (text, what) => {
      try {
        await page.getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 });
      } catch {
        throw new Error(`${name}, ${what}: „${text}“ nicht gefunden`);
      }
    };
    const gone = async (text, what) => {
      try {
        await page.getByText(text, { exact: false }).first().waitFor({ state: "detached", timeout: 10_000 });
      } catch {
        throw new Error(`${name}, ${what}: „${text}“ steht noch da`);
      }
    };
    const none = async (label, what) => {
      if ((await button(label).count()) > 0) throw new Error(`${name}, ${what}: Knopf „${label}“ da`);
    };
    const profile = async () => {
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await page.getByText("Haushalt", { exact: true }).first().waitFor({ timeout: 10_000 });
    };
    const register = async () => {
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await button("Anmelden oder registrieren").click();
      await page.waitForURL(/\/login$/);
      await button("Registrieren").click();
      await page.getByLabel("Name (optional)", { exact: true }).fill(name);
      await page.getByLabel("E-Mail", { exact: true }).fill(`${name.toLowerCase()}@example.org`);
      await page.getByLabel("Passwort", { exact: true }).fill(`${name} kocht gern Linsen`);
      await button("Konto anlegen").click();
      await see(`Angemeldet als ${name}`, "nach der Registrierung");
    };
    /** Kontrast der Seite im eigenen Schema und – mit --screens – ein Bild der Karte. */
    const look = async (what) => {
      const result = await page.evaluate(contrastScan);
      if (result.scheme !== scheme) failures.push(`${name}, ${what}: Schema ${result.scheme} statt ${scheme}`);
      for (const low of result.low) failures.push(`${name}, ${what}: Kontrast ${low}`);
      if (screens) {
        // Die Karte oben im Bild (Kopfzeile „Haushalt“ mit etwas Rand darüber).
        await page.getByText("Haushalt", { exact: true }).first().evaluate((el) => {
          el.scrollIntoView({ block: "start" });
          window.scrollBy(0, -24);
        });
        const file = path.join(screens, `${shotNumber++}-haushalt-${what}-${scheme === "dark" ? "dunkel" : "hell"}.jpg`);
        await page.screenshot({ path: file, type: "jpeg", quality: 75 });
        console.log(`  Bild: ${path.relative(process.cwd(), file)}`);
      }
    };
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    return { name, page, dialogs, button, see, gone, none, profile, register, look, clipboard, answer: (a) => (answer = a), close: () => context.close() };
  };

  try {
    step(`Server mit leerer Datenbank auf Port ${PORT}`);
    const health = await (await fetch(`${API}/api/health`)).json();
    if (!health.household || health.household.maxMembers !== 10) throw new Error(`/api/health ohne Haushalt: ${JSON.stringify(health.household)}`);

    // 1. Anna legt den Haushalt an und lädt ein.
    const anna = await person("Anna", "light");
    await anna.register();
    await anna.see("Ein Haushalt teilt Plan, Einkaufsliste und Vorrat über den Abgleich mit dem Konto", "ohne Einwilligung");
    await anna.see("Mit deinem Konto abgleichen?", "Frage oben im Profil");
    await anna.none("Abgleich einschalten", "Frage steht schon oben");
    await anna.none("🏠 Haushalt anlegen", "ohne Einwilligung");
    await anna.button("🔄 Ja, abgleichen").click();
    await anna.button("🏠 Haushalt anlegen").waitFor({ timeout: 15_000 });
    await anna.see("Die anderen im Haushalt sehen deinen Namen", "vor dem Anlegen");
    step("Anna: ohne Einwilligung nur der Hinweis (die Frage steht oben), danach „Haushalt anlegen“");
    await anna.button("🏠 Haushalt anlegen").click();
    await anna.see("Dein Haushalt ist angelegt.", "nach dem Anlegen");
    await anna.see("Mitglieder (1 von 10)", "nach dem Anlegen");
    await anna.see("Anna (du)", "nach dem Anlegen");
    await anna.see("Noch bist du allein in deinem Haushalt.", "nach dem Anlegen");
    await anna.button("＋ Jemanden einladen").click();
    await anna.see("Diesen Code siehst du nur jetzt.", "neue Einladung");
    const first = (await anna.page.getByText(CODE).first().textContent())?.trim() ?? "";
    if (!CODE.test(first)) throw new Error(`Anna: Einladungscode „${first}“`);
    await anna.see("Offene Einladungen", "neue Einladung");
    await anna.button("📋 Code kopieren").click();
    await anna.see("Code kopiert.", "Code kopieren");
    if ((await anna.clipboard()) !== first) throw new Error(`Anna: in der Zwischenablage „${await anna.clipboard()}“ statt des Codes`);
    await anna.button("📤 Einladung teilen").click();
    await anna.see("Einladung kopiert – füge sie in eine Nachricht ein.", "Einladung teilen ohne Teilen-Menü");
    const invitation = await anna.clipboard();
    if (!invitation.includes(first) || !invitation.includes("„Mit Code beitreten“")) throw new Error(`Anna: geteilte Einladung „${invitation}“`);
    // Zurückziehen: Der Code verschwindet samt Einladung; eine neue bekommt einen neuen Code.
    await anna.page.getByRole("button", { name: /^Einladung vom .+ zurückziehen$/ }).click();
    await anna.see("Die Einladung gilt nicht mehr.", "Einladung zurückgezogen");
    await anna.gone(first, "Code der zurückgezogenen Einladung");
    await anna.gone("Offene Einladungen", "Einladung zurückgezogen");
    await anna.button("＋ Jemanden einladen").click();
    await anna.see("Diesen Code siehst du nur jetzt.", "zweite Einladung");
    const code = (await anna.page.getByText(CODE).first().textContent())?.trim() ?? "";
    if (!CODE.test(code) || code === first) throw new Error(`Anna: zweiter Einladungscode „${code}“`);
    await anna.look("einladen");
    step(`Anna: Haushalt angelegt, eingeladen: Code kopiert, Einladung geteilt (Zwischenablage), zurückgezogen, neu eingeladen`);

    // 2. Ben tritt bei.
    const ben = await person("Ben", "dark");
    await ben.register();
    await ben.see("Mit deinem Konto abgleichen?", "Frage oben im Profil");
    await ben.button("Nein, nicht abgleichen").click();
    await ben.button("Abgleich einschalten").waitFor({ timeout: 15_000 });
    await ben.button("Abgleich einschalten").click();
    await ben.button("🔄 Ja, abgleichen").click();
    await ben.button("🔑 Mit Code beitreten").waitFor({ timeout: 15_000 });
    await ben.button("🔑 Mit Code beitreten").click();
    const field = ben.page.getByLabel("Einladungscode", { exact: true });
    await field.fill("ABC");
    await ben.button("Beitreten").click();
    await ben.see("Das ist kein Einladungscode.", "falscher Code");
    await field.fill(` ${code.toLowerCase().replace("-", " ")} `);
    await ben.button("Ersetzen").click();
    await ben.see("Du übernimmst Plan, Einkaufsliste und Vorrat des Haushalts.", "Ersetzen gewählt");
    await ben.button("Mitnehmen").click();
    await ben.see("Deine Daten kommen dazu", "Mitnehmen gewählt");
    await ben.look("beitreten");
    await ben.button("Beitreten").click();
    await ben.see("Willkommen im Haushalt!", "nach dem Beitreten");
    await ben.see("Mitglieder (2 von 10)", "nach dem Beitreten");
    await ben.see("Ben (du)", "nach dem Beitreten");
    await ben.see("Einladen und Mitglieder entfernen kann die Verwaltung: Anna.", "als Mitglied");
    await ben.none("＋ Jemanden einladen", "als Mitglied");
    await ben.none("Anna aus dem Haushalt entfernen", "als Mitglied");
    await ben.look("mitglied");
    step("Ben: Nein zum Abgleich, über die Karte eingeschaltet, falscher Code gemeldet, mit „Mitnehmen“ beigetreten – Anna verwaltet");

    // 3. Verwaltung übergeben, entfernen, alter Code, verlassen.
    await anna.profile();
    await anna.see("Ben", "nach Bens Beitritt");
    await anna.gone("Offene Einladungen", "Einladung verbraucht");
    anna.answer("dismiss");
    await anna.button("Ben aus dem Haushalt entfernen").click();
    await anna.see("Mitglieder (2 von 10)", "Entfernen abgebrochen");
    if (!anna.dialogs.at(-1)?.startsWith("Ben aus dem Haushalt entfernen?")) throw new Error(`Anna: Rückfrage „${anna.dialogs.at(-1)}“`);
    anna.answer("accept");
    await anna.button("Verwaltung an Ben übergeben").click();
    await anna.see("Ben verwaltet jetzt den Haushalt.", "nach dem Übergeben");
    await anna.see("Einladen und Mitglieder entfernen kann die Verwaltung: Ben.", "nach dem Übergeben");
    await anna.none("＋ Jemanden einladen", "nach dem Übergeben");
    step("Anna: Ben gesehen, „Entfernen“ abgebrochen, Verwaltung an Ben übergeben");

    await ben.profile();
    await ben.button("＋ Jemanden einladen").waitFor({ timeout: 10_000 });
    await ben.button("Anna aus dem Haushalt entfernen").click();
    await ben.see("Anna ist nicht mehr im Haushalt.", "nach dem Entfernen");
    await ben.see("Noch bist du allein in deinem Haushalt.", "nach dem Entfernen");
    if (!ben.dialogs.at(-1)?.includes("Anna bekommt eine Kopie von Plan, Einkaufsliste und Vorrat")) throw new Error(`Ben: Rückfrage „${ben.dialogs.at(-1)}“`);
    step("Ben: verwaltet jetzt, hat Anna entfernt (Rückfrage nennt die Kopie)");

    await anna.profile();
    await anna.button("🏠 Haushalt anlegen").waitFor({ timeout: 10_000 });
    await anna.button("🔑 Mit Code beitreten").click();
    await anna.page.getByLabel("Einladungscode", { exact: true }).fill(code);
    await anna.button("Beitreten").click();
    await anna.see("Der Code stimmt nicht, ist abgelaufen oder wurde schon verwendet.", "alter Code");
    step("Anna: ohne Haushalt, der verbrauchte Code gilt nicht mehr");

    await ben.button("Haushalt verlassen").click();
    await ben.see("Du hast den Haushalt verlassen.", "nach dem Verlassen");
    await ben.button("🏠 Haushalt anlegen").waitFor({ timeout: 10_000 });
    if (!ben.dialogs.at(-1)?.includes("Du bist das letzte Mitglied")) throw new Error(`Ben: Rückfrage beim Verlassen „${ben.dialogs.at(-1)}“`);
    step("Ben: als letztes Mitglied gegangen, der Haushalt ist weg");

    await anna.close();
    await ben.close();
  } catch (e) {
    failures.push(e.message);
  } finally {
    await browser.close();
    web.close();
    api.child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\n✗ ${failures.length} Fehler:\n${failures.map((f) => `  - ${f}`).join("\n")}`);
    if (process.env.HOUSEHOLD_SERVER_LOG) console.error(api.log());
    process.exit(1);
  }
  console.log("\nHaushalt im Browser: alles in Ordnung.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
