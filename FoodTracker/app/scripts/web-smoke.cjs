// Rauchtest der Web-Version im Browser (headless Chromium über Playwright).
//
//   npm run web:export                # baut die statische Web-Version nach dist/
//   npm run web:smoke                 # öffnet jede Seite und spielt Fragebogen (Chips melden ihren Zustand) → Monatsplan
//                                     # → Einkauf (zwei Zeilen abhaken, „Abgehaktes in den Vorrat“, ohne Server kein
//                                     # „Liefern lassen“) → Vorrat → „Gegessen“ durch, danach „Entdecken“
//                                     # (Community „Bald verfügbar“), die Tab-Leiste bei 360 px in fünf Sprachen und Tauschen
//                                     # (zuerst 30 Rezepte, nicht alle Fotos auf einmal; Gegessenes bleibt mit „✓“ und
//                                     # ohne 🔒, wenn ein anderes Gericht getauscht wird), den „🕘 Verlauf“ vergangener
//                                     # Plan-Tage nach „Neu planen“ zwei Tage später, den Tagesdialog (Ersetzen mit
//                                     # Suche und Hinweis bei unpassenden Rezepten, Entfernen mit Rückfrage, „… entfällt“,
//                                     # Hinzufügen; andere Tage bleiben, wie sie waren; „Rest der Woche neu berechnen“
//                                     # plant nur diese Woche um die Änderungen herum neu; Gäste je Gericht und für den
//                                     # ganzen Tag, „👥 Zurück auf …“ im Plan, „Neu planen“ behält sie; das Rezept aus
//                                     # Plan und Tagesdialog mit den Mengen für alle, umschaltbar auf eine Portion,
//                                     # samt Resteverwertung, ein anderes Gericht am Platz je Portion; der Kochmodus aus
//                                     # dem Rezept: Zutaten für alle wie im Rezept, Schritte über Knöpfe, Pfeiltasten und
//                                     # Wischen mit den Zutaten des Schritts, Bildschirm bleibt an; mit Playwrights Uhr die
//                                     # Timer: Starten, Anhalten, „+1 Min.“, Ton und Vibration beim Ablauf, Wiederholung
//                                     # nach 10 Sekunden, Ruhe nach dem Beenden, klingelt auch im Rezept; „Als gegessen
//                                     # abhaken“ am Ende: aus dem Plan wie „Gegessen“ im Plan, sonst eine Portion
//                                     # ins Tagebuch), „Reste einplanen“ (Fragebogen mit Hinweisen, Zeile im Profil,
//                                     # Speichern lässt den Plan, „Neu planen“ kocht Abendessen für das Mittagessen am
//                                     # nächsten Tag mit, Reste im Plan und unter „Heute“, Tauschen am Tag danach lässt
//                                     # sie stehen, „Neu planen“ am Tag danach behält sie als Reste von gestern samt
//                                     # Rückfrage und Hinweis „schon gekocht“), „Was kann ich damit kochen?“
//                                     # (Abschnitte, Wege dorthin, leerer
//                                     # Vorrat) mit „📅 Einplanen“ (Tag und Mahlzeit, Warnung bei bald Ablaufendem, die
//                                     # Einkaufsliste rechnet nach, „Im Plan ansehen“; Vorrat, der erst nach dem Planen
//                                     # dazukam, kauft sie nicht noch einmal – auch nach „Rest der Woche neu
//                                     # berechnen“ und für die Reste nach „🍳 Doppelt kochen“ in der Bestätigung bzw.
//                                     # im Tagesdialog), zuletzt „Bald verfügbar“
//                                     # im Rezept, im Profil, bei der Anmeldung und beim Übersetzen (Französisch),
//                                     # Videos je Sprache (Deutsch, Englisch, sonst die YouTube-Suche),
//                                     # Wasser in der Ernährungshistorie (Ø an Tagen mit Wasser, Balken, je Tag),
//                                     # Gewicht im Profil (Eintragen, Ändern, gestern, lb, Löschen mit Rückfrage) und
//                                     # in der Ernährungshistorie (zuletzt, Änderung, Kurve, je Tag), der Vorschlag
//                                     # fürs Kalorienziel (Ø der Woche, „Nein, danke“, Annehmen, „Rückgängig“, Plan),
//                                     # dann die Ernährungshistorie: öffnet mit „Alles“ und „Wird für immer
//                                     # gespeichert“, merkt sich die Wahl, Umzug aus dem alten Speicherort,
//                                     # Export (JSON, CSV), Import nach gelöschten Browserdaten ohne Duplikate und
//                                     # der Hinweis bei vollem Speicher; mit nachgestelltem Server die Foto- und
//                                     # Bon-Erkennung (Fotos verkleinert als JPEG, Unlesbares geht nicht hinaus);
//                                     # dazu „Impressum & Datenschutz“ (Link oben
//                                     # auf jeder Seite, „Entwurf“, solange Angaben fehlen, Hinweis auf Englisch),
//                                     # zuletzt das Kontaktformular (ohne Server über die E-Mail-App, mit
//                                     # nachgestelltem Server Prüfen, Senden, Dank, Hinweis bei 429, älterer Server),
//                                     # dazu jede Seite in hell und dunkel wie der Browser (prefers-color-scheme): Schema,
//                                     # Hintergrund und keine Schrift unter 4,5 : 1, und die Auswahl „Darstellung“ im
//                                     # Profil (gegen das Gerät, nach dem Neuladen, Browserleiste)
//   WEB_SMOKE_SCREENS=../reports/screens/<Tag> npm run web:smoke   # dazu Screenshots für den Tagesbericht
//   npm run web:pages && npm run web:smoke -- dist-pages   # dasselbe für GitHub Pages (Unterpfad /Bennitut)
//
// Den Unterpfad erkennt der Test selbst an den Skript-Pfaden in index.html. Gibt es eine 404.html, verhält sich
// der Testserver wie GitHub Pages: unbekannte Adressen bekommen 404.html mit Status 404, alles außerhalb des
// Unterpfads ist nicht erreichbar. Zusätzlich prüft er dann Web-App-Manifest und Symbole unter dem Unterpfad.
//
// Playwright ist keine Abhängigkeit der App (in der Cloud-Sitzung ist es vorinstalliert). Lokal im App-Ordner:
//   npm install --no-save playwright && npx playwright install chromium
// Schlägt fehl (Exit-Code 1), sobald eine Seite einen JavaScript-Fehler wirft oder der Ablauf hängt.
const { Buffer } = require("node:buffer");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

// npm-Skripte laufen im App-Ordner; dort legt `expo export` den Ordner dist/ an.
const DIST = path.resolve(process.argv[2] ?? "dist");
const ROUTES = ["/", "/scan", "/plan", "/recipes", "/pantry", "/shopping", "/profile", "/onboarding", "/settings", "/server", "/login", "/recipe/edit", "/recipe/import", "/recipe/cook", "/leftovers", "/admin", "/users", "/legal", "/contact"];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };

/** Hintergrund neben der schmalen Spalte (`frame`) je Schema aus src/components/colors.ts, als „rgb(r, g, b)“. */
function frameColors() {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/components/colors.ts"), "utf8");
  const [light, dark] = [...source.matchAll(/^ {4}frame: "#([0-9A-F]{6})",$/gm)].map(([, hex]) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
  });
  if (!light || !dark) throw new Error("frame in src/components/colors.ts nicht gefunden");
  return { light, dark };
}

/**
 * Läuft im Browser: Schema am Dokument, Hintergrund der Seite und jeder sichtbare Text mit Buchstaben oder Ziffern
 * gegen seinen Hintergrund (durchsichtige Flächen darüber verrechnet). Unter 4,5 : 1 (große Schrift 3 : 1) kommt in
 * `low`. Gedimmtes (Deckkraft unter 1, z. B. abgehakte Zeilen oder gesperrte Knöpfe) und Verstecktes zählt nicht.
 */
function contrastScan() {
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const v = m[1].split(",").map((x) => parseFloat(x));
    return [v[0], v[1], v[2], v[3] ?? 1];
  };
  const channel = (x) => {
    const c = x / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const blend = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0) {
        layers.push(c);
        if (c[3] >= 1) break;
      }
    }
    return layers.reverse().reduce((acc, layer) => blend(layer, acc), [255, 255, 255]);
  };
  const dimmed = (el) => {
    for (let e = el; e; e = e.parentElement) {
      if (parseFloat(getComputedStyle(e).opacity) < 1 || e.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };
  const low = [];
  let texts = 0;
  for (const el of document.querySelectorAll("body *")) {
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join("")
      .trim();
    if (!own || !/[\p{L}\p{N}]/u.test(own)) continue;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (box.width === 0 || box.height === 0 || style.visibility === "hidden" || dimmed(el)) continue;
    texts++;
    const bg = background(el);
    const [a, b] = [luminance(blend(parse(style.color), bg)), luminance(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (parseInt(style.fontWeight, 10) >= 700 && size >= 18.66);
    if (ratio < (large ? 3 : 4.5)) low.push(`„${own.slice(0, 40)}“ ${ratio.toFixed(2)} : 1 (${style.color} auf rgb(${bg.map(Math.round).join(", ")}))`);
  }
  return { scheme: document.documentElement.style.colorScheme, body: getComputedStyle(document.body).backgroundColor, texts, low };
}

/** Unterpfad aus den Skript-Pfaden von index.html, z. B. "/Bennitut" – oder "" für die Wurzel. */
function detectBase(root) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  return html.match(/src="([^"]*)\/_expo\/static\/js\/web\//)?.[1] ?? "";
}

/** Katalogvideos einer Sprache aus server/src/data/videos/<sprache>.ts: Rezept-ID → { youtubeId, channel }. */
function videoTable(language) {
  const file = path.resolve(__dirname, "../../server/src/data/videos", `${language}.ts`);
  const table = new Map();
  for (const m of fs.readFileSync(file, "utf8").matchAll(/^ {2}(\w+): \{ youtubeId: "([\w-]+)", title: "(?:[^"\\]|\\.)*", channel: ("(?:[^"\\]|\\.)*") \},$/gm)) {
    table.set(m[1], { youtubeId: m[2], channel: JSON.parse(m[3]) });
  }
  return table;
}

/** IDs der Katalogzutaten, die nicht vegan sind (Fleisch, Fisch, Milch, Eier, Honig …), aus server/src/data/ingredients.ts. */
function nonVeganIngredients() {
  const file = path.resolve(__dirname, "../../server/src/data/ingredients.ts");
  const source = fs.readFileSync(file, "utf8");
  const all = [...source.matchAll(/^ {2}ing\("([a-z0-9_]+)",.*\], \d+(?:\.\d+)?, \d+(?:\.\d+)?, \d+, "(vegan|vegetarisch|fisch|fleisch)"/gm)];
  if (all.length !== source.split("\n").filter((line) => /^ {2}ing\(/.test(line)).length) throw new Error("Zutaten in ingredients.ts nicht vollständig gelesen");
  return all.filter((m) => m[2] !== "vegan").map((m) => m[1]);
}

/** Ein Rezept mit Video in der einen Sprache und ohne in der anderen (als Liste, leer wenn es keins gibt). */
function pickRecipe(has, lacks) {
  const id = [...has.keys()].find((recipeId) => !lacks.has(recipeId));
  return id ? [id] : [];
}

/**
 * Statischer Server. Ohne 404.html: Fallback auf index.html, wie bei einer Single-Page-App üblich.
 * Mit 404.html: wie GitHub Pages – unbekannte Adressen bekommen 404.html mit Status 404
 * (aufgerufene Seiten landen in `served404`).
 */
function serve(root, base, served404) {
  const notFound = path.join(root, "404.html");
  const pagesMode = fs.existsSync(notFound);
  const server = http.createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (base) {
      if (pathname === base) {
        res.writeHead(301, { Location: `${base}/` });
        return res.end();
      }
      if (!pathname.startsWith(`${base}/`)) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end(`Außerhalb von ${base}/ gibt es nichts.`);
      }
      pathname = pathname.slice(base.length);
    }
    let file = path.join(root, pathname);
    let status = 200;
    if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file.startsWith(root) || !fs.existsSync(file)) {
      if (pagesMode) {
        file = notFound;
        status = 404;
        // Nur Seitenaufrufe (Direktlinks) sind erwartet; fehlende Bilder oder Skripte bleiben Fehler.
        if (req.headers["sec-fetch-dest"] === "document") served404.add(new URL(req.url, "http://localhost").pathname);
      } else {
        file = path.join(root, "index.html");
      }
    }
    res.writeHead(status, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, pagesMode })));
}

async function main() {
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch {
    console.error("Playwright fehlt: npm install --no-save playwright && npx playwright install chromium");
    process.exit(2);
  }
  if (!fs.existsSync(path.join(DIST, "index.html"))) {
    console.error(`Kein Web-Export in ${DIST} – zuerst npm run web:export`);
    process.exit(2);
  }

  const base = detectBase(DIST);
  const served404 = new Set();
  const { server, pagesMode } = await serve(DIST, base, served404);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const site = origin + base;
  console.log(`Teste ${path.relative(process.cwd(), DIST) || "."}/ unter ${base || ""}/${pagesMode ? " wie auf GitHub Pages (404.html)" : ""}.`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  const failures = [];
  // Rezeptfotos kommen aus der Web-Version selbst (assets/recipes, Vorrang 2, Antwort 2 vom 24.11.2026): keine Anfrage
  // an Wikimedia oder Flickr, auch nicht für Vorschaubilder; die eigenen Dateien laden.
  const foreignPhotos = new Set();
  context.on("request", (r) => /(^|\.)(wikimedia\.org|staticflickr\.com|flickr\.com)$/.test(new URL(r.url()).hostname) && foreignPhotos.add(r.url()));
  const ownPhotos = new Set();
  context.on("response", (r) => {
    const { pathname } = new URL(r.url());
    if (r.url().startsWith(origin) && r.status() === 200 && /\/recipes\/[a-z0-9_]+\.[0-9a-f]+\.jpg$/.test(pathname)) ownPhotos.add(pathname);
  });

  // Bei GitHub Pages kommen Direktlinks wie /plan absichtlich als 404.html mit Status 404 – das meldet Chromium
  // als „Failed to load resource“. Nur diese Meldung für genau diese Adressen ist erwartet.
  const expected404 = (m) => /status of 404/.test(m.text()) && served404.has(new URL(m.location().url || origin, origin).pathname);
  const watch = (page, route) => {
    page.on("pageerror", (e) => failures.push(`${route}: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !expected404(m) && failures.push(`${route}: ${m.text()}`));
  };
  const open = async (route) => {
    const page = await context.newPage();
    watch(page, route);
    await page.goto(site + route, { waitUntil: "networkidle" });
    return page;
  };

  // Jede Seite muss die eigene Ansicht zeigen, nicht „Unmatched Route“ (z. B. wenn der Unterpfad nicht passt).
  const unmatched = (page) => page.locator('[data-testid="expo-router-unmatched"]').count();
  for (const route of ROUTES) {
    const page = await open(route);
    await page.waitForTimeout(500);
    if (await unmatched(page)) failures.push(`${route}: „Unmatched Route“ statt der Seite`);
    await page.close();
  }
  const missing = await open("/gibt-es-nicht");
  if (!(await unmatched(missing))) failures.push("/gibt-es-nicht: keine „Unmatched Route“ – die Prüfung oben greift nicht");
  await missing.close();
  console.log(`${ROUTES.length} Seiten geöffnet.`);

  if (pagesMode) {
    // Web-App-Manifest, Symbole und Startadresse müssen unter dem Unterpfad liegen und erreichbar sein.
    const page = await open("/");
    try {
      const links = await page.evaluate(() => ({
        manifest: document.querySelector('link[rel="manifest"]')?.href,
        touchIcon: document.querySelector('link[rel="apple-touch-icon"]')?.href,
      }));
      const fetchOk = async (url, type) => {
        const res = await page.request.get(url);
        if (res.status() !== 200 || !(res.headers()["content-type"] ?? "").startsWith(type)) throw new Error(`${url}: Status ${res.status()}, ${res.headers()["content-type"]}`);
        return res;
      };
      const manifest = await (await fetchOk(links.manifest, "application/json")).json();
      for (const key of ["start_url", "scope"]) if (!manifest[key]?.startsWith(`${base}/`)) throw new Error(`manifest.json: ${key} = ${manifest[key]}`);
      for (const icon of manifest.icons) await fetchOk(new URL(icon.src, links.manifest).href, "image/png");
      await fetchOk(links.touchIcon, "image/png");
      await fetchOk(new URL(manifest.start_url, origin).href, "text/html");
      console.log(`Manifest, ${manifest.icons.length + 1} Symbole und Startadresse ${manifest.start_url} erreichbar.`);
    } catch (e) {
      failures.push(`Manifest: ${e.message.split("\n")[0]}`);
    }
    await page.close();
  }

  // Hauptablauf ohne Server: Fragebogen → Monatsplan → Einkaufsliste → Vorrat → Neuladen.
  const page = await open("/plan");
  const tap = async (text) => {
    await page.getByText(text, { exact: true }).last().click();
    await page.waitForTimeout(300);
  };
  try {
    await tap("Fragen beantworten");
    // Chips melden ihren Zustand auch im Browser (aria-pressed): „Alles“ ist vorausgewählt, ein Tipp wechselt.
    const chip = (name) => page.getByRole("button", { name, exact: true });
    const pressed = async (...names) => (await Promise.all(names.map((name) => chip(name).getAttribute("aria-pressed")))).join(" ");
    if ((await pressed("Alles", "Vegan")) !== "true false") throw new Error(`Chips „Alles“ und „Vegan“ melden „${await pressed("Alles", "Vegan")}“ statt „true false“`);
    await chip("Vegan").click();
    if ((await pressed("Alles", "Vegan")) !== "false true") throw new Error("Chip „Vegan“ meldet nach dem Tipp nicht „gedrückt“");
    await chip("Alles").click();
    for (let i = 0; i < 5; i++) await tap("Weiter");
    const started = Date.now();
    await tap("Monatsplan erstellen");
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    console.log(`Monatsplan in ${((Date.now() - started) / 1000).toFixed(1)} s erstellt.`);
    await tap("Einkauf");
    await page.getByText(/Einkauf Woche 1/).first().waitFor({ timeout: 10_000 });
    const shoppingPath = new URL(page.url()).pathname;
    if (shoppingPath !== `${base}/shopping`) throw new Error(`Tab „Einkauf“ führt zu ${shoppingPath} statt ${base}/shopping`);
    // Zwei Zeilen abhaken und mit „Abgehaktes in den Vorrat“ buchen; danach ist nichts mehr zu buchen (nichts doppelt).
    // Abgehaktes rutscht nach unten (V5.4): Oben steht danach die nächste offene Zeile.
    const rows = page.getByRole("checkbox");
    await rows.nth(0).click();
    await rows.nth(0).click();
    await tap("🧺 Abgehaktes in den Vorrat (2)");
    await page.getByText("✓ 2 Lebensmittel in den Vorrat gebucht.", { exact: true }).waitFor({ timeout: 5_000 });
    await page.getByText("🧺 Abgehaktes in den Vorrat (0)", { exact: true }).waitFor({ timeout: 5_000 });
    // „Liefern lassen“ nur mit einem Anbieter des Servers (Backlog V0.1 Teil 3) – ohne Server also gar nicht, weder mit
    // „Bald verfügbar“ noch mit „Keine Verbindung zum Server.“
    for (const text of [/Liefern lassen/, /Bald verfügbar/, /Keine Verbindung zum Server/]) {
      if (await page.getByText(text).filter({ visible: true }).count()) throw new Error(`Einkauf ohne Server zeigt „${text.source}“`);
    }
    await tap("Vorrat");
    const stocked = () => page.getByText("2 Lebensmittel", { exact: true }).first().waitFor({ timeout: 10_000 });
    await stocked();
    await page.reload({ waitUntil: "networkidle" });
    await stocked();
    await page.goto(site + "/plan", { waitUntil: "networkidle" });
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    // „Gegessen“ wird zu „✓“: ausgewählt und nicht mehr antippbar – auch für Screenreader im Browser.
    await chip("Gegessen").first().click();
    const eaten = chip("✓").first();
    await eaten.waitFor({ timeout: 5_000 });
    const eatenState = `${await eaten.getAttribute("aria-pressed")} ${await eaten.getAttribute("aria-disabled")}`;
    if (eatenState !== "true true") throw new Error(`„✓“ (gegessen) meldet aria-pressed/aria-disabled „${eatenState}“ statt „true true“`);
    console.log("Ablauf Fragebogen → Plan → Einkauf → Vorrat ok: Chips melden ihren Zustand, 2 abgehakte Zeilen gebucht, ohne Server kein „Liefern lassen“, Plan und Vorrat bleiben nach dem Neuladen.");
  } catch (e) {
    failures.push(`Ablauf: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Dunkelmodus (V3.4): Die App folgt dem Gerät, im Browser über prefers-color-scheme. Mit dem Plan von eben jede Seite
  // in hell und dunkel: Schema am Dokument, Hintergrund wie `frame` in components/colors.ts und keine Schrift unter
  // 4,5 : 1 – so fiele z. B. Text ohne eigene Farbe auf, der im Dunkeln schwarz auf Dunkelgrün stünde.
  try {
    const frame = frameColors();
    const state = await context.storageState();
    const counted = [];
    for (const scheme of ["light", "dark"]) {
      const themed = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", colorScheme: scheme, storageState: state });
      const tpage = await themed.newPage();
      watch(tpage, scheme);
      let texts = 0;
      for (const route of [...ROUTES, "/recipe/linsen_bolognese"]) {
        await tpage.goto(site + route, { waitUntil: "networkidle" });
        await tpage.waitForTimeout(400);
        const result = await tpage.evaluate(contrastScan);
        if (result.scheme !== scheme) failures.push(`${scheme} ${route}: Dokument meldet color-scheme „${result.scheme}“`);
        if (result.body !== frame[scheme]) failures.push(`${scheme} ${route}: Hintergrund ${result.body} statt ${frame[scheme]}`);
        for (const low of result.low) failures.push(`${scheme} ${route}: Kontrast ${low}`);
        texts += result.texts;
      }
      counted.push(`${scheme === "dark" ? "dunkel" : "hell"} ${texts} Texte`);
      await themed.close();
    }
    console.log(`Hell und dunkel wie der Browser: ${ROUTES.length + 1} Seiten je Schema (${counted.join(", ")}), Hintergrund passend, keine Schrift unter 4,5 : 1.`);
  } catch (e) {
    failures.push(`Hell und dunkel: ${e.message.split("\n")[0]}`);
  }

  // Darstellung im Profil (V3.4 Teil 2): „Dunkel“ bei hellem Gerät, Neuladen behält die Wahl (auch auf anderen Seiten),
  // „Hell“ bei dunklem Gerät, „Automatisch“ folgt dem Gerät wieder und wechselt mit, wenn es sich umstellt. Dazu die
  // Farbe der Browserleiste (die erste passende <meta name="theme-color">) und der Kontrast des Profils in der Wahl.
  // Mit WEB_SMOKE_SCREENS=<Ordner> kommen Screenshots von Heute, Plan und Profil in hell und dunkel dorthin – für den
  // Tagesbericht (reports/screens/<Tag>/, ohne die Seite „Impressum“).
  try {
    const frame = frameColors();
    const index = fs.readFileSync(path.join(DIST, "index.html"), "utf8");
    const bar = {
      light: index.match(/<meta name="theme-color" content="([^"]+)"/)?.[1],
      dark: index.match(/<meta name="theme-color" media="\(prefers-color-scheme: dark\)" content="([^"]+)"/)?.[1],
    };
    if (!bar.light || !bar.dark) throw new Error(`index.html nennt die Browserleiste hell „${bar.light}“, dunkel „${bar.dark}“`);
    const themed = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", colorScheme: "light", storageState: await context.storageState() });
    const tpage = await themed.newPage();
    watch(tpage, "Darstellung");
    const AUTO = "Automatisch (wie das Gerät)";
    const chip = (name) => tpage.getByRole("button", { name, exact: true });
    const look = () =>
      tpage.evaluate(() => {
        const meta = [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches);
        return { scheme: document.documentElement.style.colorScheme, body: getComputedStyle(document.body).backgroundColor, bar: meta?.content ?? null };
      });
    const expectLook = async (scheme, step) => {
      await tpage.waitForFunction((s) => document.documentElement.style.colorScheme === s, scheme, { timeout: 5_000 }).catch(() => {});
      const now = JSON.stringify(await look());
      const want = JSON.stringify({ scheme, body: frame[scheme], bar: bar[scheme] });
      if (now !== want) throw new Error(`${step}: ${now} statt ${want}`);
    };
    const expectChoice = async (name, step) => {
      const states = await Promise.all([AUTO, "Hell", "Dunkel"].map(async (n) => `${n}: ${await chip(n).getAttribute("aria-pressed")}`));
      const want = [AUTO, "Hell", "Dunkel"].map((n) => `${n}: ${n === name}`);
      if (states.join(", ") !== want.join(", ")) throw new Error(`${step}: Chips melden ${states.join(", ")}`);
    };
    const hint = (scheme) => tpage.getByText(`Dein Gerät ist gerade ${scheme === "dark" ? "dunkel" : "hell"} eingestellt.`, { exact: true });
    const contrast = async (step) => {
      for (const low of (await tpage.evaluate(contrastScan)).low) failures.push(`Darstellung ${step}: Kontrast ${low}`);
    };

    await tpage.goto(site + "/profile", { waitUntil: "networkidle" });
    await expectChoice(AUTO, "Start");
    await expectLook("light", "Start mit hellem Gerät");
    await hint("light").waitFor({ timeout: 5_000 });

    await chip("Dunkel").click();
    await expectLook("dark", "„Dunkel“ bei hellem Gerät");
    await expectChoice("Dunkel", "nach „Dunkel“");
    if (await hint("light").count()) throw new Error("Der Hinweis zum Gerät bleibt nach „Dunkel“ stehen");
    await contrast("„Dunkel“ bei hellem Gerät, /profile");
    await tpage.reload({ waitUntil: "networkidle" });
    await expectChoice("Dunkel", "„Dunkel“ nach dem Neuladen");
    await expectLook("dark", "„Dunkel“ nach dem Neuladen");
    await tpage.goto(site + "/plan", { waitUntil: "networkidle" });
    await expectLook("dark", "„Dunkel“ auf einer anderen Seite (/plan)");

    await tpage.emulateMedia({ colorScheme: "dark" });
    await tpage.goto(site + "/profile", { waitUntil: "networkidle" });
    await chip("Hell").click();
    await expectLook("light", "„Hell“ bei dunklem Gerät");
    await contrast("„Hell“ bei dunklem Gerät, /profile");
    await tpage.reload({ waitUntil: "networkidle" });
    await expectChoice("Hell", "„Hell“ nach dem Neuladen");
    await expectLook("light", "„Hell“ nach dem Neuladen");

    await chip(AUTO).click();
    await expectLook("dark", "„Automatisch“ bei dunklem Gerät");
    await hint("dark").waitFor({ timeout: 5_000 });
    await tpage.emulateMedia({ colorScheme: "light" });
    await expectLook("light", "„Automatisch“, das Gerät stellt auf hell um");
    await hint("light").waitFor({ timeout: 5_000 });

    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) {
      fs.mkdirSync(screens, { recursive: true });
      let n = 0;
      for (const scheme of ["light", "dark"]) {
        await tpage.emulateMedia({ colorScheme: scheme });
        for (const [route, name] of [["/", "heute"], ["/plan", "plan"], ["/profile", "profil"]]) {
          await tpage.goto(site + route, { waitUntil: "networkidle" });
          await expectLook(scheme, `Screenshot ${route}`);
          // Im Profil die neue Auswahl zeigen statt des Kontos oben.
          if (route === "/profile") await tpage.getByText("Darstellung", { exact: true }).scrollIntoViewIfNeeded();
          await tpage.waitForTimeout(600);
          await tpage.screenshot({ path: path.join(screens, `${++n}-${name}-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
        }
      }
      console.log(`${n} Screenshots in ${path.relative(process.cwd(), screens) || "."}/.`);
    }
    await themed.close();
    console.log("Darstellung im Profil: „Dunkel“ und „Hell“ gegen das Gerät, Neuladen behält die Wahl, „Automatisch“ folgt dem Gerät und wechselt mit; Browserleiste passend.");
  } catch (e) {
    failures.push(`Darstellung: ${e.message.split("\n")[0]}`);
  }

  // Lange Listen („Entdecken“, Tauschen im Plan) zeigen zuerst 30 Rezepte – jede Zeile lädt ein Foto.
  try {
    const photos = new Set();
    page.on("request", (r) => r.resourceType() === "image" && photos.add(r.url()));
    const more = (shown) => page.getByText(new RegExp(`^Mehr anzeigen \\(${shown} von \\d+\\)$`));
    await tap("Rezepte");
    photos.clear();
    await tap("Entdecken");
    await page.getByText("FoodTracker-Rezepte", { exact: true }).waitFor({ timeout: 10_000 });
    // Ohne Server: „Aus der Community“ zeigt „Bald verfügbar“ statt „… konnten nicht geladen werden.“
    await page.getByText(/^Rezepte anderer entdecken und eigene teilen kommt bald\./).waitFor({ timeout: 5_000 });
    await page.waitForTimeout(1500);
    if (await page.getByText(/konnten nicht geladen werden/).count()) throw new Error("„Entdecken“ meldet, dass Community-Rezepte nicht geladen werden konnten");
    if (photos.size > 30) throw new Error(`„Entdecken“ lädt ${photos.size} Fotos auf einmal`);
    const first = photos.size;
    if (first === 0) throw new Error("„Entdecken“ lädt keine Fotos");
    await more(30).waitFor({ timeout: 5_000 });
    await more(30).click();
    await more(60).waitFor({ timeout: 5_000 });
    await tap("Plan");
    await tap("⇄ Tauschen");
    // Der Tab „Rezepte“ bleibt geladen; der Dialog liegt im Dokument dahinter.
    await more(30).last().waitFor({ timeout: 5_000 });
    await tap("Schließen");
    console.log(`„Entdecken“ zeigt für die Community „Bald verfügbar“, lädt zuerst ${first} Fotos, „Mehr anzeigen“ zeigt weitere; Tauschen ebenso.`);
  } catch (e) {
    failures.push(`Lange Listen: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Tauschen behält Gegessenes (Aufgabe 14): Der Plan beginnt heute, das erste Gericht ist seit dem Hauptablauf gegessen.
  // Es lässt sich nicht mehr tauschen; wer das letzte Gericht der Woche tauscht, plant die Woche neu – das gegessene
  // behält Rezept und „✓“ und bekommt kein 🔒, nur das getauschte ist fixiert. Vorher konnte dort ein anderes Rezept stehen.
  try {
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const mealAt = (state, key) => state.plan.weeks.flatMap((w) => w.meals).find((m) => `${m.day}:${m.mealType}` === key);
    const before = await saved();
    if (before.eatenMeals?.length !== 1) throw new Error(`erwartet ein gegessenes Gericht, gespeichert ist ${JSON.stringify(before.eatenMeals)}`);
    const [eatenKey] = before.eatenMeals;
    const eatenBefore = mealAt(before, eatenKey);
    const lastKey = (() => {
      const week = before.plan.weeks[0].meals;
      return `${week.at(-1).day}:${week.at(-1).mealType}`;
    })();
    await tap("Plan");
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const swaps = page.getByRole("button", { name: "⇄ Tauschen", exact: true });
    if ((await swaps.first().getAttribute("aria-disabled")) !== "true") throw new Error("„Tauschen“ ist beim gegessenen Gericht antippbar");
    await swaps.last().click();
    await page.getByRole("dialog").getByRole("button", { name: / Min\.$/ }).first().click();
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((m) => `${m.day}:${m.mealType}` === key)?.locked === true,
      lastKey,
      { timeout: 60_000 },
    );
    await page.getByText("Neu planen", { exact: true }).last().waitFor({ timeout: 60_000 });
    const after = await saved();
    const eatenAfter = mealAt(after, eatenKey);
    if (JSON.stringify(after.eatenMeals) !== JSON.stringify([eatenKey])) throw new Error(`Gegessenes nach dem Tauschen: ${JSON.stringify(after.eatenMeals)} statt ${JSON.stringify([eatenKey])}`);
    if (eatenAfter.recipeId !== eatenBefore.recipeId) throw new Error(`Das gegessene Gericht (${eatenKey}) ist nach dem Tauschen „${eatenAfter.recipeId}“ statt „${eatenBefore.recipeId}“`);
    if (eatenAfter.locked) throw new Error(`Das gegessene Gericht (${eatenKey}) zeigt nach dem Tauschen 🔒`);
    const locks = await page.getByRole("button", { name: "🔒 Lösen", exact: true }).count();
    if (locks !== 1) throw new Error(`Nach dem Tauschen ${locks} Gerichte mit 🔒 „Lösen“ statt nur das getauschte`);
    const eaten = page.getByRole("button", { name: "✓", exact: true });
    if ((await eaten.count()) < 1) throw new Error("„✓“ beim gegessenen Gericht fehlt nach dem Tauschen");
    console.log(`Tauschen (${lastKey}) behält das gegessene Gericht (${eatenKey}) mit Rezept und „✓“, ohne 🔒; „Tauschen“ ist dort gesperrt.`);
  } catch (e) {
    failures.push(`Tauschen und Gegessenes: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Drei Tage später (Playwrights Uhr, sonst derselbe Speicher): Tauschen in der laufenden Woche lässt die vergangenen
  // Tage, wie sie waren – vorher plante der Planer sie mit, dort stand dann ein anderes Gericht.
  try {
    const later = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    const lpage = await later.newPage();
    watch(lpage, "Plan drei Tage später");
    await lpage.clock.setFixedTime(new Date(Date.now() + 3 * 86_400_000));
    await lpage.goto(site + "/plan", { waitUntil: "networkidle" });
    await lpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const saved = () => lpage.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const key = (m) => `${m.day}:${m.mealType}`;
    const before = await saved();
    const week = before.plan.weeks[0].meals;
    const past = week.filter((m) => m.day < 3);
    const target = week.find((m) => m.day === 5 && !m.locked);
    if (past.length === 0 || !target) throw new Error(`Plan ohne vergangene Tage oder freies Gericht an Tag 5 (${week.length} Gerichte in Woche 1)`);
    // Ein Knopf „⇄ Tauschen“ je Gericht, in der Reihenfolge des Plans.
    await lpage.getByRole("button", { name: "⇄ Tauschen", exact: true }).nth(week.indexOf(target)).click();
    await lpage.getByRole("dialog").getByRole("button", { name: / Min\.$/ }).first().click();
    await lpage.waitForFunction(
      (k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks[0].meals.find((m) => `${m.day}:${m.mealType}` === k)?.locked === true,
      key(target),
      { timeout: 60_000 },
    );
    const after = await saved();
    const changed = past.filter((m) => {
      const now = after.plan.weeks[0].meals.find((n) => key(n) === key(m));
      return now?.recipeId !== m.recipeId || now.locked !== m.locked;
    });
    if (changed.length) throw new Error(`Tauschen an Tag 5 ändert vergangene Gerichte: ${changed.map(key).join(", ")}`);
    if (JSON.stringify(after.eatenMeals) !== JSON.stringify(before.eatenMeals)) throw new Error(`Gegessenes ${JSON.stringify(after.eatenMeals)} statt ${JSON.stringify(before.eatenMeals)}`);
    console.log(`Drei Tage später: Tauschen an Tag 5 (${key(target)}) lässt die ${past.length} Gerichte der Tage 1 bis 3 und das Gegessene, wie sie waren.`);
    await later.close();
  } catch (e) {
    failures.push(`Tauschen drei Tage später: ${e.message.split("\n")[0]}`);
  }

  // Verlauf (V4.1 Teil 2): Seit dem Hauptablauf ist ein Gericht des ersten Tages gegessen. Zwei Tage später (Playwrights
  // Uhr) „Neu planen“: Der neue Plan beginnt dann, die beiden vergangenen Tage des alten stehen unter „🕘 Verlauf“ –
  // neueste zuerst, mit „✓ Gegessen“ beim gegessenen Gericht –, auch nach dem Neuladen, unter eigenen Schlüsseln statt im
  // übrigen Zustand. Vorher waren sie mit dem neuen Plan weg.
  try {
    const later = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    const hpage = await later.newPage();
    watch(hpage, "Verlauf zwei Tage später");
    await hpage.clock.setFixedTime(new Date(Date.now() + 2 * 86_400_000));
    await hpage.goto(site + "/plan", { waitUntil: "networkidle" });
    await hpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const saved = () => hpage.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const before = await saved();
    const start = before.plan.startDate;
    const oldMeals = before.plan.weeks[0].meals.filter((m) => m.day < 2);
    if (before.eatenMeals?.length !== 1 || oldMeals.length === 0) throw new Error(`erwartet ein gegessenes Gericht und Gerichte an Tag 1 und 2, gespeichert ist ${JSON.stringify(before.eatenMeals)}`);
    await hpage.getByText("Neu planen", { exact: true }).last().click();
    await hpage.waitForFunction((s) => {
      const plan = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan;
      return plan && plan.startDate !== s;
    }, start, { timeout: 60_000 });
    await hpage.getByText("Neu planen", { exact: true }).last().waitFor({ timeout: 60_000 });
    const stored = await hpage.evaluate(() => {
      const meta = JSON.parse(localStorage.getItem("foodtracker/planHistory/v1") ?? "null");
      const rows = (meta?.years ?? []).flatMap((y) => JSON.parse(localStorage.getItem(`foodtracker/planHistory/v1/${y}`) ?? "[]"));
      return { rows, inState: "planHistory" in JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}") };
    });
    if (stored.inState) throw new Error("der Verlauf steht im übrigen Zustand statt unter eigenen Schlüsseln");
    const [eatenDay, eatenType] = before.eatenMeals[0].split(":");
    const day = (d) => {
      const [y, m, n] = start.split("-").map(Number);
      const date = new Date(y, m - 1, n + d);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    };
    const expected = oldMeals.map((m) => `${day(m.day)} ${m.mealType} ${m.recipeId} ${m.day === Number(eatenDay) && m.mealType === eatenType ? 1 : 0}`).sort();
    const got = stored.rows.map((r) => `${r[0]} ${r[1]} ${r[2]} ${r[6]}`).sort();
    if (JSON.stringify(got) !== JSON.stringify(expected)) throw new Error(`gespeicherter Verlauf ${JSON.stringify(got)} statt ${JSON.stringify(expected)}`);
    const showHistory = async () => {
      await hpage.getByRole("button", { name: "🕘 Verlauf", exact: true }).click();
      // Tage als Überschriften mit „📅“ (die Kopfzeile „Plan“ der Navigation ist auch eine).
      const dayHeadings = hpage.getByRole("heading").filter({ hasText: /^📅/ });
      await dayHeadings.first().waitFor({ timeout: 5_000 });
      const headings = await dayHeadings.allInnerTexts();
      const dayMonth = (d) => `${Number(day(d).slice(8))}.${Number(day(d).slice(5, 7))}.`;
      if (headings.length !== 2 || !headings[0].includes(dayMonth(1)) || !headings[1].includes(dayMonth(0))) {
        throw new Error(`Verlauf zeigt ${JSON.stringify(headings)} statt Tag 2 (${dayMonth(1)}) und Tag 1 (${dayMonth(0)}), neueste zuerst`);
      }
      const meals = await hpage.getByText(/^(Frühstück|Mittagessen|Abendessen)$/).count();
      if (meals !== oldMeals.length) throw new Error(`Verlauf zeigt ${meals} Gerichte statt ${oldMeals.length}`);
      const eaten = await hpage.getByText("✓ Gegessen", { exact: true }).count();
      if (eaten !== 1) throw new Error(`Verlauf zeigt ${eaten}× „✓ Gegessen“ statt 1×`);
    };
    await showHistory();
    // Hell und dunkel keine Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS je ein Screenshot für den Tagesbericht.
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    for (const [n, scheme] of [[9, "light"], [10, "dark"]]) {
      await hpage.emulateMedia({ colorScheme: scheme });
      await hpage.waitForTimeout(400);
      for (const low of (await hpage.evaluate(contrastScan)).low) failures.push(`Verlauf ${scheme}: Kontrast ${low}`);
      if (screens) {
        await hpage.getByRole("button", { name: "🕘 Verlauf", exact: true }).evaluate((chip) => chip.scrollIntoView({ block: "start" }));
        await hpage.waitForTimeout(300);
        await hpage.screenshot({ path: path.join(screens, `${n}-verlauf-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
      }
    }
    await hpage.emulateMedia({ colorScheme: "light" });
    await hpage.reload({ waitUntil: "networkidle" });
    await hpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    await showHistory();
    // Nur zum Ansehen, aber das Rezept öffnet sich: das erste Gericht des neuesten Tages.
    const order = ["breakfast", "lunch", "dinner"];
    const newest = oldMeals.filter((m) => m.day === 1).sort((a, b) => order.indexOf(a.mealType) - order.indexOf(b.mealType))[0];
    await hpage.getByText(/^(Frühstück|Mittagessen|Abendessen)$/).first().click();
    await hpage.waitForURL((url) => url.pathname === `${base}/recipe/${newest.recipeId}`, { timeout: 10_000 });
    console.log(`Verlauf: Nach „Neu planen“ zwei Tage später stehen die ${oldMeals.length} Gerichte der Tage 1 und 2 unter „🕘 Verlauf“ (neueste zuerst, 1× „✓ Gegessen“, Kontrast hell und dunkel), auch nach dem Neuladen, unter eigenen Schlüsseln; ein Tipp öffnet das Rezept.`);
    await later.close();
  } catch (e) {
    failures.push(`Verlauf: ${e.message.split("\n")[0]}`);
  }

  // Tagesdialog (V4.2 Teil 2): Einen Tag später (Playwrights Uhr, Kopie des Speichers, Ernährungsweise „Vegetarisch“,
  // damit Fleischgerichte den Hinweis bekommen) ist der erste Tag vorbei – seine Kopfzeile öffnet nichts. Am vierten Tag:
  // Kalorien neben dem Ziel, „Ersetzen“ mit Suche (Hinweis bei Fleisch), „Entfernen“ mit Rückfrage („… entfällt“ im Plan)
  // und „Hinzufügen“ – Gerichte anderer Tage bleiben genau, wie sie waren. Vorher gab es nur „Tauschen“ (plant neu).
  try {
    const later = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    await later.addInitScript(() => {
      const s = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}");
      if (s.settings && s.settings.diet !== "vegetarisch") localStorage.setItem("foodtracker/state/v2", JSON.stringify({ ...s, settings: { ...s.settings, diet: "vegetarisch" } }));
    });
    const dpage = await later.newPage();
    watch(dpage, "Tagesdialog");
    await dpage.clock.setFixedTime(new Date(Date.now() + 86_400_000));
    await dpage.goto(site + "/plan", { waitUntil: "networkidle" });
    await dpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const saved = () => dpage.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const key = (m) => `${m.day}:${m.mealType}`;
    const meals = (state) => state.plan.weeks.flatMap((w) => w.meals);
    const before = await saved();
    const week = before.plan.weeks[0];
    const edits = dpage.getByRole("button", { name: /✏️ Ändern$/ });
    if ((await edits.count()) !== week.days - 1) throw new Error(`${await edits.count()}× „✏️ Ändern“ in Woche 1 statt ${week.days - 1} (alle Tage außer dem vergangenen)`);
    const day = 3;
    // In der Reihenfolge des Dialogs: Frühstück, Mittag-, Abendessen.
    const mealOrder = ["breakfast", "lunch", "dinner"];
    const dayMeals = week.meals.filter((m) => m.day === day).sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType));
    if (dayMeals.length < 2) throw new Error(`Tag ${day + 1} hat ${dayMeals.length} Gerichte statt mindestens 2`);
    const dialog = dpage.getByRole("dialog");
    const kcalText = (state) => `🔥 ${Math.round(meals(state).filter((m) => m.day === day).reduce((s, m) => s + m.nutrientsPerPortion.kcal, 0))} von ${state.settings.kcalPerPersonPerDay} kcal p. P.`;
    await edits.nth(day - 1).click();
    await dialog.getByText(kcalText(before), { exact: true }).waitFor({ timeout: 5_000 });
    const unchangedElsewhere = (state, slots) => {
      const now = new Map(meals(state).map((m) => [key(m), m]));
      const changed = meals(before).filter((m) => !slots.includes(key(m)) && JSON.stringify([now.get(key(m))?.recipeId, now.get(key(m))?.portions, now.get(key(m))?.locked]) !== JSON.stringify([m.recipeId, m.portions, m.locked]));
      if (changed.length) throw new Error(`geändert, obwohl nicht gewählt: ${changed.map(key).join(", ")}`);
    };

    // Ersetzen: Suche „Hähnchen“ zeigt nur Hähnchengerichte, mit Hinweis; „suppe“ ohne Hinweis – eine davon nehmen.
    const [first, second] = dayMeals;
    await dialog.getByRole("button", { name: "⇄ Ersetzen", exact: true }).first().click();
    const search = dialog.getByPlaceholder("Rezept suchen");
    await search.fill("Hähnchen");
    const rows = dialog.getByRole("button", { name: / Min\./ });
    await rows.first().waitFor({ timeout: 5_000 });
    const chicken = await rows.allInnerTexts();
    const hint = "⚠️ Passt nicht zu deinen Angaben: Vegetarisch";
    const offTopic = chicken.filter((text) => !/hähnchen/i.test(text) || !text.includes(hint));
    if (chicken.length === 0 || offTopic.length) throw new Error(`Suche „Hähnchen“: ${chicken.length} Treffer, ohne „Hähnchen“ bzw. Hinweis: ${JSON.stringify(offTopic.slice(0, 2))}`);
    await search.fill("suppe");
    await dpage.waitForTimeout(300);
    const soups = await rows.allInnerTexts();
    if (soups.length === 0 || soups.some((text) => !/suppe/i.test(text))) throw new Error(`Suche „suppe“ zeigt ${JSON.stringify(soups.slice(0, 3))}`);
    if (soups[0].includes("⚠️")) throw new Error(`erste Suppe mit Hinweis: ${soups[0]}`);
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) {
      fs.mkdirSync(screens, { recursive: true });
      await dpage.screenshot({ path: path.join(screens, "13-auswahl-hell.jpg"), type: "jpeg", quality: 75 });
    }
    for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Tagesdialog Auswahl light: Kontrast ${low}`);
    await rows.first().click();
    await dpage.waitForFunction((k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((m) => `${m.day}:${m.mealType}` === k)?.locked === true, key(first), { timeout: 10_000 });
    const replaced = await saved();
    const now = meals(replaced).find((m) => key(m) === key(first));
    if (now.recipeId === first.recipeId) throw new Error(`Ersetzen: an ${key(first)} steht weiter ${first.recipeId}`);
    unchangedElsewhere(replaced, [key(first)]);
    await dialog.getByText(kcalText(replaced), { exact: true }).waitFor({ timeout: 5_000 });

    // Entfernen mit Rückfrage (im Browser window.confirm): Der Platz „entfällt“, die Einkaufsliste kauft dafür nichts mehr.
    let asked = "";
    dpage.once("dialog", (d) => {
      asked = d.message();
      d.accept();
    });
    await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).nth(1).click();
    await dpage.waitForFunction((k) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.skipped ?? []).includes(k), key(second), { timeout: 10_000 });
    const mealName = { breakfast: "Frühstück", lunch: "Mittagessen", dinner: "Abendessen" }[second.mealType];
    if (!asked.startsWith(`${mealName} am `) || !asked.includes("entfernen?")) throw new Error(`Rückfrage „${asked}“`);
    const removed = await saved();
    if (meals(removed).some((m) => key(m) === key(second))) throw new Error(`Entfernen: ${key(second)} steht noch im Plan`);
    unchangedElsewhere(removed, [key(first), key(second)]);
    await dialog.getByText(`${mealName} entfällt`, { exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByText(kcalText(removed), { exact: true }).waitFor({ timeout: 5_000 });
    // Hell und dunkel keine Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS je ein Screenshot für den Tagesbericht.
    for (const [n, scheme] of [[11, "light"], [12, "dark"]]) {
      await dpage.emulateMedia({ colorScheme: scheme });
      await dpage.waitForTimeout(400);
      for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Tagesdialog ${scheme}: Kontrast ${low}`);
      if (screens) await dpage.screenshot({ path: path.join(screens, `${n}-tag-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
    }
    await dpage.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    await dpage.getByText(`${mealName} entfällt`, { exact: true }).first().waitFor({ timeout: 5_000 });

    // Hinzufügen: Der entfernte Platz bekommt wieder ein Gericht, „entfällt“ ist weg.
    await edits.nth(day - 1).click();
    await dialog.getByRole("button", { name: "＋ Hinzufügen", exact: true }).first().waitFor({ timeout: 5_000 });
    // Frühstück plant der Fragebogen des Rauchtests mit; sonst steht es als „nicht geplant“ zuerst da.
    const adds = await dialog.getByRole("button", { name: "＋ Hinzufügen", exact: true }).count();
    const skippedIndex = mealOrder.filter((t) => !dayMeals.some((m) => m.mealType === t) || t === second.mealType).indexOf(second.mealType);
    if (adds < 1 || skippedIndex < 0) throw new Error(`${adds}× „＋ Hinzufügen“`);
    await dialog.getByRole("button", { name: "＋ Hinzufügen", exact: true }).nth(skippedIndex).click();
    await rows.first().click();
    await dpage.waitForFunction((k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).some((m) => `${m.day}:${m.mealType}` === k), key(second), { timeout: 10_000 });
    const added = await saved();
    if ((added.plan.skipped ?? []).includes(key(second))) throw new Error(`Hinzufügen: ${key(second)} steht weiter unter „skipped“`);
    unchangedElsewhere(added, [key(first), key(second)]);
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    if (await dpage.getByText(`${mealName} entfällt`, { exact: true }).count()) throw new Error(`„${mealName} entfällt“ steht nach dem Hinzufügen noch im Plan`);
    console.log(`Tagesdialog: der vergangene Tag ohne „✏️ Ändern“, am Tag ${day + 1} Kalorien neben dem Ziel, Ersetzen mit Suche (${chicken.length}× Hähnchen mit Hinweis „Vegetarisch“), Entfernen mit Rückfrage („${mealName} entfällt“) und Hinzufügen – die übrigen ${meals(before).length - 2} Gerichte unverändert, Kontrast hell und dunkel.`);

    // „Rest der Woche neu berechnen“ (V4.2 Teil 3b): Der Planer plant Woche 1 um die Änderungen herum neu – das ersetzte
    // und das hinzugefügte Gericht bleiben 🔒 an ihrem Platz, der vergangene Tag bleibt, die anderen Wochen behalten ihre
    // Gerichte, das Startdatum bleibt. Vorher gab es nur „Neu planen“ (ab heute) und „Tauschen“ (bis zum Monatsende).
    await edits.nth(day - 1).click();
    const replanButton = dialog.getByRole("button", { name: "🔄 Rest der Woche neu berechnen", exact: true });
    await replanButton.waitFor({ timeout: 5_000 });
    await dialog.getByText(/^Plant die übrigen Mahlzeiten dieser Woche um deine Änderungen herum neu/).waitFor({ timeout: 5_000 });
    await replanButton.click();
    await dialog.getByText("✓ Woche 1 ist neu berechnet.", { exact: true }).waitFor({ timeout: 60_000 });
    const weekDone = await saved();
    if (weekDone.plan.startDate !== added.plan.startDate) throw new Error(`Rest der Woche: Startdatum ${weekDone.plan.startDate} statt ${added.plan.startDate}`);
    for (const k of [key(first), key(second)]) {
      const was = meals(added).find((m) => key(m) === k);
      const is = meals(weekDone).find((m) => key(m) === k);
      if (is?.recipeId !== was.recipeId || !is.locked) throw new Error(`Rest der Woche: an ${k} ${is?.recipeId} (${is?.locked ? "🔒" : "ohne 🔒"}) statt ${was.recipeId} 🔒`);
    }
    const dishes = (state, from, to) => JSON.stringify(meals(state).filter((m) => m.day >= from && m.day < to).map((m) => [key(m), m.recipeId, m.portions, m.locked]));
    if (dishes(weekDone, 0, 1) !== dishes(added, 0, 1)) throw new Error("Rest der Woche: Der vergangene Tag hat sich geändert");
    if (dishes(weekDone, week.days, 99) !== dishes(added, week.days, 99)) throw new Error("Rest der Woche: Die anderen Wochen haben sich geändert");
    for (const [n, scheme] of [[14, "light"], [15, "dark"]]) {
      await dpage.emulateMedia({ colorScheme: scheme });
      await dpage.waitForTimeout(400);
      for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Tagesdialog „Rest der Woche“ ${scheme}: Kontrast ${low}`);
      if (screens) await dpage.screenshot({ path: path.join(screens, `${n}-rest-der-woche-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
    }
    await dpage.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    const otherWeeks = meals(weekDone).filter((m) => m.day >= week.days).length;
    console.log(`Tagesdialog: „Rest der Woche neu berechnen“ plant Woche 1 um die Änderungen herum neu – beide geänderten Gerichte bleiben 🔒, der vergangene Tag, die ${otherWeeks} Gerichte der anderen Wochen und das Startdatum bleiben, Kontrast hell und dunkel.`);

    // Gäste (V4.3 Teil 3a): Am Tag danach ein Gericht für sechs Personen – die Portionen wachsen im selben Verhältnis, die
    // Einkaufsliste kauft mehr, die Kalorien je Person bleiben; im Plan „· 👥 6“ und „👥 Zurück auf …“. Dann der ganze Tag
    // für vier und über die Auswahl zurück auf die Zahl der Woche; der Hinweis zu Allergien der Gäste (ohne Abfrage),
    // Kontrast hell und dunkel. Zuletzt wieder sechs, damit „Neu planen“ unten zeigt, dass die Gäste bleiben.
    const gday = day + 1;
    const guestStart = await saved();
    const people = guestStart.settings.people;
    if (guestStart.plan.weeks.some((w) => w.people !== people)) throw new Error(`Gäste: Wochen für ${JSON.stringify(guestStart.plan.weeks.map((w) => w.people))} statt ${people} Personen geplant`);
    const gmeals = meals(guestStart).filter((m) => m.day === gday).sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType));
    const gIndex = gmeals.findIndex((m) => m.extras.length === 0);
    if (gmeals.length < 2 || gIndex < 0) throw new Error(`Gäste: Tag ${gday + 1} hat ${gmeals.length} Gerichte, ${gIndex < 0 ? "alle" : "nicht alle"} mit Resteverwertung`);
    const guest = gmeals[gIndex];
    const neededOf = (state) => new Map(state.plan.weeks[0].shoppingList.map((i) => [i.ingredientId, i.needed]));
    await edits.nth(gday - 1).click();
    await dialog.getByRole("button", { name: `👥 Personen am Tag: ${people}`, exact: true }).waitFor({ timeout: 5_000 });
    const peopleChips = dialog.getByRole("button", { name: `Personen: ${people} – ändern`, exact: true });
    if ((await peopleChips.count()) !== gmeals.length) throw new Error(`Gäste: ${await peopleChips.count()}× „👥 ${people}“ statt ${gmeals.length}`);
    await peopleChips.nth(gIndex).click();
    await dialog.getByText("Für wie viele Personen kochst du?", { exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByText(/^⚠️ Allergien und Vorlieben deiner Gäste kennt die App nicht/).waitFor({ timeout: 5_000 });
    if ((await dialog.getByRole("button", { name: /^\d+$/ }).count()) !== 20) throw new Error("Gäste: Auswahl nicht von 1 bis 20");
    if (await dialog.getByRole("button", { name: /^↺ Zurück auf/ }).count()) throw new Error("Gäste: „Zurück auf …“ ohne Gäste");
    // Screenshots für den Tagesbericht: die Auswahl hell, der Tagesdialog mit Gästen dunkel, der Plan mit „👥 6“ hell.
    for (const scheme of ["light", "dark"]) {
      await dpage.emulateMedia({ colorScheme: scheme });
      await dpage.waitForTimeout(400);
      for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Gäste ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "light") await dpage.screenshot({ path: path.join(screens, "16-gaeste-auswahl-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await dpage.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "6", exact: true }).click();
    await dpage.waitForFunction((k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople?.[k] === 6, key(guest), { timeout: 10_000 });
    const six = await saved();
    const sixMeal = meals(six).find((m) => key(m) === key(guest));
    if (Math.abs(sixMeal.portions - (guest.portions * 6) / people) > 0.002) throw new Error(`Gäste: ${sixMeal.portions} Portionen statt ${(guest.portions * 6) / people}`);
    if (sixMeal.nutrientsPerPortion.kcal !== guest.nutrientsPerPortion.kcal) throw new Error(`Gäste: ${sixMeal.nutrientsPerPortion.kcal} statt ${guest.nutrientsPerPortion.kcal} kcal je Person`);
    const others = (state) => JSON.stringify(meals(state).filter((m) => key(m) !== key(guest)));
    if (others(six) !== others(guestStart)) throw new Error("Gäste: andere Gerichte haben sich geändert");
    const [neededBefore, neededSix] = [neededOf(guestStart), neededOf(six)];
    const more = [...neededSix].filter(([id, n]) => n > (neededBefore.get(id) ?? 0) + 1e-9);
    const less = [...neededSix].filter(([id, n]) => n < (neededBefore.get(id) ?? 0) - 1e-9);
    if (more.length === 0 || less.length > 0) throw new Error(`Gäste: Einkaufsliste ${more.length} Zeilen mehr, ${less.length} weniger`);
    await dialog.getByRole("button", { name: "Personen: 6 – ändern", exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: `👥 Personen am Tag: ${people}–6`, exact: true }).waitFor({ timeout: 5_000 });
    for (const scheme of ["light", "dark"]) {
      await dpage.emulateMedia({ colorScheme: scheme });
      await dpage.waitForTimeout(400);
      for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Gäste im Tagesdialog ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await dpage.screenshot({ path: path.join(screens, "17-gaeste-tag-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    await dpage.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    // Im Plan: „· 👥 6“ am Gericht und „👥 Zurück auf …“ – ein Tipp setzt zurück, wie vorher.
    const mealLabel = { breakfast: "Frühstück", lunch: "Mittagessen", dinner: "Abendessen" }[guest.mealType];
    await dialog.waitFor({ state: "hidden", timeout: 5_000 });
    await dpage.getByText(new RegExp(`^${mealLabel}.* · 👥 6$`)).first().waitFor({ timeout: 5_000 });
    for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Gäste im Plan light: Kontrast ${low}`);
    if (screens) {
      await dpage.getByText(new RegExp(`^${mealLabel}.* · 👥 6$`)).first().scrollIntoViewIfNeeded();
      await dpage.waitForTimeout(500);
      await dpage.screenshot({ path: path.join(screens, "18-gaeste-plan-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await dpage.getByRole("button", { name: `👥 Zurück auf ${people}`, exact: true }).click();
    await dpage.waitForFunction((k) => !(k in (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople ?? {})), key(guest), { timeout: 10_000 });
    const reset = await saved();
    if (Math.abs(meals(reset).find((m) => key(m) === key(guest)).portions - guest.portions) > 0.002) throw new Error("Gäste: nach „Zurück auf …“ andere Portionen als vorher");
    if (await dpage.getByText(/ · 👥 \d+$/).count()) throw new Error("Gäste: „👥“ steht nach dem Zurücksetzen noch im Plan");
    // Der ganze Tag für vier: jede Mahlzeit des Tages, auch die nicht geplante; über die Auswahl zurück auf die Zahl der Woche.
    await edits.nth(gday - 1).click();
    await dialog.getByRole("button", { name: `👥 Personen am Tag: ${people}`, exact: true }).click();
    await dialog.getByText(/^Gilt für alle Mahlzeiten des Tages/).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "4", exact: true }).click();
    await dpage.waitForFunction(
      (d) => ["breakfast", "lunch", "dinner"].every((t) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople?.[`${d}:${t}`] === 4),
      gday,
      { timeout: 10_000 },
    );
    const four = await saved();
    for (const m of gmeals) {
      const now4 = meals(four).find((x) => key(x) === key(m));
      if (Math.abs(now4.portions - (m.portions * 4) / people) > 0.002) throw new Error(`Gäste: ganzer Tag, ${key(m)} ${now4.portions} statt ${(m.portions * 4) / people} Portionen`);
    }
    await dialog.getByRole("button", { name: "👥 Personen am Tag: 4", exact: true }).click();
    await dialog.getByRole("button", { name: `↺ Zurück auf ${people}`, exact: true }).click();
    await dpage.waitForFunction(() => !JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople, null, { timeout: 10_000 });
    // Wieder sechs für „Neu planen“ unten.
    await dialog.getByRole("button", { name: `Personen: ${people} – ändern`, exact: true }).nth(gIndex).click();
    await dialog.getByRole("button", { name: "6", exact: true }).click();
    await dpage.waitForFunction((k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.slotPeople?.[k] === 6, key(guest), { timeout: 10_000 });
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    console.log(`Gäste: ${mealLabel} an Tag ${gday + 1} für 6 statt ${people} – ${sixMeal.portions} Portionen, gleiche Kalorien je Person, ${more.length} Zeilen der Einkaufsliste mit mehr; „· 👥 6“ und „👥 Zurück auf ${people}“ im Plan; der ganze Tag für 4 und zurück; Hinweis zu Allergien, Kontrast hell und dunkel.`);

    // Das Rezept aus dem Plan (V4.3 Teil 3b): Ein Tipp aufs Gericht mit Gästen öffnet das Rezept mit seinem Platz
    // (`?slot=<Kalendertag>:<Mahlzeit>`) – die Zutaten für alle sechs, Rezeptmengen × Portionen des Plans, umschaltbar auf
    // eine Portion; aus dem Tagesdialog genauso. Ein Gericht mit Resteverwertung zeigt „♻️ davon … Reste“, ein anderes
    // Gericht am Platz wie bisher je Portion. Vorher zeigte das Rezept immer die Mengen für eine Portion.
    {
      const state = await saved();
      const gm = meals(state).find((m) => key(m) === key(guest));
      const dateOf = (d) => {
        const [y, m, n] = state.plan.startDate.split("-").map(Number);
        const x = new Date(y, m - 1, n + d);
        return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
      };
      const num = (n) => new Intl.NumberFormat("de", { maximumFractionDigits: 1 }).format(n);
      const atSlot = (m) => (url) => url.pathname === `${base}/recipe/${encodeURIComponent(m.recipeId)}` && url.searchParams.get("slot") === `${dateOf(m.day)}:${m.mealType}`;
      // Mengen der Zutatenliste in ihrer Reihenfolge („1.234,5 g“ → 1234.5); die Karte ist der Großvater des Titels.
      const amountsUnder = async (title) =>
        (await dpage.getByText(title, { exact: true }).locator("xpath=../..").getByText(/^\d[\d.,]* (g|ml|Stk\.)$/).allInnerTexts()).map((text) =>
          Number(text.replace(/ (g|ml|Stk\.)$/, "").replace(/\./g, "").replace(",", ".")),
        );
      const pressed = (name) => dpage.getByRole("button", { name, exact: true }).getAttribute("aria-pressed");
      const forSix = "Zutaten für 6 Person(en)";
      await dpage.getByText(new RegExp(`^${mealLabel}.* · 👥 6$`)).first().click();
      await dpage.waitForURL(atSlot(gm), { timeout: 10_000 });
      await dpage.getByText(forSix, { exact: true }).waitFor({ timeout: 10_000 });
      await dpage.getByText(new RegExp(`^📅 .+, ${mealLabel} · ${num(gm.portions).replace(/[.]/g, "\\.")} Portion\\(en\\) laut Plan$`)).waitFor({ timeout: 5_000 });
      if ((await pressed("👥 6 Person(en)")) !== "true" || (await pressed("1 Portion")) !== "false") throw new Error("Rezept aus dem Plan: „👥 6 Person(en)“ nicht gewählt");
      const all = await amountsUnder(forSix);
      await dpage.getByRole("button", { name: "1 Portion", exact: true }).click();
      await dpage.getByText("Zutaten pro Portion", { exact: true }).waitFor({ timeout: 5_000 });
      const one = await amountsUnder("Zutaten pro Portion");
      const off = one.filter((amount, i) => Math.abs(all[i] - amount * gm.portions) > 0.06 * gm.portions + 0.1);
      if (one.length === 0 || all.length !== one.length || off.length) throw new Error(`Rezept aus dem Plan: ${JSON.stringify(all)} für 6 statt ${JSON.stringify(one)} × ${gm.portions}`);
      await dpage.getByRole("button", { name: "👥 6 Person(en)", exact: true }).click();
      await dpage.getByText(forSix, { exact: true }).waitFor({ timeout: 5_000 });
      // Hell und dunkel keine Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS je ein Screenshot für den Tagesbericht.
      for (const [n, scheme] of [[19, "light"], [20, "dark"]]) {
        await dpage.emulateMedia({ colorScheme: scheme });
        await dpage.waitForTimeout(400);
        for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Rezept aus dem Plan ${scheme}: Kontrast ${low}`);
        if (screens) {
          await dpage.getByText(forSix, { exact: true }).locator("xpath=../..").evaluate((card) => card.scrollIntoView({ block: "start" }));
          await dpage.waitForTimeout(300);
          await dpage.screenshot({ path: path.join(screens, `${n}-rezept-gaeste-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
        }
      }
      await dpage.emulateMedia({ colorScheme: "light" });

      // Resteverwertung: „♻️ davon … Reste“ je Zutat, die das Gericht zusätzlich verwertet – in der Menge enthalten.
      const leftovers = meals(state).find((m) => m.extras.length > 0);
      if (!leftovers) throw new Error("Rezept aus dem Plan: kein Gericht mit Resteverwertung im Plan");
      await dpage.goto(`${site}/recipe/${encodeURIComponent(leftovers.recipeId)}?slot=${dateOf(leftovers.day)}:${leftovers.mealType}`, { waitUntil: "networkidle" });
      await dpage.getByText(/^♻️ davon /).first().waitFor({ timeout: 10_000 });
      const shownExtras = await dpage.getByText(/^♻️ davon /).allInnerTexts();
      const units = { g: "g", ml: "ml", stk: "Stk." };
      const wanted = leftovers.extras.map((e) => `♻️ davon ${num(e.amount)} ${units[e.unit]} Reste`);
      if (JSON.stringify([...shownExtras].sort()) !== JSON.stringify([...wanted].sort())) throw new Error(`Rezept aus dem Plan: Reste ${JSON.stringify(shownExtras)} statt ${JSON.stringify(wanted)}`);
      await dpage.getByRole("button", { name: "1 Portion", exact: true }).click();
      if (await dpage.getByText(/^♻️ davon /).count()) throw new Error("Rezept aus dem Plan: „♻️ davon … Reste“ auch bei einer Portion");

      // Steht am Platz ein anderes Gericht (z. B. nach dem Tauschen auf einem anderen Gerät): wie bisher je Portion.
      const other = meals(state).find((m) => m.recipeId !== gm.recipeId);
      await dpage.goto(`${site}/recipe/${encodeURIComponent(other.recipeId)}?slot=${dateOf(gm.day)}:${gm.mealType}`, { waitUntil: "networkidle" });
      await dpage.getByText("Zutaten pro Portion", { exact: true }).waitFor({ timeout: 10_000 });
      if (await dpage.getByRole("button", { name: "1 Portion", exact: true }).count()) throw new Error("Rezept aus dem Plan: Umschalter bei einem anderen Gericht am Platz");

      // Aus dem Tagesdialog: Ein Tipp aufs Gericht schließt den Dialog und öffnet das Rezept mit dem Platz.
      await dpage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await dpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      await edits.nth(gday - 1).click();
      await dialog.getByText(new RegExp(`^${num(gm.portions).replace(/[.]/g, "\\.")} Portion\\(en\\) · `)).click();
      await dpage.waitForURL(atSlot(gm), { timeout: 10_000 });
      await dpage.getByText(forSix, { exact: true }).waitFor({ timeout: 10_000 });
      if (await dialog.count()) throw new Error("Rezept aus dem Tagesdialog: der Dialog ist noch offen");
      await dpage.goBack({ waitUntil: "networkidle" });
      await dpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      console.log(`Rezept aus dem Plan: ${mealLabel} mit Gästen zeigt ${all.length} Zutaten für 6 (${num(gm.portions)} Portionen, je Zeile × ${num(gm.portions)} gegenüber „1 Portion“), aus dem Plan und aus dem Tagesdialog; Resteverwertung mit ${wanted.length}× „♻️ davon … Reste“, ein anderes Gericht am Platz je Portion; Kontrast hell und dunkel.`);

      // Kochmodus (V5.1 Teil 2): „👩‍🍳 Kochen“ im Rezept aus dem Plan öffnet /recipe/cook mit dem Platz – vorab die
      // Zutaten für alle sechs wie im Rezept, umschaltbar auf eine Portion; dann ein Schritt je Seite mit seinen Zutaten in
      // den Mengen der Übersicht. „Weiter“, „Zurück“, die Pfeiltasten und Wischen (Bildlauf) blättern, „✓ Fertig“ führt
      // zurück ins Rezept. Der Bildschirm bleibt an: eine Wake-Lock-Sperre (hier nachgestellt), nach dem Verdecken des Tabs
      // neu angefordert und beim Verlassen freigegeben. Stand das Rezept auf „1 Portion“, öffnet der Kochmodus so.
      await dpage.addInitScript(() => {
        const locks = { requested: 0, released: 0 };
        window.__wakeLocks = locks;
        const sentinel = () => ({
          released: false,
          type: "screen",
          onrelease: null,
          addEventListener() {},
          removeEventListener() {},
          async release() {
            if (!this.released) locks.released++;
            this.released = true;
          },
        });
        Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => (locks.requested++, sentinel()) } });
      });
      const slotOf = `${dateOf(gm.day)}:${gm.mealType}`;
      await dpage.goto(`${site}/recipe/${encodeURIComponent(gm.recipeId)}?slot=${slotOf}`, { waitUntil: "networkidle" });
      await dpage.getByText(forSix, { exact: true }).waitFor({ timeout: 10_000 });
      const stepTexts = (await dpage.getByText("Zubereitung", { exact: true }).filter({ visible: true }).locator("xpath=../..").getByText(/^\d+\. /).allInnerTexts()).map((s) => s.replace(/^\d+\. /, ""));
      if (stepTexts.length < 2) throw new Error(`Kochmodus: Rezept mit ${stepTexts.length} Schritten`);
      const cookButton = dpage.getByRole("button", { name: "👩‍🍳 Kochen", exact: true });
      await cookButton.click();
      const atCook = (portion) => (url) => url.pathname === `${base}/recipe/cook` && url.searchParams.get("id") === gm.recipeId && url.searchParams.get("slot") === slotOf && url.searchParams.get("portion") === portion;
      await dpage.waitForURL(atCook(null), { timeout: 10_000 });
      // Das Rezept bleibt unter dem Kochmodus geladen (unsichtbar) – nur Sichtbares zählt.
      const label = (text) => dpage.getByText(text, { exact: true }).filter({ visible: true });
      await label("Übersicht").waitFor({ timeout: 10_000 });
      // Was gerade zu sehen ist: Die Seiten liegen nebeneinander, nur eine im Fenster.
      const inView = (locator) => locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.left >= -1 && r.right <= window.innerWidth + 1;
      });
      const shownCard = async (title) => {
        for (const l of await label(title).all()) if (await inView(l)) return l.locator("xpath=../..");
        return null;
      };
      const amountsOf = async (card) => (card ? await card.getByText(/^\d[\d.,]* (g|ml|Stk\.)$/).allInnerTexts() : []);
      const parse = (texts) => texts.map((text) => Number(text.replace(/ (g|ml|Stk\.)$/, "").replace(/\./g, "").replace(",", ".")));
      const cookSix = parse(await amountsOf(await shownCard(forSix)));
      if (JSON.stringify(cookSix) !== JSON.stringify(all)) throw new Error(`Kochmodus: Übersicht ${JSON.stringify(cookSix)} statt ${JSON.stringify(all)} wie im Rezept`);
      if ((await pressed("👥 6 Person(en)")) !== "true") throw new Error("Kochmodus: „👥 6 Person(en)“ nicht gewählt");
      await dpage.getByText(/^Stell zuerst alles bereit\./).waitFor({ timeout: 5_000 });
      if (await dpage.getByRole("button", { name: "← Zurück", exact: true }).count()) throw new Error("Kochmodus: „← Zurück“ auf der Übersicht");
      // Bildschirm an: Sperre angefordert und angezeigt; verdeckt aus, beim Zurückkommen neu angefordert.
      await label("🔆 Bildschirm bleibt an").waitFor({ timeout: 5_000 });
      const locks = () => dpage.evaluate(() => ({ ...window.__wakeLocks }));
      if ((await locks()).requested !== 1) throw new Error(`Kochmodus: ${(await locks()).requested} Wake-Lock-Anfragen statt 1`);
      const visibility = (state) =>
        dpage.evaluate((s) => {
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
          document.dispatchEvent(new Event("visibilitychange"));
        }, state);
      await visibility("hidden");
      await label("🔆 Bildschirm bleibt an").waitFor({ state: "detached", timeout: 5_000 });
      await visibility("visible");
      await label("🔆 Bildschirm bleibt an").waitFor({ timeout: 5_000 });
      await dpage.evaluate(() => delete document.visibilityState);
      if ((await locks()).requested !== 2) throw new Error(`Kochmodus: nach dem Zurückkommen ${(await locks()).requested} Anfragen statt 2`);
      // Eine Portion: dieselben Mengen wie im Rezept bei „1 Portion“.
      await dpage.getByRole("button", { name: "1 Portion", exact: true }).click();
      const cookOne = parse(await amountsOf(await shownCard("Zutaten pro Portion")));
      if (JSON.stringify(cookOne) !== JSON.stringify(one)) throw new Error(`Kochmodus: eine Portion ${JSON.stringify(cookOne)} statt ${JSON.stringify(one)}`);
      await dpage.getByRole("button", { name: "👥 6 Person(en)", exact: true }).click();
      await label(forSix).waitFor({ timeout: 5_000 });
      for (const scheme of ["light", "dark"]) {
        await dpage.emulateMedia({ colorScheme: scheme });
        await dpage.waitForTimeout(400);
        for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Kochmodus Übersicht ${scheme}: Kontrast ${low}`);
        if (screens && scheme === "light") await dpage.screenshot({ path: path.join(screens, "21-kochen-uebersicht-hell.jpg"), type: "jpeg", quality: 75 });
      }
      await dpage.emulateMedia({ colorScheme: "light" });

      // Schritt für Schritt: die Kopfzeile, der Text des Schritts im Fenster, seine Zutaten in den Mengen der Übersicht.
      const n = stepTexts.length;
      const atStep = async (k) => {
        await label(`Schritt ${k} von ${n}`).waitFor({ timeout: 5_000 });
        const text = await label(stepTexts[k - 1]).elementHandle({ timeout: 5_000 });
        await dpage.waitForFunction((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= window.innerWidth;
        }, text, { timeout: 5_000 });
      };
      await dpage.getByRole("button", { name: "Los geht's →", exact: true }).click();
      await atStep(1);
      const stepAmounts = parse(await amountsOf(await shownCard("Für diesen Schritt")));
      const foreign = stepAmounts.filter((a) => !all.includes(a));
      if (foreign.length) throw new Error(`Kochmodus: Schritt 1 zeigt ${JSON.stringify(foreign)}, die Übersicht ${JSON.stringify(all)}`);
      for (const scheme of ["light", "dark"]) {
        await dpage.emulateMedia({ colorScheme: scheme });
        await dpage.waitForTimeout(400);
        for (const low of (await dpage.evaluate(contrastScan)).low) failures.push(`Kochmodus Schritt ${scheme}: Kontrast ${low}`);
        if (screens && scheme === "dark") await dpage.screenshot({ path: path.join(screens, "22-kochen-schritt-dunkel.jpg"), type: "jpeg", quality: 75 });
      }
      await dpage.emulateMedia({ colorScheme: "light" });
      await dpage.getByRole("button", { name: "Weiter →", exact: true }).click();
      await atStep(2);
      await dpage.getByRole("button", { name: "← Zurück", exact: true }).click();
      await atStep(1);
      await dpage.keyboard.press("ArrowRight");
      await atStep(2);
      await dpage.keyboard.press("ArrowLeft");
      await atStep(1);
      // Wischen: ein Bildlauf um eine Fensterbreite blättert wie am Handy.
      await dpage.locator('[data-testid="cook-pages"]').evaluate((el) => el.scrollBy({ left: el.clientWidth, behavior: "instant" }));
      await atStep(2);
      for (let k = 3; k <= n; k++) {
        await dpage.getByRole("button", { name: "Weiter →", exact: true }).click();
        await atStep(k);
      }
      if (await dpage.getByRole("button", { name: "Weiter →", exact: true }).count()) throw new Error("Kochmodus: „Weiter →“ im letzten Schritt");
      await dpage.getByRole("button", { name: "✓ Fertig", exact: true }).click();
      await dpage.waitForURL(atSlot(gm), { timeout: 10_000 });
      await label(forSix).waitFor({ timeout: 10_000 });
      const left = await locks();
      if (left.released < 1) throw new Error(`Kochmodus: Wake-Lock-Sperre nach dem Verlassen nicht freigegeben (${JSON.stringify(left)})`);

      // Steht das Rezept auf „1 Portion“, öffnet der Kochmodus mit einer Portion.
      await dpage.getByRole("button", { name: "1 Portion", exact: true }).click();
      await cookButton.click();
      await dpage.waitForURL(atCook("1"), { timeout: 10_000 });
      await label("Zutaten pro Portion").waitFor({ timeout: 10_000 });
      if ((await pressed("1 Portion")) !== "true") throw new Error("Kochmodus: „1 Portion“ aus dem Rezept nicht übernommen");
      await dpage.goto(`${site}/plan`, { waitUntil: "networkidle" });
      await dpage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
      console.log(`Kochmodus: „👩‍🍳 Kochen“ aus dem Plan – Übersicht mit denselben ${all.length} Mengen für 6 wie das Rezept, „1 Portion“ wie im Rezept; ${n} Schritte über „Weiter“, „Zurück“, Pfeiltasten und Wischen, Zutaten des Schritts in den Mengen der Übersicht, „✓ Fertig“ zurück ins Rezept; Bildschirm bleibt an (Wake Lock, nach dem Verdecken neu, beim Verlassen frei); Kontrast hell und dunkel.`);
    }

    // „Neu planen“ (V4.2 Teil 3): Die entfernte Mahlzeit bleibt entfernt, das ersetzte Gericht fixiert an seinem
    // Kalendertag – vorher füllte „Neu planen“ entfernte Mahlzeiten wieder auf. Der neue Plan beginnt heute (einen Tag
    // nach dem alten), die Tage zählen deshalb einen weniger.
    await edits.nth(day - 1).click();
    dpage.once("dialog", (d) => d.accept());
    await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).nth(1).click();
    await dpage.waitForFunction((k) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.skipped ?? []).includes(k), key(second), { timeout: 10_000 });
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    const edited = await saved();
    await dpage.getByText("Neu planen", { exact: true }).last().click();
    await dpage.waitForFunction((start) => {
      const plan = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan;
      return plan && plan.startDate !== start && plan.weeks.length === 4;
    }, edited.plan.startDate, { timeout: 90_000 });
    await dpage.getByText("Neu planen", { exact: true }).last().waitFor({ timeout: 60_000 });
    const replanned = await saved();
    const shift = Math.round((Date.parse(replanned.plan.startDate) - Date.parse(edited.plan.startDate)) / 86_400_000);
    const moved = (k) => `${Number(k.split(":")[0]) - shift}:${k.split(":")[1]}`;
    if ((replanned.plan.skipped ?? []).join() !== moved(key(second))) throw new Error(`nach „Neu planen“ entfernt: ${JSON.stringify(replanned.plan.skipped)} statt ["${moved(key(second))}"]`);
    if (meals(replanned).some((m) => key(m) === moved(key(second)))) throw new Error(`„Neu planen“ hat ${moved(key(second))} wieder aufgefüllt`);
    const kept = meals(replanned).find((m) => key(m) === moved(key(first)));
    if (kept?.recipeId !== now.recipeId || !kept.locked) throw new Error(`nach „Neu planen“ steht an ${moved(key(first))} ${kept?.recipeId} (${kept?.locked ? "🔒" : "ohne 🔒"}) statt ${now.recipeId} 🔒`);
    if (JSON.stringify(replanned.plan.mealTypes) !== JSON.stringify(replanned.settings.mealTypes)) throw new Error(`Plan ohne die Mahlzeiten des Fragebogens: ${JSON.stringify(replanned.plan.mealTypes)}`);
    await dpage.getByText(`${mealName} entfällt`, { exact: true }).first().waitFor({ timeout: 5_000 });
    if (JSON.stringify(replanned.plan.slotPeople) !== JSON.stringify({ [moved(key(guest))]: 6 })) throw new Error(`nach „Neu planen“ Gäste ${JSON.stringify(replanned.plan.slotPeople)} statt an ${moved(key(guest))}`);
    await dpage.getByText(new RegExp(`^${mealLabel}.* · 👥 6$`)).first().waitFor({ timeout: 5_000 });
    console.log(`Tagesdialog: „Neu planen“ einen Tag später behält „${mealName} entfällt“, das ersetzte Gericht 🔒 und die Gäste (👥 6) an ihrem Kalendertag; der Plan kennt seine Mahlzeiten (${replanned.plan.mealTypes.join(", ")}).`);
    await later.close();
  } catch (e) {
    failures.push(`Tagesdialog: ${e.message.split("\n")[0]}`);
  }

  // „🍳 Doppelt kochen“ (V5.3 Teil 3): Im Tagesdialog kocht das Abendessen von heute für Reste mit – vorgewählt das
  // Mittagessen von morgen, wählbar bis drei Tage danach (Tage und Mahlzeiten als Chips, darunter, was dort wegfällt, und
  // der Hinweis zur Haltbarkeit). Danach steht beim Gericht „🍳 Doppelt gekocht · 🥡 Reste: …“ (im Tagesdialog, im Plan
  // und unter „Heute“), bei den Resten „🥡 Reste von …“ mit dem Hinweis – morgen auch unter „Heute“; die übrigen Gerichte
  // bleiben, wie sie waren. Entfernen fragt mit den Resten nach, Ersetzen sagt vorher, was mit ihnen geschieht. Rezept und
  // Kochmodus zeigen die Mengen für beide Mahlzeiten. Vorher gab es „Doppelt kochen“ nur in der Logik.
  try {
    const dbl = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    const p = await dbl.newPage();
    watch(p, "Doppelt kochen");
    await p.goto(site + "/plan", { waitUntil: "networkidle" });
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const key = (m) => `${m.day}:${m.mealType}`;
    const meals = (state) => state.plan.weeks.flatMap((w) => w.meals);
    const mealOrder = ["breakfast", "lunch", "dinner"];
    const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const before = await saved();
    // Tag ab Planbeginn und Kalendertag wie in der App („Mo., 28.12.“).
    const todayIndex = await p.evaluate((start) => {
      const [y, m, d] = start.split("-").map(Number);
      const now = new Date();
      return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86_400_000);
    }, before.plan.startDate);
    const dayLabel = (d) =>
      p.evaluate(([start, n]) => {
        const [y, m, x] = start.split("-").map(Number);
        return new Date(y, m - 1, x + n).toLocaleDateString("de", { weekday: "short", day: "numeric", month: "numeric" });
      }, [before.plan.startDate, d]);
    const eaten = new Set(before.eatenMeals ?? []);
    // Das Abendessen von heute – ist es schon gegessen, das von morgen.
    const source = [todayIndex, todayIndex + 1].map((d) => meals(before).find((m) => m.day === d && m.mealType === "dinner")).find((m) => m && !eaten.has(key(m)));
    if (!source) throw new Error("kein Abendessen heute oder morgen, das noch nicht gegessen ist");
    const target = { day: source.day + 1, mealType: "lunch" };
    const replaced = meals(before).find((m) => key(m) === key(target));
    if (!replaced) throw new Error(`kein Mittagessen an Tag ${target.day + 1}`);
    const [srcDate, targetDate] = [await dayLabel(source.day), await dayLabel(target.day)];
    const edits = p.getByRole("button", { name: /✏️ Ändern$/ });
    const dialog = p.getByRole("dialog");
    const pressed = (name, scope = dialog) => scope.getByRole("button", { name, exact: true }).getAttribute("aria-pressed");
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });

    // Die Auswahl: drei Tage nach dem Abendessen (am selben Tag kommt keine Mahlzeit mehr), vorgewählt morgen mittags.
    await edits.nth(source.day - todayIndex).click();
    await dialog.getByText(/^🔥 /).first().waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).last().click();
    await dialog.getByRole("heading", { name: /^🍳 Doppelt kochen: / }).waitFor({ timeout: 5_000 });
    await dialog.getByText("Wann gibt es die Reste?", { exact: true }).waitFor({ timeout: 5_000 });
    const days = [];
    for (let d = source.day + 1; d <= source.day + 3; d++) days.push(await dayLabel(d));
    for (const label of days) if (!(await dialog.getByRole("button", { name: label, exact: true }).count())) throw new Error(`Doppelt kochen: Tag „${label}“ fehlt`);
    if (await dialog.getByRole("button", { name: srcDate, exact: true }).count()) throw new Error(`Doppelt kochen: der Tag des Abendessens (${srcDate}) steht zur Wahl`);
    if ((await pressed(targetDate)) !== "true" || (await pressed("Mittagessen")) !== "true") throw new Error("Doppelt kochen: nicht morgen mittags vorgewählt");
    await dialog.getByText(new RegExp(`^Dafür fällt .+ weg\\.$`)).waitFor({ timeout: 5_000 });
    await dialog.getByText(/^🧊 Gekochte Reste halten im Kühlschrank allgemein 2–3 Tage/).waitFor({ timeout: 5_000 });
    // Ein anderer Tag behält die Mahlzeit, eine andere Mahlzeit lässt sich wählen; zurück auf morgen mittags.
    await dialog.getByRole("button", { name: days[2], exact: true }).click();
    if ((await pressed(days[2])) !== "true" || (await pressed("Mittagessen")) !== "true") throw new Error("Doppelt kochen: nach dem Wechsel des Tages nicht mittags");
    await dialog.getByRole("button", { name: "Abendessen", exact: true }).click();
    if ((await pressed("Abendessen")) !== "true") throw new Error("Doppelt kochen: Abendessen lässt sich nicht wählen");
    await dialog.getByRole("button", { name: targetDate, exact: true }).click();
    await dialog.getByRole("button", { name: "Mittagessen", exact: true }).click();
    if ((await pressed(targetDate)) !== "true" || (await pressed("Mittagessen")) !== "true") throw new Error("Doppelt kochen: zurück auf morgen mittags klappt nicht");
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Doppelt kochen light: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "35-doppelt-kochen-hell.jpg"), type: "jpeg", quality: 75 });

    // Doppelt kochen: Das Gericht merkt sich die Reste, dort stehen sie – sonst ändert sich kein Gericht.
    await dialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).click();
    await p.waitForFunction(
      ([k, t]) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((m) => `${m.day}:${m.mealType}` === k)?.leftovers?.day === t,
      [key(source), target.day],
      { timeout: 10_000 },
    );
    const after = await saved();
    const cooked = meals(after).find((m) => key(m) === key(source));
    const rest = meals(after).find((m) => key(m) === key(target));
    if (cooked.leftovers.mealType !== "lunch" || !cooked.locked) throw new Error(`Gericht: ${JSON.stringify({ leftovers: cooked.leftovers, locked: cooked.locked })}`);
    if (rest?.recipeId !== source.recipeId || rest.leftoverOf?.day !== source.day || rest.leftoverOf.mealType !== "dinner" || rest.portions !== cooked.leftovers.portions) {
      throw new Error(`Reste: ${JSON.stringify(rest)}`);
    }
    const now = new Map(meals(after).map((m) => [key(m), m]));
    const changed = meals(before).filter((m) => ![key(source), key(target)].includes(key(m)) && JSON.stringify([now.get(key(m))?.recipeId, now.get(key(m))?.portions]) !== JSON.stringify([m.recipeId, m.portions]));
    if (changed.length) throw new Error(`geändert, obwohl nicht gewählt: ${changed.map(key).join(", ")}`);
    const doubled = `🍳 Doppelt gekocht · 🥡 Reste: ${targetDate}, Mittagessen`;
    const restOf = `🥡 Reste von ${srcDate}, Abendessen`;
    await dialog.getByText(doubled, { exact: true }).waitFor({ timeout: 5_000 });
    if ((await dialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).last().getAttribute("aria-pressed")) !== "true") {
      throw new Error("Tagesdialog: „🍳 Doppelt kochen“ beim doppelt gekochten Gericht nicht hervorgehoben");
    }

    // Rückfragen: Entfernen nennt die Reste, Ersetzen sagt es vorher – beides abgebrochen.
    const sourceMeals = meals(after).filter((m) => m.day === source.day).sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType));
    const editableIndex = (list, m) => list.filter((x) => !eaten.has(key(x))).findIndex((x) => key(x) === key(m));
    let asked = "";
    p.once("dialog", (d) => {
      asked = d.message();
      d.dismiss();
    });
    await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).nth(editableIndex(sourceMeals, cooked)).click();
    await p.waitForTimeout(300);
    if (!asked.includes(`seine Reste (${targetDate}, Mittagessen) entfallen mit.`)) throw new Error(`Rückfrage beim Gericht: „${asked}“`);
    await dialog.getByRole("button", { name: "⇄ Ersetzen", exact: true }).nth(editableIndex(sourceMeals, cooked)).click();
    await dialog.getByText(`🍳 Das neue Gericht kochst du ebenfalls doppelt – für die Reste (${targetDate}, Mittagessen).`, { exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "Zurück", exact: true }).click();
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();

    // Im Plan: beim Gericht wann die Reste kommen, bei den Resten von welchem Gericht – mit dem Hinweis zur Haltbarkeit.
    await p.getByText(doubled, { exact: true }).first().waitFor({ timeout: 5_000 });
    await p.getByText(restOf, { exact: true }).first().waitFor({ timeout: 5_000 });
    await p.getByText("🧊 Hält im Kühlschrank allgemein 2–3 Tage.", { exact: true }).first().waitFor({ timeout: 5_000 });
    for (const [scheme, file] of [["light", null], ["dark", "36-reste-plan-dunkel.jpg"]]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Reste im Plan ${scheme}: Kontrast ${low}`);
      if (screens && file) {
        await p.getByText(doubled, { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(screens, file), type: "jpeg", quality: 75 });
      }
    }
    await p.emulateMedia({ colorScheme: "light" });

    // Der Tagesdialog der Reste: „🥡 Reste von …“ mit dem Hinweis, dort kein „🍳 Doppelt kochen“; Entfernen und Ersetzen
    // sagen, dass das Gericht dann nur für sich kocht.
    await edits.nth(target.day - todayIndex).click();
    await dialog.getByText(restOf, { exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByText(/^🧊 Gekochte Reste halten im Kühlschrank allgemein 2–3 Tage/).waitFor({ timeout: 5_000 });
    const targetMeals = meals(after).filter((m) => m.day === target.day).sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType));
    const restCard = dialog.getByText(restOf, { exact: true }).locator("xpath=ancestor::div[.//*[normalize-space()='🗑️ Entfernen']][1]");
    if (await restCard.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).count()) throw new Error("Tagesdialog: „🍳 Doppelt kochen“ bei den Resten");
    asked = "";
    p.once("dialog", (d) => {
      asked = d.message();
      d.dismiss();
    });
    await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).nth(editableIndex(targetMeals, rest)).click();
    await p.waitForTimeout(300);
    if (!asked.includes(`(${srcDate}, Abendessen) – dort kochst du dann nur für eine Mahlzeit.`)) throw new Error(`Rückfrage bei den Resten: „${asked}“`);
    await dialog.getByRole("button", { name: "⇄ Ersetzen", exact: true }).nth(editableIndex(targetMeals, rest)).click();
    await dialog.getByText(new RegExp(`^🥡 Statt der Reste: .+ \\(${literal(srcDate)}, Abendessen\\) kochst du dann nur für eine Mahlzeit\\.$`)).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "Zurück", exact: true }).click();
    await dialog.getByRole("button", { name: "Schließen", exact: true }).click();
    if (JSON.stringify(meals(await saved())) !== JSON.stringify(meals(after))) throw new Error("abgebrochene Rückfragen haben den Plan geändert");

    // Das Rezept aus dem Plan: Zutaten für alle am Platz und die Reste – je Zeile so viel wie eine Portion × beide.
    const people = after.plan.weeks.find((w) => source.day >= w.startDay && source.day < w.startDay + w.days).people ?? after.settings.people;
    const title = `Zutaten für ${people} Person(en) und die Reste`;
    await p.getByText(doubled, { exact: true }).first().click();
    await p.getByText(title, { exact: true }).waitFor({ timeout: 10_000 });
    const num = (n) => new Intl.NumberFormat("de", { maximumFractionDigits: 1 }).format(n);
    await p.getByText(`🍳 Doppelt gekocht: davon ${num(cooked.leftovers.portions)} Portion(en) für die Reste (${targetDate}, Mittagessen)`, { exact: true }).waitFor({ timeout: 5_000 });
    const amountsUnder = async (heading) =>
      (await p.getByText(heading, { exact: true }).locator("xpath=../..").getByText(/^\d[\d.,]* (g|ml|Stk\.)$/).allInnerTexts()).map((text) =>
        Number(text.replace(/ (g|ml|Stk\.)$/, "").replace(/\./g, "").replace(",", ".")),
      );
    const all = await amountsUnder(title);
    await p.getByRole("button", { name: "1 Portion", exact: true }).click();
    await p.getByText("Zutaten pro Portion", { exact: true }).waitFor({ timeout: 5_000 });
    const one = await amountsUnder("Zutaten pro Portion");
    const both = cooked.portions + cooked.leftovers.portions;
    const off = one.filter((amount, i) => Math.abs(all[i] - amount * both) > 0.06 * both + 0.1);
    if (one.length === 0 || all.length !== one.length || off.length) throw new Error(`Rezept: ${JSON.stringify(all)} statt ${JSON.stringify(one)} × ${both}`);
    // Der Kochmodus aus dem Rezept: dieselbe Überschrift und derselbe Hinweis.
    await p.getByRole("button", { name: `👥 ${people} Person(en)`, exact: true }).click();
    await p.getByText(title, { exact: true }).waitFor({ timeout: 5_000 });
    if (await p.getByRole("button", { name: "👩‍🍳 Kochen", exact: true }).count()) {
      await p.getByRole("button", { name: "👩‍🍳 Kochen", exact: true }).click();
      // Das Rezept bleibt unter dem Kochmodus geladen (unsichtbar) – erst die Adresse abwarten, dann zählt nur Sichtbares
      // (wie beim Kochmodus oben). Sonst fand der Test je nach Tempo das Rezept darunter oder beide (26.12.2026).
      await p.waitForURL((url) => url.pathname === `${base}/recipe/cook`, { timeout: 10_000 });
      await p.getByText(title, { exact: true }).filter({ visible: true }).waitFor({ timeout: 10_000 });
      await p.getByText(/^🍳 Doppelt gekocht: davon /).filter({ visible: true }).waitFor({ timeout: 5_000 });
    }
    // Die Reste im Rezept: von welchem Gericht – gekocht wird dort.
    await p.goto(`${site}/recipe/${encodeURIComponent(rest.recipeId)}?slot=${await p.evaluate(([start, n]) => {
      const [y, m, x] = start.split("-").map(Number);
      const d = new Date(y, m - 1, x + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }, [after.plan.startDate, target.day])}:lunch`, { waitUntil: "networkidle" });
    await p.getByText(`🥡 Reste von ${srcDate}, Abendessen – dort gekocht, hier nur aufwärmen.`, { exact: true }).waitFor({ timeout: 10_000 });

    // „Heute“: heute beim Gericht, wann die Reste kommen; morgen (Playwrights Uhr) die Reste mit dem Hinweis.
    if (source.day === todayIndex) {
      await p.goto(site + "/", { waitUntil: "networkidle" });
      await p.getByText(doubled, { exact: true }).waitFor({ timeout: 10_000 });
    }
    const tomorrow = await dbl.newPage();
    watch(tomorrow, "Doppelt kochen (morgen)");
    await tomorrow.clock.setFixedTime(new Date(Date.now() + (target.day - todayIndex) * 86_400_000));
    await tomorrow.goto(site + "/", { waitUntil: "networkidle" });
    await tomorrow.getByText(restOf, { exact: true }).waitFor({ timeout: 10_000 });
    await tomorrow.getByText("🧊 Hält im Kühlschrank allgemein 2–3 Tage.", { exact: true }).waitFor({ timeout: 5_000 });
    for (const low of (await tomorrow.evaluate(contrastScan)).low) failures.push(`Reste unter „Heute“ light: Kontrast ${low}`);
    if (screens) {
      await tomorrow.getByText(restOf, { exact: true }).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await tomorrow.waitForTimeout(300);
      await tomorrow.screenshot({ path: path.join(screens, "37-reste-heute-hell.jpg"), type: "jpeg", quality: 75 });
    }
    console.log(
      `Doppelt kochen: „${source.recipeName}“ (Tag ${source.day + 1}, Abendessen) – Auswahl mit ${days.length} Tagen, vorgewählt ${targetDate} mittags (statt „${replaced.recipeName}“), Tag und Mahlzeit wählbar, Hinweis zur Haltbarkeit; danach ${num(cooked.leftovers.portions)} Portionen Reste dort, sonst kein Gericht geändert; „🍳 Doppelt gekocht“ und „🥡 Reste von …“ im Tagesdialog, im Plan und unter „Heute“ (morgen mit Hinweis); Rückfragen bei Entfernen und Ersetzen nennen die Reste; Rezept und Kochmodus mit den Mengen für beide Mahlzeiten (× ${num(both)}); Kontrast hell und dunkel.`,
    );
    await dbl.close();
  } catch (e) {
    failures.push(`Doppelt kochen: ${e.message.split("\n")[0]}`);
  }

  // „Reste einplanen“ (V5.3 Teil 4b): Im Fragebogen (Schritt „Dein Alltag“) der Chip „🥡 Reste einplanen“ mit einem Satz,
  // was er tut – standardmäßig aus; ohne Mittag- oder Abendessen ein Hinweis, bei bestehendem Plan, dass er erst mit „Neu
  // planen“ gilt. Das Profil nennt die Einstellung. Speichern ändert den Plan nicht; „Neu planen“ lässt freie Abendessen
  // für das Mittagessen am nächsten Tag derselben Woche mitkochen (Plan: „🍳 Doppelt gekocht“ und „🥡 Reste von …“), am Tag
  // danach stehen die Reste unter „Heute“. Tauscht man dann das Abendessen, bleiben die Reste von gestern stehen.
  try {
    const rest = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    const p = await rest.newPage();
    watch(p, "Reste einplanen");
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const key = (m) => `${m.day}:${m.mealType}`;
    const meals = (state) => state.plan.weeks.flatMap((w) => w.meals);
    const visible = (name) => p.getByRole("button", { name, exact: true }).filter({ visible: true });
    const text = (t) => p.getByText(t, { exact: true }).filter({ visible: true });
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const CHIP = "🥡 Reste einplanen";
    const SENTENCE = "Passende Abendessen kochst du dann gleich für das Mittagessen am nächsten Tag mit – mittags nur aufwärmen, ohne eigenen Einkauf.";
    const MEALS = "Wirkt nur, wenn Mittag- und Abendessen in den Plan kommen.";
    const REPLAN = "Für deinen Plan gilt das ab dem nächsten „Neu planen“.";

    // Profil: standardmäßig aus; der Fragebogen über „Essgewohnheiten bearbeiten“, Schritt 4.
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await text("🥡 Reste einplanen: aus").waitFor({ timeout: 10_000 });
    const before = await saved();
    if (before.settings.planLeftovers !== false || !before.plan) throw new Error(`vorher: planLeftovers ${before.settings.planLeftovers}, Plan ${!!before.plan}`);
    await visible("Essgewohnheiten bearbeiten").click();
    await text("Schritt 1 von 6").waitFor({ timeout: 10_000 });
    for (let i = 0; i < 3; i++) await visible("Weiter").click();
    await text("Abends gleich für morgen mitkochen?").waitFor({ timeout: 5_000 });
    await text(SENTENCE).waitFor({ timeout: 5_000 });
    const pressed = () => visible(CHIP).getAttribute("aria-pressed");
    if ((await pressed()) !== "false") throw new Error(`„${CHIP}“ meldet vor dem Tipp „${await pressed()}“`);
    if ((await text(REPLAN).count()) || (await text(MEALS).count())) throw new Error("Hinweise stehen schon vor dem Einschalten");
    await visible(CHIP).click();
    if ((await pressed()) !== "true") throw new Error(`„${CHIP}“ meldet nach dem Tipp „${await pressed()}“`);
    await text(REPLAN).waitFor({ timeout: 5_000 });
    if (await text(MEALS).count()) throw new Error("Hinweis zu Mittag- und Abendessen, obwohl beide gewählt sind");
    // Ohne Mittag- bzw. Abendessen wirkt es nicht: der Hinweis, hell und dunkel lesbar; mit beiden wieder weg.
    for (const meal of ["Mittagessen", "Abendessen"]) {
      await visible(meal).click();
      await text(MEALS).waitFor({ timeout: 5_000 });
      if (meal === "Mittagessen") {
        for (const scheme of ["light", "dark"]) {
          await p.emulateMedia({ colorScheme: scheme });
          await p.waitForTimeout(400);
          for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Reste einplanen ${scheme}: Kontrast ${low}`);
        }
        await p.emulateMedia({ colorScheme: "light" });
      }
      await visible(meal).click();
      await p.waitForTimeout(300);
      if (await text(MEALS).count()) throw new Error(`Hinweis bleibt, nachdem ${meal} wieder gewählt ist`);
    }
    if (screens) {
      await text(SENTENCE).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(screens, "40-reste-einplanen-hell.jpg"), type: "jpeg", quality: 75 });
    }

    // Speichern: im Profil „an“, der Plan bleibt, wie er war – wie die übrigen Essgewohnheiten erst mit „Neu planen“.
    await visible("Speichern").click();
    await text("🥡 Reste einplanen: an").waitFor({ timeout: 10_000 });
    const stored = await saved();
    if (stored.settings.planLeftovers !== true) throw new Error(`gespeichert: planLeftovers ${stored.settings.planLeftovers}`);
    if (JSON.stringify(stored.plan) !== JSON.stringify(before.plan)) throw new Error("Speichern hat den Plan geändert");

    // „Neu planen“: freie Abendessen kochen für das Mittagessen am nächsten Tag derselben Woche mit, beide ohne 🔒.
    await p.goto(site + "/plan", { waitUntil: "networkidle" });
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const started = Date.now();
    await visible("Neu planen").click();
    await p.waitForFunction((old) => JSON.stringify(JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan) !== old, JSON.stringify(stored.plan), { timeout: 60_000 });
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    await visible("Neu planen").waitFor({ timeout: 60_000 });
    const planned = await saved();
    const at = (state, day, mealType) => meals(state).find((m) => m.day === day && m.mealType === mealType);
    const weekOf = (state, day) => state.plan.weeks.findIndex((w) => day >= w.startDay && day < w.startDay + w.days);
    const dinners = meals(planned)
      .filter((m) => m.leftovers)
      .sort((a, b) => a.day - b.day);
    if (dinners.length < 15) throw new Error(`nur ${dinners.length} doppelt gekochte Abendessen im Monat`);
    for (const dinner of dinners) {
      const leftover = at(planned, dinner.day + 1, "lunch");
      const ok =
        dinner.mealType === "dinner" &&
        dinner.leftovers.day === dinner.day + 1 &&
        dinner.leftovers.mealType === "lunch" &&
        weekOf(planned, dinner.day) === weekOf(planned, dinner.day + 1) &&
        leftover?.recipeId === dinner.recipeId &&
        leftover.leftoverOf?.day === dinner.day &&
        leftover.leftoverOf.mealType === "dinner" &&
        leftover.portions === dinner.leftovers.portions &&
        !dinner.locked &&
        !leftover.locked;
      if (!ok) throw new Error(`Paar ab Tag ${dinner.day + 1}: ${JSON.stringify({ dinner, leftover })}`);
    }
    const dayLabel = (state, d) =>
      p.evaluate(([start, n]) => {
        const [y, m, x] = start.split("-").map(Number);
        return new Date(y, m - 1, x + n).toLocaleDateString("de", { weekday: "short", day: "numeric", month: "numeric" });
      }, [state.plan.startDate, d]);
    const first = dinners[0];
    const [cookDay, restDay] = [await dayLabel(planned, first.day), await dayLabel(planned, first.day + 1)];
    const doubled = `🍳 Doppelt gekocht · 🥡 Reste: ${restDay}, Mittagessen`;
    const restOf = `🥡 Reste von ${cookDay}, Abendessen`;
    // Im Plan steht die Woche des ersten Paars (sie beginnt heute, Neu planen startet mit dem heutigen Tag).
    await text(doubled).first().waitFor({ timeout: 10_000 });
    await text(restOf).first().waitFor({ timeout: 5_000 });
    for (const [scheme, file] of [["light", null], ["dark", "41-reste-einplanen-plan-dunkel.jpg"]]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Reste einplanen im Plan ${scheme}: Kontrast ${low}`);
      if (screens && file) {
        await text(doubled).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(screens, file), type: "jpeg", quality: 75 });
      }
    }
    await p.emulateMedia({ colorScheme: "light" });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    // Am Tag danach (Playwrights Uhr): die Reste unter „Heute“; Tauschen des Abendessens lässt sie stehen.
    const todayIndex = await p.evaluate((start) => {
      const [y, m, d] = start.split("-").map(Number);
      const now = new Date();
      return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(y, m - 1, d)) / 86_400_000);
    }, planned.plan.startDate);
    const next = await rest.newPage();
    watch(next, "Reste einplanen (Tag danach)");
    await next.clock.setFixedTime(new Date(Date.now() + (first.day + 1 - todayIndex) * 86_400_000));
    await next.goto(site + "/", { waitUntil: "networkidle" });
    await next.getByText(restOf, { exact: true }).filter({ visible: true }).waitFor({ timeout: 10_000 });
    await next.getByText("🧊 Hält im Kühlschrank allgemein 2–3 Tage.", { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 5_000 });
    await next.goto(site + "/plan", { waitUntil: "networkidle" });
    await next.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const target = at(planned, first.day + 1, "dinner");
    if (!target) throw new Error(`kein Abendessen an Tag ${first.day + 2}`);
    const mealOrder = ["breakfast", "lunch", "dinner"];
    const week = planned.plan.weeks[weekOf(planned, target.day)].meals.slice().sort((a, b) => a.day - b.day || mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType));
    // Ein Knopf „⇄ Tauschen“ je Gericht, in der Reihenfolge des Plans (Tage, darin Frühstück, Mittag- und Abendessen).
    await next.getByRole("button", { name: "⇄ Tauschen", exact: true }).nth(week.findIndex((m) => key(m) === key(target))).click();
    // Die Auswahl kann das Rezept selbst enthalten – das erste andere nehmen.
    const choices = next.getByRole("dialog").getByRole("button", { name: / Min\.$/ });
    await choices.first().waitFor({ timeout: 10_000 });
    const other = (await choices.allInnerTexts()).findIndex((name) => !name.replace(/^♥ /, "").startsWith(target.recipeName));
    if (other < 0) throw new Error(`keine Alternative zu „${target.recipeName}“`);
    await choices.nth(other).click();
    await next.waitForFunction(
      (k) => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((m) => `${m.day}:${m.mealType}` === k)?.locked === true,
      key(target),
      { timeout: 60_000 },
    );
    await next.getByRole("button", { name: "Neu planen", exact: true }).filter({ visible: true }).waitFor({ timeout: 60_000 });
    const swapped = await next.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const [dinnerNow, restNow, targetNow] = [at(swapped, first.day, "dinner"), at(swapped, first.day + 1, "lunch"), at(swapped, target.day, "dinner")];
    if (dinnerNow.recipeId !== first.recipeId || restNow.recipeId !== first.recipeId || restNow.leftoverOf?.day !== first.day || dinnerNow.leftovers?.day !== first.day + 1) {
      throw new Error(`nach dem Tauschen: ${JSON.stringify({ dinner: dinnerNow, leftover: restNow })}`);
    }
    if (dinnerNow.locked || restNow.locked) throw new Error("nach dem Tauschen: Gericht oder Reste mit 🔒");
    if (targetNow.recipeId === target.recipeId || targetNow.leftovers) throw new Error(`das getauschte Abendessen: ${JSON.stringify(targetNow)}`);
    await next.getByText(restOf, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
    console.log(
      `Reste einplanen: im Fragebogen standardmäßig aus, Satz dazu, Hinweis ohne Mittag- bzw. Abendessen und zu „Neu planen“, im Profil „aus“ bzw. „an“; Speichern lässt den Plan, „Neu planen“ (${seconds} s) kocht ${dinners.length} Abendessen für das Mittagessen am nächsten Tag mit, alle ohne 🔒; Plan mit „🍳 Doppelt gekocht“ und „🥡 Reste von …“, am Tag danach die Reste unter „Heute“; Tauschen des Abendessens dort („${target.recipeName}“) lässt die Reste von gestern („${first.recipeName}“) stehen; Kontrast hell und dunkel.`,
    );

    // „Neu planen“ am Tag danach (V5.3 Teil 5): Der neue Plan beginnt heute, das Abendessen von gestern liegt davor – seine
    // Reste bleiben Reste (ohne 🔒, mit den Portionen, die es für sie gekocht hat, Tag des Gerichts -1) statt eines neuen
    // Gerichts mit Einkauf. Im Plan, unter „Heute“ und im Tagesdialog „🥡 Reste von …“; die Rückfrage beim Entfernen und der
    // Hinweis beim Ersetzen sagen, dass das Gericht schon gekocht ist (beides abgebrochen, der Plan bleibt).
    const replanStarted = Date.now();
    await next.getByRole("button", { name: "Neu planen", exact: true }).filter({ visible: true }).click();
    await next.waitForFunction((old) => JSON.stringify(JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan) !== old, JSON.stringify(swapped.plan), { timeout: 60_000 });
    await next.getByRole("button", { name: "Neu planen", exact: true }).filter({ visible: true }).waitFor({ timeout: 60_000 });
    const replanSeconds = ((Date.now() - replanStarted) / 1000).toFixed(1);
    const replanned = await next.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const shiftDays = first.day + 1;
    const restToday = at(replanned, 0, "lunch");
    const expectedStart = await next.evaluate(
      ([start, n]) => {
        const [y, m, d] = start.split("-").map(Number);
        const date = new Date(y, m - 1, d + n);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      },
      [planned.plan.startDate, shiftDays],
    );
    if (replanned.plan.startDate !== expectedStart) throw new Error(`neuer Plan ab ${replanned.plan.startDate} statt ${expectedStart}`);
    const restOk =
      restToday?.recipeId === first.recipeId &&
      JSON.stringify(restToday.leftoverOf) === JSON.stringify({ day: -1, mealType: "dinner" }) &&
      restToday.portions === first.leftovers.portions &&
      !restToday.locked &&
      !restToday.leftovers &&
      restToday.extras.length === 0;
    if (!restOk) throw new Error(`nach „Neu planen“ am Tag danach steht mittags ${JSON.stringify(restToday)} statt der Reste von „${first.recipeName}“`);
    await next.getByText(restOf, { exact: true }).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
    if (screens) {
      await next.getByText(restOf, { exact: true }).filter({ visible: true }).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
      await next.waitForTimeout(300);
      await next.screenshot({ path: path.join(screens, "42-reste-nach-neu-planen-hell.jpg"), type: "jpeg", quality: 75 });
    }
    // Tagesdialog von heute: Entfernen fragt nach (abgebrochen), Ersetzen zeigt den Hinweis (zurück); der Plan bleibt.
    const order = ["breakfast", "lunch", "dinner"];
    const todayMeals = meals(replanned)
      .filter((m) => m.day === 0)
      .sort((a, b) => order.indexOf(a.mealType) - order.indexOf(b.mealType));
    const lunchIndex = todayMeals.findIndex((m) => m.mealType === "lunch");
    const dialog = next.getByRole("dialog");
    await next.getByRole("button", { name: /✏️ Ändern$/ }).first().click();
    await dialog.getByText(restOf, { exact: true }).waitFor({ timeout: 5_000 });
    const COOKED_REMOVE = `Reste von ${first.recipeName} (${cookDay}, Abendessen) – das Gericht ist schon gekocht, die Einkaufsliste ändert sich nicht.`;
    let asked = "";
    next.once("dialog", (d) => {
      asked = d.message();
      d.dismiss();
    });
    await dialog.getByRole("button", { name: "🗑️ Entfernen", exact: true }).nth(lunchIndex).click();
    await next.waitForTimeout(500);
    if (!asked.includes(COOKED_REMOVE)) throw new Error(`Rückfrage beim Entfernen der Reste: „${asked}“`);
    await dialog.getByRole("button", { name: "⇄ Ersetzen", exact: true }).nth(lunchIndex).click();
    const COOKED_REPLACE = `🥡 Statt der Reste: ${first.recipeName} (${cookDay}, Abendessen) ist schon gekocht – für das neue Gericht kauft die Einkaufsliste ein.`;
    await dialog.getByText(COOKED_REPLACE, { exact: true }).waitFor({ timeout: 5_000 });
    for (const [scheme, file] of [["light", null], ["dark", "43-reste-ersetzen-dunkel.jpg"]]) {
      await next.emulateMedia({ colorScheme: scheme });
      await next.waitForTimeout(400);
      for (const low of (await next.evaluate(contrastScan)).low) failures.push(`Reste nach „Neu planen“ ${scheme}: Kontrast ${low}`);
      if (screens && file) await next.screenshot({ path: path.join(screens, file), type: "jpeg", quality: 75 });
    }
    await next.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "Zurück", exact: true }).filter({ visible: true }).first().click();
    const unchanged = await next.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    if (JSON.stringify(unchanged.plan) !== JSON.stringify(replanned.plan)) throw new Error("Abbrechen bzw. Zurück im Tagesdialog hat den Plan geändert");
    await next.goto(site + "/", { waitUntil: "networkidle" });
    await next.getByText(restOf, { exact: true }).filter({ visible: true }).waitFor({ timeout: 10_000 });
    console.log(
      `Reste nach „Neu planen“: am Tag danach (${replanSeconds} s) beginnt der Plan heute, mittags bleiben die Reste von „${first.recipeName}“ (${restToday.portions} Portionen, Gericht an Tag -1, ohne 🔒) statt eines neuen Gerichts; „🥡 Reste von ${cookDay}, Abendessen“ im Plan, unter „Heute“ und im Tagesdialog, Rückfrage beim Entfernen und Hinweis beim Ersetzen „schon gekocht“; Kontrast hell und dunkel.`,
    );
    await rest.close();
  } catch (e) {
    failures.push(`Reste einplanen: ${e.message.split("\n")[0]}`);
  }

  // Timer im Kochmodus (V5.1 Teil 3): Jede Zeitangabe eines Schritts ist eine Taste „⏱ 5:00“ (die Angabe im Text fett).
  // Ein Tipp startet den Timer – er steht dann in der Leiste über allen Schritten, mit dem Hinweis, dass Timer nur bei
  // offener App klingeln –, der nächste hält ihn an, die Leiste setzt fort und gibt „+1 Min.“ dazu. Läuft er ab, klingelt
  // es (Web Audio und navigator.vibrate, hier nachgestellt und gezählt), die Leiste zeigt „⏰ Abgelaufen“, und es klingelt
  // alle 10 Sekunden wieder, bis man ihn beendet. Die Timer gehören der App: Verlässt man den Kochmodus, klingeln sie auch
  // im Rezept und stehen beim Zurückkommen wieder in der Leiste. Die Zeit stellt die Uhr von Playwright vor.
  try {
    const timed = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: await context.storageState() });
    await timed.addInitScript(() => {
      const alarm = { contexts: 0, beeps: 0, vibrations: 0 };
      window.__alarm = alarm;
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor(...args) {
          super(...args);
          alarm.contexts++;
        }
        createOscillator() {
          const oscillator = super.createOscillator();
          const start = oscillator.start.bind(oscillator);
          oscillator.start = (...args) => {
            alarm.beeps++;
            return start(...args);
          };
          return oscillator;
        }
      };
      Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => (alarm.vibrations++, true) });
    });
    await timed.clock.install();
    const screens = process.env.WEB_SMOKE_SCREENS;
    const tpage = await timed.newPage();
    watch(tpage, "Kochmodus-Timer");
    const alarm = () => tpage.evaluate(() => ({ ...window.__alarm }));
    const shown = (text) => tpage.getByText(text, { exact: true }).filter({ visible: true });
    const bar = tpage.locator('[data-testid="cook-timers"]');
    const pages = tpage.locator('[data-testid="cook-pages"]');
    const hint = "Timer klingeln nur, solange die App offen ist – nicht bei gesperrtem Handy oder in einer anderen App.";
    const barTime = async () => (await bar.getByText(/^(\d+:\d\d|⏰ Abgelaufen)$/).first().innerText()).trim();
    const seconds = (text) => text.split(":").reduce((s, part) => s * 60 + Number(part), 0);
    const near = async (want, what) => {
      const got = await barTime();
      // Die Uhr läuft zwischen den Schritten des Tests weiter – ein paar Sekunden Spielraum.
      if (Math.abs(seconds(got) - want) > 5) throw new Error(`Kochmodus-Timer: ${what} ${got} statt etwa ${Math.floor(want / 60)}:${String(want % 60).padStart(2, "0")}`);
      return got;
    };
    const rings = async (want, what) => {
      await tpage.waitForFunction((n) => window.__alarm.vibrations >= n, want, { timeout: 5_000 }).catch(() => undefined);
      const a = await alarm();
      if (a.vibrations !== want || a.beeps !== 6 * want) throw new Error(`Kochmodus-Timer: ${what} – ${a.vibrations}× vibriert, ${a.beeps} Töne statt ${want}× und ${6 * want}`);
    };

    // Porridge mit Beeren: „… bei schwacher Hitze 5 Minuten köcheln lassen.“ im ersten von zwei Schritten.
    await tpage.goto(`${site}/recipe/porridge_beeren`, { waitUntil: "networkidle" });
    await tpage.getByRole("button", { name: "👩‍🍳 Kochen", exact: true }).click();
    await shown("Übersicht").waitFor({ timeout: 10_000 });
    await tpage.getByRole("button", { name: "Los geht's →", exact: true }).click();
    await shown("Schritt 1 von 2").waitFor({ timeout: 5_000 });
    if ((await shown("5 Minuten").count()) !== 1) throw new Error("Kochmodus-Timer: „5 Minuten“ im Schritt nicht hervorgehoben");
    const start = pages.getByRole("button", { name: "Timer 5:00 starten", exact: true });
    await start.waitFor({ timeout: 5_000 });
    if ((await start.innerText()).trim() !== "⏱ 5:00") throw new Error(`Kochmodus-Timer: Taste „${await start.innerText()}“ statt „⏱ 5:00“`);
    if ((await bar.count()) || (await shown(hint).count())) throw new Error("Kochmodus-Timer: Leiste oder Hinweis ohne Timer");
    if ((await alarm()).contexts !== 0) throw new Error("Kochmodus-Timer: Audio vor dem ersten Tipp angelegt");

    // Starten: Leiste mit Restzeit und Schritt, Hinweis; der Ton ist mit dem Tipp freigeschaltet (ein Audio-Kontext).
    await start.click();
    await bar.getByText("Schritt 1 · 5:00", { exact: true }).waitFor({ timeout: 5_000 });
    await shown(hint).waitFor({ timeout: 5_000 });
    await near(300, "gleich nach dem Start");
    if ((await alarm()).contexts !== 1) throw new Error(`Kochmodus-Timer: ${(await alarm()).contexts} Audio-Kontexte nach dem ersten Tipp statt 1`);
    for (const scheme of ["light", "dark"]) {
      await tpage.emulateMedia({ colorScheme: scheme });
      await tpage.waitForTimeout(400);
      for (const low of (await tpage.evaluate(contrastScan)).low) failures.push(`Kochmodus-Timer läuft ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "light") await tpage.screenshot({ path: path.join(screens, "23-kochen-timer-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await tpage.emulateMedia({ colorScheme: "light" });

    // Eine Minute später; ein Tipp auf die Taste im Schritt hält an – die Zeit steht, bis die Leiste fortsetzt.
    await timed.clock.fastForward("01:00");
    await near(240, "nach einer Minute");
    await pages.getByRole("button", { name: /^Timer anhalten, noch \d+:\d\d$/ }).click();
    await bar.getByText("Angehalten · Schritt 1 · 5:00", { exact: true }).waitFor({ timeout: 5_000 });
    const paused = await barTime();
    const resume = pages.getByRole("button", { name: `Timer fortsetzen, noch ${paused}`, exact: true });
    if ((await resume.innerText()).trim() !== `⏸\uFE0F ${paused}`) throw new Error(`Kochmodus-Timer: angehaltene Taste „${await resume.innerText()}“`);
    for (const scheme of ["light", "dark"]) {
      await tpage.emulateMedia({ colorScheme: scheme });
      await tpage.waitForTimeout(400);
      for (const low of (await tpage.evaluate(contrastScan)).low) failures.push(`Kochmodus-Timer angehalten ${scheme}: Kontrast ${low}`);
    }
    await tpage.emulateMedia({ colorScheme: "light" });
    await timed.clock.fastForward("02:00");
    if ((await barTime()) !== paused) throw new Error(`Kochmodus-Timer: angehalten ${paused}, zwei Minuten später ${await barTime()}`);
    await bar.getByRole("button", { name: `Timer fortsetzen, noch ${paused}`, exact: true }).click();
    await pages.getByRole("button", { name: /^Timer anhalten, noch \d+:\d\d$/ }).waitFor({ timeout: 5_000 });
    await bar.getByRole("button", { name: "Eine Minute dazu", exact: true }).click();
    await near(seconds(paused) + 60, "nach „+1 Min.“");

    // Ablauf: klingelt sofort, „⏰ Abgelaufen“ in der Leiste, die Taste im Schritt beendet; nach 10 Sekunden wieder.
    await timed.clock.fastForward((seconds(paused) + 61) * 1000);
    await bar.getByText("⏰ Abgelaufen", { exact: true }).waitFor({ timeout: 5_000 });
    await rings(1, "beim Ablauf");
    await pages.getByRole("button", { name: "Timer beenden", exact: true }).waitFor({ timeout: 5_000 });
    if ((await pages.getByRole("button", { name: "Timer beenden", exact: true }).innerText()).trim() !== "⏰ 0:00") throw new Error("Kochmodus-Timer: abgelaufene Taste ohne „⏰ 0:00“");
    for (const scheme of ["light", "dark"]) {
      await tpage.emulateMedia({ colorScheme: scheme });
      await tpage.waitForTimeout(400);
      for (const low of (await tpage.evaluate(contrastScan)).low) failures.push(`Kochmodus-Timer abgelaufen ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await tpage.screenshot({ path: path.join(screens, "24-kochen-timer-abgelaufen-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    await tpage.emulateMedia({ colorScheme: "light" });
    await timed.clock.fastForward("00:10");
    await rings(2, "10 Sekunden nach dem Ablauf");
    // Beenden (✕ in der Leiste): Leiste und Hinweis verschwinden, es klingelt nicht mehr.
    await bar.getByRole("button", { name: "Timer beenden", exact: true }).click();
    await bar.waitFor({ state: "detached", timeout: 5_000 });
    if (await shown(hint).count()) throw new Error("Kochmodus-Timer: Hinweis ohne Timer");
    await timed.clock.fastForward("00:30");
    await rings(2, "nach dem Beenden");

    // Die Timer gehören der App: zurück ins Rezept – dort klingelt er beim Ablauf –, dann wieder in den Kochmodus.
    await start.click();
    await bar.getByText("Schritt 1 · 5:00", { exact: true }).waitFor({ timeout: 5_000 });
    await tpage.goBack();
    await tpage.getByRole("button", { name: "👩‍🍳 Kochen", exact: true }).filter({ visible: true }).waitFor({ timeout: 10_000 });
    await timed.clock.fastForward("05:01");
    await rings(3, "nach dem Ablauf im Rezept");
    await tpage.getByRole("button", { name: "👩‍🍳 Kochen", exact: true }).filter({ visible: true }).click();
    await shown("Übersicht").waitFor({ timeout: 10_000 });
    await bar.getByText("⏰ Abgelaufen", { exact: true }).waitFor({ timeout: 5_000 });
    await bar.getByText("Schritt 1 · 5:00", { exact: true }).waitFor({ timeout: 5_000 });
    // „Zu Schritt 1“ in der Leiste blättert zum Schritt des Timers.
    await bar.getByRole("button", { name: "Zu Schritt 1", exact: true }).click();
    await shown("Schritt 1 von 2").waitFor({ timeout: 5_000 });
    await bar.getByRole("button", { name: "Timer beenden", exact: true }).click();
    await bar.waitFor({ state: "detached", timeout: 5_000 });

    // Mehrere Timer gleichzeitig: Die Tempeh-Bowl hat im ersten Schritt zwei Zeitangaben („35 Minuten“, „5 Minuten“).
    // Beide stehen in der Reihenfolge des Startens in der Leiste; der kürzere klingelt, der längere läuft weiter.
    // (Neu geladen: Die Zähler für Ton und Vibration beginnen wieder bei null.)
    await tpage.goto(`${site}/recipe/cook?id=tempeh_bowl`, { waitUntil: "networkidle" });
    await tpage.getByRole("button", { name: "Los geht's →", exact: true }).click();
    await shown("Schritt 1 von 3").waitFor({ timeout: 10_000 });
    await pages.getByRole("button", { name: "Timer 35:00 starten", exact: true }).click();
    await pages.getByRole("button", { name: "Timer 5:00 starten", exact: true }).click();
    const rows = (await bar.getByText(/^Schritt 1 · \d+:\d\d$/).allInnerTexts()).join(" | ");
    if (rows !== "Schritt 1 · 35:00 | Schritt 1 · 5:00") throw new Error(`Kochmodus-Timer: Leiste mit „${rows}“ statt beiden Timern des Schritts`);
    await timed.clock.fastForward("05:01");
    await rings(1, "beim Ablauf des kürzeren von zwei Timern");
    const both = await bar.getByText(/^(\d+:\d\d|⏰ Abgelaufen)$/).allInnerTexts();
    if (both.length !== 2 || !/^(29|30):\d\d$/.test(both[0]) || both[1] !== "⏰ Abgelaufen") throw new Error(`Kochmodus-Timer: nach 5 Minuten ${JSON.stringify(both)} statt [„29:5x“, „⏰ Abgelaufen“]`);
    for (let k = 0; k < 2; k++) await bar.getByRole("button", { name: "Timer beenden", exact: true }).first().click();
    await bar.waitFor({ state: "detached", timeout: 5_000 });
    console.log("Kochmodus-Timer: „⏱ 5:00“ im Schritt startet (Leiste mit Restzeit und Hinweis), hält an und setzt fort, „+1 Min.“; beim Ablauf Ton und Vibration und „⏰ Abgelaufen“, nach 10 Sekunden noch einmal, nach dem Beenden Ruhe; klingelt auch im Rezept und steht beim Zurückkommen wieder in der Leiste; zwei Timer eines Schritts nebeneinander, nur der abgelaufene klingelt; Kontrast hell und dunkel.");
    await timed.close();
  } catch (e) {
    failures.push(`Kochmodus-Timer: ${e.message.split("\n")[0]}`);
  }

  // „Als gegessen abhaken“ am Ende des Kochmodus (V5.1 Teil 4). Aus dem Plan geöffnet bucht der Knopf unter dem letzten
  // Schritt genau wie „Gegessen“ im Plan: derselbe Vorrat danach, „✓“ beim Gericht, eine Portion mit den Nährwerten des
  // Plans im Tagebuch – verglichen mit einem zweiten Browser, der im Plan „Gegessen“ tippt. Danach steht dort, was gebucht
  // ist, auch nach dem Neuladen. Ohne Plan kommt eine Portion des Rezepts ins Tagebuch („manuell“), Vorrat und Plan
  // bleiben; der Knopf verschwindet, damit nichts doppelt gebucht wird. Vorher endete der Kochmodus mit „✓ Fertig“.
  try {
    const seeded = await context.storageState();
    // Reichlich Vorrat für alle Zutaten der ersten Woche, damit das Abbuchen zu sehen ist – einmal je Browser, vor dem Laden.
    const seedPantry = () => {
      if (localStorage.getItem("smoke/eatSeeded")) return;
      localStorage.setItem("smoke/eatSeeded", "1");
      const s = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}");
      const ids = [...new Set((s.plan?.weeks?.[0]?.shoppingList ?? []).map((item) => item.ingredientId))];
      s.pantry = [...(s.pantry ?? []), ...ids.map((ingredientId) => ({ ingredientId, amount: 100000, addedAt: "2026-01-01" }))];
      localStorage.setItem("foodtracker/state/v2", JSON.stringify(s));
    };
    const open = async (what) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", storageState: seeded });
      await ctx.addInitScript(seedPantry);
      const p = await ctx.newPage();
      watch(p, what);
      return { ctx, p };
    };
    const stateOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    // Tagebuch: je Jahr eine Liste von Zeilen [id, Datum, Zeit, Titel, kcal, Eiweiß, Kohlenhydrate, Fett, Quelle, geändert].
    const diaryOf = (p) =>
      p.evaluate(() => Object.keys(localStorage).filter((k) => /^foodtracker\/diary\/v1\/\d{4}$/.test(k)).flatMap((k) => JSON.parse(localStorage.getItem(k) ?? "[]")));
    const added = (before, after) => after.filter((row) => !before.some((old) => old[0] === row[0]));
    const pantryText = (state) => JSON.stringify([...(state.pantry ?? [])].sort((x, y) => `${x.ingredientId}${x.addedAt}`.localeCompare(`${y.ingredientId}${y.addedAt}`)));
    const key = (m) => `${m.day}:${m.mealType}`;
    const order = ["breakfast", "lunch", "dinner"];
    const screens = process.env.WEB_SMOKE_SCREENS;
    const button = "✓ Als gegessen abhaken";
    const planDone = "✓ Im Plan abgehakt: Eine Portion steht im Tagebuch, die Zutaten sind aus dem Vorrat gebucht.";
    const portionDone = "✓ Eine Portion steht im Tagebuch. Unter „Heute“ lässt sie sich wieder löschen.";
    // Die Seiten liegen nebeneinander und sind alle gerendert: „zu sehen“ heißt hier im Fenster.
    const inView = async (locator) => {
      for (const el of await locator.all()) {
        const r = await el.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return { width: box.width, left: box.left, right: box.right, inner: window.innerWidth };
        });
        if (r.width > 0 && r.left >= -1 && r.right <= r.inner + 1) return true;
      }
      return false;
    };
    const lastStep = async (p) => {
      const eatButton = p.getByRole("button", { name: button, exact: true });
      await p.getByText("Übersicht", { exact: true }).filter({ visible: true }).waitFor({ timeout: 10_000 });
      if (await inView(eatButton)) throw new Error("„Als gegessen abhaken“ schon auf der Übersicht");
      await p.getByRole("button", { name: "Los geht's →", exact: true }).click();
      for (let k = 0; k < 30 && (await p.getByRole("button", { name: "Weiter →", exact: true }).count()); k++) {
        await p.waitForTimeout(400);
        if (await inView(eatButton)) throw new Error("„Als gegessen abhaken“ vor dem letzten Schritt");
        await p.getByRole("button", { name: "Weiter →", exact: true }).click();
      }
      await p.waitForTimeout(400);
      await p.getByText("Guten Appetit!", { exact: true }).evaluate((title) => title.scrollIntoView({ block: "center" }));
    };

    // Aus dem Plan: das erste Gericht der ersten Woche, das noch nicht gegessen ist.
    const { ctx: cookCtx, p: cook } = await open("Als gegessen abhaken (Kochmodus)");
    await cook.goto(site + "/plan", { waitUntil: "networkidle" });
    await cook.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const before = await stateOf(cook);
    const diaryBefore = await diaryOf(cook);
    const week = [...before.plan.weeks[0].meals].sort((x, y) => x.day - y.day || order.indexOf(x.mealType) - order.indexOf(y.mealType));
    const target = week.find((m) => !(before.eatenMeals ?? []).includes(key(m)));
    if (!target) throw new Error("kein ungegessenes Gericht in Woche 1");
    if (!before.pantry?.some((item) => item.amount === 100000)) throw new Error("Vorrat für den Test nicht angelegt");
    const [y, mo, d] = before.plan.startDate.split("-").map(Number);
    const date = new Date(y, mo - 1, d + target.day);
    const slot = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}:${target.mealType}`;
    await cook.goto(`${site}/recipe/cook?id=${encodeURIComponent(target.recipeId)}&slot=${slot}`, { waitUntil: "networkidle" });
    const people = Number((await cook.getByText(/^Zutaten für \d+ Person\(en\)$/).first().innerText({ timeout: 10_000 })).match(/\d+/)[0]);
    await lastStep(cook);
    const kcal = Math.round(target.nutrientsPerPortion.kcal);
    const hint = `Trägt eine Portion (${kcal} kcal) ins Tagebuch ein und bucht die Zutaten für ${people} Person(en) aus dem Vorrat – wie „Gegessen“ im Plan.`;
    await cook.getByText(hint, { exact: true }).waitFor({ timeout: 5_000 });
    for (const scheme of ["light", "dark"]) {
      await cook.emulateMedia({ colorScheme: scheme });
      await cook.waitForTimeout(400);
      for (const low of (await cook.evaluate(contrastScan)).low) failures.push(`Als gegessen abhaken ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "light") await cook.screenshot({ path: path.join(screens, "25-kochen-abhaken-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await cook.emulateMedia({ colorScheme: "light" });
    await cook.getByRole("button", { name: button, exact: true }).click();
    await cook.getByText(planDone, { exact: true }).waitFor({ timeout: 5_000 });
    if (await cook.getByRole("button", { name: button, exact: true }).count()) throw new Error("„Als gegessen abhaken“ nach dem Tipp noch da");
    await cook.waitForFunction((k) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").eatenMeals ?? []).includes(k), key(target), { timeout: 5_000 });
    await cook.waitForTimeout(500);
    for (const scheme of ["light", "dark"]) {
      await cook.emulateMedia({ colorScheme: scheme });
      await cook.waitForTimeout(400);
      for (const low of (await cook.evaluate(contrastScan)).low) failures.push(`Als gegessen abgehakt ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await cook.screenshot({ path: path.join(screens, "26-kochen-abgehakt-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    await cook.emulateMedia({ colorScheme: "light" });
    const afterCook = await stateOf(cook);
    const fromCook = added(diaryBefore, await diaryOf(cook));
    if (JSON.stringify(afterCook.eatenMeals) !== JSON.stringify([...(before.eatenMeals ?? []), key(target)])) throw new Error(`Gegessenes ${JSON.stringify(afterCook.eatenMeals)} nach dem Kochmodus`);
    if (fromCook.length !== 1 || fromCook[0][8] !== "plan" || fromCook[0][4] !== Math.round(target.nutrientsPerPortion.kcal * 10) / 10) {
      throw new Error(`Tagebuch nach dem Kochmodus: ${JSON.stringify(fromCook)} statt einer Portion „plan“ mit ${target.nutrientsPerPortion.kcal} kcal`);
    }
    if (pantryText(afterCook) === pantryText(before)) throw new Error("Der Vorrat ist nach „Als gegessen abhaken“ unverändert");
    // Nach dem Neuladen: schon abgehakt, kein Knopf.
    await cook.reload({ waitUntil: "networkidle" });
    await lastStep(cook);
    await cook.getByText(planDone, { exact: true }).waitFor({ timeout: 5_000 });
    if (await cook.getByRole("button", { name: button, exact: true }).count()) throw new Error("„Als gegessen abhaken“ nach dem Neuladen wieder da");

    // Derselbe Ausgangszustand in einem zweiten Browser, dort „Gegessen“ im Plan: alles gleich gebucht.
    const { ctx: planCtx, p: planPage } = await open("Als gegessen abhaken (Plan)");
    await planPage.goto(site + "/plan", { waitUntil: "networkidle" });
    await planPage.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    const planBefore = await stateOf(planPage);
    const planDiaryBefore = await diaryOf(planPage);
    if (pantryText(planBefore) !== pantryText(before)) throw new Error("Der zweite Browser beginnt mit einem anderen Vorrat");
    await planPage.getByRole("button", { name: /^(Gegessen|✓)$/ }).nth(week.indexOf(target)).click();
    await planPage.waitForFunction((k) => (JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").eatenMeals ?? []).includes(k), key(target), { timeout: 5_000 });
    await planPage.waitForTimeout(500);
    const afterPlan = await stateOf(planPage);
    const fromPlan = added(planDiaryBefore, await diaryOf(planPage));
    const same = (row) => JSON.stringify([row[1], row[3], row[4], row[5], row[6], row[7], row[8]]);
    if (pantryText(afterPlan) !== pantryText(afterCook)) throw new Error("Kochmodus und Plan buchen verschiedene Mengen aus dem Vorrat");
    if (JSON.stringify(afterPlan.eatenMeals) !== JSON.stringify(afterCook.eatenMeals)) throw new Error("Kochmodus und Plan haken verschiedene Gerichte ab");
    if (fromPlan.length !== 1 || same(fromPlan[0]) !== same(fromCook[0])) throw new Error(`Tagebuch: Plan ${JSON.stringify(fromPlan)}, Kochmodus ${JSON.stringify(fromCook)}`);
    await planCtx.close();

    // Ohne Plan (Rezept aus der Liste): eine Portion des Rezepts ins Tagebuch, Vorrat und Plan bleiben.
    const plain = await stateOf(cook);
    const plainDiary = await diaryOf(cook);
    await cook.goto(`${site}/recipe/cook?id=porridge_beeren`, { waitUntil: "networkidle" });
    await lastStep(cook);
    const portionHint = cook.getByText(/^Trägt eine Portion \(\d+ kcal\) ins Tagebuch ein\. Der Vorrat bleibt, wie er ist\.$/);
    const portionKcal = Number((await portionHint.innerText({ timeout: 5_000 })).match(/\((\d+) kcal\)/)[1]);
    await cook.getByRole("button", { name: button, exact: true }).click();
    await cook.getByText(portionDone, { exact: true }).waitFor({ timeout: 5_000 });
    if (await cook.getByRole("button", { name: button, exact: true }).count()) throw new Error("„Als gegessen abhaken“ ohne Plan nach dem Tipp noch da");
    await cook.waitForTimeout(500);
    for (const scheme of ["light", "dark"]) {
      await cook.emulateMedia({ colorScheme: scheme });
      await cook.waitForTimeout(400);
      for (const low of (await cook.evaluate(contrastScan)).low) failures.push(`Als gegessen ohne Plan ${scheme}: Kontrast ${low}`);
    }
    await cook.emulateMedia({ colorScheme: "light" });
    const afterPlain = await stateOf(cook);
    const fromPlain = added(plainDiary, await diaryOf(cook));
    if (fromPlain.length !== 1 || fromPlain[0][3] !== "Porridge mit Beeren" || fromPlain[0][8] !== "manuell" || fromPlain[0][4] !== portionKcal) {
      throw new Error(`Tagebuch ohne Plan: ${JSON.stringify(fromPlain)} statt einer Portion „Porridge mit Beeren“ mit ${portionKcal} kcal`);
    }
    if (pantryText(afterPlain) !== pantryText(plain)) throw new Error("Ohne Plan hat „Als gegessen abhaken“ den Vorrat geändert");
    if (JSON.stringify(afterPlain.eatenMeals) !== JSON.stringify(plain.eatenMeals)) throw new Error("Ohne Plan hat „Als gegessen abhaken“ ein Gericht im Plan abgehakt");
    await cookCtx.close();
    console.log(`Als gegessen abhaken: aus dem Plan (${key(target)}, ${people} Person(en)) unter dem letzten Schritt – derselbe Vorrat, dasselbe „✓“ und derselbe Tagebucheintrag (${kcal} kcal, „plan“) wie „Gegessen“ im Plan, nach dem Neuladen weiter abgehakt; ohne Plan eine Portion (${portionKcal} kcal, „manuell“), Vorrat und Plan unverändert; Kontrast hell und dunkel.`);
  } catch (e) {
    failures.push(`Als gegessen abhaken: ${e.message.split("\n")[0]}`);
  }

  // „Damit kannst du kochen“ im Vorrat (V5.2 Teil 1, lib/pantryRecipes.ts): Die Vorschläge halten sich an die
  // Ernährungsweise. Im Vorrat liegt alles, was nicht vegan ist – mit „alles“ schlägt die Karte Rezepte vor (jedes
  // mindestens zur Hälfte da), vegan keins. Vorher kamen auch dann Rezepte mit Fleisch und Käse.
  try {
    const animal = nonVeganIngredients();
    const shown = {};
    for (const diet of ["alles", "vegan"]) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      await ctx.addInitScript(
        ({ diet, animal }) => {
          if (localStorage.getItem("smoke/pantrySeeded")) return;
          localStorage.setItem("smoke/pantrySeeded", "1");
          const d = new Date();
          const addedAt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          localStorage.setItem(
            "foodtracker/state/v2",
            JSON.stringify({
              deviceId: "smoke-device-pantry",
              settings: { onboarded: true, language: "de", region: "AT", diet, people: 1 },
              pantry: animal.map((ingredientId) => ({ ingredientId, amount: 100000, addedAt })),
            }),
          );
        },
        { diet, animal },
      );
      const p = await ctx.newPage();
      watch(p, `/pantry (${diet})`);
      await p.goto(site + "/pantry", { waitUntil: "networkidle" });
      await p.getByText(`${animal.length} Lebensmittel`, { exact: true }).waitFor({ timeout: 10_000 });
      const card = await p.getByText("Damit kannst du kochen", { exact: true }).count();
      // Die Zeile unter dem Rezeptnamen: „FoodTracker · 55 Min. · 4 von 7 Zutaten da“.
      const rows = await p.getByText(/\d+ von \d+ Zutaten da$/).allTextContents();
      if (rows.some((row) => {
        const [, have, total] = /(\d+) von (\d+) Zutaten da$/.exec(row).map(Number);
        return have * 2 < total;
      })) throw new Error(`${diet}: Vorschlag mit weniger als der Hälfte der Zutaten (${rows.join(", ")})`);
      if (diet === "alles" && (!card || rows.length === 0 || rows.length > 6)) throw new Error(`alles: ${rows.length} Vorschläge statt 1 bis 6`);
      if (diet === "vegan" && (card || rows.length > 0)) throw new Error(`vegan: ${rows.length} Vorschläge aus einem Vorrat ohne Veganes`);
      // Der Weg zu „Was kann ich damit kochen?“ (V5.2 Teil 2): in der Karte – ohne Vorschlag auch kein Knopf.
      const all = await p.getByRole("button", { name: "Alle Vorschläge ›", exact: true }).count();
      const alone = await p.getByRole("button", { name: "🧺 Mit dem Vorrat kochen", exact: true }).count();
      if (diet === "alles" && (all !== 1 || alone)) throw new Error(`alles: „Alle Vorschläge ›“ ${all}-mal, „Mit dem Vorrat kochen“ ${alone}-mal`);
      if (diet === "vegan" && (all || alone)) throw new Error("vegan: Knopf zu „Was kann ich damit kochen?“ ohne passendes Rezept");
      shown[diet] = rows.length;
      await ctx.close();
    }
    console.log(`Vorrat „Damit kannst du kochen“: mit allem Nicht-Veganen im Vorrat ${shown.alles} Vorschläge bei „alles“, keiner bei „vegan“.`);
  } catch (e) {
    failures.push(`Vorrat-Vorschläge: ${e.message.split("\n")[0]}`);
  }

  // „Was kann ich damit kochen?“ (V5.2 Teil 2, /leftovers): oben „Verbraucht, was bald abläuft“ – jede Zeile nennt, was
  // bald abläuft –, darunter „Das meiste ist schon da“ (mindestens die Hälfte, nichts bald Ablaufendes); je Rezept
  // „x von y Zutaten da“ und – nur wenn etwas fehlt – „Fehlt: …“; „Mehr anzeigen“; ein Tipp öffnet das Rezept. Der Weg
  // dorthin aus 🍳 Rezepte und aus der Karte im Vorrat; bei leerem Vorrat führt „＋ Lebensmittel hinzufügen“ zurück in den
  // Vorrat mit offener Auswahl (ein Satz Tabs, nach dem Schließen ohne `add` in der Adresse). Mit einem Gericht im Plan
  // der Hinweis auf Verplantes. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    // Vorrat als [Zutat, Menge, Einkaufstag relativ zu heute]; das Datum rechnet der Browser (wie die App).
    const leftoversContext = async (what, { pantry = [], plan = null } = {}) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
      await ctx.addInitScript(
        ({ pantry, plan }) => {
          if (localStorage.getItem("smoke/leftoversSeeded")) return;
          localStorage.setItem("smoke/leftoversSeeded", "1");
          const day = (offset) => {
            const d = new Date();
            d.setDate(d.getDate() + offset);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          };
          localStorage.setItem(
            "foodtracker/state/v2",
            JSON.stringify({
              deviceId: "smoke-device-leftovers",
              settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 2 },
              pantry: pantry.map(([ingredientId, amount, offset]) => ({ ingredientId, amount, addedAt: day(offset) })),
              ...(plan ? { plan: { ...plan, startDate: day(0) } } : {}),
            }),
          );
        },
        { pantry, plan },
      );
      const p = await ctx.newPage();
      watch(p, what);
      return { ctx, p };
    };
    // Die Rezepte eines Abschnitts (Karte mit diesem Titel) als Text je Zeile, dazu „Mehr anzeigen (…)“, falls da.
    const section = (p, title) =>
      p.evaluate((title) => {
        const heading = [...document.querySelectorAll("div")].find((el) => el.childElementCount === 0 && el.textContent === title);
        let card = heading;
        while (card && !card.querySelector('[role="button"]')) card = card.parentElement;
        const buttons = card ? [...card.querySelectorAll('[role="button"]')].map((b) => b.innerText.trim()) : [];
        // „📅 Einplanen“ unter jeder Zeile (V5.2 Teil 3) ist keine Rezeptzeile, ebenso „🛒 Fehlendes auf die Liste“ bzw.
        // „✓ Auf der Einkaufsliste“ (Teil 4).
        const rows = buttons.filter((b) => !/^Mehr anzeigen/.test(b) && !/^(?:📅 Einplanen|🛒 Fehlendes auf die Liste|✓ Auf der Einkaufsliste)$/.test(b));
        return heading ? { rows, more: buttons.find((b) => /^Mehr anzeigen/.test(b)) ?? null } : null;
      }, title);
    const coverage = (row) => (/(\d+) von (\d+) Zutaten da/.exec(row) ?? []).slice(1).map(Number);
    const flat = (row) => row.replace(/\s*\n\s*/g, " | ");
    const SOON = "Verbraucht, was bald abläuft";
    const MOST = "Das meiste ist schon da";
    const toLeftovers = async (p) => {
      await p.goto(site + "/recipes", { waitUntil: "networkidle" });
      await p.getByRole("button", { name: "🧺 Mit dem Vorrat kochen", exact: true }).click();
      await p.waitForURL(/\/leftovers$/, { timeout: 10_000 });
      await p.getByText("Was kann ich kochen?", { exact: true }).first().waitFor({ timeout: 10_000 });
    };

    const { ctx, p } = await leftoversContext("/leftovers", {
      pantry: [
        ["spinat", 100000, -3], // hält noch 1 Tag
        ["feta", 100000, -7], // heute verbrauchen
        ["tomaten", 100000, -8], // überfällig
        ...["nudeln", "zwiebel", "knoblauch", "eier", "parmesan", "reis", "kartoffeln"].map((id) => [id, 100000, 0]),
      ],
    });
    await toLeftovers(p);
    await p.getByText(/^Rezepte mit dem, was in deinem Vorrat ist – für 2 Person\(en\)/).waitFor({ timeout: 5_000 });
    const soon = await section(p, SOON);
    const most = await section(p, MOST);
    if (!soon?.rows.length || !most?.rows.length) throw new Error(`Abschnitte: „${SOON}“ ${soon?.rows.length ?? "fehlt"}, „${MOST}“ ${most?.rows.length ?? "fehlt"}`);
    for (const row of soon.rows) if (!/(^|\n)⏳ /.test(row)) throw new Error(`„${SOON}“ ohne bald Ablaufendes: ${flat(row)}`);
    for (const want of ["Babyspinat hält noch 1 Tag", "Feta heute verbrauchen", "Paradeiser: Haltbarkeit prüfen"]) {
      if (!soon.rows.some((row) => row.includes(want))) throw new Error(`„${want}“ steht bei keinem Rezept`);
    }
    for (const row of most.rows) {
      const [have, total] = coverage(row);
      if (row.includes("⏳") || !(have * 2 >= total)) throw new Error(`„${MOST}“ mit ${flat(row)}`);
    }
    for (const row of [...soon.rows, ...most.rows]) {
      const [have, total] = coverage(row);
      if (!total) throw new Error(`Zeile ohne „x von y Zutaten da“: ${flat(row)}`);
      if (have < total !== /(^|\n)Fehlt: \S/.test(row)) throw new Error(`„Fehlt:“ passt nicht zu ${have} von ${total}: ${flat(row)}`);
    }
    // „Mehr anzeigen“ wie in „Entdecken“: 30 je Abschnitt, dann 30 weitere.
    const shownSoon = soon.rows.length;
    const totalSoon = soon.more ? Number(/von (\d+)\)$/.exec(soon.more)[1]) : shownSoon;
    if (shownSoon !== Math.min(30, totalSoon)) throw new Error(`„${SOON}“ zeigt ${shownSoon} von ${totalSoon}`);
    if (soon.more) {
      await p.getByRole("button", { name: soon.more, exact: true }).first().click();
      await p.waitForTimeout(500);
      const after = (await section(p, SOON)).rows.length;
      if (after !== Math.min(60, totalSoon)) throw new Error(`Nach „Mehr anzeigen“ ${after} statt ${Math.min(60, totalSoon)} Rezepte`);
    }
    // Hell und dunkel; Screenshots oben auf der Seite.
    await p.evaluate(() => {
      for (const el of document.querySelectorAll("div")) if (el.scrollTop > 0) el.scrollTop = 0;
    });
    for (const scheme of ["light", "dark"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Was kann ich damit kochen? ${scheme}: Kontrast ${low}`);
      if (screens) await p.screenshot({ path: path.join(screens, scheme === "light" ? "27-reste-hell.jpg" : "28-reste-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    await p.emulateMedia({ colorScheme: "light" });
    // Ein Tipp öffnet das Rezept, „zurück“ führt wieder her.
    const name = most.rows[0].split("\n")[0].trim();
    const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await p.getByRole("button", { name: new RegExp(`^${literal(name)}`) }).first().click();
    await p.waitForURL(/\/recipe\/[^/?]+$/, { timeout: 10_000 });
    // Als Überschrift: Der Name steht auch in der Zeile des verdeckten Bildschirms darunter.
    await p.getByRole("heading", { name, exact: true }).first().waitFor({ timeout: 10_000 });
    await p.goBack();
    await p.waitForURL(/\/leftovers$/, { timeout: 10_000 });
    // Aus der Karte im Vorrat.
    await p.goto(site + "/pantry", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: "Alle Vorschläge ›", exact: true }).click();
    await p.waitForURL(/\/leftovers$/, { timeout: 10_000 });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    await ctx.close();

    // Leerer Vorrat: Hinweis, „＋ Lebensmittel hinzufügen“ öffnet im Vorrat gleich die Auswahl.
    const { ctx: emptyCtx, p: e } = await leftoversContext("/leftovers (leerer Vorrat)");
    await toLeftovers(e);
    await e.getByText(/^Noch nichts im Vorrat\. Füge Lebensmittel hinzu – dann siehst du hier, was du damit kochen kannst\.$/).waitFor({ timeout: 5_000 });
    if (await e.getByText(SOON, { exact: true }).count()) throw new Error("Leerer Vorrat zeigt Rezepte");
    if (screens) await e.screenshot({ path: path.join(screens, "29-reste-leer-hell.jpg"), type: "jpeg", quality: 75 });
    await e.getByRole("button", { name: "＋ Lebensmittel hinzufügen", exact: true }).click();
    await e.waitForURL(/\/pantry(\?|$)/, { timeout: 10_000 });
    const search = e.getByPlaceholder("Zutat suchen, z. B. Tomaten");
    await search.waitFor({ timeout: 5_000 });
    const tabs = await e.getByRole("tab", { name: /Vorrat/ }).count();
    if (tabs > 1) throw new Error(`Nach „＋ Lebensmittel hinzufügen“ ${tabs} Tab-Leisten`);
    await e.getByRole("button", { name: "Schließen", exact: true }).click();
    await search.waitFor({ state: "hidden", timeout: 5_000 });
    await e.waitForTimeout(300);
    if (/[?&]add=/.test(e.url())) throw new Error(`Nach dem Schließen steht noch „add“ in der Adresse: ${e.url()}`);
    await e.reload({ waitUntil: "networkidle" });
    await e.waitForTimeout(500);
    if (await search.count()) throw new Error("Nach dem Neuladen öffnet die Auswahl wieder");
    await emptyCtx.close();

    // Mit einem Gericht im Plan (heute Porridge für zwei): Die Haferflocken im Vorrat sind dafür verplant – die
    // Joghurt-Bowl nennt sie unter „Fehlt“ und im Hinweis auf Verplantes.
    const planned = await leftoversContext("/leftovers (Plan)", {
      pantry: [["haferflocken", 140, 0], ["joghurt", 100000, 0], ["apfel", 100000, 0]],
      plan: {
        weeks: [
          {
            meals: [{ recipeId: "porridge_beeren", recipeName: "Porridge mit Beeren", day: 0, mealType: "breakfast", portions: 2, nutrientsPerPortion: { kcal: 400, protein: 15, carbs: 60, fat: 10 }, locked: false, extras: [] }],
            shoppingList: [], totalPrice: 0, wasteRatio: 0, unusedPantry: [], dailyKcalPerPerson: [], spoilageWarnings: [], startDay: 0, days: 7, endPantry: [], people: 2,
          },
        ],
      },
    });
    await planned.p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await planned.p.getByText(MOST, { exact: true }).waitFor({ timeout: 10_000 });
    const bowl = (await section(planned.p, MOST)).rows.find((row) => row.startsWith("Joghurt-Bowl mit Apfel"));
    if (!bowl) throw new Error("Joghurt-Bowl fehlt bei Verplantem");
    if (!bowl.includes("Fehlt: Haferflocken (80 g)") || !bowl.includes("📅 Im Vorrat, aber für den Plan verplant: Haferflocken (140 g)")) {
      throw new Error(`Joghurt-Bowl: ${flat(bowl)}`);
    }
    await planned.ctx.close();
    console.log(
      `Was kann ich damit kochen?: aus Rezepte und aus der Karte im Vorrat; „${SOON}“ ${totalSoon} (jedes mit bald Ablaufendem, erst 30, dann mehr), „${MOST}“ ${most.rows.length}${most.more ? "+" : ""} (mindestens die Hälfte), „Fehlt“ nur bei Fehlendem, Tipp öffnet „${name}“; leerer Vorrat führt zur offenen Auswahl im Vorrat; Verplantes für den Plan genannt; Kontrast hell und dunkel.`,
    );
  } catch (e) {
    failures.push(`Was kann ich damit kochen?: ${e.message.split("\n")[0]}`);
  }

  // „📅 Einplanen“ (V5.2 Teil 3): Ohne Plan sagt der Dialog, dass es erst einen Plan braucht, und führt in den Plan. Mit
  // Plan (Mittag- und Abendessen, Frühstück nicht geplant): Tage ab heute (erst 7, „Weitere Tage“ zeigt den Rest des
  // Monats), „Heute“ vorausgewählt; bei einem Rezept mit Feta, der heute verbraucht werden muss, warnt „Morgen“. Morgens
  // „＋ Hinzufügen“, mittags „⇄ Ersetzen“: Das Rezept steht danach im Plan (fixiert), alle anderen Gerichte wie vorher,
  // und die Bestätigung nennt genau die Packungen, um die sich die Einkaufslisten geändert haben. „📅 Im Plan ansehen“
  // öffnet im Plan den Tagesdialog des Tages (danach ohne `date` in der Adresse); ein zweites Einplanen zeigt „Steht
  // schon im Plan“. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/planRecipeSeeded")) return;
      localStorage.setItem("smoke/planRecipeSeeded", "1");
      const day = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      const pantry = [
        ["feta", 100000, -7], // heute verbrauchen
        ["spinat", 100000, -3], // hält noch 1 Tag
        ...["nudeln", "zwiebel", "knoblauch", "eier", "reis", "kartoffeln"].map((id) => [id, 100000, 0]),
      ];
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({
          deviceId: "smoke-device-plan-recipe",
          settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 2, mealTypes: ["lunch", "dinner"] },
          pantry: pantry.map(([ingredientId, amount, offset]) => ({ ingredientId, amount, addedAt: day(offset) })),
        }),
      );
    });
    const p = await ctx.newPage();
    watch(p, "Einplanen");
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const dialog = p.getByRole("dialog");
    const key = (m) => `${m.day}:${m.mealType}`;
    const meals = (plan) => plan.weeks.flatMap((w) => w.meals);
    /** Packungen je Woche und Zutat, die zwischen zwei Plänen dazukommen (+) bzw. wegfallen (−) – unabhängig von der App gerechnet. */
    const packDiff = (a, b) => {
      const out = [];
      for (let w = 0; w < Math.max(a.weeks.length, b.weeks.length); w++) {
        const packs = (plan) => new Map((plan.weeks[w]?.shoppingList ?? []).map((i) => [i.ingredientId, i.packs]));
        const [old, now] = [packs(a), packs(b)];
        for (const id of new Set([...old.keys(), ...now.keys()])) {
          const d = (now.get(id) ?? 0) - (old.get(id) ?? 0);
          if (d !== 0) out.push({ week: w + 1, id, d });
        }
      }
      return out;
    };
    /** Die Bestätigung passt zu den Änderungen: „bleibt gleich“ oder je Woche „dazu“ bzw. „nicht mehr nötig“ mit so vielen Zeilen und Packungen. */
    const checkShopping = async (diff, what) => {
      const text = await dialog.innerText();
      if (diff.length === 0) {
        if (!text.includes("🛒 Die Einkaufsliste bleibt gleich.")) throw new Error(`${what}: „bleibt gleich“ fehlt, Dialog: ${text.replace(/\s*\n\s*/g, " | ")}`);
        return;
      }
      for (const week of new Set(diff.map((c) => c.week))) {
        for (const [label, sign] of [["dazu", 1], ["nicht mehr nötig", -1]]) {
          const want = diff.filter((c) => c.week === week && Math.sign(c.d) === sign);
          const line = text.split("\n").find((l) => l.startsWith(`🛒 Woche ${week} – ${label}: `)) ?? "";
          const packs = [...line.matchAll(/\((\d+) × /g)].map((m) => Number(m[1])).sort();
          const expected = want.map((c) => Math.abs(c.d)).sort();
          if (JSON.stringify(packs) !== JSON.stringify(expected)) throw new Error(`${what}: Woche ${week} „${label}“ zeigt ${JSON.stringify(packs)} Packungen statt ${JSON.stringify(expected)} („${line}“)`);
        }
      }
    };
    const SOON = "Verbraucht, was bald abläuft";
    const rowsOf = (title) =>
      p.evaluate((title) => {
        const heading = [...document.querySelectorAll("div")].find((el) => el.childElementCount === 0 && el.textContent === title);
        let card = heading;
        while (card && !card.querySelector('[role="button"]')) card = card.parentElement;
        return card ? [...card.querySelectorAll('[role="button"]')].map((b) => b.innerText.trim()).filter((b) => !/^Mehr anzeigen/.test(b) && !/^(?:📅 Einplanen|🛒 Fehlendes auf die Liste|✓ Auf der Einkaufsliste)$/.test(b)) : [];
      }, title);

    // Ohne Plan: Hinweis und „📅 Zum Plan“.
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    // Für Screenreader heißt jeder Knopf „<Rezept> einplanen“, zu sehen ist „📅 Einplanen“.
    const planChips = p.getByRole("button", { name: / einplanen$/ });
    const chips = await planChips.count();
    const visible = await p.getByText("📅 Einplanen", { exact: true }).count();
    const rowCount = (await rowsOf(SOON)).length + (await rowsOf("Das meiste ist schon da")).length;
    if (chips !== rowCount || visible !== rowCount) throw new Error(`${chips}× „… einplanen“ (${visible}× „📅 Einplanen“ zu sehen) bei ${rowCount} Rezepten`);
    await planChips.first().click();
    await dialog.getByText(/^Einplanen geht, sobald du einen Monatsplan hast\./).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "📅 Zum Plan", exact: true }).click();
    await p.waitForURL((url) => url.pathname === `${base}/plan`, { timeout: 10_000 });
    await p.getByText("Monatsplan erstellen", { exact: true }).last().click();
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    const planned = await saved();
    if (meals(planned.plan).some((m) => m.mealType === "breakfast")) throw new Error("Plan ohne Frühstück hat doch eins");

    // Ein Rezept mit Feta (heute verbrauchen) einplanen: zuerst die Tage.
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    const row = (await rowsOf(SOON)).find((r) => r.includes("Feta heute verbrauchen"));
    if (!row) throw new Error("Kein Vorschlag mit „Feta heute verbrauchen“");
    const name = row.split("\n")[0].trim();
    await p.getByRole("button", { name: `${name} einplanen`, exact: true }).click();
    await dialog.getByText(`📅 ${name} einplanen`, { exact: true }).waitFor({ timeout: 5_000 });
    const dayChips = async () => (await dialog.getByRole("button").allInnerTexts()).filter((t) => /^(Heute|Morgen|[A-Z][a-z]\., \d+\.\d+\.)$/.test(t.trim()));
    const first = await dayChips();
    if (first.length !== 7 || first[0] !== "Heute" || first[1] !== "Morgen") throw new Error(`Tage zuerst: ${JSON.stringify(first)}`);
    const pressed = (label) => dialog.getByRole("button", { name: label, exact: true }).getAttribute("aria-pressed");
    if ((await pressed("Heute")) !== "true") throw new Error("„Heute“ ist nicht vorausgewählt");
    const spoils = dialog.getByText(/^⚠️ Hält nicht bis dahin: .*Feta/);
    if (await spoils.count()) throw new Error("Warnung schon für heute");
    await dialog.getByRole("button", { name: "Morgen", exact: true }).click();
    await spoils.waitFor({ timeout: 5_000 });
    // Morgens ist frei (＋ Hinzufügen), mittags und abends steht ein Gericht (⇄ Ersetzen).
    // Die Knöpfe heißen für Screenreader „Frühstück: Hinzufügen“ usw.; zu sehen ist „＋ Hinzufügen“ bzw. „⇄ Ersetzen“.
    const slotButtons = () => dialog.getByRole("button", { name: /^(Frühstück|Mittagessen|Abendessen): (Hinzufügen|Ersetzen)$/ });
    const actions = (await slotButtons().allInnerTexts()).map((t) => t.trim());
    if (JSON.stringify(actions) !== JSON.stringify(["＋ Hinzufügen", "⇄ Ersetzen", "⇄ Ersetzen"])) throw new Error(`Morgen: ${JSON.stringify(actions)}`);
    await dialog.getByText("Frühstück – nicht geplant", { exact: true }).waitFor({ timeout: 5_000 });
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Einplanen light: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "30-einplanen-hell.jpg"), type: "jpeg", quality: 75 });
    // „Weitere Tage“ zeigt den Rest des Plans; „Morgen“ bleibt gewählt.
    const days = planned.plan.weeks.reduce((n, w) => n + w.days, 0);
    await dialog.getByRole("button", { name: `Weitere Tage (${days - 7})`, exact: true }).click();
    if ((await dayChips()).length !== days) throw new Error(`Nach „Weitere Tage“ ${(await dayChips()).length} statt ${days} Tage`);
    if ((await pressed("Morgen")) !== "true") throw new Error("Nach „Weitere Tage“ ist „Morgen“ nicht mehr gewählt");

    // Hinzufügen: Frühstück morgen.
    const before = (await saved()).plan;
    await dialog.getByRole("button", { name: "Frühstück: Hinzufügen", exact: true }).click();
    await dialog.getByText(`✓ Eingeplant: ${name} – Frühstück, `, { exact: false }).waitFor({ timeout: 5_000 });
    const added = (await saved()).plan;
    // Der Plan beginnt heute: Morgen ist Tag 1.
    const tomorrow = 1;
    const at = meals(added).find((m) => key(m) === `${tomorrow}:breakfast`);
    if (!at || !at.locked || at.recipeName !== name) throw new Error(`Frühstück morgen: ${JSON.stringify(at)}`);
    const changedElsewhere = (a, b, slot) => meals(a).filter((m) => key(m) !== slot && JSON.stringify(meals(b).find((n) => key(n) === key(m))) !== JSON.stringify(m)).map(key);
    if (changedElsewhere(before, added, `${tomorrow}:breakfast`).length) throw new Error(`Hinzufügen ändert auch ${changedElsewhere(before, added, `${tomorrow}:breakfast`).join(", ")}`);
    if (meals(added).length !== meals(before).length + 1) throw new Error(`${meals(added).length} statt ${meals(before).length + 1} Gerichte`);
    const addDiff = packDiff(before, added);
    await checkShopping(addDiff, "Hinzufügen");
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Eingeplant light: Kontrast ${low}`);
    await p.emulateMedia({ colorScheme: "dark" });
    await p.waitForTimeout(400);
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Eingeplant dark: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "31-eingeplant-dunkel.jpg"), type: "jpeg", quality: 75 });
    await p.emulateMedia({ colorScheme: "light" });

    // „📅 Im Plan ansehen“: Tagesdialog des Tages mit dem Rezept zum Frühstück; nach dem Schließen ohne `date`.
    await dialog.getByRole("button", { name: "📅 Im Plan ansehen", exact: true }).click();
    await p.waitForURL((url) => url.pathname === `${base}/plan` && url.searchParams.has("date"), { timeout: 10_000 });
    const dayDialog = p.getByRole("dialog");
    await dayDialog.getByText("Rest der Woche neu berechnen", { exact: false }).first().waitFor({ timeout: 10_000 });
    const dayText = await dayDialog.innerText();
    const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`Frühstück · 🔒[^\\n]*\\n${literal(name)}\\n`).test(dayText)) throw new Error(`Tagesdialog ohne ${name} zum Frühstück: ${dayText.slice(0, 200).replace(/\s*\n\s*/g, " | ")}`);
    await dayDialog.getByRole("button", { name: "Schließen", exact: true }).click();
    await p.waitForTimeout(500);
    if (/[?&](date|open)=/.test(p.url())) throw new Error(`Nach dem Schließen steht noch „date“ in der Adresse: ${p.url()}`);
    await p.reload({ waitUntil: "networkidle" });
    await p.waitForTimeout(500);
    if (await p.getByRole("dialog").count()) throw new Error("Nach dem Neuladen öffnet der Tagesdialog wieder");

    // Ersetzen: dasselbe Rezept heute mittags; danach steht es dort, und ein zweites Einplanen zeigt „Steht schon im Plan“.
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    const again = p.getByRole("button", { name: `${name} einplanen`, exact: true });
    if (!(await again.count())) throw new Error(`${name} fehlt nach dem Einplanen in den Vorschlägen`);
    await again.click();
    const lunchBefore = (await saved()).plan;
    const oldLunch = meals(lunchBefore).find((m) => key(m) === "0:lunch");
    await dialog.getByRole("button", { name: "Mittagessen: Ersetzen", exact: true }).click();
    await dialog.getByText(/^✓ Eingeplant: .* – Mittagessen, /).waitFor({ timeout: 5_000 });
    const lunchAfter = (await saved()).plan;
    const lunch = meals(lunchAfter).find((m) => key(m) === "0:lunch");
    if (lunch?.recipeId === oldLunch?.recipeId || !lunch?.locked) throw new Error(`Mittagessen heute: ${oldLunch?.recipeId} → ${lunch?.recipeId}`);
    if (changedElsewhere(lunchBefore, lunchAfter, "0:lunch").length) throw new Error(`Ersetzen ändert auch ${changedElsewhere(lunchBefore, lunchAfter, "0:lunch").join(", ")}`);
    await dialog.getByText(/^Statt .+\.$/).waitFor({ timeout: 5_000 });
    const replaceDiff = packDiff(lunchBefore, lunchAfter);
    await checkShopping(replaceDiff, "Ersetzen");
    await dialog.getByRole("button", { name: "Fertig", exact: true }).click();
    await again.click();
    await dialog.getByText("✓ Steht schon im Plan", { exact: true }).waitFor({ timeout: 5_000 });
    const todayActions = (await slotButtons().allInnerTexts()).map((t) => t.trim());
    if (JSON.stringify(todayActions) !== JSON.stringify(["＋ Hinzufügen", "⇄ Ersetzen"])) throw new Error(`Heute nach dem Ersetzen: ${JSON.stringify(todayActions)}`);
    await ctx.close();
    console.log(
      `Einplanen: ohne Plan Hinweis und Weg zum Plan; ${days} Tage (erst 7), Warnung „Hält nicht bis dahin: Feta“ für morgen; „${name}“ morgens hinzugefügt (Einkaufsliste: ${addDiff.length ? addDiff.map((c) => `W${c.week} ${c.id} ${c.d > 0 ? "+" : ""}${c.d}`).join(", ") : "gleich"}) und mittags ersetzt (${replaceDiff.length ? replaceDiff.map((c) => `W${c.week} ${c.id} ${c.d > 0 ? "+" : ""}${c.d}`).join(", ") : "gleich"}), sonst nichts geändert; „Im Plan ansehen“ öffnet den Tagesdialog; „Steht schon im Plan“; Kontrast hell und dunkel.`,
    );
  } catch (e) {
    failures.push(`Einplanen: ${e.message.split("\n")[0]}`);
  }

  // Vorrat, den der Plan nicht kennt (V5.2 Teil 3b): Nach dem Planen kommen 5 kg Feta in den Vorrat (vor sechs Tagen
  // gekauft, hält noch einen Tag) – wie von Hand hinzugefügt. Ein Vorschlag mit Feta, morgen zum Frühstück eingeplant,
  // nimmt ihn: Das Gericht merkt sich den Feta (`fromStock`), die Einkaufsliste kauft keinen dazu, und die Bestätigung
  // nennt genau die Packungen, um die sich die Listen geändert haben (unabhängig nachgerechnet), ohne Feta. Dort dann
  // „🍳 Doppelt kochen“ (V5.3 Teil 3b): Das Gericht nimmt den Feta für die Reste ebenso aus dem Vorrat, die Bestätigung
  // nennt die Reste und die Änderungen seit dem Einplanen. „Rest der Woche neu berechnen“ im Tagesdialog behält das
  // Gericht samt Feta und Resten; ein Abendessen mit Feta, im Tagesdialog doppelt gekocht, kauft ebenso keinen dazu.
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const dayOf = (offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    await ctx.addInitScript((today) => {
      if (localStorage.getItem("smoke/unknownStockSeeded")) return;
      localStorage.setItem("smoke/unknownStockSeeded", "1");
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({
          deviceId: "smoke-device-unknown-stock",
          settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 2, mealTypes: ["lunch", "dinner"] },
          pantry: ["nudeln", "zwiebel", "knoblauch", "eier", "reis", "kartoffeln"].map((ingredientId) => ({ ingredientId, amount: 100000, addedAt: today })),
        }),
      );
    }, dayOf(0));
    const p = await ctx.newPage();
    watch(p, "Vorrat nach dem Planen");
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const dialog = p.getByRole("dialog");
    const key = (m) => `${m.day}:${m.mealType}`;
    const meals = (plan) => plan.weeks.flatMap((w) => w.meals);
    /** Packungen je Woche und Zutat, die zwischen zwei Plänen dazukommen (+) bzw. wegfallen (−). */
    const packDiff = (a, b) => {
      const out = [];
      for (let w = 0; w < Math.max(a.weeks.length, b.weeks.length); w++) {
        const packs = (plan) => new Map((plan.weeks[w]?.shoppingList ?? []).map((i) => [i.ingredientId, i.packs]));
        const [old, now] = [packs(a), packs(b)];
        for (const id of new Set([...old.keys(), ...now.keys()])) {
          const d = (now.get(id) ?? 0) - (old.get(id) ?? 0);
          if (d !== 0) out.push({ week: w + 1, id, d });
        }
      }
      return out;
    };

    await p.goto(site + "/plan", { waitUntil: "networkidle" });
    await p.getByText("Monatsplan erstellen", { exact: true }).last().click();
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    await p.waitForTimeout(500);
    // Erst nach dem Planen: Feta in den Vorrat (der Plan kennt ihn nicht).
    await p.evaluate((addedAt) => {
      const state = JSON.parse(localStorage.getItem("foodtracker/state/v2"));
      state.pantry.push({ ingredientId: "feta", amount: 5000, addedAt });
      localStorage.setItem("foodtracker/state/v2", JSON.stringify(state));
    }, dayOf(-6));
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    const SOON = "Verbraucht, was bald abläuft";
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    const rows = await p.evaluate((title) => {
      const heading = [...document.querySelectorAll("div")].find((el) => el.childElementCount === 0 && el.textContent === title);
      let card = heading;
      while (card && !card.querySelector('[role="button"]')) card = card.parentElement;
      return card ? [...card.querySelectorAll('[role="button"]')].map((b) => b.innerText.trim()).filter((b) => !/^Mehr anzeigen/.test(b) && !/^(?:📅 Einplanen|🛒 Fehlendes auf die Liste|✓ Auf der Einkaufsliste)$/.test(b)) : [];
    }, SOON);
    const row = rows.find((r) => r.includes("Feta hält noch 1 Tag"));
    if (!row) throw new Error(`Kein Vorschlag mit „Feta hält noch 1 Tag“ (${rows.length} Vorschläge)`);
    const name = row.split("\n")[0].trim();
    await p.getByRole("button", { name: `${name} einplanen`, exact: true }).click();
    await dialog.getByText(`📅 ${name} einplanen`, { exact: true }).waitFor({ timeout: 5_000 });
    await dialog.getByRole("button", { name: "Morgen", exact: true }).click();
    // Der Feta hält bis morgen: keine Warnung.
    await p.waitForTimeout(300);
    if (await dialog.getByText(/^⚠️ Hält nicht bis dahin/).count()) throw new Error("Warnung „Hält nicht bis dahin“, obwohl der Feta bis morgen hält");
    const before = (await saved()).plan;
    await dialog.getByRole("button", { name: "Frühstück: Hinzufügen", exact: true }).click();
    await dialog.getByText(`✓ Eingeplant: ${name} – Frühstück, `, { exact: false }).waitFor({ timeout: 5_000 });
    const after = (await saved()).plan;
    const meal = meals(after).find((m) => key(m) === "1:breakfast");
    const feta = meal?.fromStock?.find((s) => s.ingredientId === "feta");
    if (!meal || meal.recipeName !== name || !feta || !(feta.amount > 0) || feta.amount > 5000) throw new Error(`Frühstück morgen ohne Feta aus dem Vorrat: ${JSON.stringify(meal)}`);
    const diff = packDiff(before, after);
    if (diff.some((c) => c.id === "feta" && c.d > 0)) throw new Error(`Die Einkaufsliste kauft Feta dazu: ${JSON.stringify(diff)}`);
    // Die Bestätigung nennt genau diese Änderungen, ohne Feta.
    const text = await dialog.innerText();
    if (diff.length === 0 && !text.includes("🛒 Die Einkaufsliste bleibt gleich.")) throw new Error(`„bleibt gleich“ fehlt: ${text.replace(/\s*\n\s*/g, " | ")}`);
    for (const week of new Set(diff.map((c) => c.week))) {
      for (const [label, sign] of [["dazu", 1], ["nicht mehr nötig", -1]]) {
        const want = diff.filter((c) => c.week === week && Math.sign(c.d) === sign).map((c) => Math.abs(c.d)).sort();
        const line = text.split("\n").find((l) => l.startsWith(`🛒 Woche ${week} – ${label}: `)) ?? "";
        const packs = [...line.matchAll(/\((\d+) × /g)].map((m) => Number(m[1])).sort();
        if (JSON.stringify(packs) !== JSON.stringify(want)) throw new Error(`Woche ${week} „${label}“ zeigt ${JSON.stringify(packs)} statt ${JSON.stringify(want)} („${line}“)`);
      }
    }
    if (/🛒 Woche \d+ – dazu: [^\n]*Feta/.test(text)) throw new Error(`Bestätigung nennt Feta unter „dazu“: ${text.replace(/\s*\n\s*/g, " | ")}`);

    // „🍳 Doppelt kochen“ in der Bestätigung (V5.3 Teil 3b): Hinweis und Chip, dieselbe Auswahl wie im Tagesdialog –
    // morgen nur, was nach dem Frühstück kommt, dazu die drei Tage danach, vorgewählt übermorgen mittags (dort fällt ein
    // Gericht weg). Danach nennt die Bestätigung die Reste, was für sie wegfällt, den Hinweis zur Haltbarkeit und die
    // Änderungen seit dem Einplanen (unabhängig nachgerechnet); den Feta für die Reste nimmt das Gericht aus dem Vorrat.
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const label = (offset) =>
      p.evaluate((n) => {
        const d = new Date();
        d.setDate(d.getDate() + n);
        return d.toLocaleDateString("de", { weekday: "short", day: "numeric", month: "numeric" });
      }, offset);
    const [tomorrowLabel, inTwo, inThree, inFour] = [await label(1), await label(2), await label(3), await label(4)];
    const hint = "Gleich für eine spätere Mahlzeit mitkochen? Dort isst du dann die Reste.";
    const pressedIn = (scope, l) => scope.getByRole("button", { name: l, exact: true }).getAttribute("aria-pressed");
    await dialog.getByText(hint, { exact: true }).waitFor({ timeout: 5_000 });
    if ((await pressedIn(dialog, "🍳 Doppelt kochen")) === "true") throw new Error("„🍳 Doppelt kochen“ schon vor dem Doppelt-Kochen hervorgehoben");
    await dialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).click();
    await dialog.getByRole("heading", { name: `🍳 Doppelt kochen: ${name}`, exact: true }).waitFor({ timeout: 5_000 });
    for (const l of [tomorrowLabel, inTwo, inThree, inFour]) if (!(await dialog.getByRole("button", { name: l, exact: true }).count())) throw new Error(`Doppelt kochen nach dem Einplanen: Tag „${l}“ fehlt`);
    if ((await pressedIn(dialog, inTwo)) !== "true" || (await pressedIn(dialog, "Mittagessen")) !== "true") throw new Error("Doppelt kochen nach dem Einplanen: nicht übermorgen mittags vorgewählt");
    const lunchThen = meals(after).find((m) => key(m) === "2:lunch");
    if (!lunchThen) throw new Error("übermorgen kein Mittagessen im Plan");
    await dialog.getByText(/^Dafür fällt .+ weg\.$/).waitFor({ timeout: 5_000 });
    const mealChips = async () => (await dialog.getByRole("button", { name: /^(Frühstück|Mittagessen|Abendessen)$/ }).allInnerTexts()).map((t) => t.trim());
    await dialog.getByRole("button", { name: tomorrowLabel, exact: true }).click();
    if (JSON.stringify(await mealChips()) !== JSON.stringify(["Mittagessen", "Abendessen"])) throw new Error(`Morgen zur Wahl: ${JSON.stringify(await mealChips())}`);
    await dialog.getByRole("button", { name: inTwo, exact: true }).click();
    if ((await pressedIn(dialog, inTwo)) !== "true" || (await pressedIn(dialog, "Mittagessen")) !== "true") throw new Error("Doppelt kochen nach dem Einplanen: zurück auf übermorgen mittags klappt nicht");
    await dialog.getByText(/^🧊 Gekochte Reste halten im Kühlschrank allgemein 2–3 Tage/).waitFor({ timeout: 5_000 });
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Doppelt kochen nach dem Einplanen light: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "38-einplanen-doppelt-hell.jpg"), type: "jpeg", quality: 75 });
    await p.emulateMedia({ colorScheme: "dark" });
    await p.waitForTimeout(400);
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Doppelt kochen nach dem Einplanen dark: Kontrast ${low}`);
    await p.emulateMedia({ colorScheme: "light" });
    await dialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).click();
    const doubledText = `🍳 Doppelt gekocht · 🥡 Reste: ${inTwo}, Mittagessen`;
    await dialog.getByText(doubledText, { exact: true }).waitFor({ timeout: 5_000 });
    const withRest = (await saved()).plan;
    const dish = meals(withRest).find((m) => key(m) === "1:breakfast");
    const rest = meals(withRest).find((m) => key(m) === "2:lunch");
    if (dish?.leftovers?.day !== 2 || dish.leftovers.mealType !== "lunch" || rest?.leftoverOf?.day !== 1 || rest.leftoverOf.mealType !== "breakfast" || rest.recipeId !== dish.recipeId) {
      throw new Error(`Gericht und Reste: ${JSON.stringify({ leftovers: dish?.leftovers, rest })}`);
    }
    const dishFeta = dish.fromStock?.find((s) => s.ingredientId === "feta");
    if (!(dishFeta?.amount > feta.amount)) throw new Error(`Feta für die Reste nicht aus dem Vorrat: ${feta.amount} g → ${dishFeta?.amount} g`);
    const restDiff = packDiff(before, withRest);
    if (restDiff.some((c) => c.id === "feta" && c.d > 0)) throw new Error(`Doppelt kochen kauft Feta dazu: ${JSON.stringify(restDiff)}`);
    const otherChanged = meals(before).filter((m) => !["1:breakfast", "2:lunch"].includes(key(m)) && JSON.stringify(meals(withRest).find((n) => key(n) === key(m))) !== JSON.stringify(m));
    if (otherChanged.length) throw new Error(`Doppelt kochen ändert auch ${otherChanged.map(key).join(", ")}`);
    await dialog.getByText(new RegExp(`^Dafür entfällt .+ \\(${literal(inTwo)}, Mittagessen\\)\\.$`)).waitFor({ timeout: 5_000 });
    await dialog.getByText("🧊 Hält im Kühlschrank allgemein 2–3 Tage.", { exact: true }).waitFor({ timeout: 5_000 });
    // Die Einkaufsliste: genau die Änderungen seit dem Einplanen, ohne Feta.
    const restText = await dialog.innerText();
    if (restDiff.length === 0 && !restText.includes("🛒 Die Einkaufsliste bleibt gleich.")) throw new Error(`„bleibt gleich“ fehlt nach dem Doppelt-Kochen: ${restText.replace(/\s*\n\s*/g, " | ")}`);
    for (const week of new Set(restDiff.map((c) => c.week))) {
      for (const [lbl, sign] of [["dazu", 1], ["nicht mehr nötig", -1]]) {
        const want = restDiff.filter((c) => c.week === week && Math.sign(c.d) === sign).map((c) => Math.abs(c.d)).sort();
        const line = restText.split("\n").find((l) => l.startsWith(`🛒 Woche ${week} – ${lbl}: `)) ?? "";
        const packs = [...line.matchAll(/\((\d+) × /g)].map((m) => Number(m[1])).sort();
        if (JSON.stringify(packs) !== JSON.stringify(want)) throw new Error(`Nach dem Doppelt-Kochen: Woche ${week} „${lbl}“ zeigt ${JSON.stringify(packs)} statt ${JSON.stringify(want)} („${line}“)`);
      }
    }
    if (/🛒 Woche \d+ – dazu: [^\n]*Feta/.test(restText)) throw new Error(`Nach dem Doppelt-Kochen steht Feta unter „dazu“: ${restText.replace(/\s*\n\s*/g, " | ")}`);
    if ((await pressedIn(dialog, "🍳 Doppelt kochen")) !== "true") throw new Error("„🍳 Doppelt kochen“ nach dem Doppelt-Kochen nicht hervorgehoben");
    if (await dialog.getByText(hint, { exact: true }).count()) throw new Error("Der Hinweis zum Doppelt-Kochen steht noch da");
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Eingeplant mit Resten light: Kontrast ${low}`);
    await p.emulateMedia({ colorScheme: "dark" });
    await p.waitForTimeout(400);
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Eingeplant mit Resten dark: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "39-eingeplant-reste-dunkel.jpg"), type: "jpeg", quality: 75 });
    await p.emulateMedia({ colorScheme: "light" });

    // „Rest der Woche neu berechnen“: Das Frühstück bleibt fixiert und nimmt weiter den Feta aus dem Vorrat.
    await dialog.getByRole("button", { name: "📅 Im Plan ansehen", exact: true }).click();
    await p.waitForURL((url) => url.pathname === `${base}/plan` && url.searchParams.has("date"), { timeout: 10_000 });
    const replanButton = p.getByRole("dialog").getByRole("button", { name: "🔄 Rest der Woche neu berechnen", exact: true });
    await replanButton.waitFor({ timeout: 10_000 });
    await replanButton.click();
    await p.getByRole("dialog").getByText("✓ Woche 1 ist neu berechnet.", { exact: true }).waitFor({ timeout: 60_000 });
    const replanned = (await saved()).plan;
    const kept = meals(replanned).find((m) => key(m) === "1:breakfast");
    const keptFeta = kept?.fromStock?.find((s) => s.ingredientId === "feta");
    if (kept?.recipeName !== name || !kept.locked || !(keptFeta?.amount > 0)) throw new Error(`Nach „Rest der Woche neu berechnen“: ${JSON.stringify(kept)}`);
    // … samt seinen Resten übermorgen mittags (V5.3 Teil 2).
    if (kept.leftovers?.day !== 2 || meals(replanned).find((m) => key(m) === "2:lunch")?.leftoverOf?.day !== 1) throw new Error(`Nach „Rest der Woche neu berechnen“ ohne die Reste: ${JSON.stringify(kept.leftovers)}`);

    // Der Tagesdialog macht es genauso: morgen das Abendessen durch ein Gericht mit Feta ersetzen (Suche „Feta“).
    const dayDialog = p.getByRole("dialog");
    const oldDinner = meals(replanned).find((m) => key(m) === "1:dinner");
    if (!oldDinner) throw new Error("Morgen kein Abendessen im Plan");
    await dayDialog.getByRole("button", { name: "⇄ Ersetzen", exact: true }).last().click();
    await dayDialog.getByPlaceholder("Rezept suchen").fill("Feta");
    const found = dayDialog.getByRole("button", { name: / Min\./ });
    await found.first().waitFor({ timeout: 5_000 });
    const choice = (await found.allInnerTexts()).findIndex((t) => /feta/i.test(t));
    if (choice < 0) throw new Error(`Suche „Feta“ ohne Gericht mit Feta: ${JSON.stringify((await found.allInnerTexts()).slice(0, 3))}`);
    await found.nth(choice).click();
    await p.waitForFunction(
      (was) => {
        const m = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((x) => `${x.day}:${x.mealType}` === "1:dinner");
        return m?.locked === true && m.recipeId !== was;
      },
      oldDinner.recipeId,
      { timeout: 10_000 },
    );
    const withDinner = (await saved()).plan;
    const dinner = meals(withDinner).find((m) => key(m) === "1:dinner");
    const dinnerFeta = dinner?.fromStock?.find((s) => s.ingredientId === "feta");
    if (!(dinnerFeta?.amount > 0)) throw new Error(`Tagesdialog: Abendessen morgen ohne Feta aus dem Vorrat: ${JSON.stringify(dinner)}`);
    const dinnerDiff = packDiff(replanned, withDinner);
    if (dinnerDiff.some((c) => c.id === "feta" && c.d > 0)) throw new Error(`Tagesdialog: Die Einkaufsliste kauft Feta dazu: ${JSON.stringify(dinnerDiff)}`);

    // „🍳 Doppelt kochen“ im Tagesdialog nimmt den Feta für die Reste ebenso aus dem Vorrat (V5.3 Teil 3b): das
    // Abendessen von morgen, Reste am vorgewählten Platz (übermorgen mittags stehen schon die Reste des Frühstücks).
    await dayDialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).last().click();
    await dayDialog.getByRole("heading", { name: /^🍳 Doppelt kochen: / }).waitFor({ timeout: 5_000 });
    await dayDialog.getByRole("button", { name: "🍳 Doppelt kochen", exact: true }).click();
    await p.waitForFunction(
      () => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").plan?.weeks.flatMap((w) => w.meals).find((x) => `${x.day}:${x.mealType}` === "1:dinner")?.leftovers,
      undefined,
      { timeout: 10_000 },
    );
    const withDinnerRest = (await saved()).plan;
    const doubledDinner = meals(withDinnerRest).find((m) => key(m) === "1:dinner");
    const doubledDinnerFeta = doubledDinner?.fromStock?.find((s) => s.ingredientId === "feta");
    if (!(doubledDinnerFeta?.amount > dinnerFeta.amount)) throw new Error(`Tagesdialog: Feta für die Reste des Abendessens nicht aus dem Vorrat: ${dinnerFeta.amount} g → ${doubledDinnerFeta?.amount} g`);
    const dinnerRestDiff = packDiff(withDinner, withDinnerRest);
    if (dinnerRestDiff.some((c) => c.id === "feta" && c.d > 0)) throw new Error(`Tagesdialog: Doppelt kochen kauft Feta dazu: ${JSON.stringify(dinnerRestDiff)}`);
    await ctx.close();
    console.log(
      `Vorrat nach dem Planen: „${name}“ morgen zum Frühstück nimmt ${feta.amount} g Feta aus dem Vorrat, den der Plan nicht kannte – die Einkaufsliste kauft keinen dazu (${diff.length ? diff.map((c) => `W${c.week} ${c.id} ${c.d > 0 ? "+" : ""}${c.d}`).join(", ") : "gleich"}); „🍳 Doppelt kochen“ in der Bestätigung: Auswahl wie im Tagesdialog (morgen mittags und abends, dazu drei Tage, vorgewählt übermorgen mittags), danach Reste, „Dafür entfällt …“, Haltbarkeit und die Änderungen seit dem Einplanen (${restDiff.length ? restDiff.map((c) => `W${c.week} ${c.id} ${c.d > 0 ? "+" : ""}${c.d}`).join(", ") : "gleich"}), ${dishFeta.amount} g Feta aus dem Vorrat für beide Mahlzeiten; nach „Rest der Woche neu berechnen“ weiter ${keptFeta.amount} g samt Resten; im Tagesdialog „${dinner.recipeName}“ zum Abendessen mit ${dinnerFeta.amount} g, doppelt gekocht ${doubledDinnerFeta.amount} g, ohne Feta auf der Liste; Kontrast hell und dunkel.`,
    );
  } catch (e) {
    failures.push(`Vorrat nach dem Planen: ${e.message.split("\n")[0]}`);
  }

  // „Fehlendes auf die Einkaufsliste“ (V5.2 Teil 4): Unter jedem Vorschlag, dem etwas fehlt, steht „🛒 Fehlendes auf die
  // Liste“ (sonst nicht). Ein Tipp setzt es unter „Zusätzlich“ auf die Einkaufsliste – auch ohne Plan –, die Bestätigung
  // nennt die Packungen, der Knopf heißt danach „✓ Auf der Einkaufsliste“ (auch nach dem Neuladen) und führt dorthin.
  // Dort ganze Packungen „für <Rezept>“: abhaken, „Abgehaktes in den Vorrat“ bucht Packungen × Packungsgröße und nimmt
  // die Zeile von der Liste, „✕“ nimmt eine Zeile ohne Buchung weg; zurück in „Was kann ich kochen?“ fehlt das Gebuchte
  // nicht mehr, das Entfernte schon. Ein neuer Plan lässt die Zeilen stehen, und ein Tipp bucht Abgehaktes aus der Woche
  // und aus „Zusätzlich“ zusammen. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    const dayOf = (offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    // Wenig Feta und Babyspinat (bald ablaufend), dazu reichlich Grundzutaten: Vielen Vorschlägen fehlt etwas.
    const pantry = [
      ["feta", 50, -7],
      ["spinat", 50, -3],
      ...["nudeln", "zwiebel", "knoblauch", "eier", "reis", "kartoffeln"].map((id) => [id, 100000, 0]),
    ].map(([ingredientId, amount, offset]) => ({ ingredientId, amount, addedAt: dayOf(offset) }));
    await ctx.addInitScript((pantry) => {
      if (localStorage.getItem("smoke/extrasSeeded")) return;
      localStorage.setItem("smoke/extrasSeeded", "1");
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({ deviceId: "smoke-device-extras", settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 2 }, pantry }),
      );
    }, pantry);
    const p = await ctx.newPage();
    watch(p, "Fehlendes auf die Einkaufsliste");
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    const stockOf = (state, id) => (state.pantry ?? []).filter((s) => s.ingredientId === id).reduce((sum, s) => sum + s.amount, 0);
    const SOON = "Verbraucht, was bald abläuft";
    const MOST = "Das meiste ist schon da";
    const rowsOf = (title) =>
      p.evaluate((title) => {
        const heading = [...document.querySelectorAll("div")].find((el) => el.childElementCount === 0 && el.textContent === title);
        let card = heading;
        while (card && !card.querySelector('[role="button"]')) card = card.parentElement;
        const chips = /^(?:📅 Einplanen|🛒 Fehlendes auf die Liste|✓ Auf der Einkaufsliste)$/;
        return card ? [...card.querySelectorAll('[role="button"]')].map((b) => b.innerText.trim()).filter((b) => !/^Mehr anzeigen/.test(b) && !chips.test(b)) : [];
      }, title);
    const missingOf = (row) => row.split("\n").find((l) => l.startsWith("Fehlt: "));
    // Der Name ist die erste Zeile mit Buchstaben – ohne Foto steht davor „🍽️“.
    const nameOf = (row) => row.split("\n").map((l) => l.trim()).find((l) => /\p{L}/u.test(l));
    const addChip = (name) => p.getByRole("button", { name: `Fehlendes für ${name} auf die Einkaufsliste setzen`, exact: true });
    const onListChip = (name) => p.getByRole("button", { name: `Fehlendes für ${name} steht auf der Einkaufsliste – zur Einkaufsliste`, exact: true });
    /** „2 × 200 g“ → Packungen und Packungsgröße (österreichische Schreibweise: 1.000 bzw. 0,5). */
    const packsOf = (text) => {
      const m = /(\d+) × ([\d.,]+) /.exec(text);
      if (!m) throw new Error(`Keine Packungen in „${text}“`);
      return { packs: Number(m[1]), size: Number(m[2].replace(/\./g, "").replace(",", ".")) };
    };

    // Der Knopf steht genau bei den Vorschlägen mit „Fehlt:“.
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    const rows = [...(await rowsOf(SOON)), ...(await rowsOf(MOST))];
    const withMissing = rows.filter((row) => missingOf(row));
    const chips = await p.getByRole("button", { name: /^Fehlendes für .+ auf die Einkaufsliste setzen$/ }).count();
    if (withMissing.length === 0) throw new Error(`Kein Vorschlag mit „Fehlt:“ (${rows.length} Vorschläge)`);
    if (chips !== withMissing.length) throw new Error(`${chips}× „🛒 Fehlendes auf die Liste“ bei ${withMissing.length} Vorschlägen mit „Fehlt:“ (${rows.length} insgesamt)`);
    // Ein Vorschlag, dem mindestens zwei Zutaten fehlen (eine wird gebucht, eine entfernt).
    const pick = withMissing.find((row) => missingOf(row).includes("), "));
    if (!pick) throw new Error("Kein Vorschlag, dem zwei Zutaten fehlen");
    const name = nameOf(pick);
    const missingCount = missingOf(pick).split("), ").length;
    await addChip(name).click();
    const note = p.getByText(/^🛒 Steht jetzt unter „Zusätzlich“ auf der Einkaufsliste: /);
    await note.waitFor({ timeout: 5_000 });
    await onListChip(name).waitFor({ timeout: 5_000 });
    const noteText = await note.innerText();
    if ([...noteText.matchAll(/\((\d+) × /g)].length !== missingCount) throw new Error(`Bestätigung mit ${missingCount} fehlenden Zutaten: „${noteText}“`);
    let state = await saved();
    const recipeId = Object.keys(state.shoppingExtras?.[0]?.needs ?? {})[0];
    if (state.shoppingExtras?.length !== missingCount || !state.shoppingExtras.every((e) => e.needs[recipeId] > 0 && !e.checked)) {
      throw new Error(`Gespeichert nach dem Tipp: ${JSON.stringify(state.shoppingExtras)}`);
    }
    await note.scrollIntoViewIfNeeded();
    for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Fehlendes auf die Liste light: Kontrast ${low}`);
    if (screens) await p.screenshot({ path: path.join(screens, "32-fehlendes-hell.jpg"), type: "jpeg", quality: 75 });
    // Nach dem Neuladen steht es noch drauf – kein zweites Mal hinzufügen.
    await p.reload({ waitUntil: "networkidle" });
    await onListChip(name).waitFor({ timeout: 10_000 });
    if (await addChip(name).count()) throw new Error("Nach dem Neuladen wieder „🛒 Fehlendes auf die Liste“");
    await onListChip(name).click();
    await p.waitForURL((url) => url.pathname === `${base}/shopping`, { timeout: 10_000 });

    // Einkaufsliste ohne Plan: Hinweis und „Zusätzlich“.
    await p.getByText(/^Mit einem Monatsplan berechnet die App hier deinen Wocheneinkauf\./).waitFor({ timeout: 10_000 });
    await p.getByText("Zusätzlich", { exact: true }).waitFor({ timeout: 5_000 });
    const extraRows = p.getByRole("checkbox");
    const texts = await extraRows.allInnerTexts();
    if (texts.length !== missingCount || !texts.every((t) => t.includes(`für ${name}`))) throw new Error(`Zeilen „Zusätzlich“: ${JSON.stringify(texts)}`);
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Zusätzlich ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await p.screenshot({ path: path.join(screens, "33-zusaetzlich-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    // Abhaken und buchen: Packungen × Packungsgröße in den Vorrat, die Zeile ist danach weg.
    const [first, second] = texts;
    const firstName = nameOf(first);
    const secondName = nameOf(second);
    const firstPacks = packsOf(first);
    await extraRows.first().click();
    // Abgehaktes rutscht ans Ende der Karte (V5.4): die Zeile über ihren Namen finden.
    const checkedOf = (rowName) =>
      p.evaluate((rowName) => {
        const box = [...document.querySelectorAll('[role="checkbox"]')].find((b) => b.innerText.split("\n").map((l) => l.trim()).find((l) => /\p{L}/u.test(l)) === rowName);
        return box?.getAttribute("aria-checked") ?? null;
      }, rowName);
    if ((await checkedOf(firstName)) !== "true") throw new Error("Zeile „Zusätzlich“ nach dem Tipp nicht abgehakt");
    if (missingCount > 1 && (await extraRows.last().getAttribute("aria-checked")) !== "true") throw new Error("Abgehakte Zeile „Zusätzlich“ steht nicht am Ende der Karte");
    const before = await saved();
    const checkedRow = before.shoppingExtras.find((e) => e.checked);
    if (!checkedRow) throw new Error(`Haken nicht gespeichert: ${JSON.stringify(before.shoppingExtras)}`);
    await p.getByRole("button", { name: "🧺 Abgehaktes in den Vorrat (1)", exact: true }).click();
    await p.getByText("✓ 1 Lebensmittel in den Vorrat gebucht.", { exact: true }).waitFor({ timeout: 5_000 });
    state = await saved();
    const added = stockOf(state, checkedRow.ingredientId) - stockOf(before, checkedRow.ingredientId);
    if (added !== firstPacks.packs * firstPacks.size) throw new Error(`${firstName}: ${added} in den Vorrat statt ${firstPacks.packs} × ${firstPacks.size}`);
    if (state.shoppingExtras.some((e) => e.ingredientId === checkedRow.ingredientId)) throw new Error(`${firstName} steht nach dem Buchen noch unter „Zusätzlich“`);
    if (!(await p.getByRole("button", { name: "🧺 Abgehaktes in den Vorrat (0)", exact: true }).isDisabled())) throw new Error("Nach dem Buchen ist „Abgehaktes in den Vorrat“ nicht gesperrt");
    // „✕“ nimmt eine Zeile ohne Buchung von der Liste.
    const removed = state.shoppingExtras.find((e) => e.ingredientId !== checkedRow.ingredientId);
    await p.getByRole("button", { name: `${secondName} von der Einkaufsliste nehmen`, exact: true }).click();
    await p.waitForFunction((n) => document.querySelectorAll('[role="checkbox"]').length === n, missingCount - 2, { timeout: 5_000 });
    const afterRemove = await saved();
    if (afterRemove.shoppingExtras.some((e) => e.ingredientId === removed.ingredientId)) throw new Error(`${secondName} steht nach „✕“ noch im Speicher`);
    if (stockOf(afterRemove, removed.ingredientId) !== stockOf(state, removed.ingredientId)) throw new Error(`„✕“ hat ${secondName} in den Vorrat gebucht`);
    // Zurück in „Was kann ich kochen?“: Das Gebuchte fehlt nicht mehr, das Entfernte schon – der Knopf ist wieder da.
    await p.goto(site + "/leftovers", { waitUntil: "networkidle" });
    await p.getByText(SOON, { exact: true }).waitFor({ timeout: 10_000 });
    const again = [...(await rowsOf(SOON)), ...(await rowsOf(MOST))].find((row) => nameOf(row) === name);
    if (!again || missingOf(again)?.includes(`${firstName} (`) || !missingOf(again)?.includes(`${secondName} (`)) throw new Error(`Danach: ${again?.replace(/\s*\n\s*/g, " | ")}`);
    await addChip(name).waitFor({ timeout: 5_000 });

    // Mit Plan: Die Zeilen bleiben, ein Tipp bucht Abgehaktes aus Woche und „Zusätzlich“ zusammen.
    const extrasBefore = (await saved()).shoppingExtras.length;
    await p.goto(site + "/plan", { waitUntil: "networkidle" });
    await p.getByText("Monatsplan erstellen", { exact: true }).last().click();
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    await p.waitForTimeout(500);
    if ((await saved()).shoppingExtras.length !== extrasBefore) throw new Error("Der neue Plan hat Zeilen „Zusätzlich“ verworfen");
    await p.goto(site + "/shopping", { waitUntil: "networkidle" });
    await p.getByText("Zusätzlich", { exact: true }).waitFor({ timeout: 10_000 });
    const all = p.getByRole("checkbox");
    const labels = await all.allInnerTexts();
    const planIndex = labels.findIndex((t) => !t.includes(" · für "));
    const extraIndex = labels.findIndex((t) => t.includes(" · für "));
    if (planIndex < 0 || extraIndex < 0) throw new Error(`Einkaufsliste mit Plan: ${labels.length} Zeilen, Plan ${planIndex}, Zusätzlich ${extraIndex}`);
    if (extraIndex < planIndex) throw new Error("„Zusätzlich“ steht vor dem Wocheneinkauf");
    await all.nth(planIndex).click();
    await all.nth(extraIndex).click();
    await p.getByRole("button", { name: "🧺 Abgehaktes in den Vorrat (2)", exact: true }).click();
    await p.getByText("✓ 2 Lebensmittel in den Vorrat gebucht.", { exact: true }).waitFor({ timeout: 5_000 });
    const booked = await saved();
    if (booked.shoppingBooked?.length !== 1 || booked.shoppingExtras.length !== extrasBefore - 1) {
      throw new Error(`Nach dem Buchen mit Plan: ${booked.shoppingBooked?.length} Zeilen der Woche gebucht, ${booked.shoppingExtras.length} von ${extrasBefore} „Zusätzlich“ übrig`);
    }
    await ctx.close();
    console.log(
      `Fehlendes auf die Einkaufsliste: „🛒 Fehlendes auf die Liste“ bei allen ${withMissing.length} Vorschlägen mit „Fehlt:“; „${name}“ setzt ${missingCount} Zeilen unter „Zusätzlich“ (auch nach dem Neuladen „✓ Auf der Einkaufsliste“), ${firstName} gebucht (${firstPacks.packs} × ${firstPacks.size}), ${secondName} mit „✕“ entfernt – danach fehlt ${firstName} nicht mehr, ${secondName} wieder; mit Plan bleiben die Zeilen, ein Tipp bucht Woche und „Zusätzlich“ zusammen; Kontrast hell und dunkel.`,
    );
  } catch (e) {
    failures.push(`Fehlendes auf die Einkaufsliste: ${e.message.split("\n")[0]}`);
  }

  // Einkaufsliste nach Laden sortieren (V5.4): „🏪 Reihenfolge im Laden“ zeigt alle Bereiche mit Pfeilen (oben bzw. unten
  // am Rand gesperrt); „Vorratsschrank“ ganz nach oben legt den ersten Laden an, die Liste – Woche und „Zusätzlich“ – folgt
  // gleich und nach dem Neuladen. Abgehaktes rutscht in seinem Bereich nach unten, ein ganz abgehakter Bereich ans Ende,
  // in „Zusätzlich“ ans Ende der Karte. „Standardreihenfolge“ fragt nach: Abbrechen ändert nichts, Zurücksetzen stellt die
  // Standardreihenfolge her. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    // Ein Plan mit bekanntem Wocheneinkauf (je eine Packung) und drei Zeilen „Zusätzlich“, davon eine abgehakt.
    const week = [
      ["karotten", "g", 1000, 1.29],
      ["zwiebel", "stk", 6, 1.29],
      ["apfel", "stk", 6, 2.49],
      ["milch", "ml", 1000, 1.09],
      ["eier", "stk", 10, 2.79],
      ["reis", "g", 500, 1.69],
      ["linsen", "g", 500, 1.99],
      ["tofu", "g", 400, 2.29],
      ["olivenoel", "ml", 500, 5.99],
    ].map(([ingredientId, unit, packSize, price]) => ({ ingredientId, unit, needed: packSize, fromPantry: 0, packs: 1, packSize, price, leftover: 0, durable: false }));
    const extras = [
      ["banane", 3, false],
      ["honig", 100, false],
      ["haferflocken", 200, true],
    ].map(([ingredientId, amount, checked]) => ({ ingredientId, needs: { porridge_beeren: amount }, checked, addedAt: "2026-12-26T09:00:00.000Z" }));
    await ctx.addInitScript(
      ([week, extras]) => {
        if (localStorage.getItem("smoke/shopOrderSeeded")) return;
        localStorage.setItem("smoke/shopOrderSeeded", "1");
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const plan = {
          startDate: today,
          weeks: [{ meals: [], shoppingList: week, totalPrice: 21.91, wasteRatio: 0, unusedPantry: [], dailyKcalPerPerson: [], spoilageWarnings: [], startDay: 0, days: 7, endPantry: [], people: 1 }],
        };
        localStorage.setItem(
          "foodtracker/state/v2",
          JSON.stringify({ deviceId: "smoke-device-shop-order", settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 }, plan, shoppingExtras: extras }),
        );
      },
      [week, extras],
    );
    const p = await ctx.newPage();
    watch(p, "Einkaufsliste nach Laden sortieren");
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}"));
    /** Die Zeilen der Einkaufsliste von oben nach unten: Name, abgehakt, Wocheneinkauf oder „Zusätzlich“. */
    const rows = () =>
      p.evaluate(() => {
        const heading = [...document.querySelectorAll("div")].find((el) => el.childElementCount === 0 && el.textContent === "Zusätzlich");
        let extrasCard = heading;
        while (extrasCard && !extrasCard.querySelector('[role="checkbox"]')) extrasCard = extrasCard.parentElement;
        const all = [...document.querySelectorAll('[role="checkbox"]')].map((box) => ({
          // Der Name ist die erste Zeile mit Buchstaben (davor steht das Emoji der Zutat).
          name: box.innerText.split("\n").map((l) => l.trim()).find((l) => /\p{L}/u.test(l)),
          checked: box.getAttribute("aria-checked") === "true",
          extra: !!extrasCard?.contains(box),
        }));
        const label = (r) => `${r.name}${r.checked ? " ✓" : ""}`;
        return { week: all.filter((r) => !r.extra).map(label), extras: all.filter((r) => r.extra).map(label) };
      });
    const expectRows = async (what, want) => {
      const got = await rows();
      if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)} statt ${JSON.stringify(want)}`);
    };
    const button = (name) => p.getByRole("button", { name, exact: true });
    const DEFAULT = ["gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat"];

    await p.goto(site + "/shopping", { waitUntil: "networkidle" });
    await p.getByText("Einkauf Woche 1", { exact: false }).first().waitFor({ timeout: 10_000 });
    // Ohne eigene Reihenfolge: frisch zuerst, Vorratsschrank zuletzt; je Bereich nach Namen, Abgehaktes unten.
    await expectRows("Standardreihenfolge", {
      week: ["Karotten", "Zwiebeln", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen", "Olivenöl"],
      extras: ["Bananen", "Honig", "Haferflocken ✓"],
    });
    await p.getByText(/^Tippe auf einen Artikel, sobald er im Wagen ist – Abgehaktes rutscht nach unten\./).waitFor({ timeout: 5_000 });

    // „🏪 Reihenfolge im Laden“: alle zehn Bereiche, am Rand gesperrt, „Standardreihenfolge“ gesperrt.
    await button("🏪 Reihenfolge im Laden").click();
    await p.getByText("Reihenfolge im Laden", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText(/^Ordne die Bereiche so, wie du durch deinen Laden gehst/).waitFor({ timeout: 5_000 });
    const arrows = await p.getByRole("button", { name: / nach (oben|unten)$/ }).count();
    if (arrows !== 20) throw new Error(`${arrows} Pfeile statt 20 (zehn Bereiche)`);
    const disabled = async (...names) => (await Promise.all(names.map((name) => button(name).isDisabled()))).join(" ");
    if ((await disabled("Gemüse nach oben", "Gemüse nach unten", "Vorratsschrank nach unten", "Standardreihenfolge")) !== "true false true true") {
      throw new Error(`Gesperrt am Anfang: ${await disabled("Gemüse nach oben", "Gemüse nach unten", "Vorratsschrank nach unten", "Standardreihenfolge")}`);
    }
    // Den Vorratsschrank ganz nach oben: Das legt den ersten Laden an.
    for (let i = 0; i < 9; i++) await button("Vorratsschrank nach oben").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shops?.[0]?.order?.[0] === "vorrat", null, { timeout: 5_000 });
    let state = await saved();
    const moved = ["vorrat", ...DEFAULT.slice(0, 9)];
    if (JSON.stringify(state.settings.shops) !== JSON.stringify([{ id: "1", name: "", order: moved }]) || state.settings.shopId !== "1") {
      throw new Error(`Gespeichert: ${JSON.stringify({ shops: state.settings.shops, shopId: state.settings.shopId })}`);
    }
    if ((await disabled("Vorratsschrank nach oben", "Gemüse nach oben", "Nüsse & Samen nach unten", "Standardreihenfolge")) !== "true false true false") {
      throw new Error(`Gesperrt nach dem Verschieben: ${await disabled("Vorratsschrank nach oben", "Gemüse nach oben", "Nüsse & Samen nach unten", "Standardreihenfolge")}`);
    }
    const reordered = {
      week: ["Olivenöl", "Karotten", "Zwiebeln", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen"],
      extras: ["Honig", "Bananen", "Haferflocken ✓"],
    };
    await expectRows("Nach dem Verschieben", reordered);
    await p.getByText("Reihenfolge im Laden", { exact: true }).scrollIntoViewIfNeeded();
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Reihenfolge im Laden ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "light") await p.screenshot({ path: path.join(screens, "44-reihenfolge-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await button(`✓ Fertig`).click();
    await p.getByText("Reihenfolge im Laden", { exact: true }).waitFor({ state: "hidden", timeout: 5_000 });
    // Nach dem Neuladen bleibt die Reihenfolge.
    await p.reload({ waitUntil: "networkidle" });
    await p.getByText("Einkauf Woche 1", { exact: false }).first().waitFor({ timeout: 10_000 });
    await expectRows("Nach dem Neuladen", reordered);

    // Abgehaktes rutscht in seinem Bereich nach unten, ein ganz abgehakter Bereich ans Ende.
    const row = (name) => p.getByRole("checkbox").filter({ hasText: name });
    await row("Karotten").click();
    await expectRows("Karotten abgehakt", { ...reordered, week: ["Olivenöl", "Zwiebeln", "Karotten ✓", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen"] });
    await row("Zwiebeln").click();
    await expectRows("Gemüse ganz abgehakt", { ...reordered, week: ["Olivenöl", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen", "Karotten ✓", "Zwiebeln ✓"] });
    // „Zusätzlich“: Abhaken schiebt die Zeile ans Ende der Karte.
    await row("Honig").click();
    await expectRows("Honig abgehakt", {
      week: ["Olivenöl", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen", "Karotten ✓", "Zwiebeln ✓"],
      extras: ["Bananen", "Honig ✓", "Haferflocken ✓"],
    });
    await row("Zwiebeln").scrollIntoViewIfNeeded();
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Abgehaktes unten ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await p.screenshot({ path: path.join(screens, "45-abgehakt-unten-dunkel.jpg"), type: "jpeg", quality: 75 });
    }

    // „Standardreihenfolge“ fragt nach: Abbrechen ändert nichts, Zurücksetzen stellt sie her (der Laden bleibt).
    await button("🏪 Reihenfolge im Laden").click();
    let asked = "";
    p.once("dialog", (d) => {
      asked = d.message();
      d.dismiss();
    });
    await button("Standardreihenfolge").click();
    await p.waitForTimeout(300);
    if (!asked.startsWith("Reihenfolge zurücksetzen?")) throw new Error(`Rückfrage „${asked}“`);
    if (JSON.stringify((await saved()).settings.shops[0].order) !== JSON.stringify(moved)) throw new Error("„Abbrechen“ hat die Reihenfolge zurückgesetzt");
    p.once("dialog", (d) => d.accept());
    await button("Standardreihenfolge").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shops?.[0]?.order?.[0] === "gemuese", null, { timeout: 5_000 });
    state = await saved();
    if (JSON.stringify(state.settings.shops) !== JSON.stringify([{ id: "1", name: "", order: DEFAULT }])) throw new Error(`Nach dem Zurücksetzen: ${JSON.stringify(state.settings.shops)}`);
    if (!(await button("Standardreihenfolge").isDisabled())) throw new Error("Nach dem Zurücksetzen ist „Standardreihenfolge“ nicht gesperrt");
    // Abgehaktes in „Zusätzlich“ wieder in der Standardreihenfolge: Haferflocken (Getreide) vor Honig (Vorratsschrank).
    const defaultRows = {
      week: ["Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen", "Olivenöl", "Karotten ✓", "Zwiebeln ✓"],
      extras: ["Bananen", "Haferflocken ✓", "Honig ✓"],
    };
    await expectRows("Nach dem Zurücksetzen", defaultRows);

    // Mehrere Läden (V5.4 Teil 2). Der Laden ohne Namen von oben: keine Chips, „＋ Laden“ neben der Reihenfolge, in der
    // offenen Karte „Laden 1“ mit „✏️ Umbenennen“, aber kein „Laden löschen“ (der letzte bleibt).
    const shopsSaved = async () => {
      const { settings } = await saved();
      return JSON.stringify({ shops: settings.shops.map((s) => `${s.id}:${s.name}:${s.order[0]}`), shopId: settings.shopId });
    };
    const shopChip = (name) => p.getByRole("button", { name: `Laden: ${name}`, exact: true });
    const chosen = async () => {
      const names = await p.getByRole("button", { name: /^Laden: / }).evaluateAll((chips) => chips.filter((c) => c.getAttribute("aria-pressed") === "true").map((c) => c.getAttribute("aria-label")));
      return names.join(", ");
    };
    if (await p.getByRole("button", { name: /^Laden: / }).count()) throw new Error("Chip für den Laden ohne Namen");
    await button("＋ Laden").waitFor({ timeout: 5_000 });
    await p.getByText("Laden 1", { exact: true }).waitFor({ timeout: 5_000 });
    if (await button("🗑️ Laden löschen").count()) throw new Error("„Laden löschen“ beim einzigen Laden");
    // Umbenennen: ohne Namen gesperrt, dann „Hofer“ – damit gibt es einen Chip.
    await button("„Laden 1“ umbenennen").click();
    const nameField = p.getByLabel("Name des Ladens", { exact: true });
    if (!(await button("Speichern").isDisabled())) throw new Error("„Speichern“ ohne Namen nicht gesperrt");
    await nameField.fill("Hofer");
    await button("Speichern").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shops?.[0]?.name === "Hofer", null, { timeout: 5_000 });
    if ((await chosen()) !== "Laden: Hofer") throw new Error(`Gewählt nach dem Umbenennen: „${await chosen()}“`);
    // Für Hofer den Vorratsschrank ganz nach oben.
    for (let i = 0; i < 9; i++) await button("Vorratsschrank nach oben").click();
    await button("✓ Fertig").click();
    const hoferRows = {
      week: ["Olivenöl", "Äpfel", "Eier", "Milch 1,5 %", "Tofu natur", "Basmatireis", "Rote Linsen", "Karotten ✓", "Zwiebeln ✓"],
      extras: ["Bananen", "Honig ✓", "Haferflocken ✓"],
    };
    await expectRows("Hofer", hoferRows);

    // „＋ Laden“: ohne Namen gesperrt, ein Name, den es schon gibt, meldet sich; „Billa“ legt den Laden mit der
    // Standardreihenfolge an, wählt ihn und öffnet seine Reihenfolge.
    await button("＋ Laden").click();
    await p.getByText("Neuer Laden", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText(/^Jeder Laden hat seine eigene Reihenfolge der Bereiche\./).waitFor({ timeout: 5_000 });
    if (!(await button("Hinzufügen").isDisabled())) throw new Error("„Hinzufügen“ ohne Namen nicht gesperrt");
    await nameField.fill(" hofer ");
    await p.getByText("„hofer“ gibt es schon.", { exact: true }).waitFor({ timeout: 5_000 });
    if (!(await button("Hinzufügen").isDisabled())) throw new Error("„Hinzufügen“ bei einem Namen, den es schon gibt, nicht gesperrt");
    await nameField.fill("Billa");
    if (await p.getByText(/gibt es schon\.$/).count()) throw new Error("„gibt es schon“ bei einem neuen Namen");
    await p.getByText("Neuer Laden", { exact: true }).scrollIntoViewIfNeeded();
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Neuer Laden ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "dark") await p.screenshot({ path: path.join(screens, "46-neuer-laden-dunkel.jpg"), type: "jpeg", quality: 75 });
    }
    await button("Hinzufügen").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shopId === "2", null, { timeout: 5_000 });
    if ((await shopsSaved()) !== JSON.stringify({ shops: ["1:Hofer:vorrat", "2:Billa:gemuese"], shopId: "2" })) throw new Error(`Nach „Hinzufügen“: ${await shopsSaved()}`);
    await p.getByText("Neuer Laden", { exact: true }).waitFor({ state: "hidden", timeout: 5_000 });
    await button("„Billa“ umbenennen").waitFor({ timeout: 5_000 });
    await button("🗑️ Laden löschen").waitFor({ timeout: 5_000 });
    if ((await chosen()) !== "Laden: Billa") throw new Error(`Gewählt nach „Hinzufügen“: „${await chosen()}“`);
    await expectRows("Billa", defaultRows);
    await shopChip("Hofer").scrollIntoViewIfNeeded();
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Mehrere Läden ${scheme}: Kontrast ${low}`);
      if (screens && scheme === "light") await p.screenshot({ path: path.join(screens, "47-laeden-hell.jpg"), type: "jpeg", quality: 75 });
    }

    // Wechseln: Die Liste folgt Hofer, die offene Karte zeigt jetzt Hofer – auch nach dem Neuladen.
    await shopChip("Hofer").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shopId === "1", null, { timeout: 5_000 });
    await button("„Hofer“ umbenennen").waitFor({ timeout: 5_000 });
    await expectRows("Zurück zu Hofer", hoferRows);
    await p.reload({ waitUntil: "networkidle" });
    await p.getByText("Einkauf Woche 1", { exact: false }).first().waitFor({ timeout: 10_000 });
    if ((await chosen()) !== "Laden: Hofer") throw new Error(`Gewählt nach dem Neuladen: „${await chosen()}“`);
    await expectRows("Hofer nach dem Neuladen", hoferRows);

    // Löschen mit Rückfrage: Abbrechen ändert nichts; danach gilt Billa – als letzter Laden ohne „Laden löschen“.
    await button("🏪 Reihenfolge im Laden").click();
    asked = "";
    p.once("dialog", (d) => {
      asked = d.message();
      d.dismiss();
    });
    await button("🗑️ Laden löschen").click();
    await p.waitForTimeout(300);
    if (!asked.startsWith("„Hofer“ löschen?\n\nDie Reihenfolge dieses Ladens geht verloren.")) throw new Error(`Rückfrage „${asked}“`);
    if (JSON.parse(await shopsSaved()).shops.length !== 2) throw new Error("„Abbrechen“ hat den Laden gelöscht");
    p.once("dialog", (d) => d.accept());
    await button("🗑️ Laden löschen").click();
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.shops?.length === 1, null, { timeout: 5_000 });
    if ((await shopsSaved()) !== JSON.stringify({ shops: ["2:Billa:gemuese"], shopId: "2" })) throw new Error(`Nach dem Löschen: ${await shopsSaved()}`);
    await p.getByText("Reihenfolge im Laden", { exact: true }).waitFor({ state: "hidden", timeout: 5_000 });
    if ((await chosen()) !== "Laden: Billa") throw new Error(`Gewählt nach dem Löschen: „${await chosen()}“`);
    await expectRows("Nach dem Löschen", defaultRows);
    await button("🏪 Reihenfolge im Laden").click();
    await button("„Billa“ umbenennen").waitFor({ timeout: 5_000 });
    if (await button("🗑️ Laden löschen").count()) throw new Error("„Laden löschen“ beim letzten Laden");
    await ctx.close();
    console.log(
      "Einkaufsliste nach Laden sortieren: „🏪 Reihenfolge im Laden“ mit 20 Pfeilen (am Rand gesperrt), „Vorratsschrank“ nach oben legt den ersten Laden an, Woche und „Zusätzlich“ folgen – auch nach dem Neuladen; Abgehaktes rutscht im Bereich nach unten, ganz abgehaktes „Gemüse“ ans Ende, in „Zusätzlich“ ans Ende der Karte; „Standardreihenfolge“ mit Rückfrage (Abbrechen ändert nichts); Kontrast hell und dunkel.",
    );
    console.log(
      "Mehrere Läden: der Laden ohne Namen ohne Chip, umbenannt zu „Hofer“ mit Chip, „＋ Laden“ (ohne Namen und mit doppeltem Namen gesperrt) legt „Billa“ in der Standardreihenfolge an und wählt ihn, Wechseln zu Hofer samt Reihenfolge – auch nach dem Neuladen –, Löschen mit Rückfrage (Abbrechen ändert nichts), der letzte bleibt; Kontrast hell und dunkel.",
    );
  } catch (e) {
    failures.push(`Einkaufsliste nach Laden sortieren: ${e.message.split("\n")[0]}`);
  }

  // Wasser trinken (V5.5 Teil 2): die Karte „Wasser“ auf „Heute“. „＋ 250 ml“ trägt je ein Glas ins Tagebuch ein (eigener
  // Speicher, mit Menge), „↩️ Rückgängig“ ist ohne Glas gesperrt und nimmt sonst das zuletzt eingetragene zurück
  // (Löschmarke); die Glasgröße klappt auf, wird gewählt und gemerkt; ab dem Ziel „✓ Tagesziel erreicht“; alles bleibt nach
  // dem Neuladen. Im Profil das Tagesziel in Schritten zu 250 ml (bei 0,5 l „－“ gesperrt) samt Richtwert der DGE, „Heute“
  // rechnet mit dem neuen Ziel. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/waterSeeded")) return;
      localStorage.setItem("smoke/waterSeeded", "1");
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({ deviceId: "smoke-device-water", settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 } }),
      );
    });
    const p = await ctx.newPage();
    watch(p, "Wasser trinken");
    const button = (name) => p.getByRole("button", { name, exact: true });
    const expectAmount = async (want, what) => {
      await p.getByText(want, { exact: true }).waitFor({ timeout: 5_000 }).catch(() => {});
      const got = await p.getByText(/^[\d,]+ von [\d,]+ l$/).textContent();
      if (got !== want) throw new Error(`${what}: „${got}“ statt „${want}“`);
    };
    /** Gläser im Speicher des Tagebuchs (die Menge steht am Ende der Zeile), Zahl der Löschmarken und die Einstellungen. */
    const stored = () =>
      p.evaluate(() => {
        const meta = JSON.parse(localStorage.getItem("foodtracker/diary/v1") ?? "{}");
        const rows = (meta.years ?? []).flatMap((year) => JSON.parse(localStorage.getItem(`foodtracker/diary/v1/${year}`) ?? "[]"));
        const { waterGlassMl, waterGoalMl } = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings ?? {};
        return { glasses: rows.filter((row) => row[8] === "wasser").map((row) => row[10]).join(" "), deleted: (meta.deleted ?? []).length, waterGlassMl, waterGoalMl };
      });
    const scan = async (what) => {
      for (const scheme of ["dark", "light"]) {
        await p.emulateMedia({ colorScheme: scheme });
        await p.waitForTimeout(400);
        for (const low of (await p.evaluate(contrastScan)).low) failures.push(`${what} ${scheme}: Kontrast ${low}`);
      }
    };

    await p.goto(site + "/", { waitUntil: "networkidle" });
    await p.getByText("Wasser", { exact: true }).waitFor({ timeout: 10_000 });
    await expectAmount("0 von 2 l", "Ohne Glas");
    await p.getByText("Noch 2 l bis zum Tagesziel.", { exact: true }).waitFor({ timeout: 5_000 });
    if (!(await button("↩️ Rückgängig").isDisabled())) throw new Error("„Rückgängig“ ohne Glas nicht gesperrt");

    // Zwei Gläser, dann „Rückgängig“: Es bleibt eines, das andere bekommt eine Löschmarke.
    const add = button("Ein Glas Wasser mit 250 ml eintragen");
    await add.click();
    await add.click();
    await expectAmount("0,5 von 2 l", "Nach zwei Gläsern");
    await p.getByText("Noch 1,5 l bis zum Tagesziel.", { exact: true }).waitFor({ timeout: 5_000 });
    await button("Letztes Glas zurücknehmen (250 ml)").click();
    await expectAmount("0,25 von 2 l", "Nach „Rückgängig“");

    // Glasgröße: klappt auf (250 ml gewählt), „500 ml“ wählt und klappt zu; der Knopf gibt danach 500 ml dazu.
    await button("Glasgröße ändern, jetzt 250 ml").click();
    await p.getByText("So viel kommt mit einem Tipp dazu.", { exact: true }).waitFor({ timeout: 5_000 });
    if ((await button("Glasgröße ändern, jetzt 250 ml").getAttribute("aria-expanded")) !== "true") throw new Error("„Glasgröße“ meldet nicht „aufgeklappt“");
    const sizes = (await p.getByRole("button", { name: /^\d+ ml$/ }).allTextContents()).join(" ");
    if (sizes !== "200 ml 250 ml 300 ml 330 ml 500 ml 750 ml 1000 ml") throw new Error(`Glasgrößen „${sizes}“`);
    if ((await button("250 ml").getAttribute("aria-pressed")) !== "true") throw new Error("„250 ml“ meldet sich nicht als gewählt");
    await scan("Wasser mit offener Glasgröße");
    if (screens) {
      await p.getByText("Wasser", { exact: true }).scrollIntoViewIfNeeded();
      await p.screenshot({ path: path.join(screens, "48-wasser-hell.jpg"), type: "jpeg", quality: 75 });
    }
    await button("500 ml").click();
    await p.getByText("So viel kommt mit einem Tipp dazu.", { exact: true }).waitFor({ state: "hidden", timeout: 5_000 });
    if ((await button("Glasgröße ändern, jetzt 500 ml").getAttribute("aria-expanded")) !== "false") throw new Error("„Glasgröße“ meldet nach der Wahl nicht „zugeklappt“");
    await button("Ein Glas Wasser mit 500 ml eintragen").click();
    await expectAmount("0,75 von 2 l", "Nach einem Glas mit 500 ml");

    // Neuladen: Gläser und Glasgröße bleiben; im Speicher zwei Gläser und eine Löschmarke.
    await p.reload({ waitUntil: "networkidle" });
    await expectAmount("0,75 von 2 l", "Nach dem Neuladen");
    await button("Ein Glas Wasser mit 500 ml eintragen").waitFor({ timeout: 5_000 });
    const afterReload = await stored();
    if (afterReload.glasses !== "250 500" || afterReload.deleted !== 1 || afterReload.waterGlassMl !== 500) throw new Error(`Im Speicher nach dem Neuladen: ${JSON.stringify(afterReload)}`);

    // Über das Ziel: 0,75 + 3 × 0,5 = 2,25 l – „✓ Tagesziel erreicht“ statt „Noch … l“.
    for (let i = 0; i < 3; i++) await button("Ein Glas Wasser mit 500 ml eintragen").click();
    await expectAmount("2,25 von 2 l", "Über dem Ziel");
    await p.getByText("✓ Tagesziel erreicht", { exact: true }).waitFor({ timeout: 5_000 });
    if (await p.getByText(/^Noch .* bis zum Tagesziel\.$/).count()) throw new Error("„Noch … bis zum Tagesziel“ über dem Ziel");
    await scan("Wasser mit erreichtem Ziel");

    // Profil: Tagesziel 2 l mit Richtwert und Quelle; „＋“ zweimal → 2,5 l, „－“ bis 0,5 l, dort gesperrt; dann 1,5 l.
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText("Tagesziel: 2 l", { exact: true }).waitFor({ timeout: 10_000 });
    await p.getByText(/^Richtwert: Die Deutsche Gesellschaft für Ernährung \(DGE\) empfiehlt rund 1,5 l Getränke am Tag, an heißen Tagen und nach dem Sport mehr\. Wer wegen einer Erkrankung weniger trinken soll, folgt der ärztlichen Vorgabe\.$/).waitFor({ timeout: 5_000 });
    const less = button("Tagesziel um 250 ml senken");
    const more = button("Tagesziel um 250 ml erhöhen");
    await more.click();
    await more.click();
    await p.getByText("Tagesziel: 2,5 l", { exact: true }).waitFor({ timeout: 5_000 });
    for (let i = 0; i < 8; i++) await less.click();
    await p.getByText("Tagesziel: 0,5 l", { exact: true }).waitFor({ timeout: 5_000 });
    if (!(await less.isDisabled()) || (await more.isDisabled())) throw new Error("Bei 0,5 l ist „－“ nicht gesperrt oder „＋“ gesperrt");
    for (let i = 0; i < 4; i++) await more.click();
    await p.getByText("Tagesziel: 1,5 l", { exact: true }).waitFor({ timeout: 5_000 });
    // Die ganze Karte samt Richtwert in die Mitte holen.
    await p.getByText("Tagesziel: 1,5 l", { exact: true }).evaluate((el) => el.scrollIntoView({ block: "center" }));
    await scan("Tagesziel im Profil");
    if (screens) {
      await p.emulateMedia({ colorScheme: "dark" });
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(screens, "49-wasser-ziel-dunkel.jpg"), type: "jpeg", quality: 75 });
      await p.emulateMedia({ colorScheme: "light" });
    }

    // „Heute“ rechnet mit dem neuen Ziel, auch nach dem Neuladen.
    await p.goto(site + "/", { waitUntil: "networkidle" });
    await expectAmount("2,25 von 1,5 l", "Mit dem Ziel aus dem Profil");
    const saved = await stored();
    if (saved.glasses !== "250 500 500 500 500" || saved.deleted !== 1 || saved.waterGoalMl !== 1500) throw new Error(`Im Speicher am Ende: ${JSON.stringify(saved)}`);
    await ctx.close();
    console.log(
      "Wasser trinken: Karte auf „Heute“ – „Rückgängig“ ohne Glas gesperrt, zwei Gläser und „Rückgängig“ (Löschmarke), Glasgröße 500 ml gewählt und gemerkt, Neuladen behält alles, „✓ Tagesziel erreicht“ über dem Ziel; Tagesziel im Profil mit Richtwert der DGE in Schritten zu 250 ml, bei 0,5 l gesperrt, „Heute“ rechnet mit 1,5 l; Kontrast hell und dunkel.",
    );
  } catch (e) {
    failures.push(`Wasser trinken: ${e.message.split("\n")[0]}`);
  }

  // Wasser in der Ernährungshistorie (V5.5 Teil 3): Gläser an drei Tagen, Mahlzeiten an zweien (eigener Speicher, je
  // Jahr ein Schlüssel). „Alles“ zeigt den Durchschnitt an Tagen mit Wasser samt Tagesziel, wie viele Tage Wasser haben,
  // eigene Balken und in der Liste je Tag das Wasser – auch den Tag nur mit Wasser, ohne Kalorien. Die Kalorien zählen
  // nur die Tage mit Mahlzeiten. Hell und dunkel ohne Schrift unter 4,5 : 1; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/waterHistorySeeded")) return;
      localStorage.setItem("smoke/waterHistorySeeded", "1");
      const day = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({ deviceId: "smoke-device-water-history", settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 } }),
      );
      // Zeilen wie in lib/diary.ts: ID, Tag, Uhrzeit, Titel, kcal, Eiweiß, KH, Fett, Quelle, geändert, bei Wasser die Menge.
      const glass = (id, date, time, ml) => [id, date, time, `💧 ${ml} ml`, 0, 0, 0, 0, "wasser", `${date}T08:00:00.000Z`, ml];
      const rows = [
        ["m3", day(3), "12:30", "Linsen-Dal", 600, 25, 70, 15, "plan", `${day(3)}T11:00:00.000Z`],
        glass("w3a", day(3), "09:00", 1000),
        glass("w3b", day(3), "15:00", 500),
        glass("w2", day(2), "10:00", 2000),
        ["m1", day(1), "19:00", "Rösti", 700, 12, 80, 30, "manuell", `${day(1)}T18:00:00.000Z`],
        glass("w1", day(1), "11:00", 750),
      ];
      const years = [...new Set(rows.map((row) => row[1].slice(0, 4)))].sort();
      for (const year of years) localStorage.setItem(`foodtracker/diary/v1/${year}`, JSON.stringify(rows.filter((row) => row[1].startsWith(year))));
      localStorage.setItem("foodtracker/diary/v1", JSON.stringify({ version: 1, years, deleted: [], pending: [], sync: null }));
    });
    const p = await ctx.newPage();
    watch(p, "Wasser in der Historie");
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText("2 von 4 Tagen erfasst", { exact: true }).waitFor({ timeout: 10_000 });
    // Ø (1,5 + 2 + 0,75 l) / 3 Tage = 1,42 l; das Ziel ist das aus dem Profil (Standard 2 l).
    await p.getByText("Ø 1,42 l an Tagen mit Wasser (Ziel 2 l)", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText("An 3 von 4 Tagen eingetragen", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText("Ein Balken pro Tag, die Linie ist dein Tagesziel.", { exact: true }).waitFor({ timeout: 5_000 });
    const perDay = (await p.getByText(/^💧 [\d,]+ l Wasser$/).allTextContents()).join(" · ");
    if (perDay !== "💧 0,75 l Wasser · 💧 2 l Wasser · 💧 1,5 l Wasser") throw new Error(`Wasser je Tag in der Liste: „${perDay}“`);
    const kcalLines = await p.getByText(/^\d+ kcal · \d+ Einträge$/).count();
    if (kcalLines !== 2) throw new Error(`${kcalLines} Tage mit Kalorien in der Liste statt 2 – der Tag nur mit Wasser hat keine`);
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Wasser in der Historie ${scheme}: Kontrast ${low}`);
    }
    if (screens) {
      for (const [file, scheme] of [["50-historie-wasser-hell.jpg", "light"], ["51-historie-wasser-dunkel.jpg", "dark"]]) {
        await p.emulateMedia({ colorScheme: scheme });
        await p.getByText("💧 Wasser", { exact: true }).evaluate((label) => label.scrollIntoView({ block: "start" }));
        await p.waitForTimeout(600);
        await p.screenshot({ path: path.join(screens, file), type: "jpeg", quality: 75 });
      }
      await p.emulateMedia({ colorScheme: "light" });
    }
    await ctx.close();
    console.log(
      "Wasser in der Ernährungshistorie: Ø 1,42 l an Tagen mit Wasser mit Tagesziel, 3 von 4 Tagen, eigene Balken, je Tag das Wasser – auch der Tag nur mit Wasser ohne Kalorien –, Kalorien weiter nur an Tagen mit Mahlzeiten; Kontrast hell und dunkel.",
    );
  } catch (e) {
    failures.push(`Wasser in der Historie: ${e.message.split("\n")[0]}`);
  }

  // Gewicht eintragen und Kurve (V5.6 Teil 2): Karte „Gewicht“ im Profil – ohne Wert „noch nichts eingetragen“, „›“ an
  // heute gesperrt, ein Tippfehler (7,25) meldet den Bereich, Speichern und Ändern ersetzen den Wert des Tages (ein
  // Eintrag); „‹“ zeigt gestern mit seinem Wert im Feld, „Pfund (lb)“ rechnet um und speichert in kg, „Löschen“ fragt
  // nach und setzt eine Löschmarke; „Zurück zu heute“. In der Ernährungshistorie zuletzt, Änderung im Zeitraum, an wie
  // vielen Tagen gewogen, die Kurve (Bild mit Beschreibung, zwei Punkte und ein Strich) und je Tag das Gewicht – auch
  // ein Tag nur mit Gewicht; alles bleibt nach dem Neuladen. Hell und dunkel ohne Schrift unter 4,5 : 1; mit
  // WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/weightSeeded")) return;
      localStorage.setItem("smoke/weightSeeded", "1");
      const day = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({ deviceId: "smoke-device-weight", settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 } }),
      );
      // Zeilen wie in lib/diary.ts: ID, Tag, Uhrzeit, Titel, kcal, Eiweiß, KH, Fett, Quelle, geändert, beim Gewicht kg.
      const weighed = (id, date, kg) => [id, date, "07:00", `⚖️ ${kg} kg`, 0, 0, 0, 0, "gewicht", `${date}T06:00:00.000Z`, kg];
      const rows = [weighed("g3", day(3), 73.4), ["m1", day(1), "19:00", "Rösti", 700, 12, 80, 30, "manuell", `${day(1)}T18:00:00.000Z`], weighed("g1", day(1), 72.9)];
      const years = [...new Set(rows.map((row) => row[1].slice(0, 4)))].sort();
      for (const year of years) localStorage.setItem(`foodtracker/diary/v1/${year}`, JSON.stringify(rows.filter((row) => row[1].startsWith(year))));
      localStorage.setItem("foodtracker/diary/v1", JSON.stringify({ version: 1, years, deleted: [], pending: [], sync: null }));
    });
    const p = await ctx.newPage();
    watch(p, "Gewicht");
    const button = (name) => p.getByRole("button", { name, exact: true });
    /** Gewichte im Speicher des Tagebuchs als „Tag=kg“ (älteste zuerst), Zahl der Löschmarken und die Einheit. */
    const stored = () =>
      p.evaluate(() => {
        const meta = JSON.parse(localStorage.getItem("foodtracker/diary/v1") ?? "{}");
        const rows = (meta.years ?? []).flatMap((year) => JSON.parse(localStorage.getItem(`foodtracker/diary/v1/${year}`) ?? "[]"));
        const weights = rows.filter((row) => row[8] === "gewicht").map((row) => `${row[1]}=${row[10]}`).sort();
        return { weights: weights.join(" "), count: weights.length, deleted: (meta.deleted ?? []).length, unit: JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").settings?.weightUnit };
      });
    const days = await p.evaluate(() =>
      [0, 1, 3].map((offset) => {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }),
    );
    const [today, yesterday, threeAgo] = days;
    const scan = async (what) => {
      for (const scheme of ["dark", "light"]) {
        await p.emulateMedia({ colorScheme: scheme });
        await p.waitForTimeout(400);
        for (const low of (await p.evaluate(contrastScan)).low) failures.push(`${what} ${scheme}: Kontrast ${low}`);
      }
    };

    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText(/^Heute, /).waitFor({ timeout: 10_000 });
    await p.getByText("Für diesen Tag ist noch nichts eingetragen.", { exact: true }).waitFor({ timeout: 5_000 });
    if (!(await button("Einen Tag weiter").isDisabled())) throw new Error("„›“ ist an heute nicht gesperrt");
    if ((await button("Speichern").count()) !== 1) throw new Error("„Speichern“ steht nicht genau einmal im Profil");
    const input = p.getByRole("textbox", { name: "Gewicht in kg", exact: true });
    // Die Karte passt in 390 px: Kein Vorfahr des Felds ist breiter als sein sichtbarer Teil (ohne `minWidth: 0` am Feld
    // schob es „Speichern“ über den Rand, und die Seite ließ sich seitlich verschieben).
    const tooWide = await input.evaluate((el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 1) return `${node.tagName} ${node.scrollWidth} > ${node.clientWidth}`;
      }
      return null;
    });
    if (tooWide) throw new Error(`Karte „Gewicht“ zu breit für 390 px: ${tooWide}`);
    // Ohne Server bleibt das Gewicht auf dem Gerät; in den Dateien der Sicherung ist es dabei (V5.6 Teil 3 – mit Server
    // sagt die Karte, ob es ein Konto bzw. ein Ja zur Sicherung braucht, siehe web:account).
    await p.getByText("📱 Dein Gewicht bleibt auf diesem Gerät.", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText("In den Dateien „Als Tabelle (CSV)“ und „Als Sicherung (JSON)“ unter 💾 Sicherung ist es dabei.", { exact: true }).waitFor({ timeout: 5_000 });

    // Tippfehler: 7,25 statt 72,5 – die Meldung nennt den Bereich, nichts wird gespeichert.
    await input.fill("7,25");
    await button("Speichern").click();
    await p.getByText("Bitte ein Gewicht zwischen 20 und 400 kg eingeben, z. B. 72,5.", { exact: true }).waitFor({ timeout: 5_000 });
    if ((await stored()).count !== 2) throw new Error("Ein Tippfehler wurde gespeichert");

    // Speichern, dann ändern (Enter im Feld): ein Eintrag für heute mit dem neuen Wert.
    await input.fill("72,4");
    await button("Speichern").click();
    await p.getByText("Eingetragen: 72,4 kg", { exact: true }).waitFor({ timeout: 5_000 });
    if (await p.getByText(/^Bitte ein Gewicht/).count()) throw new Error("Die Meldung zum Tippfehler bleibt nach dem Speichern");
    await input.fill("72,1");
    await input.press("Enter");
    await p.getByText("Eingetragen: 72,1 kg", { exact: true }).waitFor({ timeout: 5_000 });
    const afterSave = await stored();
    if (afterSave.weights !== `${threeAgo}=73.4 ${yesterday}=72.9 ${today}=72.1`) throw new Error(`Im Speicher nach dem Ändern: ${JSON.stringify(afterSave)}`);

    // Gestern: Wert im Feld, „›“ wieder frei; in lb umgerechnet, 160 lb gespeichert (in kg), dann gelöscht.
    await button("Einen Tag zurück").click();
    await p.getByText(/^Gestern, /).waitFor({ timeout: 5_000 });
    await p.getByText("Eingetragen: 72,9 kg", { exact: true }).waitFor({ timeout: 5_000 });
    if ((await input.inputValue()) !== "72,9") throw new Error(`Feld für gestern zeigt „${await input.inputValue()}“`);
    if (await button("Einen Tag weiter").isDisabled()) throw new Error("„›“ ist an gestern gesperrt");
    await button("Pfund (lb)").click();
    await p.getByText("Eingetragen: 160,7 lb", { exact: true }).waitFor({ timeout: 5_000 });
    // Unverändert „Speichern“ ändert nichts – sonst würde aus 72,9 kg über die Anzeige „160,7“ lb 72,89 kg.
    await button("Speichern").click();
    await p.waitForTimeout(300);
    const unchanged = await stored();
    if (unchanged.weights !== `${threeAgo}=73.4 ${yesterday}=72.9 ${today}=72.1`) throw new Error(`Unverändert gespeichert: ${JSON.stringify(unchanged)}`);
    const lbInput = p.getByRole("textbox", { name: "Gewicht in lb", exact: true });
    await lbInput.fill("160");
    await button("Speichern").click();
    await p.getByText("Eingetragen: 160 lb", { exact: true }).waitFor({ timeout: 5_000 });
    const inPounds = await stored();
    if (inPounds.weights !== `${threeAgo}=73.4 ${yesterday}=72.57 ${today}=72.1` || inPounds.unit !== "lb") throw new Error(`Im Speicher mit lb: ${JSON.stringify(inPounds)}`);
    await scan("Gewicht (gestern, lb)");
    if (screens) {
      await p.emulateMedia({ colorScheme: "light" });
      await p.getByText("Gewicht", { exact: true }).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(screens, "52-gewicht-hell.jpg"), type: "jpeg", quality: 75 });
    }
    let question = "";
    p.once("dialog", (d) => {
      question = d.message();
      d.accept();
    });
    await p.getByRole("button", { name: /^Gewicht vom .* löschen$/ }).click();
    await p.getByText("Für diesen Tag ist noch nichts eingetragen.", { exact: true }).waitFor({ timeout: 5_000 });
    if (!/^Gewicht vom .* löschen\?/.test(question) || !question.includes("160 lb")) throw new Error(`Rückfrage „${question}“`);
    const afterDelete = await stored();
    if (afterDelete.weights !== `${threeAgo}=73.4 ${today}=72.1` || afterDelete.deleted !== 1) throw new Error(`Im Speicher nach dem Löschen: ${JSON.stringify(afterDelete)}`);

    // Zurück zu heute, wieder kg.
    await button("↩️ Zurück zu heute").click();
    await p.getByText(/^Heute, /).waitFor({ timeout: 5_000 });
    await button("Kilogramm (kg)").click();
    await p.getByText("Eingetragen: 72,1 kg", { exact: true }).waitFor({ timeout: 5_000 });

    // Ernährungshistorie („Alles“ ab dem ersten Wiegen vor drei Tagen): zuletzt, Änderung, Tage, Kurve und Liste.
    const checkHistory = async (what) => {
      await p.getByText(/^Zuletzt 72,1 kg am /).waitFor({ timeout: 10_000 });
      await p.getByText(/^−1,3 kg seit /).waitFor({ timeout: 5_000 });
      await p.getByText("An 2 von 4 Tagen gewogen", { exact: true }).waitFor({ timeout: 5_000 });
      await p.getByText("Ein Punkt pro Tag mit Gewicht.", { exact: true }).waitFor({ timeout: 5_000 });
      const curve = p.getByRole("img", { name: /^Gewichtsverlauf von 73,4 kg am .* bis 72,1 kg am / });
      await curve.waitFor({ timeout: 5_000 });
      const parts = await curve.evaluate((el) => el.children.length);
      if (parts !== 5) throw new Error(`${what}: Kurve mit ${parts} Teilen statt 5 (zwei Linien der Achse, ein Strich, zwei Punkte)`);
      const perDay = (await p.getByText(/^⚖️ [\d,]+ kg$/).allTextContents()).join(" · ");
      if (perDay !== "⚖️ 72,1 kg · ⚖️ 73,4 kg") throw new Error(`${what}: Gewicht je Tag in der Liste „${perDay}“`);
      await p.getByText("1 von 4 Tagen erfasst", { exact: true }).waitFor({ timeout: 5_000 });
    };
    await checkHistory("Historie");
    await scan("Gewicht in der Historie");
    if (screens) {
      await p.emulateMedia({ colorScheme: "dark" });
      await p.getByText(/^Zuletzt 72,1 kg am /).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await p.waitForTimeout(600);
      await p.screenshot({ path: path.join(screens, "53-historie-gewicht-dunkel.jpg"), type: "jpeg", quality: 75 });
      await p.emulateMedia({ colorScheme: "light" });
    }

    // Neuladen: alles bleibt, Einheit kg.
    await p.reload({ waitUntil: "networkidle" });
    await checkHistory("Nach dem Neuladen");
    const saved = await stored();
    if (saved.unit !== "kg" || saved.count !== 2) throw new Error(`Im Speicher am Ende: ${JSON.stringify(saved)}`);
    await ctx.close();
    console.log(
      "Gewicht: Karte im Profil – ohne Wert „noch nichts eingetragen“, „›“ an heute gesperrt, Tippfehler mit Bereich, Speichern und Ändern (ein Eintrag), gestern mit Wert im Feld, lb umgerechnet und in kg gespeichert, Löschen mit Rückfrage und Löschmarke, „Zurück zu heute“; Historie mit „Zuletzt“, Änderung im Zeitraum, Tagen mit Gewicht, Kurve (2 Punkte, 1 Strich, Beschreibung) und Gewicht je Tag, auch an einem Tag nur mit Gewicht; Neuladen behält alles; Kontrast hell und dunkel.",
    );
  } catch (e) {
    failures.push(`Gewicht: ${e.message.split("\n")[0]}`);
  }

  // Vorschlag fürs Kalorienziel (V5.6 Teil 3b): Körperdaten im Fragebogen (70 kg, 2300 kcal), vor drei Tagen 69,4 kg –
  // kein Vorschlag. Heute 63 kg: Ø 66,2 kg, der Vorschlag nennt 2250 statt 2300 kcal (mit 66 kg). „Nein, danke“ mit
  // „Rückgängig“; danach 60 kg (Ø 64,7, nur 1,5 kg unter dem Wert beim Ablehnen) still, 58 kg (Ø 63,7) gleich ein neuer
  // Vorschlag statt der Zeile zu „Nein, danke“; nach dem Neuladen still. Mit Plan und heute 53 kg (Ø 61,2) wieder, jetzt
  // mit dem Hinweis auf „Neu planen“, in lb umgerechnet; „Auf 2200 kcal anpassen“ schreibt 61 kg und 2200 kcal in den
  // Fragebogen, der Plan bleibt, „Rückgängig“ stellt alles wieder her; „Heute“ zeigt das neue Ziel. Kontrast hell und
  // dunkel; mit WEB_SMOKE_SCREENS Screenshots.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/kcalSeeded")) return;
      localStorage.setItem("smoke/kcalSeeded", "1");
      const d = new Date();
      d.setDate(d.getDate() - 3);
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const body = { sex: "w", age: 30, heightCm: 170, weightKg: 70, activity: "mittel" };
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({
          deviceId: "smoke-device-kcal",
          settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1, goal: "halten", body, kcalPerPersonPerDay: 2300 },
        }),
      );
      const row = ["g3", date, "07:00", "⚖️ 69.4 kg", 0, 0, 0, 0, "gewicht", `${date}T06:00:00.000Z`, 69.4];
      localStorage.setItem(`foodtracker/diary/v1/${date.slice(0, 4)}`, JSON.stringify([row]));
      localStorage.setItem("foodtracker/diary/v1", JSON.stringify({ version: 1, years: [date.slice(0, 4)], deleted: [], pending: [], sync: null }));
    });
    const p = await ctx.newPage();
    watch(p, "Kalorienziel");
    const button = (name) => p.getByRole("button", { name, exact: true });
    const title = p.getByText("💡 Kalorienziel neu berechnen?", { exact: true });
    const kept = p.getByText("Dein Kalorienziel bleibt. Auf diesem Gerät fragt FoodTracker erst wieder, wenn sich dein Gewicht noch einmal deutlich ändert.", { exact: true });
    const replan = p.getByText("Für deinen Plan gilt das erst ab dem nächsten „Neu planen“.", { exact: true });
    /** Fragebogen, Ziel, „Nein, danke“ und Plan im Speicher. */
    const stored = () =>
      p.evaluate(() => {
        const state = JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}");
        return { kg: state.settings?.body?.weightKg, kcal: state.settings?.kcalPerPersonPerDay, dismissal: state.kcalDismissal ?? null, plan: JSON.stringify(state.plan ?? null) };
      });
    const weigh = async (text) => {
      await p.getByRole("textbox", { name: "Gewicht in kg", exact: true }).fill(text);
      await button("Speichern").click();
      await p.getByText(`Eingetragen: ${text} kg`, { exact: true }).waitFor({ timeout: 5_000 });
    };
    const scan = async (what) => {
      for (const scheme of ["dark", "light"]) {
        await p.emulateMedia({ colorScheme: scheme });
        await p.waitForTimeout(400);
        for (const low of (await p.evaluate(contrastScan)).low) failures.push(`${what} ${scheme}: Kontrast ${low}`);
      }
    };

    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText(/^Heute, /).waitFor({ timeout: 10_000 });
    await p.getByText("Für diesen Tag ist noch nichts eingetragen.", { exact: true }).waitFor({ timeout: 5_000 });
    if (await title.count()) throw new Error("Vorschlag schon bei 69,4 kg (nur 0,6 kg unter dem Fragebogen)");

    // Heute 63 kg: Ø 66,2 kg – der Vorschlag erscheint, ohne Plan ohne Hinweis auf „Neu planen“.
    await weigh("63");
    await title.waitFor({ timeout: 5_000 });
    await p.getByText("Du wiegst zurzeit etwa 66,2 kg, im Fragebogen stehen 70 kg. Mit 66 kg wären es 2250 statt 2300 kcal am Tag.", { exact: true }).waitFor({ timeout: 5_000 });
    if (await replan.count()) throw new Error("Hinweis auf „Neu planen“ ohne Plan");
    if ((await stored()).kcal !== 2300) throw new Error("Das Ziel hat sich ohne Knopf geändert");
    const tooWide = await button("Auf 2250 kcal anpassen").evaluate((el) => {
      for (let node = el.parentElement; node; node = node.parentElement) {
        if (node.scrollWidth > node.clientWidth + 1) return `${node.tagName} ${node.scrollWidth} > ${node.clientWidth}`;
      }
      return null;
    });
    if (tooWide) throw new Error(`Vorschlag zu breit für 390 px: ${tooWide}`);
    await scan("Kalorienziel (Vorschlag)");
    if (screens) {
      await p.emulateMedia({ colorScheme: "light" });
      await title.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(screens, "56-kalorienziel-vorschlag-hell.jpg"), type: "jpeg", quality: 75 });
    }

    // „Nein, danke“: merkt sich beide Gewichte, „Rückgängig“ holt den Vorschlag zurück.
    await button("Nein, danke").click();
    await kept.waitFor({ timeout: 5_000 });
    if (await title.count()) throw new Error("Vorschlag bleibt nach „Nein, danke“");
    const dismissed = await stored();
    if (JSON.stringify(dismissed.dismissal) !== JSON.stringify({ bodyKg: 70, kg: 66.2 }) || dismissed.kcal !== 2300) throw new Error(`Nach „Nein, danke“: ${JSON.stringify(dismissed)}`);
    await button("↩️ Rückgängig").click();
    await title.waitFor({ timeout: 5_000 });
    if ((await stored()).dismissal !== null) throw new Error("„Rückgängig“ lässt das „Nein, danke“ stehen");
    await button("Nein, danke").click();
    await kept.waitFor({ timeout: 5_000 });
    // 60 kg: Ø 64,7 – 1,5 kg unter dem Wert beim Ablehnen, noch nicht deutlich; die Zeile bleibt.
    await weigh("60");
    await p.waitForTimeout(300);
    if ((await title.count()) || !(await kept.count())) throw new Error("Nach 60 kg: Vorschlag trotz „Nein, danke“ bzw. die Zeile dazu ist weg");
    // 58 kg: Ø 63,7 – 2,5 kg unter dem Wert beim Ablehnen: gleich ein neuer Vorschlag statt der Zeile zu „Nein, danke“.
    await weigh("58");
    await p.getByText("Du wiegst zurzeit etwa 63,7 kg, im Fragebogen stehen 70 kg. Mit 64 kg wären es 2250 statt 2300 kcal am Tag.", { exact: true }).waitFor({ timeout: 5_000 });
    if (await kept.count()) throw new Error("Nach 58 kg steht neben dem neuen Vorschlag noch die Zeile zu „Nein, danke“");
    await button("Nein, danke").click();
    await kept.waitFor({ timeout: 5_000 });
    if (JSON.stringify((await stored()).dismissal) !== JSON.stringify({ bodyKg: 70, kg: 63.7 })) throw new Error(`Zweites „Nein, danke“: ${JSON.stringify(await stored())}`);
    await p.reload({ waitUntil: "networkidle" });
    await p.getByText("Eingetragen: 58 kg", { exact: true }).waitFor({ timeout: 10_000 });
    if ((await title.count()) || (await kept.count())) throw new Error("Nach dem Neuladen steht der Vorschlag bzw. die Zeile zu „Nein, danke“ noch da");

    // Mit Plan: heute 53 kg (Ø 61,2 kg) – wieder ein Vorschlag, jetzt mit dem Hinweis auf „Neu planen“; in lb umgerechnet.
    await p.goto(site + "/plan", { waitUntil: "networkidle" });
    await p.getByText("Monatsplan erstellen", { exact: true }).last().click();
    await p.getByText(/^Woche 1/).first().waitFor({ timeout: 60_000 });
    const planned = await stored();
    if (planned.plan === "null") throw new Error("Kein Plan gespeichert");
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText("Eingetragen: 58 kg", { exact: true }).waitFor({ timeout: 10_000 });
    if (await title.count()) throw new Error("Vorschlag mit Plan schon vor dem neuen Wiegen");
    await weigh("53");
    await title.waitFor({ timeout: 5_000 });
    await p.getByText("Du wiegst zurzeit etwa 61,2 kg, im Fragebogen stehen 70 kg. Mit 61 kg wären es 2200 statt 2300 kcal am Tag.", { exact: true }).waitFor({ timeout: 5_000 });
    await replan.waitFor({ timeout: 5_000 });
    await button("Pfund (lb)").click();
    await p.getByText("Du wiegst zurzeit etwa 134,9 lb, im Fragebogen stehen 154,3 lb. Mit 134,5 lb wären es 2200 statt 2300 kcal am Tag.", { exact: true }).waitFor({ timeout: 5_000 });
    await button("Kilogramm (kg)").click();

    // Annehmen: 61 kg und 2200 kcal im Fragebogen, der Plan bleibt, wie er ist; „Rückgängig“ stellt alles wieder her.
    await button("Auf 2200 kcal anpassen").click();
    await p.getByText("✓ Dein Kalorienziel ist jetzt 2200 kcal am Tag, im Fragebogen stehen 61 kg.", { exact: true }).waitFor({ timeout: 5_000 });
    await replan.waitFor({ timeout: 5_000 });
    await p.getByText("Gewicht halten · 2200 kcal pro Tag", { exact: true }).waitFor({ timeout: 5_000 });
    await p.getByText(/ · 61 kg · /).waitFor({ timeout: 5_000 });
    const accepted = await stored();
    if (accepted.kg !== 61 || accepted.kcal !== 2200 || accepted.dismissal !== null) throw new Error(`Nach dem Annehmen: ${JSON.stringify({ ...accepted, plan: undefined })}`);
    if (accepted.plan !== planned.plan) throw new Error("Das Annehmen hat den Plan geändert");
    await scan("Kalorienziel (angenommen)");
    if (screens) {
      await p.emulateMedia({ colorScheme: "dark" });
      await p.getByText(/^✓ Dein Kalorienziel ist jetzt/).evaluate((el) => el.scrollIntoView({ block: "center" }));
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(screens, "57-kalorienziel-angepasst-dunkel.jpg"), type: "jpeg", quality: 75 });
      await p.emulateMedia({ colorScheme: "light" });
    }
    await button("↩️ Rückgängig").click();
    await title.waitFor({ timeout: 5_000 });
    const undone = await stored();
    if (undone.kg !== 70 || undone.kcal !== 2300 || JSON.stringify(undone.dismissal) !== JSON.stringify({ bodyKg: 70, kg: 63.7 })) throw new Error(`Nach „Rückgängig“: ${JSON.stringify({ ...undone, plan: undefined })}`);
    await button("Auf 2200 kcal anpassen").click();
    await p.getByText(/^✓ Dein Kalorienziel ist jetzt 2200 kcal/).waitFor({ timeout: 5_000 });

    // „Heute“ rechnet gleich mit dem neuen Ziel; nach dem Neuladen kein Vorschlag mehr.
    await p.goto(site + "/", { waitUntil: "networkidle" });
    await p.getByText("/ 2200 kcal", { exact: true }).first().waitFor({ timeout: 10_000 });
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    await p.getByText("Eingetragen: 53 kg", { exact: true }).waitFor({ timeout: 10_000 });
    if ((await title.count()) || (await p.getByText(/^✓ Dein Kalorienziel ist jetzt/).count())) throw new Error("Nach dem Annehmen und Neuladen steht noch ein Vorschlag da");
    await ctx.close();
    console.log(
      "Kalorienziel: kein Vorschlag bei kleiner Änderung, nach dem Speichern mit Ø der Woche und neuem Ziel (ganze kg), ohne Plan ohne Hinweis; „Nein, danke“ gemerkt samt „Rückgängig“, bei kleiner weiterer Änderung still, bei deutlicher gleich ein neuer Vorschlag, nach dem Neuladen still; mit Plan der Hinweis auf „Neu planen“, in lb umgerechnet; Annehmen schreibt Gewicht und Ziel, lässt den Plan, „Rückgängig“ stellt alles wieder her; „Heute“ mit dem neuen Ziel; Kontrast hell und dunkel.",
    );
  } catch (e) {
    failures.push(`Kalorienziel: ${e.message.split("\n")[0]}`);
  }

  // Erinnerungen im Browser (V5.7 Teil 2): Die Karte „Erinnerungen“ im Profil sagt ehrlich „nur in der App auf dem Handy“
  // – ohne Schalter und ohne Uhrzeiten, auch wenn im Speicher eine Erinnerung eingeschaltet ist (etwa aus einer Sicherung
  // des Handys). Kein Fehler in der Konsole; Kontrast hell und dunkel; mit WEB_SMOKE_SCREENS ein Screenshot.
  try {
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) fs.mkdirSync(screens, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    await ctx.addInitScript(() => {
      if (localStorage.getItem("smoke/remindersSeeded")) return;
      localStorage.setItem("smoke/remindersSeeded", "1");
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({
          deviceId: "smoke-device-reminders",
          settings: { onboarded: true, language: "de", region: "AT", diet: "alles", people: 1 },
          reminders: { meals: { lunch: { on: true, time: "12:30" } }, water: { on: true, from: "09:00", to: "19:00", everyHours: 2 } },
        }),
      );
    });
    const p = await ctx.newPage();
    watch(p, "Erinnerungen");
    await p.goto(site + "/profile", { waitUntil: "networkidle" });
    const note = p.getByText("Erinnerungen gibt es nur in der App auf dem Handy.", { exact: true });
    await note.waitFor({ timeout: 10_000 });
    await p.getByText("Erinnerungen", { exact: true }).first().waitFor({ timeout: 5_000 });
    for (const name of ["Erinnerung: Mittagessen", "Erinnerung: Wasser", "Mittagessen: 15 Minuten später"]) {
      if (await p.getByRole("button", { name, exact: true }).count()) throw new Error(`Im Browser steht „${name}“`);
    }
    if (await p.getByText(/^Als Nächstes:/).count()) throw new Error("Im Browser steht „Als Nächstes: …“");
    await note.evaluate((el) => el.scrollIntoView({ block: "center" }));
    for (const scheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForTimeout(400);
      for (const low of (await p.evaluate(contrastScan)).low) failures.push(`Erinnerungen im Browser ${scheme}: Kontrast ${low}`);
    }
    if (screens) await p.screenshot({ path: path.join(screens, "58-erinnerungen-browser.jpg"), type: "jpeg", quality: 75 });
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}").reminders);
    if (stored?.meals?.lunch?.on !== true || stored?.water?.on !== true) throw new Error(`Einstellungen im Speicher verändert: ${JSON.stringify(stored)}`);
    await ctx.close();
    console.log("Erinnerungen im Browser: Karte im Profil mit „nur in der App auf dem Handy“, ohne Schalter, Uhrzeiten und „Als Nächstes“, Einstellungen im Speicher unverändert; Kontrast hell und dunkel.");
  } catch (e) {
    failures.push(`Erinnerungen im Browser: ${e.message.split("\n")[0]}`);
  }

  // Ohne Server: Rezept (Bewerten, Melden, KI-Text), Plan (KI-Wünsche), Profil und Anmeldung zeigen „Bald verfügbar“
  // bzw. blenden das Eingabefeld aus, statt „Keine Verbindung zum Server.“ zu melden.
  try {
    const absent = async (target, text, what) => {
      if (await target.getByText(text, typeof text === "string" ? { exact: true } : undefined).count()) throw new Error(what);
    };
    await page.goto(site + "/recipe/linsen_bolognese", { waitUntil: "networkidle" });
    await page.getByText(/^Rezepte bewerten, Probleme melden und Texte mit KI verbessern – das kommt bald\./).waitFor({ timeout: 10_000 });
    await absent(page, "Wie gefällt dir das Rezept?", "Rezept zeigt ohne Server die Sterne zum Bewerten");
    await absent(page, "⚠️ Problem melden", "Rezept zeigt ohne Server „Problem melden“");
    await absent(page, "Keine Verbindung zum Server.", "Rezept zeigt „Keine Verbindung zum Server.“");
    await page.goto(site + "/plan", { waitUntil: "networkidle" });
    await page.getByText(/^Woche 1/).first().waitFor({ timeout: 10_000 });
    if (await page.getByPlaceholder(/Wünsche für neue KI-Rezepte/).count()) throw new Error("Plan zeigt ohne Server das Feld für KI-Wünsche");
    await page.goto(site + "/profile", { waitUntil: "networkidle" });
    await page.getByText(/^Die Anmeldung kommt bald\./).waitFor({ timeout: 10_000 });
    await absent(page, "Anmelden", "Profil zeigt ohne Server den Knopf „Anmelden“");
    // Den Anzeigenamen sehen andere nur beim Teilen und bei öffentlichen Fotos – beides geht nur mit Server.
    await absent(page, "Anzeigename", "Profil zeigt ohne Server das Feld „Anzeigename“");
    for (const route of ["/login", "/users"]) {
      await page.goto(site + route, { waitUntil: "networkidle" });
      await page.getByText(/^Diese Funktion braucht den FoodTracker-Server und kommt bald\./).waitFor({ timeout: 10_000 });
      await absent(page, /keine Anmeldung möglich|Bitte melde dich an/, `${route} meldet ohne Server, dass man sich nicht anmelden kann`);
    }
    // Auf Französisch fehlt Katalogrezepten die Zubereitung: Hinweis „Übersetzen kommt bald“ statt eines Knopfs ohne Wirkung.
    const french = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
    const frPage = await french.newPage();
    watch(frPage, "/recipe/linsen_bolognese (fr)");
    await frPage.goto(site + "/recipe/linsen_bolognese", { waitUntil: "networkidle" });
    await frPage.getByText(/^La traduction des recettes arrive bientôt\./).waitFor({ timeout: 10_000 });
    await absent(frPage, "🌐 Traduire", "Rezept auf Französisch zeigt ohne Server den Knopf „Traduire“");
    await french.close();
    console.log("Ohne Server: Rezept, Plan, Profil, Anmeldung und Übersetzen (fr) zeigen „Bald verfügbar“ statt Fehlermeldungen.");
  } catch (e) {
    failures.push(`Bald verfügbar: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Tab-Leiste bei 360 px (kleine Android-Handys) in allen fünf Sprachen: keine Beschriftung abgeschnitten
  // (vorher „Aujour…“ und „Provisi…“ auf Französisch, „Despensa“ und „Shopping“ knapp).
  try {
    const cut = [];
    for (const locale of ["de-AT", "en-US", "fr-FR", "it-IT", "es-ES"]) {
      const narrow = await browser.newContext({ viewport: { width: 360, height: 740 }, locale });
      const narrowPage = await narrow.newPage();
      watch(narrowPage, `/plan (${locale}, 360 px)`);
      await narrowPage.goto(site + "/plan", { waitUntil: "networkidle" });
      await narrowPage.locator('[role="tab"]').first().waitFor({ timeout: 10_000 });
      const labels = await narrowPage.evaluate(() =>
        [...document.querySelectorAll('[role="tab"]')].map((tab) => {
          // Die Beschriftung ist das letzte Textelement im Tab (davor das Emoji-Symbol).
          const texts = [...tab.querySelectorAll("div")].filter((d) => d.children.length === 0 && d.textContent.trim() && !/\p{Extended_Pictographic}/u.test(d.textContent));
          const label = texts.at(-1);
          return { text: label?.textContent ?? tab.textContent, cut: !label || label.scrollWidth > label.clientWidth };
        }),
      );
      if (labels.length !== 6) throw new Error(`${locale}: ${labels.length} statt 6 Tabs`);
      cut.push(...labels.filter((l) => l.cut).map((l) => `„${l.text}“ (${locale})`));
      await narrow.close();
    }
    if (cut.length) throw new Error(`abgeschnitten: ${cut.join(", ")}`);
    console.log("Tab-Leiste bei 360 px in fünf Sprachen ohne abgeschnittene Beschriftung.");
  } catch (e) {
    failures.push(`Tab-Leiste: ${e.message.split("\n")[0]}`);
  }

  // Profil → Server ohne Server (9.2 Teil 7): „Kein Server eingestellt“, eine Adresse ohne FoodTracker-Server wird
  // erkannt und nicht übernommen (die abgelehnte Verbindung meldet Chromium in der Konsole – hier erwartet).
  try {
    const serverPage = await context.newPage();
    serverPage.on("pageerror", (e) => failures.push(`/server: ${e.message}`));
    serverPage.on("console", (m) => m.type() === "error" && !expected404(m) && !/ERR_CONNECTION_REFUSED/.test(m.text()) && failures.push(`/server: ${m.text()}`));
    await serverPage.goto(site + "/server", { waitUntil: "networkidle" });
    await serverPage.getByText("Kein Server eingestellt.", { exact: true }).waitFor({ timeout: 10_000 });
    // http:// zu einem Rechner im Internet (9.3 „Sicherheit“): abgelehnt, ohne dort nachzufragen.
    const asked = [];
    serverPage.on("request", (r) => r.url().includes("foodtracker.example.org") && asked.push(r.url()));
    await serverPage.getByLabel("Andere Adresse", { exact: true }).fill("http://foodtracker.example.org");
    await serverPage.getByRole("button", { name: "Prüfen und verwenden", exact: true }).click();
    await serverPage.getByText("Server im Internet nur mit https://", { exact: false }).waitFor({ timeout: 10_000 });
    if (asked.length > 0) throw new Error("Adresse mit http:// ins Internet wurde abgefragt");
    await serverPage.getByLabel("Andere Adresse", { exact: true }).fill("127.0.0.1:59999");
    await serverPage.getByRole("button", { name: "Prüfen und verwenden", exact: true }).click();
    await serverPage.getByText("Unter dieser Adresse antwortet kein FoodTracker-Server", { exact: false }).waitFor({ timeout: 15_000 });
    if (await serverPage.evaluate(() => localStorage.getItem("foodtracker/server/v1"))) throw new Error("Adresse ohne Server wurde übernommen");
    await serverPage.close();
    console.log("Profil → Server: ohne Server „Kein Server eingestellt“, http:// ins Internet abgelehnt, eine Adresse ohne FoodTracker-Server wird erkannt und nicht übernommen.");
  } catch (e) {
    failures.push(`Server-Seite: ${e.message.split("\n")[0]}`);
  }

  // Videos in der gewählten Sprache: Deutsch (hier de-AT) zeigt nur deutsche Videos, Englisch nur englische; fehlt
  // eines, sucht derselbe Knopf auf YouTube in dieser Sprache (Hinweis darunter). Die Rezepte sucht der Test in den
  // Videodateien des Servers aus, weil dort nach und nach Videos dazukommen (Daueraufgabe in BACKLOG.md).
  try {
    const de = videoTable("de");
    const en = videoTable("en");
    const english = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    const enPage = await english.newPage();
    watch(enPage, "/recipe/… (en)");
    const pages = { de: page, en: enPage };
    // [Rezept, Sprache, Text des Video-Knopfs – oder null: kein Video in dieser Sprache, also die Suche]
    const checks = [
      ...pickRecipe(de, en).flatMap((id) => [
        [id, "de", `▶ Video ansehen · YouTube · ${de.get(id).channel}`],
        [id, "en", null],
      ]),
      ...pickRecipe(en, de).flatMap((id) => [
        [id, "en", `▶ Watch video · YouTube · ${en.get(id).channel}`],
        [id, "de", null],
      ]),
    ];
    if (checks.length === 0) throw new Error("kein Rezept mit Video nur auf Deutsch oder nur auf Englisch gefunden");
    for (const [id, language, button] of checks) {
      const target = pages[language];
      const search = language === "de" ? "🔎 Video suchen · YouTube" : "🔎 Find a video · YouTube";
      await target.goto(site + "/recipe/" + id, { waitUntil: "networkidle" });
      if (button) {
        await target.getByText(button, { exact: true }).waitFor({ timeout: 10_000 });
        if (await target.getByText(search, { exact: true }).count()) throw new Error(`${id} (${language}) zeigt trotz Video die Suche`);
      } else {
        await target.getByText(search, { exact: true }).waitFor({ timeout: 10_000 });
        const hint = language === "de" ? /^Zu diesem Rezept gibt es noch kein Video auf Deutsch/ : /^There’s no video in English for this recipe yet/;
        await target.getByText(hint).waitFor({ timeout: 10_000 });
        if (await target.getByText(/^▶ /).count()) throw new Error(`${id} (${language}) zeigt ein Video in einer anderen Sprache`);
      }
    }
    await english.close();
    console.log(`Videos je Sprache: ${checks.map(([id, l]) => `${id} (${l})`).join(", ")} zeigen nur Videos ihrer Sprache, sonst die YouTube-Suche.`);
  } catch (e) {
    failures.push(`Videos je Sprache: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Impressum & Datenschutz: In der Web-Version führt „Impressum“ oben auf jeder Seite (Tabs und Unterseiten) dorthin,
  // dazu der Knopf im Profil. Solange in src/legal/angaben.ts Angaben fehlen, steht oben „Entwurf“ (dieselbe Prüfung
  // wie in der App und in `npm run web:pages`); Teil B der Datenschutzerklärung gibt es ohne Server nicht.
  try {
    const { missingLegalInfo } = require("tsx/cjs/api").require("../src/legal/texte.ts", __filename);
    const IMPRESSUM_HEADING = "Angaben gemäß § 5 E-Commerce-Gesetz und Offenlegung gemäß § 25 Mediengesetz";
    const draft = missingLegalInfo({ withServer: false }).length > 0;
    const headerLink = (target, name) => target.getByRole("link", { name, exact: true }).filter({ visible: true });
    await page.goto(site + "/", { waitUntil: "networkidle" });
    await headerLink(page, "Impressum").first().click();
    // Impressum Variante B (§ 5 ECG und § 25 MedienG): Überschrift und die Zeile mit der vollen Anschrift.
    await page.getByText(IMPRESSUM_HEADING, { exact: true }).waitFor({ timeout: 10_000 });
    // Der Absatz enthält Zeilenumbrüche (Name, Straße, PLZ und Ort, Land) – daher „s“, damit „.“ sie mitnimmt.
    await page.getByText(/^Medieninhaber und Diensteanbieter:\s.+\sÖsterreich$/s).waitFor({ timeout: 5_000 });
    const legalPath = new URL(page.url()).pathname;
    if (legalPath !== `${base}/legal`) throw new Error(`„Impressum“ führt zu ${legalPath} statt ${base}/legal`);
    await page.getByRole("heading", { name: "Datenschutzerklärung", exact: true }).waitFor({ timeout: 5_000 });
    await page.getByText("5. Links, Kamera und Fotos", { exact: true }).waitFor({ timeout: 5_000 });
    const draftShown = (await page.getByText("📝 Entwurf", { exact: true }).count()) > 0;
    if (draft !== draftShown) throw new Error(draft ? "Angaben fehlen, aber kein Hinweis „Entwurf“" : "Hinweis „Entwurf“, obwohl alle Angaben da sind");
    if (await page.getByText(/Teil B/).count()) throw new Error("Teil B der Datenschutzerklärung erscheint ohne Server");
    await page.goto(site + "/recipe/linsen_bolognese", { waitUntil: "networkidle" });
    await headerLink(page, "Impressum").first().waitFor({ timeout: 10_000 });
    await page.goto(site + "/profile", { waitUntil: "networkidle" });
    await page.getByText(new RegExp(`^§ Impressum & Datenschutz${draft ? " · Entwurf" : ""} ›$`)).waitFor({ timeout: 10_000 });
    // In anderen Sprachen: ein Satz, dass es die Texte nur auf Deutsch gibt.
    const english = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-GB" });
    const enPage = await english.newPage();
    watch(enPage, "/legal (en)");
    await enPage.goto(site + "/plan", { waitUntil: "networkidle" });
    await headerLink(enPage, "Legal notice").first().click();
    await enPage.getByText(/^The legal notice \(Impressum\) and the privacy policy are only available in German\./).waitFor({ timeout: 10_000 });
    await enPage.getByText(IMPRESSUM_HEADING, { exact: true }).waitFor({ timeout: 5_000 });
    await english.close();
    console.log(`Impressum & Datenschutz: oben auf jeder Seite und im Profil verlinkt, ${draft ? "„Entwurf“ (Angaben fehlen noch)" : "vollständig"}, ohne Teil B, auf Englisch mit Hinweis.`);
  } catch (e) {
    failures.push(`Impressum: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: path.join(DIST, "web-smoke-fehler.png") }).catch(() => {});
  }

  // Ernährungshistorie: Das Tagebuch zieht aus dem alten Zustand in den eigenen Speicher, bleibt nach gelöschten
  // Browserdaten per Sicherung erhalten (ohne Duplikate) und meldet einen vollen Speicher.
  try {
    const history = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT", acceptDownloads: true });
    await history.addInitScript(() => {
      if (localStorage.getItem("smoke/seeded")) return;
      localStorage.setItem("smoke/seeded", "1");
      const day = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      const nutrients = { kcal: 650, protein: 25, carbs: 70, fat: 20 };
      // So speicherte die App das Tagebuch bis November 2026: im übrigen Zustand, ohne `updatedAt`.
      localStorage.setItem(
        "foodtracker/state/v2",
        JSON.stringify({
          deviceId: "smoke-device-0001",
          settings: { onboarded: true, language: "de", region: "AT" },
          diary: [
            { id: "alt1", date: day(400), time: "12:00", title: "Kaspressknödel", nutrients, source: "manuell" },
            { id: "alt2", date: day(2), time: "19:00", title: "Linsen-Bolognese", nutrients, source: "plan" },
          ],
        }),
      );
    });
    const hp = await history.newPage();
    watch(hp, "/profile (Historie)");
    await hp.goto(site + "/profile", { waitUntil: "networkidle" });
    // V4.1: Die Ansicht öffnet mit „Alles“ (vorher „7 Tage“) und sagt, dass die Historie für immer bleibt.
    const rangeChip = (name) => hp.getByRole("button", { name, exact: true });
    const selectedRange = async () => {
      for (const name of ["7 Tage", "30 Tage", "1 Jahr", "Alles"]) if ((await rangeChip(name).getAttribute("aria-pressed")) === "true") return name;
      return "keiner";
    };
    await hp.getByText("2 von 401 Tagen erfasst", { exact: true }).waitFor({ timeout: 10_000 });
    if ((await selectedRange()) !== "Alles") throw new Error(`Die Ernährungshistorie öffnet mit „${await selectedRange()}“ statt „Alles“`);
    await hp.getByText(/^♾️ Wird für immer gespeichert/).waitFor({ timeout: 5_000 });
    await hp.getByText(/^Ein Balken pro Monat/).waitFor({ timeout: 5_000 });
    const screens = process.env.WEB_SMOKE_SCREENS;
    if (screens) {
      // Für den Tagesbericht: die Ernährungshistorie mit „Alles“ und dem neuen Satz, hell und dunkel.
      fs.mkdirSync(screens, { recursive: true });
      for (const [n, scheme] of [[7, "light"], [8, "dark"]]) {
        await hp.emulateMedia({ colorScheme: scheme });
        await hp.getByText("Ernährungshistorie", { exact: true }).evaluate((title) => title.scrollIntoView({ block: "start" }));
        await hp.waitForTimeout(600);
        await hp.screenshot({ path: path.join(screens, `${n}-historie-${scheme === "dark" ? "dunkel" : "hell"}.jpg`), type: "jpeg", quality: 75 });
      }
      await hp.emulateMedia({ colorScheme: "light" });
      console.log(`2 Screenshots der Ernährungshistorie in ${path.relative(process.cwd(), screens) || "."}/.`);
    }
    const stored = await hp.evaluate(() => ({ keys: Object.keys(localStorage), main: JSON.parse(localStorage.getItem("foodtracker/state/v2") ?? "{}") }));
    if (!stored.keys.includes("foodtracker/diary/v1") || stored.keys.filter((k) => /^foodtracker\/diary\/v1\/\d{4}$/.test(k)).length !== 2) {
      throw new Error(`Tagebuch nicht im eigenen Speicher (ein Teil pro Jahr): ${stored.keys.join(", ")}`);
    }
    if ("diary" in stored.main) throw new Error("Der übrige Zustand enthält nach dem Umzug noch das Tagebuch");
    // Die Wahl merkt sich das Gerät: „7 Tage“ gilt auch nach dem Neuladen, danach wieder „Alles“.
    await rangeChip("7 Tage").click();
    await hp.getByText("1 von 7 Tagen erfasst", { exact: true }).waitFor({ timeout: 5_000 });
    await hp.reload({ waitUntil: "networkidle" });
    await hp.getByText("1 von 7 Tagen erfasst", { exact: true }).waitFor({ timeout: 10_000 });
    if ((await selectedRange()) !== "7 Tage") throw new Error(`Nach dem Neuladen ist „${await selectedRange()}“ gewählt statt „7 Tage“`);
    await rangeChip("Alles").click();
    await hp.getByText("2 von 401 Tagen erfasst", { exact: true }).waitFor({ timeout: 5_000 });

    const download = async (label) => {
      const [file] = await Promise.all([hp.waitForEvent("download", { timeout: 10_000 }), hp.getByText(label, { exact: true }).click()]);
      return { name: file.suggestedFilename(), path: await file.path() };
    };
    const backup = await download("📤 Als Sicherung (JSON)");
    const exported = JSON.parse(fs.readFileSync(backup.path, "utf8"));
    if (!/^FoodTracker-Historie-\d{4}-\d{2}-\d{2}\.json$/.test(backup.name) || exported.entries.length !== 2) {
      throw new Error(`Sicherung ${backup.name} mit ${exported.entries?.length} Einträgen statt 2`);
    }
    const csv = fs.readFileSync((await download("📤 Als Tabelle (CSV)")).path, "utf8");
    if (!csv.startsWith("\uFEFFDatum;Uhrzeit;Gericht;kcal;") || !csv.includes(";Kaspressknödel;650;")) throw new Error(`CSV: ${csv.slice(0, 120)}`);

    // Browserdaten gelöscht: leer – nach dem Import ist alles wieder da, ein zweiter Import bringt nichts doppelt.
    await hp.evaluate(() => {
      localStorage.clear();
      localStorage.setItem("smoke/seeded", "1");
    });
    await hp.reload({ waitUntil: "networkidle" });
    await hp.getByText(/^Noch keine Einträge\./).waitFor({ timeout: 10_000 });
    const importFile = async (file, message) => {
      const [chooser] = await Promise.all([hp.waitForEvent("filechooser", { timeout: 10_000 }), hp.getByText("📥 Sicherung importieren", { exact: true }).click()]);
      await chooser.setFiles(file);
      await hp.getByText(message, { exact: true }).waitFor({ timeout: 10_000 });
    };
    await importFile(backup.path, "✓ Importiert: 2 neu, 0 aktualisiert, 0 schon vorhanden.");
    await importFile(backup.path, "✓ Importiert: 0 neu, 0 aktualisiert, 2 schon vorhanden.");
    await hp.reload({ waitUntil: "networkidle" });
    // Mit den Browserdaten ist auch die gemerkte Wahl weg: wieder „Alles“.
    await hp.getByText("2 von 401 Tagen erfasst", { exact: true }).waitFor({ timeout: 10_000 });

    // Speicher voll: Hinweis statt stillem Verlust.
    await hp.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (String(key).startsWith("foodtracker/diary")) throw new DOMException("Speicher voll", "QuotaExceededError");
        return original.call(this, key, value);
      };
    });
    const extra = path.join(path.dirname(backup.path), "smoke-extra.json");
    fs.writeFileSync(extra, JSON.stringify([{ ...exported.entries[1], id: "neu1", title: "Rösti" }]));
    await importFile(extra, "✓ Importiert: 1 neu, 0 aktualisiert, 0 schon vorhanden.");
    await hp.getByText(/^⚠️ Dein Tagebuch konnte nicht gespeichert werden/).first().waitFor({ timeout: 10_000 });
    await history.close();
    console.log(
      "Ernährungshistorie ok: öffnet mit „Alles“ (Monatsbalken) und „Wird für immer gespeichert“, merkt sich „7 Tage“ nach dem Neuladen, Umzug in den eigenen Speicher, Export (JSON, CSV), Import ohne Duplikate, Hinweis bei vollem Speicher.",
    );
  } catch (e) {
    failures.push(`Ernährungshistorie: ${e.message.split("\n")[0]}`);
  }

  // Rezept-Import (9.4 Teil 1) mit einem nachgestellten Server (page.route, ohne KI): Link über „Teilen“ (Web Share
  // Target) und aus der Zwischenablage, jeweils ohne Tracking-Angaben; ein älterer Server liest YouTube noch nicht, ein
  // neuerer schon; eine Video-Datei ergibt im Browser 6 Einzelbilder; nach der Einwilligung gehen bereinigter Link,
  // Beschreibung und Bilder an den Server, das Rezept lässt sich speichern.
  try {
    await smokeImport(browser, { origin, site, base, failures, expected404 });
  } catch (e) {
    failures.push(`Rezept-Import: ${e.message.split("\n")[0]}`);
  }

  // Foto- und Bon-Erkennung (V0.3 Teil 3) mit nachgestelltem Server: Fotos gehen verkleinert als JPEG hinaus (Mahlzeit
  // bis 1600, Kassenbon bis 2576 Pixel), Unlesbares gar nicht.
  try {
    await smokeScan(browser, { site, failures, expected404 });
  } catch (e) {
    failures.push(`Foto- und Bon-Erkennung: ${e.message.split("\n")[0]}`);
  }

  // Kontaktformular (Vorrang 2, Antwort 6): ohne Server über die E-Mail-App (mailto mit Betreff, Text und Name), mit
  // nachgestelltem Server an POST /api/contact – Prüfen vor dem Absenden, Dank mit Antwortadresse, bei 429 Hinweis und
  // zusätzlich der Weg über die E-Mail-App, ein älterer Server ohne `contact` wie ohne Server.
  try {
    await smokeContact(browser, { site, failures, expected404 });
  } catch (e) {
    failures.push(`Kontaktformular: ${e.message.split("\n")[0]}`);
  }

  // Rückfragen im Browser (Aufgabe 11): Alert.alert ist in react-native-web leer, „Löschen“ tat dort nichts.
  try {
    await smokeConfirm(browser, { site, failures, expected404 });
  } catch (e) {
    failures.push(`Löschen mit Rückfrage: ${e.message.split("\n")[0]}`);
  }

  if (foreignPhotos.size) failures.push(`Rezeptfotos: ${foreignPhotos.size} Anfrage(n) an Wikimedia oder Flickr, z. B. ${[...foreignPhotos][0]}`);
  else if (ownPhotos.size < 10) failures.push(`Rezeptfotos: nur ${ownPhotos.size} aus der Web-Version geladen`);
  else console.log(`Rezeptfotos: ${ownPhotos.size} aus der Web-Version geladen, keine Anfrage an Wikimedia oder Flickr.`);

  await browser.close();
  server.close();
  if (failures.length) {
    console.error(`\n${failures.length} Problem(e):\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log("Web-Rauchtest bestanden.");
}

async function smokeContact(browser, { site, failures, expected404 }) {
  const origin = new URL(site).origin;
  const fresh = async (server) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
    // Linking.openURL öffnet im Browser per window.open – hier nur mitschreiben (mailto: öffnete sonst ein Mailprogramm).
    await context.addInitScript(() => {
      window.open = (url) => {
        (window.__opened = window.__opened || []).push(String(url));
        return null;
      };
    });
    if (server) {
      await context.addInitScript((address) => {
        if (!localStorage.getItem("foodtracker/server/v1")) localStorage.setItem("foodtracker/server/v1", JSON.stringify({ custom: address, deviceIds: {} }));
      }, server);
    }
    return context;
  };
  const watch = (page, what, allowed = () => false) => {
    page.on("pageerror", (e) => failures.push(`${what}: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !expected404(m) && !allowed(m) && failures.push(`${what}: ${m.text()}`));
  };
  const button = (page, name) => page.getByRole("button", { name, exact: true });
  const see = (page, text) => page.getByText(text, { exact: typeof text === "string" }).first().waitFor({ timeout: 10_000 });

  // Ohne Server: kein Feld für die Antwortadresse (die E-Mail geht vom eigenen Postfach aus), Prüfen vor dem Öffnen.
  const offline = await fresh(null);
  const page = await offline.newPage();
  watch(page, "/contact ohne Server");
  await page.goto(`${site}/contact`, { waitUntil: "networkidle" });
  await see(page, /^Gerade ohne Server: Die Nachricht geht über deine E-Mail-App an \S+@\S+\.$/);
  if (await page.getByLabel("E-Mail für die Antwort (freiwillig)", { exact: true }).count()) throw new Error("Feld für die Antwortadresse ohne Server");
  await button(page, "✉️ Mit der E-Mail-App senden").click();
  await see(page, "Bitte schreib mindestens 10 Zeichen.");
  await page.getByLabel("Name (freiwillig)", { exact: true }).fill("Anna");
  await page.getByLabel("Nachricht", { exact: true }).fill("Wie stelle ich die Portionen um? 100% + Danke");
  await button(page, "✉️ Mit der E-Mail-App senden").click();
  const opened = await page.evaluate(() => window.__opened || []);
  const mail = opened.find((u) => u.startsWith("mailto:"));
  if (!mail) throw new Error(`ohne Server keine E-Mail geöffnet: ${JSON.stringify(opened)}`);
  const params = new URLSearchParams(mail.slice(mail.indexOf("?") + 1));
  if (params.get("subject") !== "FoodTracker: Frage" || params.get("body") !== "Wie stelle ich die Portionen um? 100% + Danke\n\n– Anna") {
    throw new Error(`E-Mail ohne Server: ${mail.replace(/^mailto:[^?]*/, "mailto:…")}`);
  }
  await offline.close();

  // Mit Server, der das Formular kennt.
  const fake = "http://192.168.77.78:3000";
  const online = await fresh(fake);
  const sent = [];
  let reply = { status: 201, body: { id: "00000000-0000-4000-8000-000000000001", createdAt: "2026-12-04T03:30:00.000Z" } };
  let withContact = true;
  await online.route(`${fake}/**`, async (route) => {
    const request = route.request();
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": request.headers()["access-control-request-headers"] ?? "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    const { pathname } = new URL(request.url());
    if (pathname === "/api/health") return json(200, { ok: true, ...(withContact ? { contact: true } : {}) });
    if (pathname === "/api/contact" && request.method() === "POST") {
      sent.push(request.postDataJSON());
      return json(reply.status, reply.body);
    }
    return json(404, { error: "not_found" });
  });
  const server = await online.newPage();
  // 404 des nachgestellten Servers für Schnittstellen, die er nicht nachbildet, und die 429 unten sind erwartet.
  watch(server, "/contact mit Server", (m) => /status of (404|429)/.test(m.text()) && (m.location().url ?? "").startsWith(fake));
  await server.goto(`${site}/contact`, { waitUntil: "networkidle" });
  const send = button(server, "📨 Nachricht senden");
  await send.waitFor({ timeout: 10_000 });
  await button(server, "Fehler").click();
  await server.getByLabel("Name (freiwillig)", { exact: true }).fill("Anna");
  const email = server.getByLabel("E-Mail für die Antwort (freiwillig)", { exact: true });
  await email.fill("anna(at)example.com");
  await server.getByLabel("Nachricht", { exact: true }).fill("Die Einkaufsliste springt nach oben.");
  await send.click();
  await see(server, "Diese E-Mail-Adresse sieht nicht richtig aus.");
  if (sent.length) throw new Error("ungültige Adresse trotzdem gesendet");
  await email.fill("anna@example.com");
  await send.click();
  await see(server, "Danke! Deine Nachricht ist angekommen.");
  await see(server, "Die Antwort kommt an anna@example.com.");
  try {
    require("node:assert").deepStrictEqual(sent[0], {
      topic: "bug",
      name: "Anna",
      email: "anna@example.com",
      message: "Die Einkaufsliste springt nach oben.",
      language: "de-AT",
      platform: "web",
    });
  } catch {
    throw new Error(`gesendet: ${JSON.stringify(sent[0])}`);
  }

  // Zu viele Nachrichten: Hinweis mit Wartezeit, dazu der Weg über die E-Mail-App.
  reply = { status: 429, body: { error: "contact_rate_limited", retryAfter: 1800 } };
  await button(server, "Weitere Nachricht schreiben").click();
  await server.getByLabel("Nachricht", { exact: true }).fill("Noch eine Nachricht hinterher.");
  await send.click();
  await see(server, /^Von hier kamen gerade schon einige Nachrichten\. Bitte in etwa 30 Min\./);
  await button(server, "✉️ Stattdessen mit der E-Mail-App senden").waitFor({ timeout: 10_000 });

  // Älterer Server ohne Kontaktformular: wie ohne Server.
  withContact = false;
  await server.goto(`${site}/contact`, { waitUntil: "networkidle" });
  await button(server, "✉️ Mit der E-Mail-App senden").waitFor({ timeout: 10_000 });
  if (sent.length !== 2) throw new Error(`${sent.length} statt 2 Nachrichten an den Server`);
  await online.close();
  console.log("Kontaktformular ok: ohne Server über die E-Mail-App, mit Server Prüfen, Senden, Dank, Hinweis bei 429, älterer Server.");
}

/** Kurzes Hochkant-Video als WebM (VP8 – das Chromium von Playwright kann kein H.264); null ohne ffmpeg. */
/**
 * Ein Katalogrezept als eigenes speichern und löschen: Die Rückfrage kommt als window.confirm mit Titel und Name;
 * „Abbrechen“ lässt das Rezept stehen, „OK“ löscht es – auch nach dem Neuladen bleibt es weg.
 */
async function smokeConfirm(browser, { site, failures, expected404 }) {
  const origin = new URL(site).origin;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  const page = await context.newPage();
  page.on("pageerror", (e) => failures.push(`Löschen mit Rückfrage: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !expected404(m) && failures.push(`Löschen mit Rückfrage: ${m.text()}`));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor({ timeout: 10_000 });

  await page.goto(`${site}/recipe/porridge_beeren`, { waitUntil: "networkidle" });
  await button("Als eigenes Rezept speichern").click();
  await page.waitForURL((url) => url.pathname.endsWith("/recipe/edit"), { timeout: 10_000 });
  await button("Speichern").click();
  await page.waitForURL((url) => /\/recipe\/eigen_/.test(url.pathname), { timeout: 10_000 });
  const own = new URL(page.url()).pathname;

  // window.confirm hält die Seite an, bis jemand antwortet – deshalb im Ereignis antworten, sonst endet der Klick nie.
  const answer = async (accept) => {
    let question = null;
    const reply = (dialog) => {
      question = dialog.message();
      return accept ? dialog.accept() : dialog.dismiss();
    };
    page.once("dialog", reply);
    await button("Löschen").click();
    page.off("dialog", reply);
    if (question === null) throw new Error("„Löschen“ zeigt im Browser keine Rückfrage");
    return question;
  };
  const question = await answer(false);
  const name = question.split("\n\n")[1];
  if (!question.startsWith("Rezept wirklich löschen?\n\n") || !name) throw new Error(`Rückfrage: ${JSON.stringify(question)}`);
  await see(name);
  await page.waitForTimeout(500);
  if (new URL(page.url()).pathname !== own || !(await button("Löschen").count())) throw new Error("Nach „Abbrechen“ ist das Rezept nicht mehr da");

  await answer(true);
  await page.waitForTimeout(500);
  await page.goto(origin + own, { waitUntil: "networkidle" });
  await see("Rezept nicht gefunden.");
  await context.close();
  console.log(`Löschen mit Rückfrage ok: eigenes Rezept „${name}“ – „Abbrechen“ behält es, „OK“ löscht es dauerhaft.`);
}

/**
 * Foto- und Bon-Erkennung (V0.3 Teil 3) mit nachgestelltem Server: Die App verkleinert das Foto vor dem Senden – eine
 * Mahlzeit auf höchstens 1600 Pixel, einen Kassenbon auf höchstens 2576 (mehr liest Claude nicht) – und schickt es als
 * JPEG. Kleinere Fotos bleiben so groß, Hochformat bleibt Hochformat; was sich nicht öffnen lässt, geht gar nicht hinaus.
 */
async function smokeScan(browser, { site, failures, expected404 }) {
  const origin = new URL(site).origin;
  const fake = "http://192.168.77.79:3000";
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  await context.addInitScript((address) => {
    if (!localStorage.getItem("foodtracker/server/v1")) localStorage.setItem("foodtracker/server/v1", JSON.stringify({ custom: address, deviceIds: {} }));
  }, fake);
  const sent = [];
  const unknown = [];
  await context.route(`${fake}/**`, async (route) => {
    const request = route.request();
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": request.headers()["access-control-request-headers"] ?? "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    const { pathname } = new URL(request.url());
    if (pathname === "/api/health") return json(200, { ok: true, ai: { provider: "ollama", model: "test", state: "ready" } });
    const kind = pathname.match(/^\/api\/analyze\/(meal|receipt)$/)?.[1];
    if (kind && request.method() === "POST") {
      sent.push({ kind, body: request.postDataJSON(), consent: request.headers()["x-ai-consent"] });
      const n = sent.length;
      if (kind === "meal") {
        const total = { kcal: 195, protein: 4, carbs: 42, fat: 1 };
        return json(200, { description: `Testteller ${n}`, items: [{ name: "Reis", estimatedGrams: 150, nutrients: total }], total, confidence: "mittel", notes: "" });
      }
      const items = [{ rawText: "REIS 1KG", name: "Reis", isFood: true, ingredientId: null, quantity: 1000, price: 2.49 }];
      return json(200, { receipt: { store: `Testmarkt ${n}`, date: null, currency: "EUR", items, total: 2.49 }, pantry: [] });
    }
    unknown.push(`${request.method()} ${pathname}`);
    return json(404, { error: "not_found" });
  });

  const page = await context.newPage();
  page.on("pageerror", (e) => failures.push(`/scan: ${e.message}`));
  // 404 des nachgestellten Servers für Schnittstellen, die er nicht nachbildet (etwa die Einwilligung), sind erwartet.
  const fake404 = (m) => /status of 404/.test(m.text()) && (m.location().url ?? "").startsWith(fake);
  page.on("console", (m) => m.type() === "error" && !fake404(m) && !expected404(m) && failures.push(`/scan: ${m.text()}`));
  await page.goto(`${site}/scan`, { waitUntil: "networkidle" });
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor({ timeout: 15_000 });

  // Testbilder malt der Browser selbst (ohne ffmpeg): Verlauf mit der Größe als Schrift.
  const picture = (width, height, type) =>
    page
      .evaluate(
        ({ width, height, type }) => {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          const gradient = context.createLinearGradient(0, 0, width, height);
          gradient.addColorStop(0, "#f4a261");
          gradient.addColorStop(1, "#2a9d8f");
          context.fillStyle = gradient;
          context.fillRect(0, 0, width, height);
          context.fillStyle = "#ffffff";
          context.font = `${Math.round(Math.min(width, height) / 8)}px sans-serif`;
          context.fillText(`${width}×${height}`, width / 12, height / 2);
          return canvas.toDataURL(type, 0.92).split(",")[1];
        },
        { width, height, type },
      )
      .then((data) => ({ name: `foto-${width}x${height}.${type === "image/png" ? "png" : "jpg"}`, mimeType: type, buffer: Buffer.from(data, "base64") }));
  const size = (data) =>
    page.evaluate(
      (data) =>
        new Promise((resolve) => {
          const image = new Image();
          image.onload = () => resolve(`${image.naturalWidth}×${image.naturalHeight}`);
          image.onerror = () => resolve("unlesbar");
          image.src = `data:image/jpeg;base64,${data}`;
        }),
      data,
    );
  const choose = async (label, file, { consent = false } = {}) => {
    const chooser = page.waitForEvent("filechooser", { timeout: 10_000 });
    await page.getByText(label, { exact: true }).click();
    // Nur beim ersten Foto: Einwilligung in die KI-Funktionen, danach öffnet sich die Auswahl.
    if (consent) await page.getByRole("button", { name: "Einverstanden", exact: true }).click();
    await (await chooser).setFiles(file);
  };
  const expectSent = async (index, kind, expected, what) => {
    const request = sent[index];
    if (!request) throw new Error(`${what}: keine Anfrage an den Server (${sent.length} insgesamt)`);
    const { body } = request;
    if (request.kind !== kind || !request.consent || !body.language?.startsWith("de")) {
      throw new Error(`${what}: ${request.kind}, Einwilligung im Header: ${request.consent}, Sprache ${body.language}`);
    }
    if (body.mediaType !== "image/jpeg" || !body.imageBase64?.startsWith("/9j/")) throw new Error(`${what}: ${body.mediaType} statt JPEG`);
    const actual = await size(body.imageBase64);
    if (actual !== expected) throw new Error(`${what}: ${actual} statt ${expected} an den Server`);
    return Math.round((body.imageBase64.length * 3) / 4 / 1024);
  };

  // Mahlzeit aus der Galerie: Handyfoto 4032 × 3024 (12 MP) → 1600 × 1200.
  const photo = await picture(4032, 3024, "image/jpeg");
  await choose("Aus Galerie wählen", photo, { consent: true });
  await see("Testteller 1");
  const photoKb = await expectSent(0, "meal", "1600×1200", "Mahlzeit 4032 × 3024");
  // Bildschirmfoto als PNG, kleiner als die Grenze: bleibt 800 × 600, kommt aber als JPEG.
  await choose("Aus Galerie wählen", await picture(800, 600, "image/png"));
  await see("Testteller 2");
  await expectSent(1, "meal", "800×600", "Mahlzeit 800 × 600 (PNG)");
  // Kassenbon mit der Kamera, hochkant 3024 × 4032 → 1932 × 2576.
  await page.getByText("🧾 Kassenbon", { exact: true }).click();
  await choose("📷 Foto aufnehmen", await picture(3024, 4032, "image/jpeg"));
  await see("Testmarkt 3");
  const receiptKb = await expectSent(2, "receipt", "1932×2576", "Kassenbon 3024 × 4032");
  const preview = page.locator('[data-testid="scan-photo"]');
  if ((await preview.count()) !== 1) throw new Error("Keine Vorschau des Kassenbons");
  // Keine lesbare Bilddatei (im Browser z. B. HEIC in Chrome): Meldung, nichts geht an den Server.
  await choose("Aus Galerie wählen", { name: "kaputt.jpg", mimeType: "image/jpeg", buffer: Buffer.from("kein Bild") });
  await see("Das Foto ließ sich nicht lesen. Bitte ein anderes wählen (JPEG, PNG oder WebP).");
  if (sent.length !== 3) throw new Error(`Nach einem unlesbaren Foto ${sent.length - 3} Anfrage(n) an den Server`);
  // … und ohne leeren Kasten, wo sonst die Vorschau steht.
  if (await preview.count()) throw new Error("Leere Vorschau eines unlesbaren Fotos");
  await context.close();
  console.log(
    `Foto- und Bon-Erkennung ok: Mahlzeit 4032 × 3024 als 1600 × 1200 (${photoKb} KB), Bildschirmfoto 800 × 600 als JPEG in derselben Größe, Kassenbon 3024 × 4032 als 1932 × 2576 (${receiptKb} KB), unlesbares Foto mit Meldung und ohne Anfrage${unknown.length ? ` (nicht nachgebildet: ${[...new Set(unknown)].join(", ")})` : ""}.`,
  );
}

function testVideo() {
  const file = path.join(require("node:os").tmpdir(), "foodtracker-smoke-rezept.webm");
  const result = require("node:child_process").spawnSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=size=360x640:rate=10:duration=8", "-c:v", "libvpx", "-b:v", "300k", file],
    { stdio: "inherit" },
  );
  return result.status === 0 && fs.existsSync(file) ? file : null;
}

async function smokeImport(browser, { origin, site, base, failures, expected404 }) {
  const fake = "http://192.168.77.77:3000";
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-AT" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  // Server-Adresse wie unter 👤 Profil → Server eingetragen (lib/serverAddress.ts, SERVER_KEY).
  await context.addInitScript((address) => {
    if (!localStorage.getItem("foodtracker/server/v1")) localStorage.setItem("foodtracker/server/v1", JSON.stringify({ custom: address, deviceIds: {} }));
  }, fake);

  let healthImport; // undefined = älterer Server ohne Angabe (liest Instagram und TikTok)
  const sent = [];
  const unknown = [];
  // Video-Import (9.4 Teil 3): Aufträge, hochgeladene Videos, Abfragen und Abbrüche; `polls` = Antworten der Reihe nach.
  const videoJobs = { created: [], uploads: [], statusCalls: 0, cancelled: [], polls: [] };
  // Das Hochladen geht an einen echten kleinen Server: Beim Abfangen sieht Playwright den Inhalt einer Datei (Blob) nicht.
  const uploadServer = http.createServer((req, res) => {
    let bytes = 0;
    req.on("data", (chunk) => (bytes += chunk.length));
    req.on("end", () => {
      const id = req.url.split("/").pop();
      videoJobs.uploads.push({ id, type: req.headers["content-type"], bytes, length: Number(req.headers["content-length"] ?? -1) });
      res.writeHead(202, { "Content-Type": "application/json", "Access-Control-Allow-Origin": origin });
      res.end(JSON.stringify({ id, status: "queued", progress: 0, position: 1 }));
    });
  });
  await new Promise((resolve) => uploadServer.listen(0, "127.0.0.1", resolve));
  const uploadPort = uploadServer.address().port;
  const recipe = {
    id: "import_smoke",
    language: "de",
    name: "Spaghetti mit Pesto",
    steps: ["Spaghetti kochen.", "Mit Pesto mischen."],
    otherIngredients: ["2 EL Pesto"],
    mealTypes: ["dinner"],
    cookMinutes: 15,
    tags: [],
    ingredients: [{ ingredientId: "spaghetti", amount: 100 }],
    source: { kind: "import", url: "https://www.instagram.com/reel/C8xYz12/", platform: "instagram" },
  };
  await context.route(`${fake}/**`, async (route) => {
    const request = route.request();
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": request.headers()["access-control-request-headers"] ?? "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    const { pathname } = new URL(request.url());
    if (pathname === "/api/health") return json(200, { ok: true, ai: { provider: "ollama", model: "test", state: "ready" }, ...(healthImport ? { import: healthImport } : {}) });
    if (pathname === "/api/recipes/import" && request.method() === "POST") {
      const body = request.postDataJSON();
      sent.push({ body, consent: request.headers()["x-ai-consent"] });
      // Wie der Server (9.4 Teil 2): YouTube-Video ohne lesbare Beschreibung bzw. eine Caption ohne Rezept.
      if (/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(body.url ?? "") && !body.caption && !body.frames?.length) {
        return json(422, { error: "social_caption_missing", platform: "youtube", title: "Linsen-Bolognese" });
      }
      if (body.url?.includes("tiktok.com") && !body.caption && !body.frames?.length) return json(422, { error: "analysis_not_a_recipe" });
      // Monatsdeckel für die KI-Kosten erreicht (Backlog-Punkt 9, Teil 3) – hier der für alle ohne Konto.
      if (body.url?.includes("/reel/BUDGET1/")) {
        return json(429, { error: "ai_budget_exceeded", scope: "anonymous", resetAt: "2027-01-01T00:00:00.000Z", retryAfter: 3600 });
      }
      return json(200, { recipe, author: null });
    }
    if (pathname === "/api/recipes/import/video" && request.method() === "POST") {
      const id = `00000000-0000-4000-8000-00000000000${videoJobs.created.length + 1}`;
      videoJobs.created.push({ id, body: request.postDataJSON(), consent: request.headers()["x-ai-consent"] });
      return json(201, { id, status: "uploading", progress: 0, maxBytes: healthImport?.video?.maxBytes });
    }
    const jobPath = pathname.match(/^\/api\/recipes\/import\/video\/([0-9a-f-]{36})$/);
    if (jobPath && request.method() === "PUT") return route.continue({ url: `http://127.0.0.1:${uploadPort}${pathname}` });
    if (jobPath && request.method() === "GET") {
      videoJobs.statusCalls++;
      const next = videoJobs.polls.length > 1 ? videoJobs.polls.shift() : videoJobs.polls[0];
      return json(200, { id: jobPath[1], ...next });
    }
    if (jobPath && request.method() === "DELETE") {
      videoJobs.cancelled.push(jobPath[1]);
      return route.fulfill({ status: 204, headers: cors });
    }
    unknown.push(`${request.method()} ${pathname}`);
    return json(404, { error: "not_found" });
  });

  const page = await context.newPage();
  page.on("pageerror", (e) => failures.push(`/recipe/import: ${e.message}`));
  // 404 des nachgestellten Servers für Schnittstellen, die er nicht nachbildet, sind erwartet (wie Direktlinks bei Pages),
  // ebenso die 422 und 429 des Imports, mit denen er Hinweise der App auslöst (unten).
  const fake404 = (m) =>
    (/status of 404/.test(m.text()) && (m.location().url ?? "").startsWith(fake)) ||
    (/status of 42[29]/.test(m.text()) && (m.location().url ?? "") === `${fake}/api/recipes/import`);
  page.on("console", (m) => m.type() === "error" && !fake404(m) && !expected404(m) && failures.push(`/recipe/import: ${m.text()}`));
  const linkField = page.getByLabel("Link zum Beitrag", { exact: true });
  const see = (text) => page.getByText(text, { exact: false }).first().waitFor({ timeout: 10_000 });
  const expectLink = async (expected, what) => {
    const value = await linkField.inputValue();
    if (value !== expected) throw new Error(`${what}: Feld zeigt „${value}“ statt „${expected}“`);
  };

  // Web-App-Manifest: „Teilen“ an die installierte Web-App (Android) landet im Import.
  const manifest = await (await page.request.get(`${site}/manifest.json`)).json();
  const target = manifest.share_target;
  if (target?.action !== `${base}/recipe/import` || target.method !== "GET" || target.params?.text !== "text" || target.params?.url !== "url") {
    throw new Error(`share_target im Manifest: ${JSON.stringify(target)}`);
  }

  // Geteilter Text mit Link (so schicken Instagram und TikTok unter Android): Link ohne „igsh“ im Feld.
  const shared = "Schau mal https://www.instagram.com/reel/C8xYz12/?igsh=MWQ1ZGUxMzBkMA== 😋";
  await page.goto(`${site}/recipe/import?title=Reel&text=${encodeURIComponent(shared)}`, { waitUntil: "networkidle" });
  await expectLink("https://www.instagram.com/reel/C8xYz12/", "Über „Teilen“");
  await see("✓ Link zu Instagram erkannt");
  if (await page.getByText("🚧 Bald verfügbar", { exact: true }).count()) throw new Error("„Bald verfügbar“, obwohl ein Server eingestellt ist");

  // Zwischenablage: TikTok-Text mit Tracking → nur der Link; Text ohne Link → Hinweis.
  await page.evaluate(() => navigator.clipboard.writeText("Check out @koch's video! #TikTok https://www.tiktok.com/@koch/video/7234567890?is_from_webapp=1&sender_device=pc"));
  await page.getByRole("button", { name: "📋 Einfügen", exact: true }).click();
  await see("✓ Link zu TikTok erkannt");
  await expectLink("https://www.tiktok.com/@koch/video/7234567890", "Aus der Zwischenablage");
  await page.evaluate(() => navigator.clipboard.writeText("Nudeln mit Pesto"));
  await page.getByRole("button", { name: "📋 Einfügen", exact: true }).click();
  await see("In der Zwischenablage ist kein Link.");

  // YouTube: Der ältere Server liest es nicht (Hinweis vorher statt Fehler danach) …
  await linkField.fill("https://youtu.be/abcDEF12345?si=xyz");
  await see("Links zu YouTube liest dein Server noch nicht");
  // … eine Website gar nicht …
  await linkField.fill("https://www.chefkoch.de/rezepte/123");
  await see("Diesen Link kann FoodTracker nicht lesen – nur Links zu Instagram, TikTok.");
  // … ein neuerer Server mit `import.platforms` schon.
  healthImport = { platforms: ["instagram", "tiktok", "youtube"] };
  await page.goto(`${site}/recipe/import?url=${encodeURIComponent("https://youtube.com/shorts/abcDEF12345?si=xyz&feature=share")}`, { waitUntil: "networkidle" });
  await see("✓ Link zu YouTube erkannt");
  await expectLink("https://youtube.com/shorts/abcDEF12345", "YouTube über „Teilen“");
  await linkField.fill("");
  await see("Funktioniert mit Links zu Instagram, TikTok, YouTube.");
  healthImport = undefined;

  // Eingefügter Text im Feld wird beim Verlassen auf den bereinigten Link gekürzt.
  await linkField.fill("Toll! https://www.instagram.com/reel/C8xYz12/?igsh=abc");
  await page.getByLabel("Beschreibung (optional)", { exact: true }).fill("200 g Spaghetti, 2 EL Pesto");
  await expectLink("https://www.instagram.com/reel/C8xYz12/", "Nach dem Verlassen des Felds");

  // Video-Datei im Browser: 6 Einzelbilder (expo-video-thumbnails gibt es dort nicht – <video> und <canvas>).
  const video = testVideo();
  let frames = 0;
  if (video) {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 10_000 }), page.getByText("🎬 Video auswählen", { exact: true }).click()]);
    await chooser.setFiles(video);
    await see(`✓ ${path.basename(video)} · 0:08 · 6 Bilder aus dem Video`);
    frames = 6;
  } else {
    console.log("Rezept-Import: ffmpeg fehlt – Video-Teil übersprungen.");
  }

  // Einwilligung, dann geht alles an den Server; das Rezept lässt sich speichern.
  await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
  await page.getByRole("button", { name: "Einverstanden", exact: true }).click();
  await see("Prüfe das Rezept und speichere es.");
  const body = sent[0]?.body;
  if (sent.length !== 1 || !sent[0].consent) throw new Error(`${sent.length} Anfragen, Einwilligung im Header: ${sent[0]?.consent}`);
  if (body.url !== "https://www.instagram.com/reel/C8xYz12/") throw new Error(`Link an den Server: ${body.url}`);
  if (body.caption !== "200 g Spaghetti, 2 EL Pesto" || !body.language?.startsWith("de")) throw new Error(`Beschreibung/Sprache: ${body.caption} / ${body.language}`);
  if (body.frames.length !== frames || body.frames.some((f) => f.mediaType !== "image/jpeg" || !f.data.startsWith("/9j/"))) {
    throw new Error(`${body.frames.length} statt ${frames} Einzelbilder (JPEG)`);
  }
  if (frames) {
    // Hochkant 360 × 640 bleibt so (kleiner als 1280 Pixel) – der Browser liest das Bild selbst.
    const size = await page.evaluate(
      (data) =>
        new Promise((resolve) => {
          const image = new Image();
          image.onload = () => resolve(`${image.naturalWidth}×${image.naturalHeight}`);
          image.onerror = () => resolve("unlesbar");
          image.src = `data:image/jpeg;base64,${data}`;
        }),
      body.frames[0].data,
    );
    if (size !== "360×640") throw new Error(`Einzelbild ${size} statt 360×640`);
  }
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await page.waitForURL((url) => url.pathname === `${base}/recipe/import_smoke`, { timeout: 10_000 });
  await see("Spaghetti mit Pesto");

  // Nur ein Link und der Server findet keine lesbare Beschreibung bzw. die KI kein Rezept darin (9.4 Teil 2): Die App
  // bittet um Caption oder Video – mit dem Titel, den der Server nennt. Die Einwilligung gilt schon.
  healthImport = { platforms: ["instagram", "tiktok", "youtube"] };
  await page.goto(`${site}/recipe/import`, { waitUntil: "networkidle" });
  await linkField.fill("https://youtu.be/abcDEF12345?si=xyz");
  await see("✓ Link zu YouTube erkannt");
  await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
  await see("„Linsen-Bolognese“ bei YouTube gefunden, aber ohne Beschreibung");
  await linkField.fill("https://www.tiktok.com/@koch/video/7234567890");
  await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
  await see("In der Beschreibung des Beitrags steht kein Rezept. Steht es nur im Video?");
  const linkOnly = sent.slice(1).map((s) => s.body.url);
  if (linkOnly.join(" ") !== "https://youtu.be/abcDEF12345 https://www.tiktok.com/@koch/video/7234567890") throw new Error(`Nur-Link-Anfragen: ${linkOnly.join(", ")}`);
  // KI-Budget ohne Konto aufgebraucht: Die App nennt den Tag, ab dem es wieder geht, und das Anmelden als Ausweg.
  await linkField.fill("https://www.instagram.com/reel/BUDGET1/");
  await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
  await see(
    "Das KI-Budget für die Nutzung ohne Konto ist für diesen Monat aufgebraucht. Mit einem Konto geht es gleich weiter (👤 Profil → Anmelden oder registrieren), sonst ab 1. Januar.",
  );
  healthImport = undefined;

  // Video-Import mit Ton (9.4 Teil 3): Meldet der Server `import.video`, lädt die App das Video hoch, zeigt die Schritte
  // der Auswertung und am Ende, was mit dem Ton war; „Abbrechen“ löscht den Auftrag; zu Große gehen als Einzelbilder.
  let videoChecks = "Video-Import übersprungen (ffmpeg fehlt)";
  if (video) {
    const pickVideo = async () => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 10_000 }), page.getByText("🎬 Video auswählen", { exact: true }).click()]);
      await chooser.setFiles(video);
    };
    const videoBytes = fs.statSync(video).size;
    healthImport = { platforms: ["instagram", "tiktok", "youtube"], video: { maxBytes: 90 * 1024 * 1024, maxSeconds: 600, transcription: false } };
    videoJobs.polls = [
      { status: "processing", progress: 0.08, step: "frames" },
      { status: "processing", progress: 0.6, step: "recipe" },
      { status: "done", progress: 1, recipe, author: null, transcript: "not_configured", frames: 6 },
    ];
    await page.goto(`${site}/recipe/import`, { waitUntil: "networkidle" });
    await see("(bis 90 MB und 10 Min.): Der Server wertet Bilder daraus aus");
    await linkField.fill("https://www.instagram.com/reel/C8xYz12/");
    await pickVideo();
    await see(`✓ ${path.basename(video)} · 0:08 · `);
    await see("Bilder werden auf dem Server ausgewertet");
    await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
    // Fassung 3 der Einwilligung: Wer nur Fassung 2 zugestimmt hat, wird neu gefragt (hier gilt schon Fassung 3).
    if (await page.getByRole("button", { name: "Einverstanden", exact: true }).count()) await page.getByRole("button", { name: "Einverstanden", exact: true }).click();
    await see("Die KI schreibt das Rezept …");
    await see("Prüfe das Rezept und speichere es.");
    await see("Ohne Ton ausgewertet – auf dem Server ist keine Spracherkennung eingerichtet. Das Rezept stammt aus 6 Bildern");
    const [job] = videoJobs.created;
    if (videoJobs.created.length !== 1 || job.consent !== "3") throw new Error(`Aufträge: ${videoJobs.created.length}, Einwilligung im Header: ${job?.consent}`);
    if (job.body.size !== videoBytes || Math.abs(job.body.durationMs - 8000) > 500 || job.body.url !== "https://www.instagram.com/reel/C8xYz12/" || !job.body.language?.startsWith("de")) {
      throw new Error(`Auftrag: ${JSON.stringify(job.body)}`);
    }
    const [upload] = videoJobs.uploads;
    if (videoJobs.uploads.length !== 1 || upload.id !== job.id || upload.type !== "video/webm" || upload.bytes !== videoBytes || upload.length !== videoBytes) {
      throw new Error(`Hochgeladen: ${JSON.stringify(videoJobs.uploads)} (Datei: ${videoBytes} Bytes)`);
    }
    if (videoJobs.statusCalls !== 3 || videoJobs.cancelled.length) throw new Error(`${videoJobs.statusCalls} Abfragen, abgebrochen: ${videoJobs.cancelled.join(", ")}`);

    // Abbrechen während der Auswertung: Der Auftrag wird auf dem Server gelöscht.
    videoJobs.polls = [{ status: "processing", progress: 0.3, step: "transcribe" }];
    await page.getByRole("button", { name: "Rezept erstellen", exact: true }).click();
    await see("Gesprochenes wird erkannt …");
    await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await see("Import abgebrochen.");
    const second = videoJobs.created[1]?.id;
    if (!second || videoJobs.cancelled.join(" ") !== second) throw new Error(`Abbrechen löschte ${videoJobs.cancelled.join(", ") || "nichts"} statt ${second}`);

    // Größer als der Server annimmt: Einzelbilder aus dem Video wie bei älteren Servern, mit Hinweis.
    healthImport = { platforms: ["instagram", "tiktok", "youtube"], video: { maxBytes: 1000, maxSeconds: 600, transcription: true } };
    await page.goto(`${site}/recipe/import`, { waitUntil: "networkidle" });
    await see("Der Server wertet Bilder und Ton aus und löscht das Video gleich danach.");
    await pickVideo();
    await see("6 Bilder aus dem Video");
    await see("Zu groß zum Hochladen (bis 0,1 MB) – die App schickt stattdessen 6 Bilder daraus, ohne Ton.");
    healthImport = undefined;
    videoChecks = "Video hochgeladen (Einwilligung Fassung 3, Größe, Dauer, Typ), Schritte und Hinweis zum Ton, Abbrechen löscht den Auftrag, zu große Videos als Einzelbilder";
  }
  uploadServer.close();
  await context.close();
  console.log(
    `Rezept-Import ok: Link über „Teilen“ und aus der Zwischenablage ohne Tracking, YouTube je nach Server, ${frames} Einzelbilder aus einer Video-Datei, Anfrage mit Einwilligung, Rezept gespeichert, Hinweise ohne lesbare Beschreibung bzw. ohne Rezept darin und bei aufgebrauchtem KI-Budget; ${videoChecks}${unknown.length ? ` (nicht nachgebildet: ${[...new Set(unknown)].join(", ")})` : ""}.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
