// Ende-zu-Ende-Test der Konten mit E-Mail und Passwort im Browser (headless Chromium über Playwright), mit echtem
// Server auf einem eigenen Port und leeren Daten in einem Temp-Ordner:
//
//   npm run web:account               # baut die Web-Version für diesen Server (dist-account/), startet ihn und
//                                     # spielt durch: Sicherung des Tagebuchs ohne Konto erst nach „Ja, sichern“
//                                     # (Frage auf „Heute“, „Nein“ löscht eine ältere Sicherung, „Sicherung
//                                     # ausschalten“ widerruft und löscht, bleibt nach dem Neuladen aus, älterer
//                                     # Server ohne Einwilligungen); ein Gewicht ohne Konto bleibt auf dem Gerät (Hinweis
//                                     # in der Karte und unter 💾 Sicherung, keine Anfragen in Schleife); wer Fassung 1
//                                     # der Einwilligung zugestimmt hatte, wird einmal neu gefragt (Sicherung pausiert
//                                     # bis dahin), nach dem Ja geht das wartende Gewicht ins Konto (V5.6 Teil 3);
//                                     # „Bewertung zurücknehmen“ für Rezept und Foto (älterer Server ohne Knopf,
//                                     # fremde Sterne bleiben); ohne Konto kein öffentliches Foto und kein Teilen
//                                     # (Hinweis und „Anmelden oder registrieren“, nichts an den Server; der Server
//                                     # lehnt beides ohne Konto mit 401 account_required ab, früher ohne Konto
//                                     # Geteiltes löscht das Gerät weiter ohne), mit Konto
//                                     # beides; Umzug der Anmeldung aus einer älteren Version (Token danach
//                                     # nicht mehr im übrigen Zustand), Fehler vor dem Absenden (Adresse, kurzes Passwort), Hinweis zur
//                                     # Zustimmung eines Elternteils, Registrieren (Sterne, die das Gerät ohne Konto
//                                     # vergeben hat, gehören danach dem Konto), Abgleich mit dem Konto erst nach
//                                     # „Ja, abgleichen“ (Frage oben im Profil, in frischen Browsern gilt das Ja des
//                                     # Kontos), Anmeldung bleibt nach dem Neuladen
//                                     # (eigener Schlüssel, nicht im übrigen Zustand), Passwort ändern (falsch/richtig),
//                                     # Abmelden, Anmelden mit altem und neuem Passwort, „Passwort vergessen?“ bis zum
//                                     # falschen Code; „Liefern lassen“ nur, wenn der Server einen Anbieter nennt (ohne
//                                     # DELIVERY_DEMO=1 keiner); Fragebogen, Monatsplan und zwei gebuchte Zeilen kommen in einem
//                                     # frischen Browser (Hinweis „Anmelden“ im Plan) mit dem Konto zurück, eine dort
//                                     # abgehakte Zeile kommt im ersten an, die Reihenfolge im Laden und ein
//                                     # zweiter Laden kommen samt Wahl mit (V5.4), Wünsche im Plan und Anzeigename von
//                                     # dort erscheinen im ersten in offenen Feldern (Aufgabe 13); ein Favorit, eine Kopie mit eigenem
//                                     # Foto und ein „Nur ich“-Foto der Galerie kommen ebenso mit (die Fotos im
//                                     # zweiten vom Server, im ersten bleiben sie auf dem Gerät); ein älterer
//                                     # Server, der „photos“ nicht kennt (nachgestellt, lehnt ab wie bis 03.12.2026):
//                                     # ein Favorit kommt an, ein neues Foto wartet, keine Anfragen in Schleife,
//                                     # Hinweis im Profil – nach dem Update des Servers kommt das Foto beim
//                                     # nächsten Öffnen des Profils an; „Meine Daten
//                                     # exportieren“ (mit Plan, Vorrat, Rezept samt Foto, Favorit und „Nur ich“-
//                                     # Foto), „Rest der Woche neu berechnen“ (einen Tag später ein Gericht entfernt
//                                     # und die Woche neu berechnet: im Konto und in einem frischen Browser derselbe
//                                     # Plan), Gäste (ein Gericht für sechs: im Konto und im frischen Browser samt der
//                                     # Zahl jeder Woche, „· 👥 6“, das Rezept mit den Mengen für alle), Verlauf
//                                     # vergangener Plan-Tage (zwei Tage später neu geplant: im
//                                     # Konto, in einem frischen Browser und im Export), Zeilen „Zusätzlich“ der
//                                     # Einkaufsliste (Fehlendes aus „Was kann ich kochen?“ im Konto; im frischen
//                                     # Browser eine abgehakt, eine mit „✕“ entfernt, im ersten gebucht – im zweiten
//                                     # danach weg und genau einmal im Vorrat, der Rest im Export), „Abgleich ausschalten“ (der
//                                     # Server löscht alles Abgeglichene samt Fotos, wieder einschalten gleicht von
//                                     # vorn ab), Widerruf auf einem anderen Gerät (der nächste Abgleich bekommt
//                                     # 403, die App schaltet ihn aus; kennt der Server keine Einwilligung, fragt
//                                     # sie neu), Platz für Fotos im Konto (PHOTO_QUOTA_MB=1: Zeile im Profil,
//                                     # älterer Server ohne; voll: öffentliches Foto nur privat mit der Meldung
//                                     # des Servers, im Abgleich ohne Foto im Konto, Hinweis auf „Heute“ und im
//                                     # Profil, nach dem Löschen wieder Platz), Konto löschen
//                                     # (falsch/richtig, Fotos danach weg, die Sicherung bleibt danach aus);
//                                     # dabei die Sicherung des Tagebuchs in der Datenbank (Umzug einer Datei aus
//                                     # data/diary/ beim Start, Eintrag vom Gerät landet im Konto, im Export und ist
//                                     # nach dem Löschen weg); vorher der Umzug von Community-Rezepten, Fotos mit
//                                     # Sternen und Admin-Änderungen aus den JSON-Dateien älterer Fassungen: Fotos
//                                     # liegen danach als Dateien im Bildspeicher, die App zeigt sie vom Server
//                                     # (Galerie, Rezeptbild, „Aus der Community“) und die geänderten Katalogrezepte;
//                                     # danach die Einwilligung vor den KI-Funktionen: „Nicht jetzt“ schickt nichts,
//                                     # „Einverstanden“ weist der Server für das Gerät nach, die Anfrage geht mit
//                                     # Header (der Server ohne KI meldet das), danach keine Frage mehr, ohne Header
//                                     # lehnt der Server ab, Widerruf im Profil (auch auf dem Server), dann fragt die
//                                     # App wieder; eine ältere Einwilligung nur auf dem Gerät weist der Server einmal
//                                     # nachträglich nach, beim Registrieren kommt sie ins Konto, ein anderes Konto
//                                     # wird gefragt; „Mindestalter“ in der Datenschutzerklärung; zuletzt
//                                     # Profil → Server: andere Adresse (zweiter Test-Server, leere Datenbank) prüfen
//                                     # und verwenden – abgemeldet, eigene Geräte-ID, Tagebuch dort; Umzug dieses
//                                     # Servers auf eine leere Datenbank (die App gleicht von vorn ab); zurück
//   npm run web:account -- --no-build # mit dem vorhandenen dist-account/
//
// Der Server bekommt SMTP_HOST auf einen Port, an dem niemand lauscht: So erscheint „Passwort vergessen?“, die Mail
// selbst geht ins Leere (der Server meldet das nur im eigenen Protokoll). Playwright wie bei web-smoke.cjs.
// Schlägt fehl (Exit-Code 1), sobald ein Schritt nicht klappt oder eine Seite einen JavaScript-Fehler wirft.
const { Buffer } = require("node:buffer");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

// Fassung der Einwilligung vor den KI-Funktionen, wie die App sie speichert und im Header schickt (lib/aiConsent.ts).
const { AI_CONSENT_VERSION } = require("tsx/cjs/api").require("../src/lib/aiConsent.ts", __filename);
// Zahlen für „📷 Fotos im Konto: … von … MB“, wie das Profil sie zeigt (lib/photoSpace.ts).
const { photoSpaceMb } = require("tsx/cjs/api").require("../src/lib/photoSpace.ts", __filename);

const APP = path.resolve(__dirname, "..");
const SERVER = path.resolve(APP, "../server");
const DIST = path.join(APP, "dist-account");
const PORT = Number(process.env.E2E_SERVER_PORT ?? 3917);
const API = `http://127.0.0.1:${PORT}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };

function build() {
  console.log(`Baue die Web-Version für ${API} …`);
  // --clear: sonst übernimmt Metro EXPO_PUBLIC_API_URL aus dem Zwischenspeicher nicht (siehe BACKLOG.md).
  const result = spawnSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", "dist-account"], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API },
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error("expo export ist fehlgeschlagen");
}

/** Statische Auslieferung von dist-account/ wie `npx expo serve`: unbekannte Pfade bekommen index.html. */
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

/** Wie viele Datensätze des Abgleichs (z. B. Tagebuch) ein Besitzer in der Datenbank des Test-Servers hat. */
function syncRecordsOf(file, owner) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Number(db.prepare("SELECT COUNT(*) AS n FROM sync_records WHERE owner = ?").get(owner).n);
  } finally {
    db.close();
  }
}

/** Sicherung eines Tagebuchs, wie sie Server bis 27.11.2026 unter data/diary/ ablegten (eine Datei pro Besitzer). */
function writeLegacyDiary(dir, owner, entry) {
  fs.mkdirSync(dir, { recursive: true });
  const name = `${require("node:crypto").createHash("sha256").update(owner).digest("hex").slice(0, 40)}.json`;
  const record = { id: entry.id, updatedAt: entry.updatedAt, entry, rev: 1 };
  fs.writeFileSync(path.join(dir, name), JSON.stringify({ owner, rev: 1, records: { [entry.id]: record } }));
}

/**
 * Community-Rezepte, Fotos mit Sternen und Admin-Änderungen, wie sie Server bis 27.11.2026 in JSON-Dateien ablegten –
 * die Fotos als data-URI mittendrin. `jpeg` ist ein echtes kleines JPEG (im Browser gezeichnet), damit es sich anzeigen lässt.
 */
function writeLegacyCommunityFiles(dir, jpeg) {
  const recipe = {
    id: "community_e2e-geteilt-1",
    language: "de",
    name: "Bärlauch-Spätzle aus der alten Datei",
    steps: ["Spätzle kochen", "Mit Bärlauch schwenken"],
    otherIngredients: [],
    mealTypes: ["dinner"],
    ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
    cookMinutes: 25,
    tags: [],
    source: { kind: "community", communityId: "e2e-geteilt-1", author: "Alte Fassung" },
    media: { image: { uri: jpeg } },
  };
  const at = "2026-11-20T18:00:00.000Z";
  fs.writeFileSync(path.join(dir, "community.json"), JSON.stringify([{ id: "e2e-geteilt-1", recipe, authorId: "e2e-autorin-0001", authorName: "Alte Fassung", createdAt: at, likedBy: ["e2e-fan-00000001"] }]));
  fs.writeFileSync(
    path.join(dir, "feedback.json"),
    JSON.stringify({
      photos: [{ id: "e2e-foto-1", recipeId: "shakshuka", authorId: "e2e-autorin-0001", authorName: "Alte Fassung", uri: jpeg, createdAt: at, ratings: { "e2e-fan-00000001": 5 } }],
      recipeRatings: { shakshuka: { "e2e-fan-00000001": 5 } },
      flags: [{ id: "e2e-meldung-1", recipeId: "linsen_dal", authorId: "e2e-fan-00000001", reason: "text", note: "aus der alten Datei", createdAt: at }],
    }),
  );
  fs.writeFileSync(path.join(dir, "overrides.json"), JSON.stringify({ kaiserschmarrn: { patch: { name: "Kaiserschmarrn vom Admin" }, updatedBy: "Chefin", updatedAt: at } }));
}

/** Wie viele Einträge eines Besitzers („device:…“) im Abgleich der Datenbank eines Test-Servers stehen (nur lesend). */
function recordsOf(file, owner) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Number(db.prepare("SELECT COUNT(*) AS n FROM sync_records WHERE owner = ?").get(owner).n);
  } finally {
    db.close();
  }
}

/**
 * Wie viele Datensätze des Abgleichs mit dem Konto (Plan, Vorrat, Rezepte, Fotos … – ohne Tagebuch und ohne Löschmarken)
 * ein Besitzer in der Datenbank des Test-Servers hat (nur lesend).
 */
function accountDataOf(file, owner) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Number(db.prepare("SELECT COUNT(*) AS n FROM sync_records WHERE owner = ? AND kind <> 'diary' AND data IS NOT NULL").get(owner).n);
  } finally {
    db.close();
  }
}

/** Beendet einen Test-Server und wartet, bis der Port frei ist. */
async function stopServer(server) {
  if (server.child.exitCode !== null) return;
  await new Promise((resolve) => {
    server.child.once("exit", resolve);
    server.child.kill();
  });
}

/** Wie viele Konten mit dieser Adresse in der Datenbank des Test-Servers stehen (zweite Verbindung, nur lesend). */
function accountsWith(file, email) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Number(db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = ?").get(email).n);
  } finally {
    db.close();
  }
}

async function startServer(dataDir, port = PORT) {
  const child = spawn(process.execPath, [path.join(SERVER, "node_modules/tsx/dist/cli.mjs"), "src/index.ts"], {
    cwd: SERVER,
    env: {
      ...process.env,
      PORT: String(port),
      // Eigene, leere Datenbank – nie die echte (server/data/foodtracker.db oder DATABASE_URL aus server/.env).
      DATABASE_FILE: path.join(dataDir, "foodtracker.db"),
      DATABASE_URL: "",
      // Auch die Datei für den Umzug alter Konten im Temp-Ordner – sonst übernähme (und löschte) der Test-Server eine
      // echte server/data/users.json.
      USERS_FILE: path.join(dataDir, "users.json"),
      COMMUNITY_FILE: path.join(dataDir, "community.json"),
      FEEDBACK_FILE: path.join(dataDir, "feedback.json"),
      OVERRIDES_FILE: path.join(dataDir, "overrides.json"),
      DIARY_DIR: path.join(dataDir, "diary"),
      PHOTOS_DIR: path.join(dataDir, "photos"),
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "9",
      SMTP_FROM: "foodtracker@example.org",
      ALLOW_DEV_LOGIN: "",
      ANTHROPIC_API_KEY: "",
      OLLAMA_URL: "http://127.0.0.1:9",
      // Platz für Fotos je Konto (V0.3 Teil 1b): 1 MB statt 50 – die Fotos der übrigen Schritte haben je nur wenige KB,
      // für den vollen Platz füllt der Schritt dazu bis auf 2 KB auf.
      PHOTO_QUOTA_MB: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`Server beendet:\n${log}`);
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/auth/config`);
      if (res.ok) return { child, log: () => log };
    } catch {
      // startet noch
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`Server antwortet nicht:\n${log}`);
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
    console.error("Kein dist-account/ – ohne --no-build starten");
    process.exit(2);
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodtracker-account-"));
  // Ein Gerät, das seine Historie noch bei einer älteren Fassung gesichert hat (Datei statt Datenbank).
  const nutrients = { kcal: 640, protein: 24, carbs: 72, fat: 22 };
  const oldDevice = "e2e-alt-geraet-0001";
  writeLegacyDiary(path.join(dataDir, "diary"), `device:${oldDevice}`, {
    id: "alt-datei-1",
    date: "2026-11-19",
    time: "18:30",
    title: "Krautfleckerl",
    nutrients,
    source: "plan",
    updatedAt: "2026-11-19T17:30:00.000Z",
  });
  // Ein echtes kleines JPEG, im Browser gezeichnet – für die Fotos in den JSON-Dateien älterer Fassungen.
  const browser = await chromium.launch();
  const painter = await browser.newPage();
  const jpeg = await painter.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const g = canvas.getContext("2d");
    g.fillStyle = "#E07A2F";
    g.fillRect(0, 0, 160, 90);
    g.fillStyle = "#2E7D32";
    g.fillRect(40, 20, 80, 50);
    return canvas.toDataURL("image/jpeg", 0.8);
  });
  await painter.close();
  writeLegacyCommunityFiles(dataDir, jpeg);
  const api = await startServer(dataDir);
  const web = await serveDist();
  const site = `http://127.0.0.1:${web.address().port}`;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", acceptDownloads: true });
  const page = await context.newPage();
  const failures = [];
  // Für die Meldung bei einem Fehler: wohin die Seite zuletzt navigiert ist (auch innerhalb der App).
  const navigations = [];
  page.on("framenavigated", (frame) => frame === page.mainFrame() && navigations.push(`${new Date().toISOString().slice(11, 23)} ${new URL(frame.url()).pathname}`));
  page.on("pageerror", (e) => failures.push(`JavaScript-Fehler: ${e.message}`));
  // Erwartete Fehlerantworten (falsches Passwort usw.) meldet Chromium als „Failed to load resource“.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && failures.push(`Konsole: ${m.text()}`));

  const email = "nachtschicht@example.org";
  const first = "erstes Passwort mit Sätzen";
  const second = "zweites Passwort 🥕 lang";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (label) => page.getByLabel(label, { exact: true });
  const see = async (text, what) => {
    try {
      await page.getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 });
    } catch {
      throw new Error(`${what}: „${text}“ nicht gefunden`);
    }
  };
  const step = (text) => console.log(`✓ ${text}`);

  // Jeder Abgleich des Tagebuchs muss klappen (401 nur, wenn eine Sitzung gerade endet) – außer beim nachgestellten
  // älteren Server ohne Wasser weiter unten, der Gläser mit 400 ablehnt.
  let olderDiary = false;
  page.on("response", (r) => r.url().includes("/api/diary/sync") && r.status() !== 200 && r.status() !== 401 && !olderDiary && failures.push(`Abgleich des Tagebuchs: HTTP ${r.status()}`));
  const diaryOf = async (headers) => {
    const res = await fetch(`${API}/api/diary/sync`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ since: 0, changes: [] }) });
    return res.ok ? (await res.json()).changes : [];
  };

  try {
    // Umzug beim Start: Die Datei der älteren Fassung ist in der Datenbank und danach gelöscht.
    if (!/Sicherung der Ernährungshistorie aus .* übernommen: 1 Konto bzw\. Gerät mit 1 Eintrag/.test(api.log())) failures.push(`Umzug aus data/diary/ nicht gemeldet:\n${api.log()}`);
    if (fs.existsSync(path.join(dataDir, "diary"))) failures.push("data/diary/ liegt nach dem Umzug noch da");
    // Seit V0.2 Teil 2b gibt der Server das Tagebuch nur mit Einwilligung heraus – auch zum Nachsehen hier.
    await fetch(`${API}/api/consents/diary`, { method: "PUT", headers: { "Content-Type": "application/json", "X-Device-Id": oldDevice }, body: JSON.stringify({ version: 1 }) });
    const fromFile = await diaryOf({ "X-Device-Id": oldDevice });
    if (fromFile.length !== 1 || fromFile[0].entry?.title !== "Krautfleckerl" || fromFile[0].updatedAt !== "2026-11-19T17:30:00.000Z") failures.push(`Tagebuch aus der Datei: ${JSON.stringify(fromFile)}`);
    step("Sicherung des Tagebuchs beim Start aus data/diary/ in die Datenbank übernommen");

    // Umzug beim Start: Community-Rezepte, Fotos mit Sternen und Admin-Änderungen aus den JSON-Dateien, Fotos als Dateien.
    const log = api.log();
    if (!/Community-Rezepte aus .* übernommen: 1 Rezept mit 1 Favorit, 1 Foto jetzt als Datei/.test(log)) failures.push(`Umzug aus community.json nicht gemeldet:\n${log}`);
    if (!/Fotos, Sterne und Meldungen aus .* übernommen: 1 Foto .*, 2 Bewertungen, 1 Meldung\./.test(log)) failures.push(`Umzug aus feedback.json nicht gemeldet:\n${log}`);
    if (!/Admin-Änderungen an Katalogrezepten aus .* übernommen: 1 Rezept\./.test(log)) failures.push(`Umzug aus overrides.json nicht gemeldet:\n${log}`);
    for (const name of ["community.json", "feedback.json", "overrides.json"]) if (fs.existsSync(path.join(dataDir, name))) failures.push(`${name} liegt nach dem Umzug noch da`);
    const photoFiles = fs.existsSync(path.join(dataDir, "photos")) ? fs.readdirSync(path.join(dataDir, "photos")) : [];
    if (photoFiles.length !== 2 || !photoFiles.every((f) => f.endsWith(".jpg"))) failures.push(`Fotos im Bildspeicher: ${JSON.stringify(photoFiles)}`);
    const headers = { "X-Device-Id": "e2e-fan-00000001" };
    const [gallery] = await (await fetch(`${API}/api/recipes/shakshuka/photos`, { headers })).json();
    const [shared] = await (await fetch(`${API}/api/community/recipes`, { headers })).json();
    const sharedImage = shared?.recipe?.media?.image?.uri ?? "";
    if (gallery?.id !== "e2e-foto-1" || !gallery.uri?.startsWith("/api/images/") || gallery.myRating !== 5) failures.push(`Foto aus feedback.json: ${JSON.stringify(gallery)}`);
    if (shared?.id !== "e2e-geteilt-1" || !sharedImage.startsWith("/api/images/") || shared.likes !== 1) failures.push(`Rezept aus community.json: ${JSON.stringify(shared)?.slice(0, 300)}`);
    const served = await fetch(`${API}${gallery?.uri}`);
    if (!served.ok || served.headers.get("content-type") !== "image/jpeg" || Buffer.from(await served.arrayBuffer()).toString("base64") !== jpeg.split(",")[1]) {
      failures.push(`Foto vom Server: HTTP ${served.status} ${served.headers.get("content-type")}`);
    }
    step("Community-Rezepte, Fotos mit Sternen und Admin-Änderungen beim Start aus den JSON-Dateien übernommen, Fotos als Dateien");

    // Die App zeigt die Fotos vom Server: Galerie und Rezeptbild (bestbewertetes Foto), Foto des geteilten Rezepts.
    // Eigener Browser-Kontext, damit der Umzug der Anmeldung unten mit einem frischen Speicher beginnt.
    const photoContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const photoPage = await photoContext.newPage();
    photoPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Fotos): ${e.message}`));
    const loadedImages = new Set();
    photoPage.on("response", (r) => r.url().startsWith(`${API}/api/images/`) && r.status() === 200 && loadedImages.add(r.url().slice(API.length)));
    const waitForImage = async (uri, what) => {
      for (let i = 0; i < 50 && !loadedImages.has(uri); i++) await photoPage.waitForTimeout(200);
      if (!loadedImages.has(uri)) failures.push(`${what}: ${uri} nicht vom Server geladen (geladen: ${JSON.stringify([...loadedImages])})`);
    };
    const shownImage = (uri) =>
      photoPage.evaluate((src) => [...document.querySelectorAll("img")].some((img) => img.src === src && img.complete && img.naturalWidth === 160), `${API}${uri}`);
    await photoPage.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await photoPage.getByText("von Alte Fassung", { exact: false }).first().waitFor({ timeout: 10_000 }).catch(() => failures.push("Foto in der Galerie ohne Namen"));
    await waitForImage(gallery?.uri, "Foto in der Galerie");
    if (!(await shownImage(gallery?.uri))) failures.push("Foto in der Galerie nicht angezeigt");
    await photoPage.goto(`${site}/recipes`, { waitUntil: "networkidle" });
    await photoPage.getByText("Entdecken", { exact: true }).click();
    await photoPage.getByText("Bärlauch-Spätzle aus der alten Datei", { exact: true }).waitFor({ timeout: 10_000 }).catch(() => failures.push("Geteiltes Rezept fehlt unter „Aus der Community“"));
    await waitForImage(sharedImage, "Foto des geteilten Rezepts");
    await photoPage.getByPlaceholder("Rezepte suchen", { exact: true }).fill("vom Admin").catch(() => undefined);
    await photoPage.getByText("Kaiserschmarrn vom Admin", { exact: true }).first().waitFor({ timeout: 10_000 }).catch(() => failures.push("Admin-Änderung am Katalogrezept nicht in der App"));
    await photoContext.close();
    step("App zeigt die Fotos vom Server (Galerie, Foto des geteilten Rezepts) und die Admin-Änderung am Katalog");

    // Einwilligung vor der Sicherung des Tagebuchs ohne Konto (Backlog V0.2 Teil 2): Ohne „Ja, sichern“ geht nichts auf
    // den Server. Wer bisher automatisch sicherte, wird gefragt – „Nein“ löscht die ältere Sicherung. „Sicherung
    // ausschalten“ widerruft die Einwilligung, der Server löscht die Sicherung; danach bleibt sie aus, auch nach dem
    // Neuladen. Ein älterer Server ohne Einwilligungen: Einwilligung nur auf dem Gerät, gelöscht wird wie bisher.
    {
      const backupContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const bp = await backupContext.newPage();
      bp.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Sicherung des Tagebuchs): ${e.message}`));
      const device = "e2e-sicherung-0001";
      const owner = `device:${device}`;
      const dbFile = path.join(dataDir, "foodtracker.db");
      await bp.addInitScript((id) => {
        if (localStorage.getItem("foodtracker/state/v2")) return;
        // Ein Eintrag im Tagebuch am alten Speicherort – die App übernimmt ihn, sichert ihn aber erst nach dem Ja.
        const diary = [{ id: "e2e-sicherung-1", date: "2026-12-10", time: "12:30", title: "Linsen-Dal", nutrients: { kcal: 520, protein: 22, carbs: 70, fat: 14 }, source: "manuell" }];
        localStorage.setItem("foodtracker/state/v2", JSON.stringify({ deviceId: id, diary }));
      }, device);
      const bpSee = async (text, what) => {
        try {
          await bp.getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 });
        } catch {
          throw new Error(`${what}: „${text}“ nicht gefunden`);
        }
      };
      const backupUntil = async (check, what) => {
        for (let i = 0; i < 50; i++) {
          if (await check()) return;
          await bp.waitForTimeout(200);
        }
        throw new Error(what);
      };
      const bpButton = (name) => bp.getByRole("button", { name, exact: true });
      const consentOf = async () => (await (await fetch(`${API}/api/consents`, { headers: { "X-Device-Id": device } })).json()).consents?.diary ?? null;
      let syncs = 0;
      bp.on("request", (r) => r.url().includes("/api/diary/sync") && syncs++);
      const noSyncs = async (what) => {
        syncs = 0;
        await bp.waitForTimeout(2500);
        if (syncs !== 0) failures.push(`${what}: ${syncs} Abgleich(e) des Tagebuchs`);
      };
      const switchOn = async (what) => {
        await bpButton("☁️ Automatische Sicherung einschalten").click();
        await bpSee("Was du isst und wiegst, kann etwas über deine Gesundheit verraten", `Frage beim Einschalten (${what})`);
        await bpButton("☁️ Ja, sichern").click();
        await backupUntil(() => recordsOf(dbFile, owner) === 1, `Tagebuch nach „Ja, sichern“ nicht gesichert (${what})`);
        await bpSee("Automatisch auf dem Server gesichert", `Sicherung nach dem Einschalten (${what})`);
      };

      // Noch nicht gefragt: nichts auf dem Server, im Profil der Hinweis, auf „Heute“ die Frage nach dem ersten Eintrag.
      await bp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await bpSee("Deine Historie liegt nur auf diesem Gerät", "Profil vor der Antwort");
      await noSyncs("Vor der Antwort");
      if (recordsOf(dbFile, owner) !== 0) failures.push("Tagebuch ohne Einwilligung auf dem Server");
      await bp.goto(`${site}/`, { waitUntil: "networkidle" });
      await bpSee("Tagebuch auf dem Server sichern?", "Frage auf „Heute“");
      await bpSee("Bist du unter 18, brauchst du dafür die Zustimmung eines Elternteils", "Eltern-Hinweis in der Frage");

      // Im Profil: „Abbrechen“ speichert nichts, „Ja, sichern“ weist die Einwilligung nach und sichert.
      await bp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await bpButton("☁️ Automatische Sicherung einschalten").click();
      await bpButton("Abbrechen").click();
      await bpButton("☁️ Automatische Sicherung einschalten").waitFor({ timeout: 10_000 });
      if (recordsOf(dbFile, owner) !== 0 || (await consentOf()) !== null) failures.push("„Abbrechen“ hat etwas auf dem Server gespeichert");
      await switchOn("Profil");
      const given = await consentOf();
      if (given?.action !== "given" || given?.version !== 2) failures.push(`Einwilligung nicht auf dem Server: ${JSON.stringify(given)}`);

      // Gewicht ohne Konto (V5.6 Teil 3): Es bleibt auf dem Gerät, auch bei eingeschalteter Sicherung – der Server nimmt es
      // nur mit Konto an. Karte und 💾 Sicherung sagen es, und der Abgleich fängt seinetwegen nicht immer wieder an.
      await bp.getByRole("textbox", { name: "Gewicht in kg", exact: true }).fill("71,8");
      await bpButton("Speichern").click();
      await bpSee("Eingetragen: 71,8 kg", "Gewicht ohne Konto eingetragen");
      await bpSee("Auf dem Server sichert FoodTracker es nur mit Konto", "Hinweis in der Karte „Gewicht“ ohne Konto");
      await bpSee("Dein Gewicht sichert FoodTracker nur mit Konto", "Hinweis unter 💾 Sicherung ohne Konto");
      await noSyncs("Gewicht ohne Konto");
      if (recordsOf(dbFile, owner) !== 1) failures.push(`Gewicht ohne Konto auf dem Server: ${recordsOf(dbFile, owner)} Einträge statt 1`);

      // Wer bisher automatisch sicherte (gespeichert wie vor V0.2), wird gefragt; die Sicherung bleibt bis zur Antwort,
      // „Nein“ löscht sie auf dem Server. Danach kommt die Frage nicht wieder, und nichts geht mehr hoch.
      await bp.evaluate(() => {
        const state = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}");
        localStorage.setItem("foodtracker/state/v2", JSON.stringify({ ...state, diaryBackup: { on: true, at: null } }));
      });
      await bp.goto(`${site}/`, { waitUntil: "networkidle" });
      await bpSee("Tagebuch auf dem Server sichern?", "Frage nach einer Sicherung von vor V0.2");
      if (recordsOf(dbFile, owner) !== 1) failures.push("Ältere Sicherung vor der Antwort gelöscht");
      await bpButton("Nein, nur auf diesem Gerät").click();
      await backupUntil(() => recordsOf(dbFile, owner) === 0, "„Nein“ hat die ältere Sicherung nicht gelöscht");
      await bp.getByText("Tagebuch auf dem Server sichern?", { exact: true }).waitFor({ state: "detached", timeout: 10_000 });
      if ((await consentOf())?.action !== "withdrawn") failures.push(`Nach „Nein“: ${JSON.stringify(await consentOf())}`);
      await bp.reload({ waitUntil: "networkidle" });
      await noSyncs("Nach „Nein“");
      if ((await bp.getByText("Tagebuch auf dem Server sichern?", { exact: true }).count()) !== 0) failures.push("Frage nach „Nein“ wieder da");

      // „Sicherung ausschalten“: „Abbrechen“ in der Rückfrage löscht nichts, „Ausschalten“ widerruft und löscht.
      await bp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await bpSee("Die automatische Sicherung ist auf diesem Gerät aus", "Hinweis „aus“ nach „Nein“");
      await switchOn("nach „Nein“");
      bp.once("dialog", (dialog) => dialog.dismiss());
      await bpButton("Sicherung ausschalten").click();
      await bp.waitForTimeout(500);
      if (recordsOf(dbFile, owner) !== 1) failures.push("„Abbrechen“ hat die Sicherung gelöscht");
      let question = "";
      bp.once("dialog", (dialog) => {
        question = dialog.message();
        dialog.accept();
      });
      await bpButton("Sicherung ausschalten").click();
      await bpSee("Sicherung ausgeschaltet und auf dem Server gelöscht", "Bestätigung nach dem Ausschalten");
      if (!question.includes("Sicherung ausschalten?") || !question.includes("Auf diesem Gerät bleibt alles")) failures.push(`Rückfrage: ${question}`);
      if (recordsOf(dbFile, owner) !== 0) failures.push("Sicherung nach dem Ausschalten noch auf dem Server");
      if ((await consentOf())?.action !== "withdrawn") failures.push(`Widerruf nicht auf dem Server: ${JSON.stringify(await consentOf())}`);
      await bp.reload({ waitUntil: "networkidle" });
      await bpSee("Die automatische Sicherung ist auf diesem Gerät aus", "Hinweis „aus“ nach dem Neuladen");
      await noSyncs("Nach dem Ausschalten");
      if (recordsOf(dbFile, owner) !== 0) failures.push("Sicherung nach dem Neuladen wieder auf dem Server");
      const kept = await bp.evaluate(() => localStorage.getItem("foodtracker/diary/v1/2026") ?? "");
      if (!kept.includes("e2e-sicherung-1")) failures.push("Tagebuch auf dem Gerät nach dem Ausschalten weg");

      // Älterer Server ohne Einwilligungen (/api/consents gibt es nicht): Einwilligung nur auf dem Gerät, die App fragt
      // trotzdem; „Sicherung ausschalten“ löscht ohne Konto wie bisher über DELETE /api/diary/device.
      await backupContext.route(`${API}/api/consents**`, (route) => route.fulfill({ status: 404, contentType: "text/plain", body: "404 Not Found" }));
      // Ein älterer Server verlangte vor dem Abgleich keine Einwilligung, der echte hier schon (V0.2 Teil 2b) – deshalb
      // steht sie direkt beim Server, an der Weiterleitung des Browsers vorbei.
      await fetch(`${API}/api/consents/diary`, { method: "PUT", headers: { "Content-Type": "application/json", "X-Device-Id": device }, body: JSON.stringify({ version: 1 }) });
      await switchOn("älterer Server");
      bp.once("dialog", (dialog) => dialog.accept());
      await bpButton("Sicherung ausschalten").click();
      await bpSee("Sicherung ausgeschaltet und auf dem Server gelöscht", "Ausschalten bei einem älteren Server");
      if (recordsOf(dbFile, owner) !== 0) failures.push("Älterer Server: Sicherung nach dem Ausschalten noch da");
      await backupContext.unroute(`${API}/api/consents**`);
      await backupContext.close();
      step("Sicherung des Tagebuchs ohne Konto erst nach „Ja, sichern“: Frage auf „Heute“, „Nein“ löscht eine ältere Sicherung, ausschalten widerruft und löscht, älterer Server ohne Einwilligungen; ein Gewicht ohne Konto bleibt auf dem Gerät");
    }

    // Fassung 2 der Einwilligung (V5.6 Teil 3): Wer Fassung 1 zugestimmt hatte – auf dem Gerät und im Konto –, wird einmal
    // neu gefragt; bis zur Antwort pausiert die Sicherung (kein Abgleich, Hinweis im Profil). Nach „Ja, sichern“ gilt
    // Fassung 2 im Konto, und Mahlzeit und Gewicht, die auf dem Gerät gewartet haben, gehen ins Konto.
    {
      const renewer = await (
        await fetch(`${API}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "fassung1@example.org", password: "Passwort aus Fassung 1", name: "Fassung 1" }),
        })
      ).json();
      const renewerAuth = { Authorization: `Bearer ${renewer.token}` };
      await fetch(`${API}/api/consents/diary`, { method: "PUT", headers: { "Content-Type": "application/json", ...renewerAuth }, body: JSON.stringify({ version: 1 }) });
      const renewContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const rp = await renewContext.newPage();
      rp.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Fassung 1): ${e.message}`));
      await rp.addInitScript((seed) => {
        if (localStorage.getItem("foodtracker/state/v2")) return;
        const d = new Date();
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        localStorage.setItem(
          "foodtracker/state/v2",
          JSON.stringify({
            deviceId: "e2e-fassung-1",
            claimedFor: seed.user.id,
            settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 },
            diaryBackup: { on: true, version: 1, at: "2026-12-20T10:00:00.000Z", owner: `user:${seed.user.id}` },
          }),
        );
        localStorage.setItem("foodtracker.session.v1", JSON.stringify({ token: seed.token, user: seed.user }));
        // Zeilen wie in lib/diary.ts: ID, Tag, Uhrzeit, Titel, kcal, Eiweiß, KH, Fett, Quelle, geändert, beim Gewicht kg.
        const rows = [
          ["e2e-fassung-mahlzeit", day, "08:00", "Porridge", 380, 12, 60, 9, "manuell", `${day}T07:00:00.000Z`],
          ["e2e-fassung-gewicht", day, "07:00", "⚖️ 72.4 kg", 0, 0, 0, 0, "gewicht", `${day}T06:00:00.000Z`, 72.4],
        ];
        localStorage.setItem(`foodtracker/diary/v1/${day.slice(0, 4)}`, JSON.stringify(rows));
        localStorage.setItem("foodtracker/diary/v1", JSON.stringify({ version: 1, years: [day.slice(0, 4)], deleted: [], pending: rows.map((r) => r[0]), sync: null }));
      }, renewer);
      let renewSyncs = 0;
      rp.on("request", (r) => r.url().includes("/api/diary/sync") && renewSyncs++);
      const rpSee = async (text, what) => {
        try {
          await rp.getByText(text, { exact: false }).first().waitFor({ timeout: 15_000 });
        } catch {
          throw new Error(`${what}: „${text}“ nicht gefunden`);
        }
      };
      await rp.goto(`${site}/`, { waitUntil: "networkidle" });
      await rpSee("Tagebuch auf dem Server sichern?", "Frage nach der Sicherung mit Fassung 1");
      await rpSee("Der Text hat sich geändert: Er nennt jetzt auch getrunkenes Wasser", "Hinweis auf den geänderten Text");
      await rpSee("„Nein, nur auf diesem Gerät“ schaltet sie aus, dann löscht der Server sie", "Was „Nein“ bei der neuen Frage bewirkt");
      // Für den Tagesbericht (WEB_SMOKE_SCREENS): die neue Frage auf „Heute“, nach dem Ja die Karte „Gewicht“ mit Konto.
      const renewScreens = process.env.WEB_SMOKE_SCREENS;
      if (renewScreens) {
        await rp.getByText("Tagebuch auf dem Server sichern?", { exact: true }).scrollIntoViewIfNeeded();
        await rp.screenshot({ path: path.join(renewScreens, "54-sicherung-neue-frage-hell.jpg"), type: "jpeg", quality: 75 });
      }
      await rp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await rpSee("Die Sicherung pausiert: Der Text dazu hat sich geändert", "Profil: Sicherung pausiert");
      await rpSee("Dein Gewicht bleibt auf diesem Gerät, bis du der automatischen Sicherung zustimmst", "Karte „Gewicht“ vor dem Ja");
      // Im Profil gibt es bis zur Antwort kein „Sicherung ausschalten“ – die Frage bietet deshalb auch dort „Nein“ an.
      await rp.getByRole("button", { name: "☁️ Automatische Sicherung einschalten", exact: true }).click();
      await rpSee("Der Text hat sich geändert", "Hinweis auf den geänderten Text im Profil");
      if ((await rp.getByRole("button", { name: "Nein, nur auf diesem Gerät", exact: true }).count()) !== 1) failures.push("Fassung 1: im Profil kein „Nein, nur auf diesem Gerät“");
      await rp.getByRole("button", { name: "Abbrechen", exact: true }).click();
      if (renewSyncs !== 0) failures.push(`Fassung 1: ${renewSyncs} Abgleich(e) des Tagebuchs vor der neuen Antwort`);
      await rp.goto(`${site}/`, { waitUntil: "networkidle" });
      await rp.getByRole("button", { name: "☁️ Ja, sichern", exact: true }).click();
      await rp.getByText("Tagebuch auf dem Server sichern?", { exact: true }).waitFor({ state: "detached", timeout: 10_000 });
      let renewed = [];
      for (let i = 0; i < 60; i++) {
        renewed = (await diaryOf(renewerAuth)).map((r) => (r.entry?.source === "gewicht" ? `gewicht=${r.entry.weight}` : `${r.entry?.source}=${r.entry?.title}`)).sort();
        if (renewed.length === 2) break;
        await rp.waitForTimeout(250);
      }
      if (JSON.stringify(renewed) !== JSON.stringify(["gewicht=72.4", "manuell=Porridge"])) failures.push(`Fassung 2: im Konto ${JSON.stringify(renewed)} statt Mahlzeit und Gewicht`);
      const renewedConsent = (await (await fetch(`${API}/api/consents`, { headers: renewerAuth })).json()).consents?.diary;
      if (renewedConsent?.action !== "given" || renewedConsent?.version !== 2) failures.push(`Fassung 2 nicht im Konto: ${JSON.stringify(renewedConsent)}`);
      await rp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await rpSee("Dein Gewicht wird mit deinem Konto gesichert", "Karte „Gewicht“ nach dem Ja");
      if (renewScreens) {
        await rp.emulateMedia({ colorScheme: "dark" });
        await rp.getByText("Dein Gewicht wird mit deinem Konto gesichert", { exact: false }).first().scrollIntoViewIfNeeded();
        await rp.waitForTimeout(400);
        await rp.screenshot({ path: path.join(renewScreens, "55-gewicht-konto-dunkel.jpg"), type: "jpeg", quality: 75 });
        await rp.emulateMedia({ colorScheme: "light" });
      }
      await renewContext.close();
      step("Fassung 1 der Einwilligung: einmal neu gefragt (was neu ist, was „Nein“ bewirkt – auch im Profil mit „Nein“), bis zur Antwort kein Abgleich und „pausiert“ im Profil; nach dem Ja Fassung 2 im Konto, Mahlzeit und das wartende Gewicht im Konto");
    }

    // „Bewertung zurücknehmen“ (Backlog V0.1 Teil 2b, Benjamins Antwort 3): Sterne für das Rezept und für das Foto aus
    // der alten Datei vergeben und zurücknehmen – fremde Sterne bleiben; ein älterer Server ohne `ratings.remove` in
    // /api/health zeigt keinen Knopf.
    {
      const starsContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const sp = await starsContext.newPage();
      sp.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Bewertung zurücknehmen): ${e.message}`));
      const device = "e2e-sterne-000001";
      await sp.addInitScript((id) => {
        if (!localStorage.getItem("foodtracker/state/v2")) localStorage.setItem("foodtracker/state/v2", JSON.stringify({ deviceId: id }));
      }, device);
      const asDevice = { headers: { "X-Device-Id": device } };
      const recipeRating = async () => (await (await fetch(`${API}/api/recipes/ratings`, asDevice)).json()).shakshuka;
      const legacyPhoto = async () => (await (await fetch(`${API}/api/recipes/shakshuka/photos`, asDevice)).json()).find((p) => p.id === "e2e-foto-1");
      // Antippbare Sterne: zuerst die des Rezepts, dann die des Fotos (die Sterne des Schnitts sind nicht antippbar).
      const star = (n) => sp.getByRole("button", { name: `${n} ★`, exact: true, disabled: false });
      const removeButtons = () => sp.getByRole("button", { name: "Bewertung zurücknehmen", exact: true });
      const healthAfter = (load) => Promise.all([sp.waitForResponse((r) => r.url() === `${API}/api/health`), load()]);
      const starsUntil = async (check, what) => {
        for (let i = 0; i < 50; i++) {
          if (await check()) return;
          await sp.waitForTimeout(200);
        }
        throw new Error(what);
      };

      await healthAfter(() => sp.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" }));
      await sp.getByText("von Alte Fassung", { exact: false }).first().waitFor({ timeout: 10_000 });
      if ((await removeButtons().count()) !== 0) failures.push("„Bewertung zurücknehmen“ ohne eigene Sterne");
      await star(4).nth(0).click();
      await starsUntil(async () => (await recipeRating())?.mine === 4, "Sterne für das Rezept nicht auf dem Server");
      await star(2).nth(1).click();
      await starsUntil(async () => (await legacyPhoto())?.myRating === 2, "Sterne für das Foto nicht auf dem Server");
      await starsUntil(async () => (await removeButtons().count()) === 2, "„Bewertung zurücknehmen“ fehlt beim Rezept oder beim Foto");

      // Älterer Server: kennt DELETE …/rating nicht und nennt es nicht in /api/health – dann keine Knöpfe.
      await starsContext.route(`${API}/api/health`, async (route) => {
        const response = await route.fetch();
        const { ratings: _ratings, ...older } = await response.json();
        await route.fulfill({ response, json: older });
      });
      await healthAfter(() => sp.reload({ waitUntil: "networkidle" }));
      await sp.getByText("von Alte Fassung", { exact: false }).first().waitFor({ timeout: 10_000 });
      await sp.waitForTimeout(300);
      if ((await removeButtons().count()) !== 0) failures.push("„Bewertung zurücknehmen“ bei einem Server, der es nicht kennt");
      await starsContext.unroute(`${API}/api/health`);
      await healthAfter(() => sp.reload({ waitUntil: "networkidle" }));
      await starsUntil(async () => (await removeButtons().count()) === 2, "Nach dem Neuladen fehlt „Bewertung zurücknehmen“");

      // Zurücknehmen: zuerst beim Rezept (steht oben), dann beim Foto. Die Sterne aus der alten Datei bleiben.
      await removeButtons().nth(0).click();
      await starsUntil(async () => (await recipeRating())?.mine === null, "Sterne für das Rezept nicht zurückgenommen");
      await starsUntil(async () => (await removeButtons().count()) === 1, "„Bewertung zurücknehmen“ beim Rezept nach dem Zurücknehmen noch da");
      await removeButtons().nth(0).click();
      await starsUntil(async () => (await legacyPhoto())?.myRating === null, "Sterne für das Foto nicht zurückgenommen");
      await starsUntil(async () => (await removeButtons().count()) === 0, "„Bewertung zurücknehmen“ beim Foto nach dem Zurücknehmen noch da");
      const recipeAfter = await recipeRating();
      const photoAfter = await legacyPhoto();
      if (recipeAfter?.count !== 1 || recipeAfter.avg !== 5) failures.push(`Sterne anderer für das Rezept: ${JSON.stringify(recipeAfter)}`);
      if (photoAfter?.count !== 1 || photoAfter.avg !== 5) failures.push(`Sterne anderer für das Foto: ${JSON.stringify(photoAfter)}`);
      await sp.getByText("5 ★ · 1 Bewertungen", { exact: false }).first().waitFor({ timeout: 10_000 }).catch(() => failures.push("Schnitt nach dem Zurücknehmen nicht angezeigt"));
      await starsContext.close();
      step("„Bewertung zurücknehmen“ für Rezept und Foto: älterer Server ohne Knopf, fremde Sterne bleiben");
    }

    // Rezepte teilen und öffentliche Fotos nur mit Konto (Backlog V0.3 Teil 2): Ohne Konto sagt die App, wofür es eins
    // braucht – kein „🌍 Öffentlich“, kein „In der Community teilen“, und nichts davon geht an den Server.
    {
      const anonContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const ap = await anonContext.newPage();
      ap.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Teilen ohne Konto): ${e.message}`));
      const published = [];
      ap.on("request", (r) => {
        if (r.method() === "POST" && (/\/api\/recipes\/[^/]+\/photos$/.test(r.url()) || r.url().endsWith("/api/community/recipes"))) published.push(r.url());
      });
      const anonButton = (name) => ap.getByRole("button", { name, exact: true });
      const anonSee = (text, what) =>
        ap.getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 }).catch(() => failures.push(`${what}: „${text}“ nicht gefunden`));
      const shareFile = path.join(dataDir, "ohne-konto.jpg");
      fs.writeFileSync(shareFile, Buffer.from(jpeg.split(",")[1], "base64"));

      // Galerie: Ein neues Foto bleibt „Nur ich“, der Dialog sagt warum; „Öffentlich machen“ gibt es nicht.
      await ap.goto(`${site}/recipe/linsen_dal`, { waitUntil: "networkidle" });
      const [chooser] = await Promise.all([ap.waitForEvent("filechooser"), anonButton("🖼️ Galerie").click()]);
      await chooser.setFiles(shareFile);
      await anonSee("Öffentliche Fotos gehen nur mit Konto", "Hinweis im Foto-Dialog ohne Konto");
      if ((await anonButton("🌍 Öffentlich").count()) !== 0) failures.push("„🌍 Öffentlich“ ohne Konto");
      await anonButton("Speichern").last().click();
      await ap.getByText("🔒 Nur ich", { exact: true }).first().waitFor({ timeout: 5_000 }).catch(() => failures.push("Foto ohne Konto nicht als „Nur ich“ gespeichert"));
      if ((await anonButton("Öffentlich machen").count()) !== 0) failures.push("„Öffentlich machen“ ohne Konto");

      // Eigenes Rezept: statt „In der Community teilen“ der Hinweis und „Anmelden oder registrieren“.
      await anonButton("Als eigenes Rezept speichern").click();
      await ap.waitForURL(/\/recipe\/edit/);
      await anonButton("Speichern").click();
      await ap.waitForURL(/\/recipe\/eigen_/);
      await anonSee("Teilen geht nur mit Konto", "Hinweis zum Teilen ohne Konto");
      if ((await anonButton("In der Community teilen").count()) !== 0) failures.push("„In der Community teilen“ ohne Konto");
      await anonButton("Anmelden oder registrieren").click();
      await ap.waitForURL(/\/login$/, { timeout: 5_000 }).catch(() => failures.push("„Anmelden oder registrieren“ beim Teilen führt nicht zur Anmeldung"));
      if (published.length) failures.push(`Ohne Konto an den Server geschickt: ${published.join(", ")}`);
      await anonContext.close();
      step("Ohne Konto: neues Foto nur „Nur ich“ mit Hinweis, eigenes Rezept mit „Teilen geht nur mit Konto“ und „Anmelden oder registrieren“ – nichts davon an den Server");

      // Auch der Server nimmt beides nur noch mit Konto an (Backlog V0.3 Teil 2b) – etwa von einer älteren App, die ohne
      // Konto teilen ließ: 401 account_required, nichts gespeichert. Was ein Gerät früher ohne Konto geteilt hat (hier
      // aus den alten Dateien), löscht es weiter ohne Konto.
      const oldAuthor = { "Content-Type": "application/json", "X-Device-Id": "e2e-autorin-0001" };
      const olderAppRecipe = {
        id: "eigen_aeltere_app",
        language: "de",
        name: "Aus einer älteren App",
        steps: ["Kochen"],
        otherIngredients: [],
        mealTypes: ["lunch"],
        ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
        cookMinutes: 20,
        tags: [],
        source: { kind: "eigen" },
      };
      const attempts = [
        ["Foto für die Galerie", await fetch(`${API}/api/recipes/linsen_dal/photos`, { method: "POST", headers: oldAuthor, body: JSON.stringify({ authorName: "Ältere App", uri: jpeg }) })],
        ["Rezept teilen", await fetch(`${API}/api/community/recipes`, { method: "POST", headers: oldAuthor, body: JSON.stringify({ authorName: "Ältere App", recipe: olderAppRecipe }) })],
      ];
      for (const [what, res] of attempts) {
        const answer = await res.json().catch(() => ({}));
        if (res.status !== 401 || answer.error !== "account_required") failures.push(`${what} ohne Konto: HTTP ${res.status} ${JSON.stringify(answer)} statt 401 account_required`);
      }
      const galleryNow = await (await fetch(`${API}/api/recipes/linsen_dal/photos`, { headers: oldAuthor })).json();
      if (galleryNow.some((p) => p.authorName === "Ältere App")) failures.push("Foto ohne Konto trotzdem in der Galerie");
      const communityNow = await (await fetch(`${API}/api/community/recipes?sort=new`, { headers: oldAuthor })).json();
      if (communityNow.some((r) => r.recipe?.name === "Aus einer älteren App")) failures.push("Rezept ohne Konto trotzdem in der Community");
      for (const [what, url] of [
        ["Altes Foto", `${API}/api/photos/e2e-foto-1`],
        ["Altes geteiltes Rezept", `${API}/api/community/recipes/e2e-geteilt-1`],
      ]) {
        const res = await fetch(url, { method: "DELETE", headers: oldAuthor });
        if (res.status !== 204) failures.push(`${what} ohne Konto löschen: HTTP ${res.status}`);
      }
      step("Server: Foto und Rezept ohne Konto mit 401 account_required abgelehnt, nichts gespeichert; früher ohne Konto Geteiltes löscht das Gerät weiter ohne Konto");
    }

    // Umzug: Eine ältere Version speicherte die Anmeldung im übrigen Zustand – sie muss erhalten bleiben und in den
    // eigenen Speicher wandern, ohne dass das Token im übrigen Zustand bleibt.
    const legacy = await (
      await fetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "aeltere-version@example.org", password: "Passwort aus älterer Version", name: "Ältere Version" }),
      })
    ).json();
    await page.addInitScript((auth) => {
      if (sessionStorage.getItem("e2e-legacy")) return;
      sessionStorage.setItem("e2e-legacy", "1");
      // Dazu ein Eintrag im Tagebuch, wie es die App bis November 2026 im übrigen Zustand speicherte.
      const diary = [{ id: "e2e-tagebuch-1", date: "2026-11-20", time: "12:15", title: "Kaspressknödel", nutrients: { kcal: 640, protein: 24, carbs: 72, fat: 22 }, source: "manuell" }];
      localStorage.setItem("foodtracker/state/v2", JSON.stringify({ deviceId: "e2e-geraet-0000", auth, diary }));
    }, { token: legacy.token, user: legacy.user });
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await see("Angemeldet als Ältere Version", "Anmeldung aus einer älteren Version");
    await page.waitForTimeout(500);
    const moved = await page.evaluate(() => ({ session: localStorage.getItem("foodtracker.session.v1"), state: localStorage.getItem("foodtracker/state/v2") }));
    if (JSON.parse(moved.session ?? "{}").token !== legacy.token) failures.push("Anmeldung aus einer älteren Version nicht übernommen");
    if (moved.state?.includes(legacy.token)) failures.push("Token steht nach dem Umzug noch im übrigen Zustand");
    await button("Abmelden").click();
    await see("Nicht angemeldet", "Abmelden nach dem Umzug");
    step("Anmeldung aus einer älteren Version übernommen, Token nicht mehr im übrigen Zustand");

    await button("Anmelden oder registrieren").click();
    await page.waitForURL(/\/login$/);
    await button("Registrieren").click();
    await see("Ein Mindestalter gibt es nicht", "Hinweis zur Zustimmung eines Elternteils");
    await field("Name (optional)").fill("Nachtschicht");
    await field("E-Mail").fill("keine-adresse");
    await field("Passwort").fill(first);
    await button("Konto anlegen").click();
    await see("Bitte eine gültige E-Mail-Adresse eingeben.", "Adresse vor dem Absenden");
    await field("E-Mail").fill(email);
    await field("Passwort").fill("zu kurz");
    await button("Konto anlegen").click();
    await see("Das Passwort braucht mindestens 10 Zeichen.", "Passwortlänge vor dem Absenden");
    step("Fehler vor dem Absenden und Hinweis zur Zustimmung eines Elternteils");

    // Vor der Registrierung hat das Gerät ohne Konto ein Rezept bewertet – danach gehören die Sterne dem neuen Konto.
    const { deviceId } = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const rated = await fetch(`${API}/api/recipes/shakshuka/rating`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Id": deviceId ?? "" },
      body: JSON.stringify({ stars: 4 }),
    });
    if (!rated.ok) failures.push(`Bewerten ohne Konto: HTTP ${rated.status}`);

    // Jeder Abgleich mit dem Konto aus diesem Browser (POST /api/sync) – vor „Ja, abgleichen“ darf keiner kommen.
    let dataSyncs = 0;
    page.on("request", (r) => r.url().endsWith("/api/sync") && r.method() === "POST" && dataSyncs++);
    await field("Passwort").fill(first);
    // Nutzerverzeichnis nur mit Zustimmung (Backlog V0.2 Teil 5): voreingestellt aus, hier angehakt – geprüft weiter unten.
    const listMe = button("👥 Im Nutzerverzeichnis zeigen");
    if ((await listMe.getAttribute("aria-pressed")) !== "false") failures.push("„Im Nutzerverzeichnis zeigen“ ist beim Registrieren nicht voreingestellt aus");
    await see("nicht deine E-Mail-Adresse", "Hinweis, was das Nutzerverzeichnis zeigt");
    await listMe.click();
    await button("Konto anlegen").click();
    await see("Angemeldet als Nachtschicht", "nach der Registrierung");
    await see("über E-Mail", "Anmeldeart");
    await see("gehört jetzt zu deinem Konto", "Hinweis nach der Übernahme der Gerätedaten");
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker.session.v1") ?? "{}").token);
    const ratings = await (await fetch(`${API}/api/recipes/ratings`, { headers: { "X-Device-Id": deviceId ?? "", Authorization: `Bearer ${token}` } })).json();
    if (ratings.shakshuka?.mine !== 4) failures.push(`Sterne ohne Konto nicht im Konto: ${JSON.stringify(ratings.shakshuka)}`);
    step("Gerätedaten beim Registrieren ins Konto übernommen (Sterne ohne Konto gehören dem Konto, Hinweis im Profil)");
    // Erst nach „Ja, sichern“ kommt das Tagebuch des Geräts ins Konto (erster Abgleich mit dem Konto, Backlog V0.2 Teil 2).
    await page.waitForTimeout(1500);
    const account = await (await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).json();
    if (!account.id) failures.push(`Konto nicht abrufbar: ${JSON.stringify(account)}`);
    if (recordsOf(path.join(dataDir, "foodtracker.db"), `user:${account.id}`) !== 0) failures.push("Tagebuch ohne Einwilligung im Konto");

    // Abgleich mit dem Konto erst nach „Ja, abgleichen“ (Backlog V0.2 Teil 3b): Die Frage steht nach dem Registrieren oben
    // im Profil; bis zur Antwort geht nichts an /api/sync, im Profil steht „nur auf diesem Gerät“. Das Ja weist der Server
    // beim Konto nach – in den frischen Browsern weiter unten gilt es ohne neue Frage.
    const syncConsentOf = async (bearerToken) =>
      (await (await fetch(`${API}/api/consents`, { headers: { Authorization: `Bearer ${bearerToken}` } })).json()).consents?.sync ?? null;
    await see("Mit deinem Konto abgleichen?", "Frage nach dem Abgleich nach dem Registrieren");
    await see("Unverträglichkeiten und Körperdaten verraten etwas über deine Gesundheit", "Gesundheitsdaten in der Frage nach dem Abgleich");
    await see("Mit deinem Konto gleicht FoodTracker sie erst ab, wenn du zustimmst", "Profil vor der Antwort zum Abgleich");
    if (dataSyncs !== 0) failures.push(`Vor „Ja, abgleichen“: ${dataSyncs} Abgleich(e) mit dem Konto`);
    if (accountDataOf(path.join(dataDir, "foodtracker.db"), `user:${account.id}`) !== 0) failures.push("Daten ohne Einwilligung im Konto");
    if ((await syncConsentOf(token)) !== null) failures.push("Einwilligung in den Abgleich vor der Antwort");
    await button("🔄 Ja, abgleichen").click();
    await page.getByText("Mit deinem Konto abgleichen?", { exact: true }).waitFor({ state: "detached", timeout: 10_000 });
    await see("sind auf allen deinen Geräten gleich", "Abgleich nach „Ja, abgleichen“");
    const syncGiven = await syncConsentOf(token);
    if (syncGiven?.action !== "given" || syncGiven?.version !== 1) failures.push(`Einwilligung in den Abgleich nicht beim Konto: ${JSON.stringify(syncGiven)}`);
    // Noch ohne Fragebogen hat das Gerät nichts hochzuladen (Voreinstellungen gehen erst danach, lib/dataSync.ts) – Plan
    // und Essgewohnheiten kommen weiter unten ins Konto.
    if (dataSyncs === 0) failures.push("Nach „Ja, abgleichen“ kein Abgleich mit dem Konto");
    step("Abgleich mit dem Konto erst nach „Ja, abgleichen“: Frage oben im Profil, vorher kein /api/sync, danach Abgleich und Einwilligung beim Konto");
    await see("Deine Historie liegt nur auf diesem Gerät", "Sicherung vor der Einwilligung");
    await button("☁️ Automatische Sicherung einschalten").click();
    await button("☁️ Ja, sichern").click();
    let inAccount = [];
    for (let i = 0; i < 50 && !inAccount.some((r) => r.id === "e2e-tagebuch-1"); i++) {
      await page.waitForTimeout(200);
      inAccount = await diaryOf({ "X-Device-Id": "e2e-geraet-0001", Authorization: `Bearer ${token}` });
    }
    if (inAccount.find((r) => r.id === "e2e-tagebuch-1")?.entry?.title !== "Kaspressknödel") failures.push(`Tagebuch nicht im Konto: ${JSON.stringify(inAccount)}`);
    const accountConsent = (await (await fetch(`${API}/api/consents`, { headers: { Authorization: `Bearer ${token}` } })).json()).consents?.diary;
    if (accountConsent?.action !== "given") failures.push(`Einwilligung nicht beim Konto: ${JSON.stringify(accountConsent)}`);
    step("Tagebuch vom Gerät nach „Ja, sichern“ in der Datenbank beim Konto, die Einwilligung dazu ebenso");

    // Nutzerverzeichnis nur mit Zustimmung (Backlog V0.2 Teil 5): Mit dem Haken beim Registrieren steht das Konto gleich
    // drin (Nachweis beim Konto); im Profil nimmt es sich heraus, oben im Verzeichnis wieder hinein.
    const directoryNames = async () =>
      (await (await fetch(`${API}/api/users`, { headers: { Authorization: `Bearer ${token}` } })).json()).map((u) => u.name);
    const directoryConsentOf = async () =>
      (await (await fetch(`${API}/api/consents`, { headers: { Authorization: `Bearer ${token}` } })).json()).consents?.directory ?? null;
    const listedSoon = async (listed) => {
      for (let i = 0; i < 50; i++) {
        if ((await directoryNames()).includes("Nachtschicht") === listed) return true;
        await page.waitForTimeout(200);
      }
      return false;
    };
    if (!(await listedSoon(true))) failures.push("Nach dem Haken beim Registrieren nicht im Nutzerverzeichnis");
    const listedAt = await directoryConsentOf();
    if (listedAt?.action !== "given" || listedAt?.version !== 1) failures.push(`Zustimmung zum Verzeichnis nicht beim Konto: ${JSON.stringify(listedAt)}`);
    await see("Du stehst im Nutzerverzeichnis.", "Profil nach dem Haken beim Registrieren");
    await button("👥 Im Nutzerverzeichnis zeigen").click();
    await see("Du stehst nicht im Nutzerverzeichnis.", "Profil nach dem Herausnehmen");
    if (!(await listedSoon(false))) failures.push("Nach dem Herausnehmen im Profil noch im Nutzerverzeichnis");
    if ((await directoryConsentOf())?.action !== "withdrawn") failures.push("Widerruf fürs Verzeichnis nicht beim Konto");
    // Das Profil bleibt unter dem Verzeichnis im DOM (verborgen) – dort nur sichtbare Treffer nehmen.
    await button("👥 Nutzerverzeichnis").click();
    await page.waitForURL(/\/users$/);
    const seeShown = async (text, what) => {
      try {
        await page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
      } catch {
        throw new Error(`${what}: „${text}“ nicht gefunden`);
      }
    };
    await seeShown("Du stehst nicht im Nutzerverzeichnis.", "Hinweis oben im Verzeichnis");
    await seeShown("Niemand gefunden – hier stehen nur Konten, die zugestimmt haben.", "leeres Verzeichnis mit Hinweis");
    await button("👥 Im Nutzerverzeichnis zeigen").filter({ visible: true }).click();
    await seeShown("Nachtschicht (Du)", "eigenes Konto im Verzeichnis nach dem Einschalten dort");
    await seeShown("Du stehst im Nutzerverzeichnis.", "Hinweis oben im Verzeichnis nach dem Einschalten");
    if (!(await listedSoon(true))) failures.push("Nach dem Einschalten im Verzeichnis nicht drin");
    step("Nutzerverzeichnis nur mit Zustimmung: Haken beim Registrieren (voreingestellt aus), im Profil heraus, im Verzeichnis wieder hinein");
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await page.reload({ waitUntil: "networkidle" });
    await see("Angemeldet als Nachtschicht", "nach dem Neuladen");
    const storage = await page.evaluate(() => ({ session: localStorage.getItem("foodtracker.session.v1"), state: localStorage.getItem("foodtracker/state/v2") }));
    if (!storage.session || !JSON.parse(storage.session).token) failures.push("Sitzung fehlt unter foodtracker.session.v1");
    if (storage.state && JSON.parse(storage.state).auth !== undefined) failures.push("Sitzung steht noch im übrigen Zustand");
    step("Registrieren, Anmeldung bleibt nach dem Neuladen (eigener Schlüssel)");

    await button("🔑 Passwort ändern").click();
    await field("Aktuelles Passwort").fill("falsches Passwort 123");
    await field("Neues Passwort").fill(second);
    await button("Neues Passwort speichern").click();
    await see("Das Passwort stimmt nicht.", "falsches aktuelles Passwort");
    await field("Aktuelles Passwort").fill(first);
    await button("Neues Passwort speichern").click();
    await see("Passwort geändert", "Passwort ändern");
    step("Passwort ändern (falsch, dann richtig)");

    await button("Abmelden").click();
    await see("Nicht angemeldet", "nach dem Abmelden");
    if (await page.evaluate(() => localStorage.getItem("foodtracker.session.v1"))) failures.push("Sitzung nach dem Abmelden noch gespeichert");
    await button("Anmelden oder registrieren").click();
    await field("E-Mail").fill(email);
    await field("Passwort").fill(first);
    await button("Anmelden").last().click();
    await see("E-Mail-Adresse oder Passwort stimmt nicht.", "altes Passwort");
    step("Abmelden, altes Passwort gilt nicht mehr");

    await button("Passwort vergessen?").click();
    await see("Wir schicken dir einen Code", "Passwort vergessen");
    await button("Code senden").click();
    await see("Falls es zu dieser Adresse ein Konto gibt", "Code angefordert");
    await field("Code aus der E-Mail").fill("12345678");
    await field("Neues Passwort").fill("drittes Passwort, nie gesetzt");
    await button("Passwort ändern und anmelden").click();
    await see("Der Code stimmt nicht oder ist abgelaufen.", "falscher Code");
    await button("‹ Zurück zur Anmeldung").click();
    step("„Passwort vergessen?“ bis zum falschen Code");

    await field("Passwort").fill(second);
    await button("Anmelden").last().click();
    await see("Angemeldet als Nachtschicht", "neues Passwort");
    step("Anmelden mit dem neuen Passwort");

    // Plan, Einkaufsliste, Vorrat und Essgewohnheiten mit dem Konto (lib/dataSync.ts): hier anlegen, dann in einem
    // frischen Browser (wie nach gelöschten Browserdaten) anmelden – alles ist wieder da, Häkchen gehen in beide Richtungen.
    // Ausnahmen: der nachgestellte ältere Server weiter unten, der Anfragen mit „photos“ ablehnt, und der Widerruf auf
    // einem anderen Gerät (V0.2 Teil 3c), nach dem der Server den Abgleich mit 403 ablehnt.
    let olderServer = false;
    let refusalExpected = false;
    page.on("response", (r) => r.url().endsWith("/api/sync") && r.status() !== 200 && r.status() !== 401 && !olderServer && !refusalExpected && failures.push(`Abgleich von Plan und Vorrat: HTTP ${r.status()}`));
    const tapOn = async (p, text) => {
      await p.getByText(text, { exact: true }).last().click();
      await p.waitForTimeout(300);
    };
    const currentToken = () => page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker.session.v1") ?? "{}").token);
    const dataOf = async (bearerToken) => {
      const res = await fetch(`${API}/api/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearerToken}` },
        body: JSON.stringify({ kinds: { settings: { since: 0 }, plan: { since: 0 }, pantry: { since: 0 }, recipes: { since: 0 }, favorites: { since: 0 }, texts: { since: 0 }, photos: { since: 0 }, history: { since: 0 }, extras: { since: 0 } } }),
      });
      return res.ok ? (await res.json()).kinds : {};
    };
    const marksOn = (kinds, prefix) => (kinds.plan?.changes ?? []).filter((r) => r.id.startsWith(prefix) && r.data).length;
    const waitForServer = async (ready) => {
      let kinds = {};
      for (let i = 0; i < 60; i++) {
        kinds = await dataOf(await currentToken());
        if (ready(kinds)) return kinds;
        await page.waitForTimeout(250);
      }
      return kinds;
    };
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    if (await page.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).count()) failures.push("Hinweis „Anmelden“ im Plan, obwohl angemeldet");
    await tapOn(page, "Fragen beantworten");
    for (let i = 0; i < 5; i++) await tapOn(page, "Weiter");
    await tapOn(page, "Monatsplan erstellen");
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    // „Liefern lassen“ nur mit einem Anbieter des Servers (Backlog V0.1 Teil 3): Dieser Server läuft ohne
    // DELIVERY_DEMO=1 und nennt keinen – also keine Karte. Nennt er einen (hier nachgestellt), erscheint sie.
    const providersPath = `${API}/api/delivery/providers`;
    const providersAsked = page.waitForResponse((r) => r.url() === providersPath && r.request().method() === "GET", { timeout: 15_000 });
    await tapOn(page, "Einkauf");
    await page.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    const offered = await (await providersAsked).json();
    if (!Array.isArray(offered) || offered.length !== 0) failures.push(`Lieferdienste ohne DELIVERY_DEMO=1: ${JSON.stringify(offered)}`);
    await page.waitForTimeout(500);
    if (await page.getByText(/Liefern lassen/).filter({ visible: true }).count()) failures.push("„Liefern lassen“, obwohl der Server keinen Anbieter nennt");
    await page.route(providersPath, (route) =>
      route.request().method() === "GET"
        ? route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "Access-Control-Allow-Origin": new URL(site).origin },
            body: JSON.stringify([{ id: "demo", name: "Demo-Lieferdienst", description: "Simuliert Bestellung und Lieferung – zum Ausprobieren ohne echten Anbieter." }]),
          })
        : route.fallback(),
    );
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    await see("Liefern lassen", "Karte „Liefern lassen“ mit Anbieter");
    await see("Demo-Lieferdienst", "Anbieter unter „Liefern lassen“");
    if ((await button("Einkauf bestellen").count()) !== 1) failures.push("Kein „Einkauf bestellen“ unter „Liefern lassen“");
    await page.unroute(providersPath);
    step("Einkauf: ohne Anbieter des Servers kein „Liefern lassen“, mit Anbieter die Karte samt „Einkauf bestellen“");
    // Abgehaktes rutscht nach unten (V5.4): Oben steht danach die nächste offene Zeile.
    await page.getByRole("checkbox").nth(0).click();
    await page.getByRole("checkbox").nth(0).click();
    await tapOn(page, "🧺 Abgehaktes in den Vorrat (2)");
    await see("✓ 2 Lebensmittel in den Vorrat gebucht.", "Abgehaktes in den Vorrat");
    const onServer = await waitForServer((k) => k.settings?.changes?.length === 1 && marksOn(k, "c:") === 2 && marksOn(k, "b:") === 2 && (k.pantry?.changes ?? []).filter((r) => r.data).length === 2);
    if (onServer.settings?.changes?.[0]?.data?.onboarded !== true) failures.push(`Essgewohnheiten nicht im Konto: ${JSON.stringify(onServer.settings)}`);
    if (!(onServer.plan?.changes ?? []).some((r) => r.id === "plan" && r.data?.plan?.weeks?.length === 4)) failures.push("Monatsplan nicht im Konto");
    if (marksOn(onServer, "c:") !== 2 || marksOn(onServer, "b:") !== 2) failures.push(`Häkchen nicht im Konto: ${JSON.stringify((onServer.plan?.changes ?? []).map((r) => r.id).filter((id) => id !== "plan"))}`);
    if ((onServer.pantry?.changes ?? []).filter((r) => r.data).length !== 2) failures.push(`Vorrat nicht im Konto: ${JSON.stringify(onServer.pantry)}`);
    step("Fragebogen, Monatsplan, zwei abgehakte und gebuchte Zeilen: Essgewohnheiten, Plan, Häkchen und Vorrat im Konto");
    // Reihenfolge im Laden (V5.4): gehört zu den Einstellungen – ins Konto und unten in den frischen Browser.
    const shopOrderMoved = ["gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "vorrat", "nuesse_samen"];
    await button("🏪 Reihenfolge im Laden").click();
    await button("Vorratsschrank nach oben").click();
    await button("✓ Fertig").click();
    const shopOrderOn = (k) => JSON.stringify(k.settings?.changes?.[0]?.data?.shops?.[0]?.order) === JSON.stringify(shopOrderMoved);
    if (!shopOrderOn(await waitForServer(shopOrderOn))) failures.push("Reihenfolge im Laden nicht im Konto");
    else step("Reihenfolge im Laden: Vorratsschrank eine Stelle nach oben – im Konto bei den Einstellungen");
    // Mehrere Läden (V5.4 Teil 2): „＋ Laden“ legt „Billa“ an und wählt ihn – beide Läden und die Wahl gehören zu den
    // Einstellungen und kommen unten im frischen Browser an.
    await button("＋ Laden").click();
    await page.getByLabel("Name des Ladens", { exact: true }).fill("Billa");
    await button("Hinzufügen").click();
    await button("✓ Fertig").click();
    const shopsOn = (k) => {
      const data = k.settings?.changes?.[0]?.data;
      return data?.shopId === "2" && JSON.stringify(data?.shops?.map((s) => s.name)) === JSON.stringify(["", "Billa"]) && shopOrderOn(k);
    };
    if (!shopsOn(await waitForServer(shopsOn))) failures.push("Zweiter Laden bzw. die Wahl des Ladens nicht im Konto");
    else step("Mehrere Läden: „＋ Laden“ legt „Billa“ an und wählt ihn – beide Läden und die Wahl im Konto bei den Einstellungen");

    // Wasser (V5.5 Teil 3): ein Glas auf „Heute“ – es geht mit der Sicherung des Tagebuchs ins Konto (zugestimmt hat das
    // Konto oben) und kommt unten im frischen Browser an.
    const glassesOf = async () =>
      (await diaryOf({ Authorization: `Bearer ${await currentToken()}` })).filter((r) => r.entry?.source === "wasser").map((r) => r.entry.water);
    const glassesBecome = async (expected) => {
      let glasses = [];
      for (let i = 0; i < 60; i++) {
        glasses = await glassesOf();
        if (JSON.stringify(glasses) === JSON.stringify(expected)) break;
        await page.waitForTimeout(250);
      }
      return glasses;
    };
    await page.goto(`${site}/`, { waitUntil: "networkidle" });
    await button("Ein Glas Wasser mit 250 ml eintragen").click();
    await see("0,25 von 2 l", "Karte „Wasser“ nach einem Glas");
    const firstGlass = await glassesBecome([250]);
    if (JSON.stringify(firstGlass) !== "[250]") failures.push(`Glas Wasser nicht im Konto: ${JSON.stringify(firstGlass)}`);
    else step("Wasser: ein Glas auf „Heute“ geht mit der Sicherung des Tagebuchs samt Menge ins Konto");

    // Gewicht (V5.6 Teil 3): Mit Konto und dem Ja zur Sicherung in Fassung 2 (oben) geht es ins Konto – die Karte sagt es –
    // und kommt unten im frischen Browser an.
    const weightsOf = async () =>
      (await diaryOf({ Authorization: `Bearer ${await currentToken()}` })).filter((r) => r.entry?.source === "gewicht").map((r) => r.entry.weight);
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await page.getByRole("textbox", { name: "Gewicht in kg", exact: true }).fill("72,4");
    await button("Speichern").click();
    await see("Eingetragen: 72,4 kg", "Gewicht mit Konto eingetragen");
    await see("Dein Gewicht wird mit deinem Konto gesichert", "Karte „Gewicht“ mit Konto");
    let accountWeights = [];
    for (let i = 0; i < 60 && JSON.stringify(accountWeights) !== "[72.4]"; i++) {
      await page.waitForTimeout(250);
      accountWeights = await weightsOf();
    }
    if (JSON.stringify(accountWeights) !== "[72.4]") failures.push(`Gewicht nicht im Konto: ${JSON.stringify(accountWeights)}`);
    else step("Gewicht mit Konto: im Profil eingetragen, geht mit der Sicherung des Tagebuchs ins Konto, die Karte sagt es");

    // Frischer Browser ohne gespeicherte Daten: Im Plan der Hinweis „Anmelden“, danach sind Plan, Häkchen und Vorrat da.
    const freshContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const other = await freshContext.newPage();
    other.on("pageerror", (e) => failures.push(`JavaScript-Fehler (zweiter Browser): ${e.message}`));
    await other.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await other.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).first().waitFor({ timeout: 10_000 });
    await other.getByRole("button", { name: "Anmelden", exact: true }).click();
    await other.waitForURL(/\/login$/);
    await other.getByLabel("E-Mail", { exact: true }).fill(email);
    await other.getByLabel("Passwort", { exact: true }).fill(second);
    await other.getByRole("button", { name: "Anmelden", exact: true }).last().click();
    await other.getByText(/^Woche 1/).first().waitFor({ timeout: 15_000 });
    // Das Konto hat dem Abgleich schon zugestimmt (erster Browser): keine neue Frage, Plan und Essgewohnheiten kommen gleich.
    if (await other.getByText("Mit deinem Konto abgleichen?", { exact: true }).count()) failures.push("Frage nach dem Abgleich im zweiten Browser, obwohl das Konto zugestimmt hat");
    await tapOn(other, "Einkauf");
    await other.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    const checkedRows = (p) => p.getByRole("checkbox", { checked: true }).count();
    await other.getByText(/^2 von \d+ im Wagen$/).first().waitFor({ timeout: 5_000 });
    if ((await checkedRows(other)) !== 2) failures.push(`${await checkedRows(other)} abgehakte Zeilen im zweiten Browser statt 2`);
    const otherSettings = await other.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings);
    const otherShops = otherSettings?.shops;
    if (JSON.stringify(otherShops?.[0]?.order) !== JSON.stringify(shopOrderMoved)) failures.push(`Reihenfolge im Laden im zweiten Browser: ${JSON.stringify(otherShops)}`);
    if (JSON.stringify(otherShops?.map((s) => s.name)) !== JSON.stringify(["", "Billa"]) || otherSettings?.shopId !== "2") {
      failures.push(`Läden im zweiten Browser: ${JSON.stringify({ names: otherShops?.map((s) => s.name), shopId: otherSettings?.shopId })}`);
    } else if ((await other.getByRole("button", { name: "Laden: Billa", exact: true }).getAttribute("aria-pressed")) !== "true") {
      failures.push("Im zweiten Browser ist „Billa“ nicht gewählt");
    } else step("Mehrere Läden im zweiten Browser: „Laden 1“ und „Billa“, gewählt ist „Billa“ wie im ersten");
    await other.getByText("🧺 Abgehaktes in den Vorrat (0)", { exact: true }).waitFor({ timeout: 5_000 });
    // Dort eine dritte Zeile abhaken (die oberste ist offen) – der erste Browser bekommt sie beim nächsten Start.
    await other.getByRole("checkbox").nth(0).click();
    await tapOn(other, "Vorrat");
    await other.getByText("2 Lebensmittel", { exact: true }).first().waitFor({ timeout: 10_000 });
    await other.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await other.getByText("sind auf allen deinen Geräten gleich", { exact: false }).first().waitFor({ timeout: 15_000 });
    await waitForServer((k) => marksOn(k, "c:") === 3);
    // Das Glas aus dem ersten Browser ist da: auf „Heute“ in der Karte und im Profil in der Ernährungshistorie (danach
    // bleibt das Profil offen – Aufgabe 13 unten braucht dort das Feld „Anzeigename“).
    try {
      await other.goto(`${site}/`, { waitUntil: "networkidle" });
      await other.getByText("0,25 von 2 l", { exact: true }).waitFor({ timeout: 15_000 });
      await other.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await other.getByText("💧 0,25 l Wasser", { exact: true }).first().waitFor({ timeout: 15_000 });
      step("Wasser im zweiten Browser: das Glas aus dem ersten auf „Heute“ (0,25 von 2 l) und in der Ernährungshistorie");
    } catch {
      failures.push("Das Glas Wasser aus dem ersten Browser fehlt im zweiten („Heute“ bzw. Historie)");
    }
    // Das Gewicht aus dem ersten Browser (V5.6 Teil 3): in der Karte für heute und in der Liste der Ernährungshistorie.
    try {
      await other.getByText("Eingetragen: 72,4 kg", { exact: true }).waitFor({ timeout: 15_000 });
      await other.getByText("⚖️ 72,4 kg", { exact: true }).first().waitFor({ timeout: 15_000 });
      step("Gewicht im zweiten Browser: der Wert aus dem ersten in der Karte „Gewicht“ und in der Ernährungshistorie");
    } catch {
      failures.push("Das Gewicht aus dem ersten Browser fehlt im zweiten (Karte bzw. Historie)");
    }

    // Aufgabe 13: Wünsche im Plan und Anzeigename kommen vom anderen Gerät auch in Felder, die gerade offen sind. Im
    // ersten Browser ist das Feld offen, im zweiten ändert sich der Wert, im ersten folgt der Abgleich wie beim
    // Zurückkehren in den Tab: Das Feld zeigt den neuen Text, Weitertippen baut darauf auf – vorher blieb der alte
    // stehen und ging mit der Eingabe zurück ins Konto.
    const wishesIn = (p) => p.getByPlaceholder(/Wünsche für neue KI-Rezepte/);
    const nameIn = (p) => p.getByLabel("Anzeigename", { exact: true });
    const settingsOnServer = (k) => k.settings?.changes?.[0]?.data ?? {};
    const valueBecomes = async (locator, expected) => {
      for (let i = 0; i < 60; i++) {
        if ((await locator.inputValue()) === expected) return true;
        await page.waitForTimeout(250);
      }
      return false;
    };
    const syncFirst = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    // Anzeigename: Profil im ersten Browser offen (neu laden, damit es den Knopf „Profil“ nur im Plan gibt).
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Profil", exact: true }).click();
    await page.waitForURL(/\/profile$/);
    await nameIn(page).waitFor({ timeout: 10_000 });
    await nameIn(other).fill("Zweites Gerät");
    await waitForServer((k) => settingsOnServer(k).displayName === "Zweites Gerät");
    await syncFirst();
    if (!(await valueBecomes(nameIn(page), "Zweites Gerät"))) failures.push(`Offenes Feld „Anzeigename“ zeigt nach dem Abgleich „${await nameIn(page).inputValue()}“`);
    await nameIn(page).press("End");
    await nameIn(page).pressSequentially(" 2");
    const renamed = settingsOnServer(await waitForServer((k) => settingsOnServer(k).displayName !== "Zweites Gerät"));
    if (renamed.displayName !== "Zweites Gerät 2") failures.push(`Weitertippen im Anzeigenamen schreibt „${renamed.displayName}“ ins Konto`);
    // Wünsche: Plan im ersten Browser offen, dort schon etwas getippt (ein Feld, in das nie getippt wurde, folgt im
    // Browser auch ohne Änderung dem neuen Wert).
    await page.goBack();
    await wishesIn(page).fill("Mehr Gemüse");
    await waitForServer((k) => settingsOnServer(k).preferences === "Mehr Gemüse");
    await other.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await wishesIn(other).fill("Mehr Linsen");
    await waitForServer((k) => settingsOnServer(k).preferences === "Mehr Linsen");
    await syncFirst();
    if (!(await valueBecomes(wishesIn(page), "Mehr Linsen"))) failures.push(`Offenes Feld „Wünsche“ im Plan zeigt nach dem Abgleich „${await wishesIn(page).inputValue()}“`);
    await wishesIn(page).press("End");
    await wishesIn(page).pressSequentially(" und Tofu");
    const wished = settingsOnServer(await waitForServer((k) => settingsOnServer(k).preferences !== "Mehr Linsen"));
    if (wished.preferences !== "Mehr Linsen und Tofu") failures.push(`Weitertippen in den Wünschen schreibt „${wished.preferences}“ ins Konto`);
    if (wished.displayName !== "Zweites Gerät 2") failures.push(`Anzeigename nach den Wünschen: „${wished.displayName}“`);
    await tapOn(page, "Einkauf");
    step("Wünsche im Plan und Anzeigename aus dem zweiten Browser erscheinen im ersten in den offenen Feldern, Weitertippen baut darauf auf");
    await freshContext.close();
    await page.reload({ waitUntil: "networkidle" });
    await page.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    try {
      await page.getByText(/^3 von \d+ im Wagen$/).first().waitFor({ timeout: 15_000 });
    } catch {
      failures.push("Im zweiten Browser abgehakte Zeile fehlt im ersten");
    }
    if ((await checkedRows(page)) !== 3) failures.push(`${await checkedRows(page)} abgehakte Zeilen im ersten Browser statt 3`);
    step("Frischer Browser: Hinweis „Anmelden“ im Plan, danach ohne neue Frage (Einwilligung des Kontos) Plan, Häkchen und Vorrat da; Häkchen von dort kommt im ersten an");

    // Eigene Rezepte mit Foto und Favoriten mit dem Konto (9.2 Teil 5): hier ein Katalogrezept favorisieren und als
    // eigenes Rezept mit eigenem Foto speichern, dann in einem frischen Browser anmelden – beides ist da, das Foto kommt
    // dort vom Server; hier bleibt es auf dem Gerät (offline sichtbar), daneben der Pfad im Bildspeicher.
    const photoFile = path.join(dataDir, "eigenes-foto.jpg");
    fs.writeFileSync(photoFile, Buffer.from(jpeg.split(",")[1], "base64"));
    await page.goto(`${site}/recipe/kaiserschmarrn`, { waitUntil: "networkidle" });
    await button("♡ Favorit").click();
    await button("♥ Favorit").waitFor({ timeout: 5_000 });
    await button("Als eigenes Rezept speichern").click();
    await page.waitForURL(/\/recipe\/edit/);
    await field("Name").fill("Nachtschicht-Schmarrn");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("🖼️ Aus Galerie").click()]);
    await chooser.setFiles(photoFile);
    await page.waitForTimeout(1500);
    await button("Speichern").click();
    await page.waitForURL(/\/recipe\/eigen_/);
    const ownId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop());
    // Mit Konto geht Teilen (Backlog V0.3 Teil 2): der Knopf statt des Hinweises.
    await button("In der Community teilen").waitFor({ timeout: 5_000 }).catch(() => failures.push("„In der Community teilen“ fehlt mit Konto"));
    if (await page.getByText("Teilen geht nur mit Konto", { exact: false }).count()) failures.push("Hinweis „Teilen geht nur mit Konto“ trotz Anmeldung");
    const ownOnServer = (k) => (k.recipes?.changes ?? []).find((r) => r.id === ownId && r.data);
    const withRecipe = await waitForServer((k) => ownOnServer(k)?.data.recipe.media?.image?.uri?.startsWith("/api/images/") && (k.favorites?.changes ?? []).some((r) => r.id === "kaiserschmarrn" && r.data));
    let ownPath = ownOnServer(withRecipe)?.data.recipe.media?.image?.uri;
    if (ownOnServer(withRecipe)?.data.recipe.name !== "Nachtschicht-Schmarrn") failures.push(`Eigenes Rezept nicht im Konto: ${JSON.stringify(ownOnServer(withRecipe))}`);
    if (!ownPath?.startsWith("/api/images/")) failures.push(`Foto des eigenen Rezepts nicht im Bildspeicher: ${ownPath}`);
    if (JSON.stringify(withRecipe.recipes ?? {}).includes("base64")) failures.push("Foto als data-URI in der Datenbank");
    if (!(withRecipe.favorites?.changes ?? []).some((r) => r.id === "kaiserschmarrn" && r.data)) failures.push("Favorit nicht im Konto");
    const ownImageHere = async () =>
      page.evaluate((id) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").myRecipes ?? []).find((r) => r.id === id)?.media?.image ?? null, ownId);
    let here = await ownImageHere();
    for (let i = 0; i < 40 && here?.server !== ownPath; i++) {
      await page.waitForTimeout(250);
      here = await ownImageHere();
    }
    if (!here?.uri?.startsWith("data:image/") || here.server !== ownPath) failures.push(`Im ersten Browser nicht Foto plus Pfad: ${JSON.stringify(here && { uri: here.uri.slice(0, 30), server: here.server })}`);

    // Eigenes Foto in der Galerie eines Rezepts mit „Nur ich“ (9.2 Teil 6): danach als Datei im Bildspeicher des Kontos,
    // hier weiter auf dem Gerät (mit Pfad daneben); der frische Browser zeigt es vom Server.
    await page.goto(`${site}/recipe/kaiserschmarrn`, { waitUntil: "networkidle" });
    const [galleryChooser] = await Promise.all([page.waitForEvent("filechooser"), button("🖼️ Galerie").click()]);
    await galleryChooser.setFiles(photoFile);
    // Mit Konto gibt es die Wahl „🌍 Öffentlich“ (Backlog V0.3 Teil 2), ohne den Hinweis.
    await button("🌍 Öffentlich").waitFor({ timeout: 5_000 }).catch(() => failures.push("„🌍 Öffentlich“ fehlt mit Konto"));
    if (await page.getByText("Öffentliche Fotos gehen nur mit Konto", { exact: false }).count()) failures.push("Hinweis „nur mit Konto“ im Foto-Dialog trotz Anmeldung");
    await button("🔒 Nur ich").click();
    await button("Speichern").last().click();
    const galleryOnServer = (k) => (k.photos?.changes ?? []).find((r) => r.data?.recipeId === "kaiserschmarrn");
    const withGallery = await waitForServer((k) => galleryOnServer(k)?.data.uri?.startsWith("/api/images/"));
    let galleryPath = galleryOnServer(withGallery)?.data.uri;
    if (!galleryPath?.startsWith("/api/images/") || galleryOnServer(withGallery)?.data.public !== false) failures.push(`Privates Galerie-Foto nicht im Konto: ${JSON.stringify(galleryOnServer(withGallery))}`);
    if (JSON.stringify(withGallery.photos ?? {}).includes("base64")) failures.push("Galerie-Foto als data-URI in der Datenbank");
    const galleryHere = async () => page.evaluate(() => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").myPhotos ?? [])[0] ?? null);
    let photoHere = await galleryHere();
    for (let i = 0; i < 40 && photoHere?.server !== galleryPath; i++) {
      await page.waitForTimeout(250);
      photoHere = await galleryHere();
    }
    if (!photoHere?.uri?.startsWith("data:image/") || photoHere.server !== galleryPath) failures.push(`Galerie-Foto im ersten Browser nicht Foto plus Pfad: ${JSON.stringify(photoHere && { uri: photoHere.uri.slice(0, 30), server: photoHere.server })}`);
    const publicGallery = await (await fetch(`${API}/api/recipes/kaiserschmarrn/photos`, { headers: { Authorization: `Bearer ${await currentToken()}` } })).json();
    if (publicGallery.some((p) => p.mine)) failures.push("„Nur ich“-Foto in der öffentlichen Galerie");

    const recipeContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const third = await recipeContext.newPage();
    third.on("pageerror", (e) => failures.push(`JavaScript-Fehler (dritter Browser): ${e.message}`));
    const thirdImages = new Set();
    third.on("response", (r) => r.url().startsWith(`${API}/api/images/`) && r.status() === 200 && thirdImages.add(r.url().slice(API.length)));
    await third.goto(`${site}/login`, { waitUntil: "networkidle" });
    await third.getByLabel("E-Mail", { exact: true }).fill(email);
    await third.getByLabel("Passwort", { exact: true }).fill(second);
    await third.getByRole("button", { name: "Anmelden", exact: true }).last().click();
    await third.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 15_000 });
    let thirdState = {};
    for (let i = 0; i < 60 && !(thirdState.myRecipes ?? []).some((r) => r.id === ownId); i++) {
      await third.waitForTimeout(250);
      thirdState = await third.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    }
    if (!(thirdState.favoriteIds ?? []).includes("kaiserschmarrn")) failures.push(`Favorit fehlt im dritten Browser: ${JSON.stringify(thirdState.favoriteIds)}`);
    await third.goto(`${site}/recipe/${encodeURIComponent(ownId)}`, { waitUntil: "networkidle" });
    await third.getByText("Nachtschicht-Schmarrn", { exact: true }).first().waitFor({ timeout: 10_000 }).catch(() => failures.push("Eigenes Rezept fehlt im dritten Browser"));
    for (let i = 0; i < 50 && !thirdImages.has(ownPath); i++) await third.waitForTimeout(200);
    const shownThere = await third.evaluate((src) => [...document.querySelectorAll("img")].some((img) => img.src === src && img.complete && img.naturalWidth > 0), `${API}${ownPath}`);
    if (!thirdImages.has(ownPath) || !shownThere) failures.push(`Foto des eigenen Rezepts im dritten Browser nicht vom Server angezeigt (geladen: ${JSON.stringify([...thirdImages])})`);
    await third.getByRole("button", { name: "♥ Favorit", exact: true }).waitFor({ timeout: 5_000 }).catch(() => undefined);
    await third.goto(`${site}/recipe/kaiserschmarrn`, { waitUntil: "networkidle" });
    await third.getByRole("button", { name: "♥ Favorit", exact: true }).waitFor({ timeout: 10_000 }).catch(() => failures.push("Favorit im dritten Browser nicht markiert"));
    // Das „Nur ich“-Foto der Galerie: als eigenes Foto da, Bild vom Server; öffentlich machen geht nur, wo es liegt.
    for (let i = 0; i < 50 && galleryPath && !thirdImages.has(galleryPath); i++) await third.waitForTimeout(200);
    const galleryShown = await third.evaluate((src) => [...document.querySelectorAll("img")].some((img) => img.src === src && img.complete && img.naturalWidth > 0), `${API}${galleryPath}`);
    if (!galleryPath || !thirdImages.has(galleryPath) || !galleryShown) failures.push(`„Nur ich“-Foto im dritten Browser nicht vom Server angezeigt (geladen: ${JSON.stringify([...thirdImages])})`);
    await third.getByText("🔒 Nur ich", { exact: true }).first().waitFor({ timeout: 5_000 }).catch(() => failures.push("„Nur ich“-Abzeichen fehlt im dritten Browser"));
    if ((await third.getByRole("button", { name: "Öffentlich machen", exact: true }).count()) !== 0) failures.push("„Öffentlich machen“ für ein Foto, das nicht auf diesem Gerät liegt");
    await recipeContext.close();
    step("Favorit, Kopie mit eigenem Foto und „Nur ich“-Foto der Galerie: im frischen Browser da, Fotos dort vom Server, im ersten auf dem Gerät mit Pfad");

    // Neuere App, älterer Server: Ein Server bis 03.12.2026, der „photos“ nicht kennt, lehnte jede Anfrage damit ab (400
    // mit `unrecognized_keys`) – nachgestellt über page.route. Die App gleicht ohne die Fotos ab, versucht es nicht
    // ständig neu, sagt es im Profil und holt die Fotos nach, sobald der Server sie kennt.
    const olderRequests = [];
    olderServer = true;
    await page.route(`${API}/api/sync`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const kinds = Object.keys(route.request().postDataJSON()?.kinds ?? {});
      olderRequests.push(kinds);
      if (!kinds.includes("photos")) return route.continue();
      const issue = { code: "unrecognized_keys", keys: ["photos"], path: ["kinds"], message: 'Unrecognized key: "photos"' };
      return route.fulfill({ status: 400, headers: { "Access-Control-Allow-Origin": site }, contentType: "application/json", body: JSON.stringify({ error: "invalid_request", details: [issue] }) });
    });
    await page.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    const [olderChooser] = await Promise.all([page.waitForEvent("filechooser"), button("🖼️ Galerie").click()]);
    await olderChooser.setFiles(photoFile);
    await button("🔒 Nur ich").click();
    await button("Speichern").last().click();
    await button("♡ Favorit").click();
    const shakshukaPhoto = (k) => (k.photos?.changes ?? []).find((r) => r.data?.recipeId === "shakshuka");
    const withFavorite = await waitForServer((k) => (k.favorites?.changes ?? []).some((r) => r.id === "shakshuka" && r.data));
    if (!(withFavorite.favorites?.changes ?? []).some((r) => r.id === "shakshuka" && r.data)) failures.push("Älterer Server: Favorit kam nicht an");
    const afterFavorite = olderRequests.length;
    await page.waitForTimeout(4000);
    if (olderRequests.length !== afterFavorite || afterFavorite > 4) failures.push(`Älterer Server: ${olderRequests.length} Anfragen (${afterFavorite} bis zum Favoriten) – fragt die App ständig neu? ${JSON.stringify(olderRequests)}`);
    if (!olderRequests.some((kinds) => kinds.includes("photos")) || olderRequests.at(-1)?.includes("photos")) failures.push(`Älterer Server: Fotos nicht einmal angeboten bzw. weiter geschickt: ${JSON.stringify(olderRequests)}`);
    if (shakshukaPhoto(withFavorite)) failures.push("Älterer Server: Foto kam trotzdem an");
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await see("außer eigene Fotos der Galerie: Das kennt dieser Server noch nicht", "Hinweis auf den älteren Server im Profil");
    step("Älterer Server ohne „photos“ (lehnt ab wie bis 03.12.2026): Favorit kommt an, Foto wartet, keine Anfragen in Schleife, Hinweis im Profil");

    // Server aktualisiert, während die App läuft: Beim nächsten Öffnen des Profils fragt sie wieder mit allen Arten – das
    // wartende Foto kommt an. Vorher neu laden, damit die App „photos“ in dieser Sitzung als unbekannt kennt.
    const beforePlan = olderRequests.length;
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    for (let i = 0; i < 40 && olderRequests.length < beforePlan + 2; i++) await page.waitForTimeout(250);
    await page.waitForTimeout(500);
    if (olderRequests.length !== beforePlan + 2) failures.push(`Älterer Server nach dem Neuladen: ${olderRequests.length - beforePlan} statt 2 Anfragen`);
    await page.unroute(`${API}/api/sync`);
    olderServer = false;
    await page.getByRole("link", { name: "Profil", exact: true }).click();
    await page.waitForURL(/\/profile$/);
    const withPhoto = await waitForServer((k) => shakshukaPhoto(k)?.data.uri?.startsWith("/api/images/"));
    if (!shakshukaPhoto(withPhoto)?.data.uri?.startsWith("/api/images/")) failures.push(`Nach dem Update des Servers: Foto nicht im Konto: ${JSON.stringify(shakshukaPhoto(withPhoto))}`);
    await see("sind auf allen deinen Geräten gleich", "Abgleich nach dem Update des Servers");
    if (await page.getByText("Das kennt dieser Server noch nicht", { exact: false }).count()) failures.push("Hinweis auf den älteren Server nach dem Update noch da");
    step("Server aktualisiert: beim nächsten Öffnen des Profils kommt das wartende Foto an, Hinweis weg");

    // Älterer Server ohne Wasser (bis 27.12.2026, V5.5): nennt keine Quellen und lehnt Gläser ab (400 „invalid_request“)
    // – nachgestellt über page.route. Kennt die App seine Antwort schon (hier vom Start der Seite), bietet sie das Glas gar
    // nicht an, sonst höchstens einmal; sie fragt nicht ständig neu, sagt im Profil, dass Wasser vorerst auf dem Gerät
    // bleibt, und schickt es, sobald der Server es kennt.
    const olderDiaryRequests = [];
    olderDiary = true;
    await page.route(`${API}/api/diary/sync`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const changes = route.request().postDataJSON()?.changes ?? [];
      olderDiaryRequests.push(changes.map((r) => r.entry?.source ?? "Löschmarke"));
      if (changes.some((r) => r.entry?.source === "wasser")) {
        return route.fulfill({ status: 400, headers: { "Access-Control-Allow-Origin": site }, contentType: "application/json", body: JSON.stringify({ error: "invalid_request" }) });
      }
      const response = await route.fetch();
      const json = await response.json();
      delete json.sources;
      return route.fulfill({ response, json });
    });
    await page.goto(`${site}/`, { waitUntil: "networkidle" });
    const beforeGlass = olderDiaryRequests.length;
    await button("Ein Glas Wasser mit 250 ml eintragen").click();
    await see("0,5 von 2 l", "Karte „Wasser“ nach dem zweiten Glas");
    await page.waitForTimeout(3000);
    const afterGlass = olderDiaryRequests.length;
    await page.waitForTimeout(3000);
    if (olderDiaryRequests.length !== afterGlass || afterGlass - beforeGlass > 3) failures.push(`Älterer Server ohne Wasser: ${olderDiaryRequests.length} Anfragen – fragt die App ständig neu? ${JSON.stringify(olderDiaryRequests)}`);
    const waterOffers = olderDiaryRequests.filter((sources) => sources.includes("wasser")).length;
    if (waterOffers > 1) failures.push(`Älterer Server ohne Wasser: Glas ${waterOffers}-mal angeboten: ${JSON.stringify(olderDiaryRequests)}`);
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await see("💧 Getrunkenes Wasser bleibt vorerst auf diesem Gerät", "Hinweis auf den älteren Server ohne Wasser im Profil");
    if (olderDiaryRequests.at(-1)?.includes("wasser")) failures.push(`Älterer Server ohne Wasser: Glas weiter geschickt: ${JSON.stringify(olderDiaryRequests)}`);
    if (JSON.stringify(await glassesOf()) !== "[250]") failures.push(`Älterer Server ohne Wasser: ${JSON.stringify(await glassesOf())} statt nur des ersten Glases im Konto`);
    step(`Älterer Server ohne Wasser (lehnt Gläser ab): das zweite Glas wartet auf dem Gerät (${waterOffers}-mal angeboten), keine Anfragen in Schleife, Hinweis im Profil`);
    // Server aktualisiert: Beim nächsten Öffnen des Profils nennt er „wasser“ – das wartende Glas geht hoch, Hinweis weg.
    await page.unroute(`${API}/api/diary/sync`);
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Profil", exact: true }).click();
    await page.waitForURL(/\/profile$/);
    const bothGlasses = await glassesBecome([250, 250]);
    if (JSON.stringify(bothGlasses) !== "[250,250]") failures.push(`Nach dem Update des Servers: Gläser im Konto ${JSON.stringify(bothGlasses)}`);
    await page.getByText("💧 Getrunkenes Wasser bleibt vorerst auf diesem Gerät", { exact: false }).waitFor({ state: "detached", timeout: 10_000 }).catch(() => failures.push("Hinweis auf den älteren Server ohne Wasser nach dem Update noch da"));
    olderDiary = false;
    step("Server kennt Wasser: beim nächsten Öffnen des Profils geht das wartende Glas hoch, Hinweis weg");
    await see("Angemeldet als Nachtschicht", "zurück im Profil");

    const [download] = await Promise.all([page.waitForEvent("download"), button("📦 Meine Daten exportieren").click()]);
    const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    if (!/^foodtracker-konto-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename())) failures.push(`Dateiname ${download.suggestedFilename()}`);
    if (exported.format !== "foodtracker-account-export" || exported.account?.email !== email) failures.push("Export ohne Konto");
    if (JSON.stringify(exported).includes("scrypt$")) failures.push("Export enthält den Passwort-Hash");
    if (!exported.diary?.some((e) => e.id === "e2e-tagebuch-1" && e.title === "Kaspressknödel")) failures.push(`Export ohne Tagebuch: ${JSON.stringify(exported.diary)}`);
    // Beide Gläser Wasser (oben) mit ihrer Menge (V5.5).
    if (exported.diary?.filter((e) => e.source === "wasser" && e.water === 250).length !== 2) failures.push(`Export ohne die zwei Gläser Wasser: ${JSON.stringify(exported.diary?.filter((e) => e.source === "wasser"))}`);
    if (exported.settings?.onboarded !== true || exported.plan?.checked?.length !== 3 || exported.plan?.booked?.length !== 2 || exported.pantry?.length !== 2) {
      failures.push(`Export ohne Essgewohnheiten, Plan oder Vorrat: ${JSON.stringify({ settings: !!exported.settings, checked: exported.plan?.checked, pantry: exported.pantry })}`);
    }
    const exportedOwn = (exported.recipes ?? []).find((r) => r.id === ownId);
    if (exportedOwn?.name !== "Nachtschicht-Schmarrn" || !exportedOwn.media?.image?.uri?.startsWith("data:image/")) failures.push(`Export ohne eigenes Rezept samt Foto: ${JSON.stringify(exportedOwn && { name: exportedOwn.name, image: exportedOwn.media?.image?.uri?.slice(0, 30) })}`);
    if (!(exported.favorites ?? []).some((f) => f.recipeId === "kaiserschmarrn")) failures.push(`Export ohne Favorit: ${JSON.stringify(exported.favorites)}`);
    const exportedPhoto = (exported.myPhotos ?? []).find((p) => p.recipeId === "kaiserschmarrn");
    if (exportedPhoto?.public !== false || !exportedPhoto.uri?.startsWith("data:image/")) failures.push(`Export ohne „Nur ich“-Foto: ${JSON.stringify(exportedPhoto && { ...exportedPhoto, uri: exportedPhoto.uri?.slice(0, 30) })}`);
    await see("gespeichert (Downloads)", "Export");
    step("„Meine Daten exportieren“ als JSON ohne Passwort-Hash, mit Tagebuch, Essgewohnheiten, Plan, Vorrat, eigenem Rezept samt Foto, Favorit und „Nur ich“-Foto");

    // „Rest der Woche neu berechnen“ mit dem Konto (V4.2 Teil 3b): In einer Kopie dieses Browsers einen Tag später
    // (Playwrights Uhr) im Tagesdialog des vierten Tages ein Gericht entfernen und den Rest der Woche neu berechnen. Das
    // Konto und ein frischer Browser, ebenfalls einen Tag später, haben danach genau diesen Plan: die entfernte Mahlzeit,
    // die neu berechnete erste Woche, die übrigen Wochen und dasselbe Startdatum.
    {
      const tomorrow = new Date(Date.now() + 86_400_000);
      const planIn = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan);
      const dishes = (plan) => JSON.stringify((plan?.weeks ?? []).flatMap((w) => w.meals).map((m) => [m.day, m.mealType, m.recipeId, m.portions, m.locked]));
      const planOnServer = (k) => (k.plan?.changes ?? []).find((r) => r.id === "plan")?.data?.plan;
      const weekContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
      const weekPage = await weekContext.newPage();
      weekPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Rest der Woche): ${e.message}`));
      await weekPage.clock.setFixedTime(tomorrow);
      await weekPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await weekPage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      const before = await planIn(weekPage);
      const dialog = weekPage.getByRole("dialog");
      // Der erste Tag ist vorbei und hat kein „✏️ Ändern“: der dritte Knopf gehört zum vierten Tag (Tag 3).
      await weekPage.getByRole("button", { name: /✏️ Ändern$/ }).nth(2).click();
      weekPage.once("dialog", (d) => d.accept());
      await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).first().click();
      await weekPage.waitForFunction(() => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.skipped ?? []).some((k) => k.startsWith("3:")), null, { timeout: 10_000 });
      await dialog.getByRole("button", { name: "🔄 Rest der Woche neu berechnen", exact: true }).click();
      await dialog.getByText("✓ Woche 1 ist neu berechnet.", { exact: true }).waitFor({ timeout: 60_000 });
      const replanned = await planIn(weekPage);
      const removed = (replanned.skipped ?? []).find((k) => k.startsWith("3:"));
      if (replanned.startDate !== before.startDate || !removed) failures.push(`Rest der Woche: Start ${replanned.startDate} statt ${before.startDate}, entfernt ${JSON.stringify(replanned.skipped)}`);
      const stored = planOnServer(await waitForServer((k) => dishes(planOnServer(k)) === dishes(replanned)));
      if (dishes(stored) !== dishes(replanned) || !(stored?.skipped ?? []).includes(removed)) failures.push(`Rest der Woche: Plan im Konto ${stored ? `anders (entfernt: ${JSON.stringify(stored.skipped)})` : "fehlt"}`);
      await weekContext.close();

      const secondContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const secondPage = await secondContext.newPage();
      secondPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (frischer Browser, Rest der Woche): ${e.message}`));
      await secondPage.clock.setFixedTime(tomorrow);
      await secondPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await secondPage.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).first().waitFor({ timeout: 10_000 });
      await secondPage.getByRole("button", { name: "Anmelden", exact: true }).click();
      await secondPage.waitForURL(/\/login$/);
      await secondPage.getByLabel("E-Mail", { exact: true }).fill(email);
      await secondPage.getByLabel("Passwort", { exact: true }).fill(second);
      await secondPage.getByRole("button", { name: "Anmelden", exact: true }).last().click();
      await secondPage.getByText(/^Woche 1/).first().waitFor({ timeout: 15_000 });
      const mealName = { breakfast: "Frühstück", lunch: "Mittagessen", dinner: "Abendessen" }[removed?.split(":")[1]];
      await secondPage.getByText(`${mealName} entfällt`, { exact: true }).first().waitFor({ timeout: 10_000 }).catch(() => {});
      const arrived = await planIn(secondPage);
      if (arrived?.startDate !== replanned.startDate || dishes(arrived) !== dishes(replanned) || !(arrived?.skipped ?? []).includes(removed)) {
        failures.push(`Rest der Woche: Im frischen Browser ${arrived ? "ein anderer Plan" : "kein Plan"} (Start ${arrived?.startDate}, entfernt ${JSON.stringify(arrived?.skipped)})`);
      }
      if (!(await secondPage.getByText(`${mealName} entfällt`, { exact: true }).count())) failures.push(`Rest der Woche: Im frischen Browser fehlt „${mealName} entfällt“`);
      await secondContext.close();
      step(`„Rest der Woche neu berechnen“ einen Tag später: „${mealName} entfällt“ und die neu berechnete Woche im Konto und im frischen Browser, gleiches Startdatum`);
    }

    // Gäste mit dem Konto (V4.3 Teil 3b): In einer Kopie dieses Browsers einen Tag später im Tagesdialog des fünften Tages
    // das erste Gericht für sechs Personen. Ein frischer Browser, ebenfalls einen Tag später, bekommt nach dem Anmelden
    // denselben Plan – mit den Gästen am Platz und der Zahl, für die jede Woche geplant ist –, zeigt „· 👥 6“, und ein Tipp
    // aufs Gericht öffnet das Rezept mit den Mengen für alle sechs.
    {
      const tomorrow = new Date(Date.now() + 86_400_000);
      const planIn = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan);
      const planOnServer = (k) => (k.plan?.changes ?? []).find((r) => r.id === "plan")?.data?.plan;
      const guests = (plan) => JSON.stringify([plan?.slotPeople ?? null, (plan?.weeks ?? []).map((w) => w.people ?? null)]);
      const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
      const guestPage = await guestContext.newPage();
      guestPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Gäste): ${e.message}`));
      await guestPage.clock.setFixedTime(tomorrow);
      await guestPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await guestPage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      const dialog = guestPage.getByRole("dialog");
      // Der erste Tag ist vorbei und hat kein „✏️ Ändern“: der vierte Knopf gehört zum fünften Tag (Tag 4).
      await guestPage.getByRole("button", { name: /✏️ Ändern$/ }).nth(3).click();
      await dialog.getByRole("button", { name: /^Personen: \d+ – ändern$/ }).first().click();
      await dialog.getByRole("button", { name: "6", exact: true }).click();
      await guestPage.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople ?? {}).includes(6), null, { timeout: 10_000 });
      const withGuests = await planIn(guestPage);
      const slotKey = Object.keys(withGuests.slotPeople ?? {}).find((k) => withGuests.slotPeople[k] === 6);
      if (!slotKey?.startsWith("4:") || withGuests.weeks.some((w) => !Number.isInteger(w.people))) {
        failures.push(`Gäste: Platz ${slotKey}, Wochen für ${JSON.stringify(withGuests.weeks.map((w) => w.people))} Personen`);
      }
      const stored = planOnServer(await waitForServer((k) => guests(planOnServer(k)) === guests(withGuests)));
      if (guests(stored) !== guests(withGuests)) failures.push(`Gäste: im Konto ${guests(stored)} statt ${guests(withGuests)}`);
      await guestContext.close();

      const freshContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const freshPage = await freshContext.newPage();
      freshPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (frischer Browser, Gäste): ${e.message}`));
      await freshPage.clock.setFixedTime(tomorrow);
      await freshPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await freshPage.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).first().waitFor({ timeout: 10_000 });
      await freshPage.getByRole("button", { name: "Anmelden", exact: true }).click();
      await freshPage.waitForURL(/\/login$/);
      await freshPage.getByLabel("E-Mail", { exact: true }).fill(email);
      await freshPage.getByLabel("Passwort", { exact: true }).fill(second);
      await freshPage.getByRole("button", { name: "Anmelden", exact: true }).last().click();
      await freshPage.getByText(/^Woche 1/).first().waitFor({ timeout: 15_000 });
      const sixAtDish = freshPage.getByText(/ · 👥 6$/).first();
      await sixAtDish.waitFor({ timeout: 10_000 }).catch(() => failures.push("Gäste: Im frischen Browser fehlt „· 👥 6“ im Plan"));
      const arrived = await planIn(freshPage);
      if (guests(arrived) !== guests(withGuests)) failures.push(`Gäste: im frischen Browser ${guests(arrived)} statt ${guests(withGuests)}`);
      if (await sixAtDish.count()) {
        await sixAtDish.click();
        await freshPage.getByText("Zutaten für 6 Person(en)", { exact: true }).waitFor({ timeout: 10_000 }).catch(() => failures.push("Gäste: Im frischen Browser zeigt das Rezept nicht die Mengen für 6"));
      }
      await freshContext.close();
      step(`Gäste mit dem Konto: ${slotKey} für 6 auf einem Gerät – im Konto und im frischen Browser derselbe Plan mit den Gästen und der Zahl jeder Woche, „· 👥 6“ im Plan, das Rezept mit den Mengen für alle`);
    }

    // Verlauf vergangener Plan-Tage mit dem Konto (V4.1 Teil 3): In einer Kopie dieses Browsers zwei Tage später
    // (Playwrights Uhr) „Neu planen“ – die beiden vergangenen Tage des alten Plans kommen in den Verlauf und ins Konto.
    // Ein frischer Browser, ebenfalls zwei Tage später, zeigt sie nach dem Anmelden unter „🕘 Verlauf“, und „Meine Daten
    // exportieren“ enthält sie. Vorher blieb der Verlauf auf dem Gerät, auf dem neu geplant wurde.
    const later = new Date(Date.now() + 2 * 86_400_000);
    const historyOnServer = (k) => (k.history?.changes ?? []).filter((r) => r.data);
    const pastContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    const pastPage = await pastContext.newPage();
    pastPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (zwei Tage später): ${e.message}`));
    await pastPage.clock.setFixedTime(later);
    await pastPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await pastPage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const oldPlan = await pastPage.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan);
    const dayOfPlan = (d) => {
      const [y, m, n] = oldPlan.startDate.split("-").map(Number);
      const date = new Date(y, m - 1, n + d);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    };
    const pastDays = [...new Set(oldPlan.weeks[0].meals.filter((m) => m.day < 2).map((m) => dayOfPlan(m.day)))].sort();
    await pastPage.getByText("Neu planen", { exact: true }).last().click();
    // Mit Wünschen (oben eingetragen) fragt die App vor der KI: „Nicht jetzt“ plant aus den vorhandenen Rezepten.
    if (await pastPage.getByText("KI-Funktionen erlauben?", { exact: true }).waitFor({ timeout: 5_000 }).then(() => true, () => false)) {
      await pastPage.getByRole("button", { name: "Nicht jetzt", exact: true }).click();
    }
    await pastPage.waitForFunction((s) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.startDate !== s, oldPlan.startDate, { timeout: 60_000 });
    const keptDays = historyOnServer(await waitForServer((k) => historyOnServer(k).length >= pastDays.length)).map((r) => r.id).sort();
    if (pastDays.length !== 2 || JSON.stringify(keptDays) !== JSON.stringify(pastDays)) failures.push(`Verlauf im Konto: ${JSON.stringify(keptDays)} statt ${JSON.stringify(pastDays)}`);
    await pastContext.close();

    const laterContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const laterPage = await laterContext.newPage();
    laterPage.on("pageerror", (e) => failures.push(`JavaScript-Fehler (frischer Browser zwei Tage später): ${e.message}`));
    await laterPage.clock.setFixedTime(later);
    await laterPage.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await laterPage.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).first().waitFor({ timeout: 10_000 });
    await laterPage.getByRole("button", { name: "Anmelden", exact: true }).click();
    await laterPage.waitForURL(/\/login$/);
    await laterPage.getByLabel("E-Mail", { exact: true }).fill(email);
    await laterPage.getByLabel("Passwort", { exact: true }).fill(second);
    await laterPage.getByRole("button", { name: "Anmelden", exact: true }).last().click();
    await laterPage.getByText(/^Woche 1/).first().waitFor({ timeout: 15_000 });
    await laterPage.getByRole("button", { name: "🕘 Verlauf", exact: true }).click();
    const dayHeadings = laterPage.getByRole("heading").filter({ hasText: /^📅/ });
    await dayHeadings.nth(Math.max(0, pastDays.length - 1)).waitFor({ timeout: 15_000 }).catch(() => {});
    const shownDays = await dayHeadings.count();
    if (shownDays !== pastDays.length) failures.push(`Frischer Browser zwei Tage später: „🕘 Verlauf“ zeigt ${shownDays} statt ${pastDays.length} Tage`);
    const exportedHistory = (await (await fetch(`${API}/api/auth/export`, { headers: { Authorization: `Bearer ${await currentToken()}` } })).json()).planHistory ?? [];
    if (JSON.stringify(exportedHistory.map((d) => d.date)) !== JSON.stringify(pastDays)) failures.push(`„Meine Daten exportieren“ ohne Verlauf: ${JSON.stringify(exportedHistory.map((d) => d.date))}`);
    await laterContext.close();
    step("Verlauf mit dem Konto: zwei Tage später neu geplant – beide vergangenen Tage im Konto, im frischen Browser unter „🕘 Verlauf“ und im Export");

    // Zeilen „Zusätzlich“ der Einkaufsliste mit dem Konto (V5.2 Teil 4b): Im ersten Browser 100 Semmeln in den Vorrat
    // (sie halten zwei Tage – „Was kann ich damit kochen?“ schlägt deshalb Rezepte damit vor, auch wenn der Plan ein paar
    // braucht) und bei Vorschlägen „🛒 Fehlendes auf die Liste“, bis mindestens zwei Zeilen dastehen – sie kommen ins
    // Konto. Ein frischer Browser zeigt sie nach dem Anmelden unter „Zusätzlich“; dort eine Zeile abhaken und eine mit „✕“
    // entfernen. Der erste bekommt beides und bucht die abgehakte in den Vorrat – im zweiten ist sie danach weg und genau
    // einmal im Vorrat. „Meine Daten exportieren“ enthält, was übrig ist. Vorher blieben die Zeilen auf dem Gerät.
    {
      const stateOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
      const extrasIn = async (p) => (await stateOf(p)).shoppingExtras ?? [];
      const stockOf = (state, id) => (state.pantry ?? []).filter((s) => s.ingredientId === id).reduce((sum, s) => sum + s.amount, 0);
      const extrasOn = (k) => k.extras?.changes ?? [];
      await page.goto(`${site}/pantry`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "＋ Lebensmittel hinzufügen", exact: true }).click();
      await page.getByPlaceholder("Zutat suchen, z. B. Tomaten").fill("Semmeln");
      await page.getByText("Semmeln", { exact: true }).last().click();
      await page.getByLabel(/^Menge in /).fill("100");
      await page.getByRole("button", { name: "Speichern", exact: true }).click();
      await page.waitForFunction(() => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").pantry ?? []).some((s) => s.ingredientId === "broetchen" && s.amount >= 100), null, { timeout: 5_000 });
      await page.goto(`${site}/leftovers`, { waitUntil: "networkidle" });
      await page.getByText("Verbraucht, was bald abläuft", { exact: true }).waitFor({ timeout: 10_000 });
      const chips = page.getByRole("button", { name: /^Fehlendes für .+ auf die Einkaufsliste setzen$/ });
      for (let i = 0; i < 6 && (await extrasIn(page)).length < 2 && (await chips.count()) > 0; i++) {
        await chips.first().click();
        await page.waitForTimeout(300);
      }
      const added = await extrasIn(page);
      const addedIds = added.map((e) => e.ingredientId).sort();
      const listed = (await waitForServer((k) => extrasOn(k).filter((r) => r.data).length === added.length)) ?? {};
      const onServer = extrasOn(listed).filter((r) => r.data);
      if (added.length < 2) failures.push(`„Zusätzlich“: nur ${added.length} Zeile(n) nach „🛒 Fehlendes auf die Liste“`);
      else if (JSON.stringify(onServer.map((r) => r.id).sort()) !== JSON.stringify(addedIds)) failures.push(`„Zusätzlich“ im Konto: ${JSON.stringify(onServer.map((r) => r.id))} statt ${JSON.stringify(addedIds)}`);
      else {
        const extrasContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
        const other = await extrasContext.newPage();
        other.on("pageerror", (e) => failures.push(`JavaScript-Fehler (frischer Browser, „Zusätzlich“): ${e.message}`));
        await other.goto(`${site}/plan`, { waitUntil: "networkidle" });
        await other.getByText("Du nutzt FoodTracker schon auf einem anderen Gerät?", { exact: false }).first().waitFor({ timeout: 10_000 });
        await other.getByRole("button", { name: "Anmelden", exact: true }).click();
        await other.waitForURL(/\/login$/);
        await other.getByLabel("E-Mail", { exact: true }).fill(email);
        await other.getByLabel("Passwort", { exact: true }).fill(second);
        await other.getByRole("button", { name: "Anmelden", exact: true }).last().click();
        await other.waitForFunction((n) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").shoppingExtras ?? []).length === n, added.length, { timeout: 15_000 });
        await other.goto(`${site}/shopping`, { waitUntil: "networkidle" });
        await other.getByText("Zusätzlich", { exact: true }).waitFor({ timeout: 10_000 });
        const extraRows = other.getByRole("checkbox").filter({ hasText: " · für " });
        const rowTexts = await extraRows.allInnerTexts();
        if (rowTexts.length !== added.length) failures.push(`Frischer Browser: ${rowTexts.length} Zeilen „Zusätzlich“ statt ${added.length}`);
        // Abhaken (die erste Zeile) und „✕“ (die zweite): der Name ist die erste Zeile des Texts.
        const nameOf = (text) => text.split("\n").map((l) => l.trim()).find((l) => /\p{L}/u.test(l));
        await extraRows.first().click();
        await other.waitForFunction(() => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").shoppingExtras ?? []).some((e) => e.checked), null, { timeout: 5_000 });
        const checkedId = (await extrasIn(other)).find((e) => e.checked)?.ingredientId;
        await other.getByRole("button", { name: `${nameOf(rowTexts[1] ?? "")} von der Einkaufsliste nehmen`, exact: true }).click();
        await other.waitForFunction((n) => document.querySelectorAll('[role="checkbox"]').length > 0 && (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").shoppingExtras ?? []).length === n, added.length - 1, { timeout: 5_000 });
        const remaining = (await extrasIn(other)).map((e) => e.ingredientId);
        const removedId = addedIds.find((id) => !remaining.includes(id));
        if (!checkedId || !removedId || checkedId === removedId) failures.push(`Frischer Browser: abgehakt ${checkedId}, entfernt ${removedId}`);
        const synced = (k) => extrasOn(k).some((r) => r.id === checkedId && r.data?.checked === true) && extrasOn(k).some((r) => r.id === removedId && r.data === null);
        if (!synced(await waitForServer(synced))) failures.push(`Haken und „✕“ aus dem frischen Browser nicht im Konto: ${JSON.stringify(extrasOn(await dataOf(await currentToken())))}`);
        const screens = process.env.WEB_SMOKE_SCREENS;
        if (screens) {
          await other.getByText("Zusätzlich", { exact: true }).scrollIntoViewIfNeeded();
          await other.screenshot({ path: path.join(screens, "34-zusaetzlich-konto-hell.jpg"), type: "jpeg", quality: 75 });
        }

        // Im ersten Browser: Haken da, entfernte Zeile weg – dann buchen.
        await page.goto(`${site}/shopping`, { waitUntil: "networkidle" });
        await syncFirst();
        const arrived = await page
          .waitForFunction(
            ([c, r]) => {
              const extras = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").shoppingExtras ?? [];
              return extras.some((e) => e.ingredientId === c && e.checked) && !extras.some((e) => e.ingredientId === r);
            },
            [checkedId, removedId],
            { timeout: 15_000 },
          )
          .then(() => true, () => false);
        if (!arrived) failures.push(`Erster Browser: Haken bzw. „✕“ aus dem frischen Browser nicht angekommen: ${JSON.stringify(await extrasIn(page))}`);
        const stockBefore = stockOf(await stateOf(page), checkedId);
        await page.getByRole("button", { name: /^🧺 Abgehaktes in den Vorrat \(\d+\)$/ }).click();
        await page.getByText(/^✓ \d+ Lebensmittel in den Vorrat gebucht\.$/).waitFor({ timeout: 5_000 });
        const afterBooking = await stateOf(page);
        const bookedAmount = stockOf(afterBooking, checkedId) - stockBefore;
        if ((afterBooking.shoppingExtras ?? []).some((e) => e.ingredientId === checkedId) || !(bookedAmount > 0)) failures.push(`Erster Browser: ${checkedId} nach dem Buchen ${bookedAmount} im Vorrat, Zeile noch da: ${JSON.stringify(afterBooking.shoppingExtras)}`);
        const bookedOnServer = (k) => extrasOn(k).some((r) => r.id === checkedId && r.data === null) && (k.pantry?.changes ?? []).some((r) => r.id.startsWith(`${checkedId}@`) && r.data);
        if (!bookedOnServer(await waitForServer(bookedOnServer))) failures.push(`Gebuchte Zeile „Zusätzlich“ nicht als Löschmarke bzw. Vorrat nicht im Konto (${checkedId})`);

        // Im frischen Browser: die gebuchte Zeile ist weg, der Vorrat hat sie genau einmal.
        await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        const gone = await other
          .waitForFunction(
            ([c, total]) => {
              const state = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}");
              const stock = (state.pantry ?? []).filter((s) => s.ingredientId === c).reduce((sum, s) => sum + s.amount, 0);
              return !(state.shoppingExtras ?? []).some((e) => e.ingredientId === c) && Math.abs(stock - total) < 0.05;
            },
            [checkedId, stockOf(afterBooking, checkedId)],
            { timeout: 15_000 },
          )
          .then(() => true, () => false);
        if (!gone) failures.push(`Frischer Browser nach dem Buchen: ${JSON.stringify(await extrasIn(other))}, ${checkedId} im Vorrat ${stockOf(await stateOf(other), checkedId)} statt ${stockOf(afterBooking, checkedId)}`);
        if ((await other.getByRole("checkbox").filter({ hasText: " · für " }).count()) !== added.length - 2) failures.push("Frischer Browser: gebuchte bzw. entfernte Zeile steht noch unter „Zusätzlich“");
        const exported = (await (await fetch(`${API}/api/auth/export`, { headers: { Authorization: `Bearer ${await currentToken()}` } })).json()).shoppingExtras ?? [];
        const expected = addedIds.filter((id) => id !== checkedId && id !== removedId);
        if (JSON.stringify(exported.map((e) => e.ingredientId).sort()) !== JSON.stringify(expected)) failures.push(`„Meine Daten exportieren“: „Zusätzlich“ ${JSON.stringify(exported.map((e) => e.ingredientId))} statt ${JSON.stringify(expected)}`);
        await extrasContext.close();
        step(`Zeilen „Zusätzlich“ mit dem Konto: ${added.length} aus „Was kann ich kochen?“ im Konto und im frischen Browser; dort abgehakt und „✕“, im ersten angekommen und gebucht – im frischen danach weg und genau einmal im Vorrat; der Rest im Export`);
      }
    }

    // „Abgleich ausschalten“ (V0.2 Teil 3b): „Abbrechen“ in der Rückfrage löscht nichts; „Ausschalten“ widerruft – der
    // Server löscht alles Abgeglichene samt Fotos, auf dem Gerät bleibt alles, und nichts geht mehr hoch, auch nicht nach
    // dem Neuladen. „Abgleich mit dem Konto einschalten“ fragt wieder (mit „Abbrechen“); nach dem Ja gleicht die App von
    // vorn ab – alles ist wieder im Konto, die Fotos unter neuen Pfaden.
    {
      const owner = `user:${account.id}`;
      const dbFile = path.join(dataDir, "foodtracker.db");
      const photoFileOf = (uri) => path.join(dataDir, "photos", uri.slice("/api/images/".length));
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await see("sind auf allen deinen Geräten gleich", "Abgleich vor dem Ausschalten");
      const before = accountDataOf(dbFile, owner);
      if (before === 0) failures.push("Vor dem Ausschalten keine Daten im Konto");
      page.once("dialog", (dialog) => dialog.dismiss());
      await button("Abgleich ausschalten").click();
      await page.waitForTimeout(500);
      if (accountDataOf(dbFile, owner) !== before) failures.push("„Abbrechen“ hat Abgeglichenes gelöscht");
      let question = "";
      page.once("dialog", (dialog) => {
        question = dialog.message();
        dialog.accept();
      });
      await button("Abgleich ausschalten").click();
      await see("Abgleich ausgeschaltet und auf dem Server gelöscht", "Bestätigung nach dem Ausschalten des Abgleichs");
      if (!question.includes("Abgleich ausschalten?") || !question.includes("Auf diesem Gerät bleibt alles")) failures.push(`Rückfrage beim Abgleich: ${question}`);
      if (accountDataOf(dbFile, owner) !== 0) failures.push(`Nach dem Ausschalten noch ${accountDataOf(dbFile, owner)} Datensätze im Konto`);
      if (fs.existsSync(photoFileOf(ownPath)) || fs.existsSync(photoFileOf(galleryPath))) failures.push("Fotos nach dem Ausschalten noch im Bildspeicher");
      if ((await syncConsentOf(await currentToken()))?.action !== "withdrawn") failures.push(`Widerruf des Abgleichs nicht beim Konto: ${JSON.stringify(await syncConsentOf(await currentToken()))}`);
      await page.reload({ waitUntil: "networkidle" });
      await see("der Abgleich mit deinem Konto ist ausgeschaltet", "Hinweis „aus“ nach dem Neuladen");
      if (await page.getByText("Mit deinem Konto abgleichen?", { exact: true }).count()) failures.push("Frage nach dem Abgleich nach „Abgleich ausschalten“ wieder da");
      const local = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
      if (!local.plan || !(local.myRecipes ?? []).some((r) => r.id === ownId)) failures.push("Plan oder eigenes Rezept nach dem Ausschalten nicht mehr auf dem Gerät");
      dataSyncs = 0;
      await page.goto(`${site}/recipe/linsen_dal`, { waitUntil: "networkidle" });
      await button("♡ Favorit").click();
      await button("♥ Favorit").waitFor({ timeout: 5_000 });
      await page.waitForTimeout(2500);
      if (dataSyncs !== 0 || accountDataOf(dbFile, owner) !== 0) failures.push(`Nach dem Ausschalten ging etwas zum Konto (${dataSyncs} Abgleich(e))`);
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await button("🔄 Abgleich mit dem Konto einschalten").click();
      await button("Abbrechen").click();
      await button("🔄 Abgleich mit dem Konto einschalten").waitFor({ timeout: 10_000 });
      if ((await syncConsentOf(await currentToken()))?.action !== "withdrawn" || dataSyncs !== 0) failures.push("„Abbrechen“ hat den Abgleich eingeschaltet");
      await button("🔄 Abgleich mit dem Konto einschalten").click();
      await button("🔄 Ja, abgleichen").click();
      await see("sind auf allen deinen Geräten gleich", "Abgleich nach dem erneuten Einschalten");
      const again = await waitForServer(
        (k) =>
          (k.favorites?.changes ?? []).some((r) => r.id === "linsen_dal" && r.data) &&
          ownOnServer(k)?.data.recipe.media?.image?.uri?.startsWith("/api/images/") &&
          galleryOnServer(k)?.data.uri?.startsWith("/api/images/"),
      );
      if (!(again.favorites?.changes ?? []).some((r) => r.id === "linsen_dal" && r.data)) failures.push("Nach dem erneuten Einschalten: neuer Favorit nicht im Konto");
      if (!(again.plan?.changes ?? []).some((r) => r.id === "plan" && r.data)) failures.push("Nach dem erneuten Einschalten: Plan nicht im Konto");
      ownPath = ownOnServer(again)?.data.recipe.media?.image?.uri;
      galleryPath = galleryOnServer(again)?.data.uri;
      if (!ownPath?.startsWith("/api/images/") || !galleryPath?.startsWith("/api/images/")) failures.push(`Nach dem erneuten Einschalten: Fotos nicht im Bildspeicher (${ownPath}, ${galleryPath})`);
      if ((await syncConsentOf(await currentToken()))?.action !== "given") failures.push("Nach dem erneuten Einschalten: keine Einwilligung beim Konto");
      step("„Abgleich ausschalten“: Rückfrage, der Server löscht alles Abgeglichene samt Fotos, auf dem Gerät bleibt es, nichts geht mehr hoch; wieder eingeschaltet (nach „Abbrechen“) gleicht die App von vorn ab");
    }

    // Widerruf auf einem anderen Gerät, während dieses offen ist (V0.2 Teil 3c): Der Server nimmt den nächsten Abgleich
    // nicht mehr an (403 consent_required mit dem Widerruf) – die App schaltet den Abgleich hier ebenfalls aus und sendet
    // nichts mehr, statt „keine Verbindung“ zu zeigen und es jede Minute neu zu versuchen. Kennt der Server keine
    // Einwilligung (nachgestellt, wie nach dem Update eines älteren Servers, der das Ja nicht speichern konnte), fragt die
    // App neu; nach dem Ja gleicht sie wieder ab – von vorn, denn der Widerruf hat alles im Konto gelöscht.
    {
      const owner = `user:${account.id}`;
      const dbFile = path.join(dataDir, "foodtracker.db");
      const refusals = [];
      const onRefusal = (r) => r.url().endsWith("/api/sync") && r.status() === 403 && refusals.push(r);
      /** Die gespeicherte Antwort zum Abgleich, sobald sie `ready` erfüllt (der Zustand wird kurz nach der Änderung gespeichert). */
      const storedSyncConsent = async (ready) => {
        let value;
        for (let i = 0; i < 20; i++) {
          value = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").syncConsent);
          if (ready(value)) break;
          await page.waitForTimeout(100);
        }
        return value;
      };
      page.on("response", onRefusal);
      refusalExpected = true;
      await see("sind auf allen deinen Geräten gleich", "Abgleich vor dem Widerruf auf einem anderen Gerät");
      const otherDevice = { Authorization: `Bearer ${await currentToken()}`, "X-Device-Id": "e2e-anderes-0001" };
      const withdrawal = await fetch(`${API}/api/consents/sync`, { method: "DELETE", headers: otherDevice });
      if (!withdrawal.ok) failures.push(`Widerruf auf dem anderen Gerät: HTTP ${withdrawal.status}`);
      // Hier ohne Neuladen etwas ändern (die Darstellung gehört zu den Einstellungen): Der Abgleich danach bekommt 403.
      dataSyncs = 0;
      await button("Dunkel").click();
      for (let i = 0; i < 50 && refusals.length === 0; i++) await page.waitForTimeout(200);
      if (refusals.length === 0) failures.push("Nach dem Widerruf auf dem anderen Gerät kein abgelehnter Abgleich (403)");
      else {
        const refusal = await refusals[0].json();
        if (refusal.error !== "consent_required" || refusal.consent?.action !== "withdrawn") failures.push(`Ablehnung des Abgleichs: ${JSON.stringify(refusal)}`);
      }
      await see("der Abgleich mit deinem Konto ist ausgeschaltet", "Hinweis „aus“ nach dem Widerruf auf einem anderen Gerät");
      if (await page.getByText("Mit deinem Konto abgleichen?", { exact: true }).count()) failures.push("Nach dem Widerruf auf einem anderen Gerät fragt die App neu, statt aus zu bleiben");
      const local = await storedSyncConsent((c) => c?.on === false && c?.at !== null);
      if (local?.on !== false || local?.owner !== owner) failures.push(`Antwort zum Abgleich nach dem Widerruf: ${JSON.stringify(local)}`);
      const sent = dataSyncs;
      await button("Hell").click();
      await page.waitForTimeout(3000);
      if (dataSyncs !== sent) failures.push(`Nach dem Widerruf noch ${dataSyncs - sent} Abgleich(e) – die App versucht es weiter`);
      if (accountDataOf(dbFile, owner) !== 0) failures.push(`Nach dem Widerruf auf dem anderen Gerät ${accountDataOf(dbFile, owner)} Datensätze im Konto`);
      await button("Automatisch (wie das Gerät)").click();

      // Der Server kennt keine Einwilligung (nachgestellt): Die App fragt neu, statt es weiter zu versuchen.
      await page.route(`${API}/api/sync`, (route) =>
        route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "consent_required", kind: "sync", consent: null }) }),
      );
      await button("🔄 Abgleich mit dem Konto einschalten").click();
      await button("🔄 Ja, abgleichen").click();
      for (let i = 0; i < 50 && refusals.length < 2; i++) await page.waitForTimeout(200);
      await see("Mit deinem Konto abgleichen?", "Frage nach dem Abgleich, wenn der Server keine Einwilligung kennt");
      const unasked = await storedSyncConsent((c) => c?.on === false && c?.at === null);
      if (unasked?.on !== false || unasked?.at !== null) failures.push(`Antwort zum Abgleich, wenn der Server keine Einwilligung kennt: ${JSON.stringify(unasked)}`);
      await page.unroute(`${API}/api/sync`);
      await button("🔄 Ja, abgleichen").click();
      await page.getByText("Mit deinem Konto abgleichen?", { exact: true }).waitFor({ state: "detached", timeout: 10_000 });
      await see("sind auf allen deinen Geräten gleich", "Abgleich nach dem neuen Ja");
      const back = await waitForServer((k) => (k.plan?.changes ?? []).some((r) => r.id === "plan" && r.data));
      if (!(back.plan?.changes ?? []).some((r) => r.id === "plan" && r.data)) failures.push("Nach dem neuen Ja: Plan nicht wieder im Konto");
      page.off("response", onRefusal);
      refusalExpected = false;
      step("Widerruf auf einem anderen Gerät: Der nächste Abgleich bekommt 403, die App schaltet ihn hier aus und sendet nichts mehr; kennt der Server keine Einwilligung, fragt sie neu, nach dem Ja gleicht sie von vorn ab");
    }

    // Platz für Fotos im Konto (V0.3 Teil 1b, Test-Server mit PHOTO_QUOTA_MB=1): Ohne GET /api/storage (älterer Server)
    // zeigt das Profil keine Zeile, sonst „📷 Fotos im Konto: … von 1 MB“. Bis auf 2 KB gefüllt (zwei Fotos über die
    // Schnittstelle der Galerie) nimmt der Server ein öffentliches Foto für die Galerie nicht mehr an: Die App zeigt seine
    // Meldung und „nur privat gespeichert“ statt „Ohne Verbindung …“. Das private Foto hat auch im Abgleich keinen Platz –
    // im Konto steht es ohne Foto, auf dem Gerät bleibt es, und auf „Heute“ und im Profil steht der Hinweis. Der gilt für
    // die Sitzung, deshalb hier ohne Neuladen weiter (Plan → Rezept → zurück). Ist wieder Platz, hat das nächste neue Foto
    // Platz, und der Hinweis ist weg.
    {
      const asAccount = async () => ({ "Content-Type": "application/json", Authorization: `Bearer ${await currentToken()}` });
      const storageOf = async () => (await (await fetch(`${API}/api/storage`, { headers: await asAccount() })).json()).photos ?? null;
      const spaceLine = (usage) => {
        if (!usage) return "(GET /api/storage ohne Antwort)";
        const { used, limit } = photoSpaceMb(usage);
        const de = (n) => new Intl.NumberFormat("de", { maximumFractionDigits: 1 }).format(n);
        return `📷 Fotos im Konto: ${de(used)} von ${de(limit)} MB`;
      };
      const newestPhoto = () =>
        page.evaluate(() => [...(JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").myPhotos ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null);
      const openPlannedRecipe = async () => {
        await page.getByText(/^\d+([,.]\d)? Portion\(en\)/).first().click();
        await page.waitForURL(/\/recipe\//);
        return decodeURIComponent(new URL(page.url()).pathname.split("/").pop());
      };
      const hint = "Dein Platz für Fotos im Konto ist voll (bis 1 MB): Neue Fotos bleiben vorerst nur auf diesem Gerät.";

      await page.route(`${API}/api/storage`, (route) =>
        route.fulfill({ status: 404, headers: { "Access-Control-Allow-Origin": site }, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) }),
      );
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await see("sind auf allen deinen Geräten gleich", "Abgleich vor dem Platz für Fotos");
      if (await page.getByText("Fotos im Konto", { exact: false }).count()) failures.push("Zeile „Fotos im Konto“ ohne GET /api/storage (älterer Server)");
      await page.unroute(`${API}/api/storage`);
      await page.reload({ waitUntil: "networkidle" });
      const start = await storageOf();
      if (start?.limitBytes !== 1024 * 1024) failures.push(`GET /api/storage mit PHOTO_QUOTA_MB=1: ${JSON.stringify(start)}`);
      await see(spaceLine(start), "Zeile „Fotos im Konto“ im Profil");

      // Bis auf 2 KB füllen, mit Fotos von höchstens 500 KB (die Galerie nimmt data-URIs bis 700 000 Zeichen). Der Server
      // prüft nur die ersten Bytes, also genügt das kleine JPEG mit Füllbytes dahinter.
      const head = Buffer.from(jpeg.split(",")[1], "base64");
      const padded = (bytes) => `data:image/jpeg;base64,${Buffer.concat([head, Buffer.alloc(Math.max(0, bytes - head.length), 7)]).toString("base64")}`;
      const fillIds = [];
      for (let i = 0; i < 4; i++) {
        const now = await storageOf();
        const room = now ? now.limitBytes - now.usedBytes - 2_000 : 0;
        if (room <= 0) break;
        const body = JSON.stringify({ authorName: "Nachtschicht", uri: padded(Math.min(500_000, room)) });
        const res = await fetch(`${API}/api/recipes/shakshuka/photos`, { method: "POST", headers: await asAccount(), body });
        if (!res.ok) {
          failures.push(`Platz füllen: HTTP ${res.status} ${await res.text()}`);
          break;
        }
        fillIds.push((await res.json()).id);
      }
      const filled = await storageOf();
      if (filled?.limitBytes - filled?.usedBytes !== 2_000) failures.push(`Nach dem Füllen nicht genau 2 KB frei: ${JSON.stringify(filled)}`);

      // Öffentliches Foto in der App: kein Platz – die Meldung des Servers, gespeichert nur privat.
      await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await page.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      const photoRecipe = await openPlannedRecipe();
      const [fullChooser] = await Promise.all([page.waitForEvent("filechooser"), button("🖼️ Galerie").click()]);
      await fullChooser.setFiles(photoFile);
      await button("🌍 Öffentlich").click();
      await button("Speichern").last().click();
      await see("Dein Platz für Fotos auf dem Server ist voll (bis 1 MB).", "Meldung des Servers beim öffentlichen Foto");
      await see("Das Foto wurde nur privat gespeichert.", "„nur privat gespeichert“ beim öffentlichen Foto");
      if (await page.getByText("Ohne Verbindung zum Server", { exact: false }).count()) failures.push("Galerie meldet „Ohne Verbindung“ statt der Meldung des Servers");

      // Im Abgleich auch kein Platz: im Konto ohne Foto, auf dem Gerät mit.
      let mine = await newestPhoto();
      for (let i = 0; i < 40 && !(mine?.recipeId === photoRecipe && mine.public === false); i++) {
        await page.waitForTimeout(250);
        mine = await newestPhoto();
      }
      if (mine?.recipeId !== photoRecipe || mine.public !== false) failures.push(`Foto nach „nur privat gespeichert“ nicht privat auf dem Gerät: ${JSON.stringify(mine && { ...mine, uri: mine.uri?.slice(0, 30) })}`);
      const onServer = (k) => (k.photos?.changes ?? []).find((r) => r.id === mine?.id && r.data);
      const refused = onServer(await waitForServer((k) => onServer(k)));
      if (!refused || refused.data.uri !== undefined) failures.push(`Foto ohne Platz im Konto: ${JSON.stringify(refused && { ...refused.data, uri: refused.data.uri?.slice(0, 30) })} statt ohne Foto`);
      const kept = await newestPhoto();
      if (!kept?.uri?.startsWith("data:image/") || kept.server !== undefined) failures.push(`Foto ohne Platz nicht auf dem Gerät behalten: ${JSON.stringify(kept && { uri: kept.uri?.slice(0, 30), server: kept.server })}`);

      // Hinweis auf „Heute“ und im Profil (ohne Neuladen dorthin; „Heute“ und Plan haben dann je einen Link „Profil“, beide
      // führen dorthin).
      await page.goBack();
      await page.waitForURL(/\/plan$/);
      await page.getByText("Heute", { exact: true }).last().click();
      await see(hint, "Hinweis „Platz voll“ auf „Heute“");
      await page.getByRole("link", { name: "Profil", exact: true }).first().click();
      await page.waitForURL(/\/profile$/);
      // „Heute“ bleibt darunter geladen (unsichtbar) – also den sichtbaren Hinweis suchen.
      await page
        .getByText(hint, { exact: false })
        .filter({ visible: true })
        .first()
        .waitFor({ timeout: 10_000 })
        .catch(() => failures.push("Hinweis „Platz voll“ im Profil fehlt"));
      await see(spaceLine(await storageOf()), "Zeile „Fotos im Konto“ bei vollem Platz");

      // Platz schaffen (die Füllfotos löschen): Das nächste neue Foto hat Platz, der Hinweis ist weg.
      for (const id of fillIds) {
        const res = await fetch(`${API}/api/photos/${id}`, { method: "DELETE", headers: await asAccount() });
        if (!res.ok) failures.push(`Füllfoto löschen: HTTP ${res.status}`);
      }
      await page.goBack();
      await page.waitForURL((url) => new URL(url).pathname === "/");
      await page.getByText("Plan", { exact: true }).last().click();
      await page.waitForURL(/\/plan$/);
      await openPlannedRecipe();
      const [againChooser] = await Promise.all([page.waitForEvent("filechooser"), button("🖼️ Galerie").click()]);
      await againChooser.setFiles(photoFile);
      await button("🔒 Nur ich").click();
      await button("Speichern").last().click();
      let again = await newestPhoto();
      for (let i = 0; i < 60 && !(again?.id !== mine?.id && again?.server); i++) {
        await page.waitForTimeout(250);
        again = await newestPhoto();
      }
      if (again?.id === mine?.id || !again?.server?.startsWith("/api/images/")) failures.push(`Neues Foto mit Platz nicht im Konto: ${JSON.stringify(again && { id: again.id, server: again.server })}`);
      await page.goBack();
      await page.waitForURL(/\/plan$/);
      await page.getByText("Heute", { exact: true }).last().click();
      // Der Plan kam per Tab dazu (eigener Eintrag im Verlauf), also geht Expo Router 58 für „Heute“ im Browser-Verlauf
      // zurück (history.go) – die Adresse wechselt erst einige Millisekunden nach dem Tipp. Ein page.goto davor überholt
      // das Zurückgehen: goto bricht ab (ERR_ABORTED), oder nach /profile lädt der Browser wieder „/“ (BACKLOG.md,
      // Erkenntnis vom 25.12.2026, geklärt am 26.12.2026). Deshalb erst warten, bis „Heute“ in der Adresse steht.
      await page.waitForURL((url) => new URL(url).pathname === "/");
      await page.getByText("Kalorien heute", { exact: false }).first().waitFor({ timeout: 10_000 }).catch(() => {});
      if (await page.getByText(hint, { exact: false }).count()) failures.push("Hinweis „Platz voll“ bleibt, obwohl ein neues Foto wieder Platz hatte");
      // Weiter im Profil wie vorher.
      await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
      step("Platz für Fotos (PHOTO_QUOTA_MB=1): Zeile im Profil (älterer Server: keine), bei vollem Platz das öffentliche Foto mit der Meldung des Servers nur privat, im Abgleich ohne Foto im Konto und auf dem Gerät behalten, Hinweis auf „Heute“ und im Profil – nach dem Löschen hat ein neues Foto Platz, der Hinweis ist weg");
    }

    await button("🗑️ Konto löschen").click();
    await see("Das lässt sich nicht rückgängig machen.", "Rückfrage");
    await field("Zum Bestätigen: dein Passwort").fill(first);
    await button("Konto endgültig löschen").click();
    await see("Das Passwort stimmt nicht.", "falsches Passwort beim Löschen");
    await field("Zum Bestätigen: dein Passwort").fill(second);
    await button("Konto endgültig löschen").click();
    await see("Dein Konto ist gelöscht.", "Konto löschen");
    // Danach geht das Tagebuch nicht unter der Geräte-Kennung wieder auf den Server (Backlog V0.2 Teil 2).
    await see("Die automatische Sicherung ist auf diesem Gerät aus", "Sicherung nach „Konto löschen“");
    await page.waitForTimeout(2000);
    const deviceAfterDelete = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/server/v1") ?? "{}"));
    for (const id of new Set([deviceId, ...Object.values(deviceAfterDelete.deviceIds ?? {})])) {
      if (id && recordsOf(path.join(dataDir, "foodtracker.db"), `device:${id}`) !== 0) failures.push(`Nach „Konto löschen“ wieder unter der Geräte-Kennung gesichert (${id})`);
    }
    if (accountsWith(path.join(dataDir, "foodtracker.db"), email) !== 0) failures.push("Konto steht nach dem Löschen noch auf dem Server");
    if (syncRecordsOf(path.join(dataDir, "foodtracker.db"), `user:${account.id}`) !== 0) failures.push("Tagebuch, Plan, Vorrat oder Rezepte des Kontos stehen nach dem Löschen noch auf dem Server");
    if (ownPath && fs.existsSync(path.join(dataDir, "photos", ownPath.slice("/api/images/".length)))) failures.push("Foto des eigenen Rezepts liegt nach dem Löschen noch im Bildspeicher");
    if (galleryPath && fs.existsSync(path.join(dataDir, "photos", galleryPath.slice("/api/images/".length)))) failures.push("„Nur ich“-Foto liegt nach dem Löschen noch im Bildspeicher");
    await button("Anmelden oder registrieren").click();
    await field("E-Mail").fill(email);
    await field("Passwort").fill(second);
    await button("Anmelden").last().click();
    await see("E-Mail-Adresse oder Passwort stimmt nicht.", "Anmelden nach dem Löschen");
    step("Konto löschen (falsch, dann richtig), danach keine Anmeldung und weder Tagebuch noch Plan, Vorrat, Rezepte oder Fotos des Kontos mehr; die Sicherung bleibt aus");

    // Einwilligung vor den KI-Funktionen: Ohne „Einverstanden“ geht keine KI-Anfrage an den Server. Seit V0.2 Teil 4 weist
    // der Server Zustimmung und Widerruf nach (/api/consents/ai) – ohne Konto für das Gerät, mit Konto für das Konto.
    const improveRequests = [];
    page.on("request", (r) => r.url().includes("/api/recipes/improve") && improveRequests.push(r.headers()["x-ai-consent"] ?? null));
    const aiConsentRequests = [];
    page.on("request", (r) => r.url().endsWith("/api/consents/ai") && aiConsentRequests.push({ method: r.method(), device: r.headers()["x-device-id"] }));
    const aiConsentOf = async (headers) => (await (await fetch(`${API}/api/consents`, { headers })).json()).consents?.ai ?? null;
    const dialogTitle = () => page.getByText("KI-Funktionen erlauben?", { exact: true });
    const improveButton = () => button("✨ Text mit KI verbessern");
    await page.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await improveButton().click();
    await see("KI-Funktionen erlauben?", "Frage vor der ersten KI-Funktion");
    await see("Zum Verbessern schickt FoodTracker", "was an die KI geht");
    await see("Bist du unter 14, brauchst du dafür die Zustimmung eines Elternteils", "Hinweis zur Zustimmung eines Elternteils vor der KI");
    await see("willigst du ausdrücklich ein", "ausdrückliche Einwilligung für Gesundheitsangaben");
    await button("Nicht jetzt").click();
    await dialogTitle().waitFor({ state: "hidden", timeout: 5_000 });
    await page.waitForTimeout(300);
    if (improveRequests.length > 0) failures.push(`„Nicht jetzt“ hat trotzdem ${improveRequests.length} KI-Anfrage(n) geschickt`);
    if (aiConsentRequests.length > 0) failures.push(`„Nicht jetzt“ hat trotzdem eine Einwilligung gemeldet: ${JSON.stringify(aiConsentRequests)}`);
    step("„Nicht jetzt“: Dialog zu, keine KI-Anfrage, nichts auf dem Server");

    await improveButton().click();
    await see("KI-Funktionen erlauben?", "Frage nach „Nicht jetzt“ erneut");
    await button("Einverstanden").click();
    // Der Testserver hat keine KI: Die Anfrage kommt an (mit Einwilligung) und meldet das.
    await see("Auf diesem Server sind die KI-Funktionen nicht eingerichtet", "KI-Anfrage nach der Einwilligung");
    if (improveRequests.length !== 1 || improveRequests[0] !== String(AI_CONSENT_VERSION)) failures.push(`Nach „Einverstanden“: ${JSON.stringify(improveRequests)}`);
    // Erst der Nachweis auf dem Server, dann die Anfrage – für dieses Gerät (ohne Konto).
    const aiPut = aiConsentRequests.find((r) => r.method === "PUT");
    if (!aiPut) failures.push("„Einverstanden“ ohne Nachweis auf dem Server (PUT /api/consents/ai)");
    const aiDevice = aiPut?.device ?? "";
    const aiGiven = await aiConsentOf({ "X-Device-Id": aiDevice });
    if (aiGiven?.action !== "given" || aiGiven?.version !== AI_CONSENT_VERSION) failures.push(`Einwilligung nicht auf dem Server: ${JSON.stringify(aiGiven)}`);
    const consent = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").aiConsent);
    if (consent?.on !== true || consent?.version !== AI_CONSENT_VERSION || consent?.owner !== `device:${aiDevice}` || Number.isNaN(Date.parse(consent?.at))) {
      failures.push(`Einwilligung nicht für dieses Gerät gespeichert: ${JSON.stringify(consent)}`);
    }
    await improveButton().click();
    await page.waitForTimeout(500);
    if (await dialogTitle().isVisible()) failures.push("Nach der Einwilligung wird trotzdem wieder gefragt");
    if (improveRequests.length !== 2) failures.push(`Zweite KI-Anfrage fehlt: ${JSON.stringify(improveRequests)}`);
    const withoutHeader = await fetch(`${API}/api/recipes/improve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Device-Id": "e2e-geraet-0001" },
      body: JSON.stringify({ text: { name: "Shakshuka" }, ingredients: [{ name: "Eier", amount: "4" }], cookMinutes: 20 }),
    });
    if (withoutHeader.status !== 403 || (await withoutHeader.json()).error !== "ai_consent_required") failures.push(`Server ohne Einwilligung: HTTP ${withoutHeader.status}`);
    step("„Einverstanden“: der Server weist die Einwilligung für das Gerät nach, die Anfrage geht mit Einwilligung (Server ohne KI meldet das), danach keine Frage mehr; ohne Header lehnt der Server ab");

    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await see("Erlaubt seit", "Einwilligung im Profil");
    await button("Erlaubnis widerrufen").click();
    await see("Widerrufen. Vor der nächsten KI-Funktion fragt FoodTracker wieder.", "Widerruf im Profil");
    await page.waitForTimeout(300);
    const revokedAi = await page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").aiConsent);
    if (revokedAi?.on !== false) failures.push(`Einwilligung nach dem Widerruf noch an: ${JSON.stringify(revokedAi)}`);
    const aiWithdrawn = await aiConsentOf({ "X-Device-Id": aiDevice });
    if (aiWithdrawn?.action !== "withdrawn") failures.push(`Widerruf nicht auf dem Server: ${JSON.stringify(aiWithdrawn)}`);
    await page.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await improveButton().click();
    await see("KI-Funktionen erlauben?", "Frage nach dem Widerruf");
    await button("§ Datenschutzerklärung").click();
    await page.waitForURL(/\/legal$/);
    await see("FoodTracker hat kein Mindestalter", "Abschnitt Mindestalter (mit Server)");
    if (improveRequests.length !== 2) failures.push(`Nach dem Widerruf trotzdem gesendet: ${JSON.stringify(improveRequests)}`);
    // Seit dem Schluss von V0.2 sind die Texte mit Server fertig (kein „Entwurf“), und im Impressum steht das
    // Kontaktformular als Link – beides nach den echten Angaben in src/legal/angaben.ts.
    const legalTexts = require("tsx/cjs/api").require("../src/legal/texte.ts", __filename);
    const serverDraft = legalTexts.missingLegalInfo({ withServer: true }).length > 0;
    const draftShown = (await page.getByText("📝 Entwurf", { exact: true }).count()) > 0;
    if (draftShown !== serverDraft) failures.push(`Impressum mit Server: „Entwurf“ ${draftShown ? "angezeigt" : "fehlt"}, erwartet ${serverDraft ? "ja" : "nein"}`);
    if (legalTexts.contactFormNeedsServer()) {
      if (await page.getByText(/^Telefon: /).count()) failures.push("Impressum mit Kontaktformular nennt noch eine Telefonnummer");
      await page.getByText("in FoodTracker unter ✉️ Kontakt", { exact: true }).click();
      await page.waitForURL(/\/contact$/);
      await see("Deine Nachricht geht direkt an den Betreiber von FoodTracker.", "Kontaktformular aus dem Impressum");
    }
    step("Widerruf im Profil (auf dem Server nachgewiesen), danach fragt die App wieder; „Mindestalter“ in der Datenschutzerklärung, Impressum mit Kontaktformular ohne „Entwurf“");

    // Eine Einwilligung von vor V0.2 Teil 4 lag nur auf dem Gerät (und galt für alle darauf): Nach dem Update weist der
    // Server sie einmal nachträglich nach, für das Gerät. Wer sich auf dem Gerät registriert, nimmt sie ins Konto mit
    // (wie alles, was das Gerät ohne Konto hat); wer sich danach mit einem anderen Konto anmeldet, wird gefragt.
    const legacyAiContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await legacyAiContext.addInitScript((at) => {
      if (sessionStorage.getItem("e2e-legacy-ai")) return;
      sessionStorage.setItem("e2e-legacy-ai", "1");
      localStorage.setItem("foodtracker/state/v2", JSON.stringify({ aiConsent: { version: 3, at } }));
    }, "2026-12-04T09:00:00.000Z");
    const legacyAi = await legacyAiContext.newPage();
    legacyAi.on("pageerror", (e) => failures.push(`JavaScript-Fehler (ältere Einwilligung): ${e.message}`));
    const legacyAiRequests = [];
    legacyAi.on("request", (r) => r.url().endsWith("/api/consents/ai") && legacyAiRequests.push({ method: r.method(), device: r.headers()["x-device-id"] }));
    const legacyImprove = [];
    legacyAi.on("request", (r) => r.url().includes("/api/recipes/improve") && legacyImprove.push(r.headers()["x-ai-consent"] ?? null));
    const aiStateOf = () => legacyAi.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").aiConsent);
    await legacyAi.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    for (let i = 0; i < 50 && !legacyAiRequests.some((r) => r.method === "PUT"); i++) await legacyAi.waitForTimeout(100);
    const legacyDevice = legacyAiRequests.find((r) => r.method === "PUT")?.device ?? "";
    if (!legacyDevice) failures.push("Ältere Einwilligung nicht nachträglich nachgewiesen");
    const legacyGiven = await aiConsentOf({ "X-Device-Id": legacyDevice });
    if (legacyGiven?.action !== "given" || legacyGiven?.version !== AI_CONSENT_VERSION) failures.push(`Ältere Einwilligung nicht auf dem Server: ${JSON.stringify(legacyGiven)}`);
    const adopted = await aiStateOf();
    if (adopted?.on !== true || adopted?.owner !== `device:${legacyDevice}` || adopted?.at !== "2026-12-04T09:00:00.000Z") failures.push(`Ältere Einwilligung nicht dem Gerät zugeordnet: ${JSON.stringify(adopted)}`);
    await legacyAi.reload({ waitUntil: "networkidle" });
    await legacyAi.waitForTimeout(1000);
    if (legacyAiRequests.filter((r) => r.method === "PUT").length !== 1) failures.push(`Ältere Einwilligung mehrmals nachgewiesen: ${JSON.stringify(legacyAiRequests)}`);
    await legacyAi.getByRole("button", { name: "✨ Text mit KI verbessern", exact: true }).click();
    await legacyAi.getByText("Auf diesem Server sind die KI-Funktionen nicht eingerichtet", { exact: false }).first().waitFor({ timeout: 10_000 });
    if (await legacyAi.getByText("KI-Funktionen erlauben?", { exact: true }).isVisible()) failures.push("Mit der älteren Einwilligung trotzdem gefragt");
    if (legacyImprove.length !== 1 || legacyImprove[0] !== String(AI_CONSENT_VERSION)) failures.push(`KI-Anfrage mit der älteren Einwilligung: ${JSON.stringify(legacyImprove)}`);
    step("Ältere Einwilligung (nur auf dem Gerät): nach dem Update einmal nachträglich auf dem Server nachgewiesen, die KI-Funktion ohne neue Frage");

    const signInOn = async (target, mail, password, register) => {
      await target.goto(`${site}/login`, { waitUntil: "networkidle" });
      if (register) {
        await target.getByRole("button", { name: "Registrieren", exact: true }).click();
        await target.getByLabel("Name (optional)", { exact: true }).fill(register);
      }
      await target.getByLabel("E-Mail", { exact: true }).fill(mail);
      await target.getByLabel("Passwort", { exact: true }).fill(password);
      await target.getByRole("button", { name: register ? "Konto anlegen" : "Anmelden", exact: true }).last().click();
      await target.getByText(`Angemeldet als ${register ?? "Anderes Konto"}`, { exact: false }).first().waitFor({ timeout: 10_000 });
      // Gerät übernommen und Einwilligungen des Kontos geholt: Danach gehört die Antwort dem Konto (bzw. ist offen).
      const session = await target.evaluate(() => JSON.parse(localStorage.getItem("foodtracker.session.v1") ?? "{}"));
      for (let i = 0; i < 50; i++) {
        const state = await target.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
        if (state.claimedFor === session.user?.id) break;
        await target.waitForTimeout(100);
      }
      await target.waitForTimeout(500);
      return session;
    };
    const aiAccount = await signInOn(legacyAi, "ki-geraet@example.org", "Passwort für die KI 123", "KI Gerät");
    const accountAi = await aiConsentOf({ Authorization: `Bearer ${aiAccount.token}` });
    if (accountAi?.action !== "given" || accountAi?.version !== AI_CONSENT_VERSION) failures.push(`Einwilligung des Geräts nicht im Konto: ${JSON.stringify(accountAi)}`);
    const afterRegister = await aiStateOf();
    if (afterRegister?.on !== true || afterRegister?.owner !== `user:${aiAccount.user?.id}`) failures.push(`Nach dem Registrieren gilt nicht die Einwilligung des Kontos: ${JSON.stringify(afterRegister)}`);
    await legacyAi.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await legacyAi.getByRole("button", { name: "✨ Text mit KI verbessern", exact: true }).click();
    await legacyAi.getByText("Auf diesem Server sind die KI-Funktionen nicht eingerichtet", { exact: false }).first().waitFor({ timeout: 10_000 });
    if (await legacyAi.getByText("KI-Funktionen erlauben?", { exact: true }).isVisible()) failures.push("Nach dem Registrieren trotzdem gefragt");
    await legacyAi.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await legacyAi.getByText("Die Erlaubnis gilt für dein Konto", { exact: false }).first().waitFor({ timeout: 10_000 });
    step("Registrieren auf diesem Gerät: Die Einwilligung des Geräts kommt ins Konto, keine neue Frage; das Profil sagt, dass sie fürs Konto gilt");

    await fetch(`${API}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "anderes-konto@example.org", password: "Passwort vom anderen Konto", name: "Anderes Konto" }),
    });
    await legacyAi.getByRole("button", { name: "Abmelden", exact: true }).click();
    await legacyAi.getByText("Nicht angemeldet", { exact: false }).first().waitFor({ timeout: 10_000 });
    const otherAccount = await signInOn(legacyAi, "anderes-konto@example.org", "Passwort vom anderen Konto", null);
    if ((await aiConsentOf({ Authorization: `Bearer ${otherAccount.token}` })) !== null) failures.push("Das andere Konto hat eine Einwilligung, ohne gefragt worden zu sein");
    await legacyAi.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    const beforeOther = legacyImprove.length;
    await legacyAi.getByRole("button", { name: "✨ Text mit KI verbessern", exact: true }).click();
    await legacyAi.getByText("KI-Funktionen erlauben?", { exact: true }).waitFor({ timeout: 10_000 });
    await legacyAi.getByRole("button", { name: "Nicht jetzt", exact: true }).click();
    await legacyAi.waitForTimeout(300);
    if (legacyImprove.length !== beforeOther) failures.push("Das andere Konto hat ohne Einwilligung eine KI-Anfrage geschickt");
    step("Anmelden mit einem anderen Konto auf diesem Gerät: Es wird gefragt, die Einwilligung des vorigen Kontos gilt nicht");
    await legacyAiContext.close();

    // Server-Adresse (9.2 Teil 7): Profil → Server – ein Gerät, angemeldet beim Standard-Server, wechselt zu einem
    // anderen Server mit leerer Datenbank: abgemeldet (auch beim bisherigen Server), eigene Geräte-ID dort, das
    // Tagebuch geht ganz zum neuen. Zieht der neue Server danach auf eine leere Datenbank um, geht wieder alles hoch
    // („Neuer Server, alte Abgleich-Marken“). Zurück zur Standard-Adresse gilt die alte Geräte-ID wieder.
    const otherPort = PORT + 1;
    const OTHER = `http://127.0.0.1:${otherPort}`;
    const otherDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodtracker-account-2-"));
    let otherServer = await startServer(otherDir, otherPort);
    try {
      const switcher = await (
        await fetch(`${API}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "wechsel@example.org", password: "Passwort zum Wechseln", name: "Wechsel" }),
        })
      ).json();
      // Das Konto hat der Sicherung schon zugestimmt (z. B. auf einem anderen Gerät, in der Fassung, die die App jetzt
      // zeigt) – dann sichert die App ohne Frage.
      await fetch(`${API}/api/consents/diary`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${switcher.token}` }, body: JSON.stringify({ version: 2 }) });
      const serverContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      const sp = await serverContext.newPage();
      sp.on("pageerror", (e) => failures.push(`JavaScript-Fehler (Server wechseln): ${e.message}`));
      sp.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && failures.push(`Konsole (Server wechseln): ${m.text()}`));
      await sp.addInitScript((auth) => {
        if (sessionStorage.getItem("e2e-server")) return;
        sessionStorage.setItem("e2e-server", "1");
        const diary = [{ id: "e2e-wechsel-1", date: "2026-11-26", time: "19:00", title: "Linsen-Dal", nutrients: { kcal: 520, protein: 22, carbs: 70, fat: 14 }, source: "manuell" }];
        localStorage.setItem("foodtracker/state/v2", JSON.stringify({ deviceId: "e2e-wechsel-geraet", diary }));
        localStorage.setItem("foodtracker.session.v1", JSON.stringify(auth));
      }, { token: switcher.token, user: switcher.user });
      const spSee = async (text, what) => {
        try {
          await sp.getByText(text, { exact: false }).first().waitFor({ timeout: 15_000 });
        } catch {
          throw new Error(`${what}: „${text}“ nicht gefunden`);
        }
      };
      const until = async (check, what) => {
        for (let i = 0; i < 80; i++) {
          if (await check()) return;
          await sp.waitForTimeout(250);
        }
        throw new Error(what);
      };
      const diaryAt = async (base, headers) => {
        const res = await fetch(`${base}/api/diary/sync`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ since: 0, changes: [] }) });
        return res.ok ? (await res.json()).changes.map((r) => r.id) : [];
      };
      await sp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await spSee("Angemeldet als Wechsel", "Anmeldung vor dem Wechsel");
      await until(async () => (await diaryAt(API, { "X-Device-Id": "e2e-wechsel-geraet", Authorization: `Bearer ${switcher.token}` })).includes("e2e-wechsel-1"), "Tagebuch nicht beim Standard-Server");
      await sp.getByRole("button", { name: "🖥️ Server ›", exact: true }).click();
      await sp.waitForURL(/\/server$/);
      await spSee(`Adresse: 127.0.0.1:${PORT}`, "Server-Seite");
      await spSee("Beim Start bzw. Bauen fest eingestellt", "Herkunft der Adresse");
      await spSee("Beim Wechsel meldet dich FoodTracker ab", "Hinweis zum Abmelden");
      const address = sp.getByLabel("Andere Adresse", { exact: true });
      await address.fill("ftp://example.org");
      await sp.getByRole("button", { name: "Prüfen und verwenden", exact: true }).click();
      await spSee("Die Adresse muss mit http:// oder https:// beginnen.", "Falsches Protokoll");
      await address.fill("127.0.0.1:59999");
      await sp.getByRole("button", { name: "Prüfen und verwenden", exact: true }).click();
      await spSee("Unter dieser Adresse antwortet kein FoodTracker-Server", "Adresse ohne Server");
      if ((await sp.getByRole("button", { name: "Trotzdem verwenden", exact: true }).count()) !== 1) failures.push("Kein „Trotzdem verwenden“ bei einer Adresse ohne Server");
      await address.fill(`127.0.0.1:${otherPort}/api/health`);
      await sp.getByRole("button", { name: "Prüfen und verwenden", exact: true }).click();
      await spSee(`Jetzt mit 127.0.0.1:${otherPort} verbunden.`, "Wechsel zum anderen Server");
      await spSee("Selbst eingetragen.", "Herkunft nach dem Wechsel");
      const setting = await sp.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/server/v1") ?? "{}"));
      const otherDevice = setting.deviceIds?.[OTHER];
      if (setting.custom !== OTHER || !otherDevice || otherDevice === "e2e-wechsel-geraet") failures.push(`Einstellung nach dem Wechsel: ${JSON.stringify(setting)}`);
      await until(async () => !(await sp.evaluate(() => localStorage.getItem("foodtracker.session.v1"))), "Sitzung nach dem Wechsel noch gespeichert");
      const me = await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${switcher.token}` } });
      if (me.status !== 401) failures.push(`Beim bisherigen Server nicht abgemeldet (HTTP ${me.status})`);
      // Ein anderer Server bekommt eine eigene Geräte-Kennung – dort fragt die App vor der Sicherung neu.
      await sp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await spSee("Nicht angemeldet", "Abgemeldet nach dem Wechsel");
      await spSee("Deine Historie liegt nur auf diesem Gerät", "Neue Frage beim neuen Server");
      await sp.getByRole("button", { name: "☁️ Automatische Sicherung einschalten", exact: true }).click();
      await sp.getByRole("button", { name: "☁️ Ja, sichern", exact: true }).click();
      await until(async () => (await diaryAt(OTHER, { "X-Device-Id": otherDevice })).includes("e2e-wechsel-1"), "Tagebuch nicht beim neuen Server");
      if (recordsOf(path.join(otherDir, "foodtracker.db"), "device:e2e-wechsel-geraet") !== 0) failures.push("Der neue Server kennt die Geräte-ID des Standard-Servers");
      step("Profil → Server: andere Adresse geprüft und verwendet – abgemeldet (auch beim bisherigen Server), eigene Geräte-ID, Tagebuch beim neuen Server");

      // Der neue Server zieht auf eine leere Datenbank um (andere Kennung): Die App gleicht von vorn ab.
      await stopServer(otherServer);
      for (const f of fs.readdirSync(otherDir)) fs.rmSync(path.join(otherDir, f), { recursive: true, force: true });
      otherServer = await startServer(otherDir, otherPort);
      const otherDb = path.join(otherDir, "foodtracker.db");
      if (recordsOf(otherDb, `device:${otherDevice}`) !== 0) failures.push("Neue Datenbank ist nicht leer");
      await sp.reload({ waitUntil: "networkidle" });
      // Die leere Datenbank kennt die Einwilligung nicht (V0.2 Teil 2b): Der Server lehnt ab (403 consent_required),
      // die App fragt neu, statt still hochzuladen – nach dem Ja gleicht sie von vorn ab.
      await spSee("Deine Historie liegt nur auf diesem Gerät", "Neue Frage nach dem Umzug auf eine leere Datenbank");
      if (recordsOf(otherDb, `device:${otherDevice}`) !== 0) failures.push("Tagebuch ohne Einwilligung in der neuen Datenbank");
      await sp.getByRole("button", { name: "☁️ Automatische Sicherung einschalten", exact: true }).click();
      await sp.getByRole("button", { name: "☁️ Ja, sichern", exact: true }).click();
      await until(async () => (await diaryAt(OTHER, { "X-Device-Id": otherDevice })).includes("e2e-wechsel-1"), "Nach dem Umzug auf eine leere Datenbank fehlt das Tagebuch");
      step("Umzug auf eine leere Datenbank: andere Kennung und keine Einwilligung – die App fragt neu, nach dem Ja ist das Tagebuch wieder da");

      await sp.goto(`${site}/server`, { waitUntil: "networkidle" });
      await sp.getByRole("button", { name: "Zurück zur Standard-Adresse", exact: true }).click();
      await spSee(`Adresse: 127.0.0.1:${PORT}`, "Zurück zur Standard-Adresse");
      const back = await sp.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/server/v1") ?? "{}"));
      if (back.custom !== null || back.deviceIds?.[OTHER] !== otherDevice) failures.push(`Einstellung nach dem Zurückwechseln: ${JSON.stringify(back)}`);
      // Zurück beim Standard-Server gilt wieder die alte Geräte-Kennung – ohne Konto mit eigener Einwilligung.
      await sp.goto(`${site}/profile`, { waitUntil: "networkidle" });
      await sp.getByRole("button", { name: "☁️ Automatische Sicherung einschalten", exact: true }).click();
      await sp.getByRole("button", { name: "☁️ Ja, sichern", exact: true }).click();
      await until(async () => recordsOf(path.join(dataDir, "foodtracker.db"), "device:e2e-wechsel-geraet") === 1, "Tagebuch nach dem Zurückwechseln nicht unter der alten Geräte-ID");
      step("Zurück zur Standard-Adresse: alte Geräte-ID gilt wieder, Tagebuch dort unter ihr");
      await serverContext.close();
    } finally {
      await stopServer(otherServer);
      fs.rmSync(otherDir, { recursive: true, force: true });
    }
  } catch (e) {
    failures.push(e.message);
    failures.push(`Seite beim Fehler: ${new URL(page.url()).pathname}, zuletzt: ${navigations.slice(-6).join(" → ")}`);
    await page.screenshot({ path: path.join(os.tmpdir(), "foodtracker-account-fehler.png"), fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
    web.close();
    api.child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\nFehlgeschlagen:\n- ${failures.join("\n- ")}`);
    console.error(`Bildschirmfoto: ${path.join(os.tmpdir(), "foodtracker-account-fehler.png")}`);
    process.exit(1);
  }
  console.log("Konto-Test bestanden.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
