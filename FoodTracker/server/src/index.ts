// Zuerst server/.env lesen, damit alle anderen Module die Einstellungen schon sehen.
import { ENV_FILE, envFileLoaded } from "./env.js";
import { tmpdir } from "node:os";
import { serve } from "@hono/node-server";
import { AiBudget, parseAiBudget } from "./ai/budget.js";
import { Ai, aiConfigProblem, aiSettingsFromEnv } from "./ai/provider.js";
import { whisperConfigProblem, whisperSettingsFromEnv } from "./ai/whisper.js";
import { createApp } from "./app.js";
import { parseGoogleClients } from "./auth/googleClients.js";
import { ContactStore, parseContactEmail } from "./contact/messages.js";
import { deliveryProvidersFromEnv } from "./delivery/providers.js";
import { normalizeOrigins } from "./http/cors.js";
import { parseTrustProxy } from "./http/proxy.js";
import { defaultRequestLimits, parseAiPerHour } from "./http/rateLimit.js";
import { redact } from "./log.js";
import { mailerFromEnv } from "./mail/mailer.js";
import { devLoginSetting, runtimeFromEnv } from "./runtime.js";
import { lanAddresses, startupMessage } from "./startInfo.js";
import { openDatabase, type Db } from "./storage/db.js";
import type { ImageStore } from "./storage/images.js";
import { importLegacyCommunity, importLegacyDiary, importLegacyFeedback, importLegacyOverrides, importLegacyUsers } from "./storage/legacy.js";
import { migrate } from "./storage/migrations.js";
import { imageStoreFromEnv, objectStorageHint } from "./storage/objectStorage.js";
import { photoQuotaFromEnv } from "./storage/photoQuota.js";
import { DEVICE_BACKUP_KEEP_MONTHS, FLAG_KEEP_MONTHS, purgeExpired } from "./storage/retention.js";
import { removeStaleVideoDirs } from "./video/jobs.js";
import { videoLimitsFromEnv } from "./video/settings.js";
import { findVideoTools } from "./video/tools.js";

/** Kommagetrennte Liste aus einer Umgebungsvariable. */
const list = (value: string | undefined) => (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);

const port = Number(process.env.PORT ?? 3000);
// Zum Testen auf dem eigenen Rechner oder als Server für andere (im Container: NODE_ENV=production, siehe runtime.ts).
const runtime = runtimeFromEnv();
const devLogin = devLoginSetting(process.env, runtime);
// Websites, die den Server aus dem Browser nutzen dürfen (CORS) – im Container standardmäßig die Web-Version auf
// GitHub Pages (Dockerfile). Einmal vereinheitlichen, damit Warnungen zu ungültigen Einträgen nur einmal kommen.
const corsOrigins = normalizeOrigins(list(process.env.CORS_ORIGINS));
// KI (ai/provider.ts): Lieber nicht starten, als einen Schlüssel für Ollama unverschlüsselt durchs Internet zu schicken.
const aiSettings = aiSettingsFromEnv();
const aiProblem = aiConfigProblem(aiSettings);
if (aiProblem) {
  console.error(`\nDie Einstellungen für die KI stimmen nicht: ${aiProblem}\n`);
  process.exit(1);
}
// Spracherkennung für den Video-Import (ai/whisper.ts): Lieber nicht starten, als einen Schlüssel unverschlüsselt zu schicken.
const whisper = whisperSettingsFromEnv();
const whisperProblem = whisper ? whisperConfigProblem(whisper) : null;
if (whisperProblem) {
  console.error(`\nDie Einstellungen für die Spracherkennung stimmen nicht: ${whisperProblem}\n`);
  process.exit(1);
}
// Rate-Limits (http/proxy.ts, http/rateLimit.ts): welchem Header die Adresse entnommen wird und wie viele KI-Anfragen
// pro Stunde gehen; der Monatsdeckel für die Kosten bei Claude (ai/budget.ts); dazu die Grenzen für Videos
// (video/settings.ts) und den Platz für Fotos je Konto (storage/photoQuota.ts). Unklare Werte lassen den Server nicht
// starten – lieber gar nicht als falsch geschützt.
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
const aiPerHour = parseAiPerHour(process.env.AI_REQUESTS_PER_HOUR);
const aiBudget = parseAiBudget(process.env);
const videoLimits = videoLimitsFromEnv();
const photoQuota = photoQuotaFromEnv();
// Kontaktformular (contact/messages.ts): Weiterleitung an CONTACT_EMAIL – eine vertippte Adresse lieber gleich melden.
const contactEmail = parseContactEmail(process.env.CONTACT_EMAIL);
for (const setting of [trustProxy, aiPerHour, aiBudget, videoLimits, photoQuota, contactEmail]) {
  if (!setting.ok) {
    console.error(`\n${setting.problem}\n`);
    process.exit(1);
  }
}
const trust = trustProxy.ok ? trustProxy.trust : false;
const perHour = aiPerHour.ok ? aiPerHour.perHour : 0;
const budgetSettings = aiBudget.ok ? aiBudget.budget : { totalUsd: 0, perAccountUsd: 0 };
const { maxBytes: videoMaxBytes, maxSeconds: videoMaxSeconds } = videoLimits.ok ? videoLimits : { maxBytes: 0, maxSeconds: 0 };
const photoQuotaBytes = photoQuota.ok ? photoQuota.bytes : 0;

// Rezept-Import aus hochgeladenen Videos (video/): nur, wenn ffmpeg und ffprobe laufen (FFMPEG_PATH, sonst PATH oder ein
// Ordner von winget, video/tools.ts); sonst schickt die App wie bisher Einzelbilder. Reste abgestürzter Aufträge im
// Ordner für temporäre Dateien wegräumen.
const videoCheck = videoMaxBytes > 0 ? await findVideoTools() : ("off" as const);
const video = videoCheck !== "off" && videoCheck.ok ? { tools: videoCheck.tools, whisper, maxBytes: videoMaxBytes, maxSeconds: videoMaxSeconds } : null;
if (video) {
  const stale = await removeStaleVideoDirs(tmpdir());
  if (stale > 0) console.log(`Video-Import: ${stale === 1 ? "einen liegen gebliebenen Ordner" : `${stale} liegen gebliebene Ordner`} eines früheren Laufs gelöscht.`);
}

// Datenbank (storage/db.ts): mit DATABASE_URL Postgres, sonst die SQLite-Datei. Lieber gar nicht starten als ohne
// Konten – die Meldung sagt, was zu tun ist (die Adresse selbst nie ausgeben, sie enthält das Passwort).
const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
let db: Db;
try {
  db = await openDatabase({ url: databaseUrl, file: process.env.DATABASE_FILE?.trim() || "data/foodtracker.db" });
  await migrate(db);
} catch (e) {
  const reason = (e as { code?: string }).code ? `${(e as Error).message} (${(e as { code?: string }).code})` : (e as Error).message;
  console.error(`\nDie Datenbank lässt sich nicht öffnen: ${redact(reason)}`);
  if (databaseUrl) console.error("Stimmt DATABASE_URL in server/.env? Ohne DATABASE_URL nimmt der Server eine Datei auf diesem Rechner.");
  console.error("");
  process.exit(1);
}

// Fotos (Galerie der Rezepte, Fotos geteilter und eigener Rezepte) als Dateien, in der Datenbank nur ihr Schlüssel: im
// Ordner PHOTOS_DIR oder – mit S3_* für Hoster ohne dauerhafte Dateien – in einem Objektspeicher (storage/objectStorage.ts).
// Beim Start einmal speichern, lesen und löschen: Falsche Schlüssel fallen sofort auf, nicht erst beim ersten Foto.
let images: ImageStore;
try {
  images = imageStoreFromEnv(process.env);
  await images.check?.();
} catch (e) {
  console.error(`\nDer Speicher für Fotos ist nicht bereit: ${redact((e as Error).message)}`);
  const hint = objectStorageHint(e) ?? ((e as NodeJS.ErrnoException).code ? "Darf der Server in den Ordner für Fotos (PHOTOS_DIR, Standard data/photos) schreiben?" : null);
  if (hint) console.error(hint);
  console.error("");
  await db.close();
  process.exit(1);
}
const photosAt = images.description.replace(/^Ordner /, "");

// Einmaliger Umzug aus den JSON-Dateien älterer Fassungen (storage/legacy.ts): Konten, Sicherung der
// Ernährungshistorie, Community-Rezepte, Fotos mit Sternen und Meldungen, Admin-Änderungen an Katalogrezepten.
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const usersFile = process.env.USERS_FILE?.trim() || "data/users.json";
try {
  const moved = await importLegacyUsers(db, usersFile);
  if (moved) {
    console.log(
      `Konten aus ${usersFile} in die Datenbank übernommen: ${n(moved.users, "Konto", "Konten")}, ` +
        `${n(moved.sessions, "Anmeldung bleibt", "Anmeldungen bleiben")} gültig` +
        `${moved.skipped ? ` (${n(moved.skipped, "Eintrag", "Einträge")} gab es schon oder war unlesbar)` : ""}. Die alte Datei ist gelöscht.`,
    );
  }
} catch (e) {
  console.error(`Konten aus ${usersFile} konnten nicht übernommen werden (${redact((e as Error).message)}). Die Datei bleibt liegen.`);
}
const diaryDir = process.env.DIARY_DIR?.trim() || "data/diary";
try {
  const moved = await importLegacyDiary(db, diaryDir);
  if (moved?.owners) {
    console.log(
      `Sicherung der Ernährungshistorie aus ${diaryDir} in die Datenbank übernommen: ${n(moved.owners, "Konto bzw. Gerät", "Konten bzw. Geräte")} ` +
        `mit ${n(moved.records, "Eintrag", "Einträgen")} (samt Löschmarken). Die alten Dateien sind gelöscht.`,
    );
  }
  if (moved?.unreadable) console.error(`${n(moved.unreadable, "Datei", "Dateien")} in ${diaryDir} unlesbar – bleiben liegen und werden nicht übernommen.`);
} catch (e) {
  console.error(`Sicherung der Ernährungshistorie aus ${diaryDir} konnte nicht übernommen werden (${redact((e as Error).message)}). Die Dateien bleiben liegen.`);
}
const skipped = (count: number) => (count ? ` (${n(count, "Eintrag", "Einträge")} gab es schon oder war unlesbar)` : "");
const communityFile = process.env.COMMUNITY_FILE?.trim() || "data/community.json";
try {
  const moved = await importLegacyCommunity(db, images, communityFile);
  if (moved) {
    console.log(
      `Community-Rezepte aus ${communityFile} in die Datenbank übernommen: ${n(moved.recipes, "Rezept", "Rezepte")} mit ` +
        `${n(moved.likes, "Favorit", "Favoriten")}, ${n(moved.images, "Foto", "Fotos")} jetzt als Datei in ${photosAt}${skipped(moved.skipped)}. Die alte Datei ist gelöscht.`,
    );
  }
} catch (e) {
  console.error(`Community-Rezepte aus ${communityFile} konnten nicht übernommen werden (${redact((e as Error).message)}). Die Datei bleibt liegen.`);
}
const feedbackFile = process.env.FEEDBACK_FILE?.trim() || "data/feedback.json";
try {
  const moved = await importLegacyFeedback(db, images, feedbackFile);
  if (moved) {
    console.log(
      `Fotos, Sterne und Meldungen aus ${feedbackFile} in die Datenbank übernommen: ${n(moved.photos, "Foto", "Fotos")} (jetzt als Datei in ` +
        `${photosAt}), ${n(moved.ratings, "Bewertung", "Bewertungen")}, ${n(moved.flags, "Meldung", "Meldungen")}${skipped(moved.skipped)}. Die alte Datei ist gelöscht.`,
    );
  }
} catch (e) {
  console.error(`Fotos, Sterne und Meldungen aus ${feedbackFile} konnten nicht übernommen werden (${redact((e as Error).message)}). Die Datei bleibt liegen.`);
}
const overridesFile = process.env.OVERRIDES_FILE?.trim() || "data/recipe-overrides.json";
try {
  const moved = await importLegacyOverrides(db, overridesFile);
  if (moved) {
    console.log(
      `Admin-Änderungen an Katalogrezepten aus ${overridesFile} in die Datenbank übernommen: ${n(moved.recipes, "Rezept", "Rezepte")}${skipped(moved.skipped)}. Die alte Datei ist gelöscht.`,
    );
  }
} catch (e) {
  console.error(`Admin-Änderungen aus ${overridesFile} konnten nicht übernommen werden (${redact((e as Error).message)}). Die Datei bleibt liegen.`);
}

// Nachrichten aus dem Kontaktformular, die älter als CONTACT_KEEP_DAYS sind, löschen – beim Start und einmal am Tag
// (sonst nur, wenn jemand schreibt oder der Admin-Bereich sie abruft).
const contactStore = new ContactStore(db);
const purgeContacts = () =>
  contactStore.purge().catch((e: Error) => console.error(`Alte Nachrichten aus dem Kontaktformular nicht gelöscht (${redact(e.message)}).`));
await purgeContacts();
setInterval(purgeContacts, 24 * 60 * 60_000).unref();

// Gezählte KI-Kosten je Konto und ohne Konto nach dem Ende des Folgemonats löschen (ai/budget.ts) – beim Start und einmal
// am Tag, auch wenn niemand Claude fragt (so steht es in der Datenschutzerklärung, B3).
const spending = new AiBudget(budgetSettings, db);
const purgeSpending = () =>
  spending.purgeOld().catch((e: Error) => console.error(`Alte Zählung der KI-Kosten nicht gelöscht (${redact(e.message)}).`));
await purgeSpending();
setInterval(purgeSpending, 24 * 60 * 60_000).unref();

// Speicherfristen (storage/retention.ts, Datenschutzerklärung B4 und B5): die Sicherung des Tagebuchs und die
// Einwilligungen von Geräten ohne Konto nach 12 Monaten ohne Anfrage, Meldungen nach 12 Monaten – beim Start und einmal
// am Tag.
const purgeExpiredData = () =>
  purgeExpired(db)
    .then(({ devices, flags }) => {
      const parts = [
        ...(devices
          ? [`Sicherung des Tagebuchs bzw. Einwilligungen von ${n(devices, "Gerät", "Geräten")} ohne Konto (${DEVICE_BACKUP_KEEP_MONTHS} Monate ohne Anfrage)`]
          : []),
        ...(flags ? [`${n(flags, "Meldung", "Meldungen")} älter als ${FLAG_KEEP_MONTHS} Monate`] : []),
      ];
      if (parts.length) console.log(`Speicherfristen: gelöscht – ${parts.join(", ")}.`);
    })
    .catch((e: Error) => console.error(`Speicherfristen: nichts gelöscht (${redact(e.message)}).`));
await purgeExpiredData();
setInterval(purgeExpiredData, 24 * 60 * 60_000).unref();

const ai = new Ai(aiSettings);
const mailer = mailerFromEnv();
// Den Clientschlüssel statt der Client-ID nimmt der Server nicht an – die App bekäme ihn (auth/googleClients.ts).
const google = parseGoogleClients(process.env.GOOGLE_WEB_CLIENT_ID, process.env.GOOGLE_CLIENT_IDS);
// „Liefern lassen“ nur mit einem Anbieter – einen echten gibt es noch nicht, den Demo-Anbieter nur mit DELIVERY_DEMO=1.
const delivery = deliveryProvidersFromEnv();
const app = createApp({
  db,
  images,
  auth: {
    appleAudiences: list(process.env.APPLE_BUNDLE_IDS ?? "host.exp.Exponent"),
    googleAudiences: google.otherClientIds,
    googleWebClientId: google.webClientId,
    adminEmails: list(process.env.ADMIN_EMAILS),
    allowDevLogin: devLogin.allowed,
  },
  ai,
  corsOrigins,
  mailer,
  contactEmail: contactEmail.ok ? contactEmail.email : null,
  trustProxy: trust,
  limits: defaultRequestLimits(perHour),
  aiBudget: budgetSettings,
  video,
  delivery,
  photoQuotaBytes,
});
const server = serve({ fetch: app.fetch, port }, async () => {
  const status = await ai.status();
  // Den Monatsdeckel nennt die Startmeldung nur, wenn Claude die KI ist – Ollama kostet nichts.
  const spent = status.provider === "claude" ? await spending.spent().catch(() => null) : null;
  console.log(
    startupMessage({
      port,
      addresses: runtime.container ? [] : lanAddresses(),
      ai: status,
      ollama: ai.settings.ollama,
      envFile: envFileLoaded ? ENV_FILE : null,
      platform: process.platform,
      mail: mailer !== null,
      contact: { address: contactEmail.ok && contactEmail.email !== null },
      google,
      storage: db.description,
      photos: images.description,
      photoQuotaBytes,
      corsOrigins,
      container: runtime.container,
      limits: { trustProxy: trust, aiPerHour: perHour },
      ...(ai.settings.cache ? { aiCache: ai.settings.cache } : {}),
      ...(spent ? { aiBudget: { settings: budgetSettings, spent } } : {}),
      video: { tools: videoCheck, whisper, maxBytes: videoMaxBytes, maxSeconds: videoMaxSeconds },
      delivery,
    }),
  );
  if (devLogin.allowed) {
    console.log(
      "\n  Achtung: ALLOW_DEV_LOGIN=1 – Anmeldung nur mit Namen, nur zum Testen im eigenen WLAN. Über einen Tunnel oder Proxy\n" +
        "  (Anfragen aus dem Internet) lehnt der Server ihn ab; für einen Tunnel die Zeile in server/.env trotzdem löschen.",
    );
  }
  if (devLogin.ignored) {
    console.warn(
      "\n  ALLOW_DEV_LOGIN=1 gilt hier nicht: NODE_ENV=production heißt Server für andere, und dort könnte sich damit jede:r\n" +
        "  unter jedem Namen anmelden. Anmelden geht mit E-Mail und Passwort, Apple oder Google.",
    );
  }
  console.log("");
  // Ollama: Modell im Hintergrund vorladen, damit schon die erste KI-Anfrage nicht aufs Laden warten muss – das Fenster
  // meldet, wann es bereit ist und ob es auf der Grafikkarte rechnet (Backlog V3.1).
  if (status.provider === "ollama" && status.state === "ready") void ai.preload();
});
server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code !== "EADDRINUSE") throw err;
  console.error(`\nPort ${port} ist schon belegt – läuft der FoodTracker-Server schon in einem anderen Fenster? Das andere Fenster schließen und neu starten.\n`);
  process.exit(1);
});

// Beim Beenden (Strg+C, Fenster schließen, Hoster stoppt den Dienst) die Datenbank sauber schließen – laufende
// Transaktionen werden noch fertig. Nach drei Sekunden auf jeden Fall beenden.
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  server.close();
  setTimeout(() => process.exit(0), 3000).unref();
  db.close().finally(() => process.exit(0));
};
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, stop);
