// Ende-zu-Ende-Test im Browser (headless Chromium über Playwright) mit echtem Server – so, wie Benjamin die App nach
// Vorrang 1 (9.5) ausprobieren soll:
//
//   1. Konto anlegen und den Abgleich mit dem Konto erlauben („Ja, abgleichen“), Daten anlegen (Fragebogen und
//      Monatsplan, eine Mahlzeit „Gegessen“, zwei Zeilen der Einkaufsliste abgehakt und in den Vorrat gebucht, ein
//      Favorit), warten, bis alles beim Server ist;
//   2. abmelden, Browserdaten löschen (wie „Website-Daten löschen“ im Browser: localStorage, Cookies, alles), neu
//      anmelden – Plan, Tagebuch, Häkchen, Vorrat und Favorit sind wieder da;
//   3. ein Rezept aus einem Testvideo mit Ton importieren: Die App lädt das Video hoch, der Server zieht mit echtem
//      ffmpeg Standbilder und Ton heraus, schickt den Ton an Whisper und alles an die KI (beide hier nachgebaut, damit
//      der Test ohne Grafikkarte und ohne Kosten läuft); danach liegt nichts mehr vom Video auf dem Server. Außer unter
//      Windows liegt ffmpeg für den Server dabei nur in einem nachgebauten Ordner von winget, nicht im PATH – wie direkt
//      nach der Installation durch start-test.cmd (Vorrang V3.2);
//   4. noch einmal Browserdaten löschen und anmelden – das importierte Rezept ist mit dem Konto wieder da.
//
//   npm run web:e2e               # baut die Web-Version für diesen Server (dist-e2e/) und spielt alles durch
//   npm run web:e2e -- --no-build # mit dem vorhandenen dist-e2e/
//
// Braucht Playwright (wie web-smoke.cjs) und ffmpeg mit ffprobe (unter Windows: winget install Gyan.FFmpeg). Der
// Server läuft auf Port 3919 (E2E_SERVER_PORT) mit leerer Datenbank in einem Temp-Ordner – nie mit der echten; Werte
// aus server/.env, die den Test verfälschen würden (Datenbank, Objektspeicher, KI, Proxy …), überschreibt das Skript.
// Schlägt fehl (Exit-Code 1), sobald ein Schritt nicht klappt oder eine Seite einen JavaScript-Fehler wirft.
const { Buffer } = require("node:buffer");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const APP = path.resolve(__dirname, "..");
const SERVER = path.resolve(APP, "../server");
const DIST = path.join(APP, "dist-e2e");
const PORT = Number(process.env.E2E_SERVER_PORT ?? 3919);
const API = `http://127.0.0.1:${PORT}`;
const MODEL = "gemma4:e4b";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };
const SHOT = path.join(os.tmpdir(), "foodtracker-e2e-fehler.png");

/** Was der nachgebaute Whisper „hört“ – mit einer Markierung, die der Server vor der KI entfernt. */
const SPOKEN = "Heute gibt es Tomaten-Spaghetti aus dem Testvideo. Dafür 400 Gramm Spaghetti und eine Dose Tomaten. [MUSIC]";
const SPOKEN_CLEAN = "Heute gibt es Tomaten-Spaghetti aus dem Testvideo. Dafür 400 Gramm Spaghetti und eine Dose Tomaten.";
/** Antwort der nachgebauten KI auf den Rezept-Import (Schema `ImportSchema` in server/src/ai/tasks.ts, Mengen für alle Portionen). */
const IMPORTED = {
  isRecipe: true,
  recipe: {
    name: "Tomaten-Spaghetti aus dem Testvideo",
    mealTypes: ["dinner"],
    cookMinutes: 20,
    servings: 4,
    ingredients: [
      { ingredientId: "spaghetti", amount: 400 },
      { ingredientId: "tomaten_dose", amount: 400 },
      { ingredientId: "knoblauch", amount: 10 },
    ],
    otherIngredients: ["1 Prise Salz"],
    steps: ["Spaghetti kochen.", "Tomaten mit Knoblauch einkochen.", "Alles mischen."],
    tags: ["schnell"],
  },
};

function build() {
  console.log(`Baue die Web-Version für ${API} …`);
  // --clear: sonst übernimmt Metro EXPO_PUBLIC_API_URL aus dem Zwischenspeicher nicht (siehe BACKLOG.md).
  const result = spawnSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", "dist-e2e"], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_API_URL: API },
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  if (result.status !== 0) throw new Error("expo export ist fehlgeschlagen");
}

/** Statische Auslieferung von dist-e2e/ wie `npx expo serve`: unbekannte Pfade bekommen index.html. */
function serveDist() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let file = path.join(DIST, decodeURIComponent(url.pathname));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return listen(server);
}

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));

/** So lange „lädt“ das nachgebaute Ollama das Modell – länger, als die App vor „Die KI wird gestartet …“ wartet (1,5 s). */
const LOAD_MS = 4000;

/**
 * Antwortet wie Ollama (GET /api/tags, GET /api/ps, POST /api/generate zum Laden, POST /api/chat ohne Streaming) und
 * merkt sich jede Anfrage an die KI. Wie bei Ollama ist das Modell erst nach dem Laden im Speicher, eine Anfrage an ein
 * nicht geladenes Modell lädt es vorher; `unload()` entspricht dem Ablauf von keep_alive nach einer Pause.
 */
function fakeOllama() {
  const chats = [];
  const loads = [];
  let loadedWith = null;
  const load = async (numCtx) => {
    if (loadedWith === numCtx) return;
    loadedWith = null;
    await new Promise((resolve) => setTimeout(resolve, LOAD_MS));
    loadedWith = numCtx;
  };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", async () => {
      const json = (status, value) => {
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(value));
      };
      if (req.method === "GET" && req.url === "/api/tags") return json(200, { models: [{ name: MODEL, model: MODEL }] });
      if (req.method === "GET" && req.url === "/api/version") return json(200, { version: "0.0.0-e2e" });
      if (req.method === "GET" && req.url === "/api/ps") {
        // Wie im Beispiel der Ollama-Doku: 81 % im Grafikspeicher.
        const running = { name: MODEL, model: MODEL, size: 6_591_830_464, size_vram: 5_333_539_264, context_length: loadedWith, expires_at: "2026-12-08T18:00:00Z" };
        return json(200, { models: loadedWith === null ? [] : [running] });
      }
      if (req.method === "POST" && req.url === "/api/generate") {
        // Nur Laden („Load model“ in der Ollama-Doku): Modell, keep_alive und Kontextlänge, kein Prompt.
        const request = JSON.parse(body);
        if (request.prompt || request.messages) return json(400, { error: "e2e: /api/generate nur zum Laden" });
        loads.push({ numCtx: request.options?.num_ctx, keepAlive: request.keep_alive });
        await load(request.options?.num_ctx ?? 4096);
        return json(200, { model: MODEL, response: "", done: true, done_reason: "load" });
      }
      if (req.method !== "POST" || req.url !== "/api/chat") return json(404, { error: "not found" });
      const chat = JSON.parse(body);
      const [system, user] = chat.messages ?? [];
      const loadedBefore = loadedWith === (chat.options?.num_ctx ?? 4096);
      chats.push({ system: system?.content ?? "", text: user?.content ?? "", images: user?.images ?? [], stream: chat.stream, think: chat.think, format: chat.format, loadedBefore });
      await load(chat.options?.num_ctx ?? 4096);
      // Nur der Rezept-Import gehört zu diesem Test – jede andere Aufgabe fällt auf (500 → Fehler in der App).
      if (!/Kochvideos/.test(system?.content ?? "")) return json(500, { error: "e2e: unerwartete KI-Aufgabe" });
      json(200, { model: MODEL, message: { role: "assistant", content: JSON.stringify(IMPORTED) }, done: true, done_reason: "stop", prompt_eval_count: 1500, eval_count: 200 });
    });
  });
  const unload = () => {
    loadedWith = null;
  };
  return listen(server).then((s) => ({ server: s, url: `http://127.0.0.1:${s.address().port}`, chats, loads, unload }));
}

/** Antwortet wie whisper.cpp (`whisper-server`, POST /inference mit dem Ton als WAV) und merkt sich, was ankam. */
function fakeWhisper() {
  const calls = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (d) => chunks.push(d));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const text = body.toString("latin1");
      calls.push({ path: req.url, wav: text.includes("RIFF") && text.includes("WAVE"), language: /name="language"\r\n\r\nauto\r\n/.test(text), bytes: body.length });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ text: SPOKEN }));
    });
  });
  return listen(server).then((s) => ({ server: s, url: `http://127.0.0.1:${s.address().port}`, calls }));
}

/** 8 Sekunden Hochkant-Video als WebM mit Ton (VP8 und Opus – das Chromium von Playwright kann kein H.264). */
function testVideo(dir) {
  const file = path.join(dir, "e2e-rezept-mit-ton.webm");
  const result = spawnSync(
    process.env.FFMPEG_PATH || "ffmpeg",
    // prettier-ignore
    ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=360x640:rate=10:duration=8", "-f", "lavfi", "-i", "sine=frequency=440:duration=8",
      "-c:v", "libvpx", "-b:v", "300k", "-c:a", "libopus", "-b:a", "48k", "-shortest", file],
    { stdio: "inherit" },
  );
  return result.status === 0 && fs.existsSync(file) ? file : null;
}

/**
 * ffmpeg nur im Ordner von winget, nicht im PATH – wie auf Benjamins Laptop direkt nach „winget install“ durch
 * start-test.cmd (Vorrang V3.2): Der Server muss es dort selbst finden. Liefert die Umgebung für den Server oder null
 * (unter Windows, wo Verknüpfungen Administrator- oder Entwicklerrechte bräuchten, und mit FFMPEG_PATH; dann läuft der
 * Test mit dem ffmpeg aus PATH bzw. FFMPEG_PATH).
 */
function wingetOnly(dataDir) {
  if (process.platform === "win32" || process.env.FFMPEG_PATH) return null;
  const onPath = (name) => (process.env.PATH ?? "").split(path.delimiter).map((dir) => dir && path.join(dir, name)).find((file) => file && fs.existsSync(file));
  const ffmpeg = onPath("ffmpeg");
  const ffprobe = onPath("ffprobe");
  if (!ffmpeg || !ffprobe) return null;
  const localAppData = path.join(dataDir, "AppData", "Local");
  const bin = path.join(localAppData, "Microsoft", "WinGet", "Packages", "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe", "ffmpeg-8.0.1-full_build", "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.symlinkSync(ffmpeg, path.join(bin, "ffmpeg"));
  fs.symlinkSync(ffprobe, path.join(bin, "ffprobe"));
  // Der Server braucht keinen PATH: Node startet er über process.execPath, ffmpeg findet er im Ordner von winget.
  const emptyPath = path.join(dataDir, "PATH-ohne-ffmpeg");
  fs.mkdirSync(emptyPath);
  return { LOCALAPPDATA: localAppData, PATH: emptyPath, FFMPEG_PATH: "", FFPROBE_PATH: "" };
}

/** Ordner, die der Server für Video-Aufträge anlegt (server/src/video/jobs.ts) – nach der Auswertung muss er leer sein. */
const videoDirsIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.startsWith("foodtracker-video-")) : []);

async function startServer(dataDir, ai, ffmpegEnv) {
  const tmp = path.join(dataDir, "tmp");
  fs.mkdirSync(tmp, { recursive: true });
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
      S3_ACCESS_KEY_ID: "",
      S3_SECRET_ACCESS_KEY: "",
      // Video-Aufträge im Temp-Ordner des Tests: So lässt sich prüfen, dass nach der Auswertung nichts liegen bleibt.
      TMPDIR: tmp,
      TEMP: tmp,
      TMP: tmp,
      // KI und Spracherkennung nachgebaut; nichts geht an Anthropic oder an ein echtes Ollama.
      AI_PROVIDER: "ollama",
      ANTHROPIC_API_KEY: "",
      OLLAMA_URL: ai.ollama,
      OLLAMA_MODEL: MODEL,
      OLLAMA_API_KEY: "",
      WHISPER_URL: ai.whisper,
      WHISPER_API_KEY: "",
      WHISPER_MODEL: "",
      VIDEO_MAX_MB: "",
      VIDEO_MAX_MINUTES: "",
      AI_REQUESTS_PER_HOUR: "",
      // Kein Proxy, kein Mail-Dienst, kein Dev-Login, keine echten Plattformen.
      TRUST_PROXY: "",
      SMTP_HOST: "",
      ALLOW_DEV_LOGIN: "",
      NODE_ENV: "",
      YOUTUBE_API_KEY: "",
      META_OEMBED_TOKEN: "",
      // ffmpeg nur im Ordner von winget (wingetOnly), sonst wie auf diesem Rechner.
      ...ffmpegEnv,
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
      if (res.ok) return { child, tmp, log: () => log };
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
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "foodtracker-e2e-"));
  const video = testVideo(dataDir);
  if (!video) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    console.error("ffmpeg fehlt (unter Windows: winget install Gyan.FFmpeg) – ohne ffmpeg gibt es keinen Video-Import.");
    process.exit(2);
  }
  if (!process.argv.includes("--no-build")) build();
  if (!fs.existsSync(path.join(DIST, "index.html"))) {
    console.error("Kein dist-e2e/ – ohne --no-build starten");
    process.exit(2);
  }

  const ollama = await fakeOllama();
  const whisper = await fakeWhisper();
  const winget = wingetOnly(dataDir);
  const api = await startServer(dataDir, { ollama: ollama.url, whisper: whisper.url }, winget);
  const web = await serveDist();
  const site = `http://127.0.0.1:${web.address().port}`;
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  const page = await context.newPage();
  const failures = [];
  page.on("pageerror", (e) => failures.push(`JavaScript-Fehler: ${e.message}`));
  // Fehlerantworten zählen unten einzeln (401 beim Abmelden ist erwartet); Chromium meldet sie zusätzlich in der Konsole.
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && failures.push(`Konsole: ${m.text()}`));
  page.on("response", (r) => r.url().startsWith(`${API}/api/`) && r.status() >= 400 && r.status() !== 401 && failures.push(`${r.request().method()} ${r.url().slice(API.length)}: HTTP ${r.status()}`));

  const email = "e2e-nachtschicht@example.org";
  const password = "Testpasswort für den Ende-zu-Ende-Test";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (label) => page.getByLabel(label, { exact: true });
  // Nur sichtbare Treffer: Der Stapel der Navigation behält vorige Bildschirme (versteckt) im Dokument.
  const see = async (text, what, timeout = 15_000) => {
    try {
      await page.getByText(text, { exact: typeof text === "string" ? false : undefined }).filter({ visible: true }).first().waitFor({ timeout });
    } catch {
      throw new Error(`${what}: „${text}“ nicht gefunden`);
    }
  };
  const tab = async (name) => {
    await page.getByText(name, { exact: true }).last().click();
    await page.waitForTimeout(300);
  };
  const started = Date.now();
  const step = (text) => console.log(`✓ ${text} (${Math.round((Date.now() - started) / 1000)} s)`);

  // Daten des Kontos beim Server, wie die App sie abgleicht (lib/dataSync.ts bzw. lib/diary.ts).
  const token = () => page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker.session.v1") ?? "{}").token);
  const accountData = async (bearer) => {
    const headers = { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` };
    const kinds = Object.fromEntries(["settings", "plan", "pantry", "recipes", "favorites", "texts", "photos"].map((k) => [k, { since: 0 }]));
    const sync = await fetch(`${API}/api/sync`, { method: "POST", headers, body: JSON.stringify({ kinds }) });
    const diary = await fetch(`${API}/api/diary/sync`, { method: "POST", headers: { ...headers, "X-Device-Id": "e2e-pruefer-0001" }, body: JSON.stringify({ since: 0, changes: [] }) });
    const live = (records) => (records ?? []).filter((r) => r.data ?? r.entry);
    const data = sync.ok ? (await sync.json()).kinds : {};
    return {
      settings: live(data.settings?.changes),
      plan: live(data.plan?.changes),
      pantry: live(data.pantry?.changes),
      recipes: live(data.recipes?.changes),
      favorites: live(data.favorites?.changes),
      diary: diary.ok ? live((await diary.json()).changes) : [],
    };
  };
  const waitForAccount = async (ready, what) => {
    const bearer = await token();
    let data = {};
    for (let i = 0; i < 80; i++) {
      data = await accountData(bearer);
      if (ready(data)) return data;
      await page.waitForTimeout(250);
    }
    throw new Error(`${what} nicht beim Server: ${JSON.stringify(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.map((r) => r.id)])))}`);
  };
  /** Wie „Website-Daten löschen“: Tab weg, alles der Seite gelöscht (localStorage, Cookies …), Seite neu öffnen. */
  const clearBrowserData = async () => {
    await page.goto("about:blank");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Storage.clearDataForOrigin", { origin: site, storageTypes: "all" });
    await cdp.detach();
    await context.clearCookies();
  };
  /** Nach dem Löschen: Im Plan steht der Hinweis „Anmelden“, dort anmelden; zurück im Plan steht „Woche 1“. */
  const signInFromPlan = async (what) => {
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await see("Du nutzt FoodTracker schon auf einem anderen Gerät?", `${what}: Hinweis „Anmelden“ im leeren Plan`);
    if (await page.getByText(/^Woche 1/).count()) throw new Error(`${what}: Plan nach dem Löschen der Browserdaten noch da`);
    const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k === "foodtracker.session.v1"));
    if (left.length) throw new Error(`${what}: Anmeldung nach dem Löschen noch gespeichert`);
    await button("Anmelden").click();
    await page.waitForURL(/\/login$/);
    await field("E-Mail").fill(email);
    await field("Passwort").fill(password);
    await button("Anmelden").last().click();
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 20_000 });
  };
  const planOnDevice = () =>
    page.evaluate(() => {
      const plan = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan;
      return plan ? `${plan.startDate}: ${plan.weeks.flatMap((w) => w.meals.map((m) => `${m.day}/${m.mealType}/${m.recipeId}`)).join(" ")}` : null;
    });

  try {
    // 0. Der Server meldet die nachgebaute KI und den Video-Import mit Spracherkennung (ffmpeg gefunden, WHISPER_URL).
    const health = await (await fetch(`${API}/api/health`)).json();
    if (health.ai?.provider !== "ollama" || health.ai?.state !== "ready") throw new Error(`KI laut /api/health: ${JSON.stringify(health.ai)}`);
    if (health.import?.video?.transcription !== true) throw new Error(`Video-Import laut /api/health: ${JSON.stringify(health.import)} – findet der Server ffmpeg und ffprobe?\n${api.log()}`);
    if (winget && !/Video-Import: +an \(ffmpeg [^)]* aus dem Ordner von winget\)/.test(api.log())) throw new Error(`ffmpeg nicht aus dem Ordner von winget:\n${api.log()}`);
    step(`Server mit leerer Datenbank, nachgebauter KI und Whisper, Video-Import an (ffmpeg${winget ? " nur im Ordner von winget, nicht im PATH" : ""})`);

    // 1. Konto anlegen.
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await button("Anmelden oder registrieren").click();
    await page.waitForURL(/\/login$/);
    await button("Registrieren").click();
    await see("Ein Mindestalter gibt es nicht", "Hinweis zur Zustimmung eines Elternteils");
    await field("Name (optional)").fill("Ende zu Ende");
    await field("E-Mail").fill(email);
    await field("Passwort").fill(password);
    await button("Konto anlegen").click();
    await see("Angemeldet als Ende zu Ende", "nach der Registrierung");
    // Vor dem Abgleich mit dem Konto fragt die App (Backlog V0.2 Teil 3b) – erst nach „Ja, abgleichen“ gehen Plan,
    // Vorrat und Essgewohnheiten zum Konto. Nach dem Löschen der Browserdaten gilt das Ja des Kontos ohne neue Frage.
    await see("Mit deinem Konto abgleichen?", "Frage nach dem Abgleich");
    await button("🔄 Ja, abgleichen").click();
    await page.getByText("Mit deinem Konto abgleichen?", { exact: true }).waitFor({ state: "detached", timeout: 15_000 });
    step("Konto mit E-Mail und Passwort angelegt, Abgleich mit dem Konto erlaubt");

    // 2. Daten anlegen: Fragebogen und Monatsplan, eine Mahlzeit gegessen, zwei Zeilen gekauft und gebucht, ein Favorit.
    await page.goto(`${site}/plan`, { waitUntil: "networkidle" });
    await tab("Fragen beantworten");
    for (let i = 0; i < 5; i++) await tab("Weiter");
    await tab("Monatsplan erstellen");
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    const plan = await planOnDevice();
    if (!plan) throw new Error("Kein Plan auf dem Gerät gespeichert");
    await tab("Heute");
    await see("Heute auf dem Plan", "Mahlzeiten von heute");
    await page.getByText("Gegessen", { exact: true }).first().click();
    const eatenLine = page.getByText(/^\d{2}:\d{2} · 🗓️ Plan · \d+ kcal$/).first();
    await eatenLine.waitFor({ timeout: 10_000 });
    const eaten = await eatenLine.textContent();
    // Nach dem ersten Eintrag fragt die App, ob sie das Tagebuch auf dem Server sichern darf (Backlog V0.2 Teil 2).
    await see("Tagebuch auf dem Server sichern?", "Frage nach der Sicherung");
    await tab("☁️ Ja, sichern");
    await page.getByText("Tagebuch auf dem Server sichern?", { exact: true }).waitFor({ state: "detached", timeout: 15_000 });
    await tab("Einkauf");
    await page.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    // Abgehaktes rutscht nach unten (V5.4): Oben steht danach die nächste offene Zeile.
    await page.getByRole("checkbox").nth(0).click();
    await page.getByRole("checkbox").nth(0).click();
    await tab("🧺 Abgehaktes in den Vorrat (2)");
    await see("✓ 2 Lebensmittel in den Vorrat gebucht.", "Abgehaktes in den Vorrat");
    const cart = await page.getByText(/^2 von \d+ im Wagen$/).first().textContent();
    await tab("Vorrat");
    const pantryLine = page.getByText(/^\d+ Lebensmittel$/).first();
    await pantryLine.waitFor({ timeout: 10_000 });
    const pantry = await pantryLine.textContent();
    await page.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await button("♡ Favorit").click();
    await button("♥ Favorit").waitFor({ timeout: 10_000 });
    const before = await waitForAccount(
      (d) =>
        d.settings.length === 1 &&
        d.plan.some((r) => r.id === "plan") &&
        d.plan.filter((r) => r.id.startsWith("c:")).length === 2 &&
        d.plan.filter((r) => r.id.startsWith("b:")).length === 2 &&
        d.plan.some((r) => r.id.startsWith("e:")) &&
        d.pantry.length > 0 &&
        d.favorites.some((r) => r.id.includes("shakshuka")) &&
        d.diary.length === 1,
      "Plan, Häkchen, Vorrat, Favorit und Tagebuch",
    );
    step(`Daten angelegt und beim Server: Plan (${plan.split(" ").length - 1} Mahlzeiten), „Gegessen“ (${eaten}), ${cart}, Vorrat ${pantry}, Favorit; ${before.plan.length + before.pantry.length + before.favorites.length + before.settings.length} Einträge im Abgleich, 1 im Tagebuch`);

    // 3. Abmelden, Browserdaten löschen, neu anmelden – alles ist wieder da.
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await see("sind auf allen deinen Geräten gleich", "Abgleich im Profil");
    await button("Abmelden").click();
    await see("Nicht angemeldet", "nach dem Abmelden");
    await clearBrowserData();
    await signInFromPlan("Erstes Löschen");
    const planAfter = await planOnDevice();
    if (planAfter !== plan) throw new Error(`Plan nach dem Anmelden anders:\nvorher ${plan}\nnachher ${planAfter}`);
    await tab("Heute");
    await see(eaten, "Tagebuch-Eintrag „Gegessen“ nach dem Anmelden");
    if ((await page.getByText("✓", { exact: true }).count()) < 1) failures.push("Gegessene Mahlzeit nach dem Anmelden nicht abgehakt");
    await tab("Einkauf");
    await see(cart, "Abgehakte Zeilen nach dem Anmelden");
    await see("🧺 Abgehaktes in den Vorrat (0)", "Gebuchte Zeilen nach dem Anmelden");
    await tab("Vorrat");
    await see(pantry, "Vorrat nach dem Anmelden");
    await page.goto(`${site}/recipe/shakshuka`, { waitUntil: "networkidle" });
    await button("♥ Favorit").waitFor({ timeout: 10_000 }).catch(() => failures.push("Favorit nach dem Anmelden fehlt"));
    step("Abgemeldet, Browserdaten gelöscht, neu angemeldet: Plan, Tagebuch, Häkchen, gebuchte Zeilen, Vorrat und Favorit wieder da");

    // 4. Rezept aus einem Testvideo mit Ton: hochladen, echtes ffmpeg, nachgebautes Whisper und KI. Vorher hat der
    // Server das Modell beim Start geladen; wie nach einer Pause hat Ollama es inzwischen wieder entladen (keep_alive) –
    // vor dem Import lädt der Server es neu, und die App zeigt solange „Die KI wird gestartet …“ (Backlog V3.1).
    if (ollama.loads.length !== 1) failures.push(`Beim Start ${ollama.loads.length}-mal geladen statt einmal vorgeladen`);
    ollama.unload();
    await page.goto(`${site}/recipes`, { waitUntil: "networkidle" });
    await button("📲 Aus Instagram/TikTok/YouTube").click();
    await page.waitForURL(/\/recipe\/import$/);
    await see("Der Server wertet Bilder und Ton aus und löscht das Video gleich danach.", "Hinweis zum Video-Import");
    await field("Beschreibung (optional)").fill("Schnelles Abendessen aus dem Testvideo");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 10_000 }), page.getByText("🎬 Video auswählen", { exact: true }).click()]);
    await chooser.setFiles(video);
    await see(`✓ ${path.basename(video)} · 0:08 · `, "Gewähltes Video");
    await see("Bilder und Ton werden auf dem Server ausgewertet", "Video wird hochgeladen statt Einzelbilder");
    await button("Rezept erstellen").click();
    await button("Einverstanden").click();
    await see("Die KI wird gestartet", "Hinweis, solange der Server das Modell lädt", 10_000);
    await see("Prüfe das Rezept und speichere es.", "Rezept aus dem Video", 120_000);
    if (ollama.loads.length !== 2 || ollama.loads.some((l) => l.numCtx !== 16384 || l.keepAlive !== "30m")) failures.push(`Laden des Modells: ${JSON.stringify(ollama.loads)}`);
    if (ollama.chats.some((c) => !c.loadedBefore)) failures.push("Die KI-Anfrage kam, bevor das Modell geladen war");
    if (!/gemma4:e4b ist geladen \(nach [\d,]+ s\) und rechnet auf der Grafikkarte \(5,3 von 6,6 GB im Grafikspeicher\)/.test(api.log())) {
      failures.push("Im Server-Fenster fehlt die Zeile, dass das Modell geladen ist und auf der Grafikkarte rechnet");
    }
    await see("Ausgewertet: 6 Bilder aus dem Video, das Gesprochene und die Beschreibung.", "Hinweis zum Ton");
    const [chat] = ollama.chats;
    const [heard] = whisper.calls;
    if (ollama.chats.length !== 1) failures.push(`${ollama.chats.length} Anfragen an die KI statt 1`);
    if (whisper.calls.length !== 1 || !heard.wav || !heard.language || heard.path !== "/inference") failures.push(`Whisper: ${JSON.stringify(whisper.calls)}`);
    if (chat) {
      if (chat.images.length !== 6 || chat.images.some((img) => !img.startsWith("/9j/"))) failures.push(`An die KI: ${chat.images.length} Bilder (JPEG: ${chat.images.map((i) => i.startsWith("/9j/"))})`);
      if (!chat.text.includes(SPOKEN_CLEAN) || chat.text.includes("[MUSIC]")) failures.push(`Gesprochenes nicht (bereinigt) bei der KI:\n${chat.text}`);
      if (!chat.text.includes("Schnelles Abendessen aus dem Testvideo")) failures.push("Beschreibung nicht bei der KI");
      if (chat.stream !== false || chat.think !== false || typeof chat.format !== "object") failures.push(`Anfrage an Ollama: stream ${chat.stream}, think ${chat.think}, format ${typeof chat.format}`);
    }
    const leftovers = videoDirsIn(api.tmp);
    if (leftovers.length) failures.push(`Nach der Auswertung liegen noch Ordner des Videos auf dem Server: ${leftovers.join(", ")}`);
    await button("Speichern").click();
    await page.waitForURL(/\/recipe\/import_/);
    await see("Tomaten-Spaghetti aus dem Testvideo", "Gespeichertes Rezept");
    await see("Importiert", "Quelle des Rezepts");
    const imported = await waitForAccount((d) => d.recipes.some((r) => r.data?.recipe?.name === IMPORTED.recipe.name), "Importiertes Rezept");
    const saved = imported.recipes.find((r) => r.data?.recipe?.name === IMPORTED.recipe.name).data.recipe;
    if (saved.source?.kind !== "import" || saved.ingredients?.find((i) => i.ingredientId === "spaghetti")?.amount !== 100) failures.push(`Rezept im Konto: ${JSON.stringify(saved).slice(0, 300)}`);
    step("Rezept aus Testvideo mit Ton: hochgeladen, 6 Standbilder und Gesprochenes (Whisper) an die KI, Video auf dem Server gelöscht, Rezept gespeichert und im Konto");

    // 5. Noch einmal Browserdaten löschen und anmelden: Das importierte Rezept ist wieder da.
    await page.goto(`${site}/profile`, { waitUntil: "networkidle" });
    await button("Abmelden").click();
    await see("Nicht angemeldet", "zweites Abmelden");
    await clearBrowserData();
    await signInFromPlan("Zweites Löschen");
    await page.goto(`${site}/recipes`, { waitUntil: "networkidle" });
    await page.getByText("Meine", { exact: true }).filter({ visible: true }).first().click();
    await page.getByText("Tomaten-Spaghetti aus dem Testvideo", { exact: true }).filter({ visible: true }).first().click();
    await see("Importiert", "Importiertes Rezept nach dem zweiten Anmelden");
    await see("1 Prise Salz", "Zutaten des importierten Rezepts");
    step("Browserdaten noch einmal gelöscht, angemeldet: Das importierte Rezept ist wieder da");
  } catch (e) {
    failures.push(e.message);
    await page.screenshot({ path: SHOT, fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
    web.close();
    ollama.server.close();
    whisper.server.close();
    api.child.kill();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\nFehlgeschlagen:\n- ${failures.join("\n- ")}`);
    console.error(`Bildschirmfoto: ${SHOT}`);
    process.exit(1);
  }
  console.log("Ende-zu-Ende-Test bestanden.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
