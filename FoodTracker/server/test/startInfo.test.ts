import { describe, expect, it } from "vitest";
import { aiLine, contactLine, corsLine, deliveryLine, displayUrl, googleLine, lanAddresses, startupMessage, videoLine } from "../src/startInfo.js";

const OLLAMA = { url: "http://127.0.0.1:11434", model: "gemma4:e4b" };
const nic = (address: string, internal = false) => ({ address, family: "IPv4" as const, internal, netmask: "255.255.255.0", mac: "00:00:00:00:00:00", cidr: null });

describe("Startmeldung des Servers", () => {
  it("findet die WLAN-Adressen, private zuerst, ohne localhost und 169.254.x.x", () => {
    const interfaces = { lo: [nic("127.0.0.1", true)], wlan: [nic("192.168.1.23")], vpn: [nic("100.64.0.5")], kaputt: [nic("169.254.10.2")] };
    expect(lanAddresses(interfaces as never)).toEqual(["192.168.1.23", "100.64.0.5"]);
  });

  it("nennt die aktive KI und den nächsten Schritt", () => {
    expect(aiLine({ provider: "ollama", model: "gemma4:e4b", state: "ready" }, OLLAMA)).toContain("kostenlos");
    expect(aiLine({ provider: "ollama", model: "gemma4:e4b", state: "model_missing" }, OLLAMA)).toContain("ollama pull gemma4:e4b");
    expect(aiLine({ provider: "claude", model: "claude-opus-5-5", state: "ready" }, OLLAMA)).toContain("API-Guthaben");
    expect(aiLine({ provider: null, model: null, state: "not_configured" }, OLLAMA)).toContain("winget install Ollama.Ollama");
  });

  it("zeigt unter Windows die Firewall-Regel und einen Test fürs iPhone", () => {
    const text = startupMessage({ port: 3000, addresses: ["192.168.1.23"], ai: { provider: null, model: null, state: "not_configured" }, ollama: OLLAMA, envFile: null, platform: "win32" });
    expect(text).toContain("http://192.168.1.23:3000");
    expect(text).toContain("New-NetFirewallRule");
    expect(text).toContain("-LocalPort 3000,8081");
    expect(text).toContain("http://192.168.1.23:3000/api/health");
    expect(startupMessage({ port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" }, ollama: OLLAMA, envFile: null, platform: "linux" })).not.toContain("Firewall");
  });

  it("nennt, wo die Daten liegen", () => {
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    const text = startupMessage({ ...base, storage: "SQLite-Datei data/foodtracker.db", photos: "Ordner data/photos" });
    expect(text).toContain("Daten:               SQLite-Datei data/foodtracker.db");
    expect(text).toContain("Fotos:               Ordner data/photos");
    expect(startupMessage(base)).not.toContain("Daten:");
    expect(startupMessage(base)).not.toContain("Fotos:");
  });

  it("nennt den Platz für Fotos je Konto (PHOTO_QUOTA_MB)", () => {
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    const line = (photoQuotaBytes: number) => startupMessage({ ...base, photos: "Ordner data/photos", photoQuotaBytes }).split("\n").find((l) => l.includes("Fotos:"));
    expect(line(50 * 1024 * 1024)).toBe("  Fotos:               Ordner data/photos – je Konto höchstens 50 MB (PHOTO_QUOTA_MB)");
    expect(line(0)).toBe("  Fotos:               Ordner data/photos – ohne Grenze je Konto (PHOTO_QUOTA_MB=0)");
    expect(startupMessage({ ...base, photos: "Ordner data/photos" })).toContain("Fotos:               Ordner data/photos\n");
  });

  it("nennt, wie lange gleiche KI-Anfragen aus dem Zwischenspeicher kommen (AI_CACHE_HOURS)", () => {
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    const line = (aiCache: { ttlMs: number; maxEntries: number }) => startupMessage({ ...base, aiCache }).split("\n").find((l) => l.includes("KI-Zwischenspeicher:"));
    expect(line({ ttlMs: 24 * 3_600_000, maxEntries: 500 })).toMatch(/KI-Zwischenspeicher: gleiche Anfragen 24 Stunden lang .*höchstens 500 Antworten/);
    expect(line({ ttlMs: 1 * 3_600_000, maxEntries: 500 })).toContain(" 1 Stunde lang");
    expect(line({ ttlMs: 90 * 60_000, maxEntries: 50 })).toContain(" 1,5 Stunden lang");
    expect(line({ ttlMs: 0, maxEntries: 500 })).toContain("KI-Zwischenspeicher: aus (AI_CACHE_HOURS=0)");
    expect(startupMessage(base)).not.toContain("Zwischenspeicher");
  });

  it("nennt, welche Websites den Server aus dem Browser nutzen dürfen", () => {
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    expect(startupMessage({ ...base, corsOrigins: ["https://bennitut.github.io"] })).toContain(
      "Browser (CORS):      localhost und eigenes Netz, dazu https://bennitut.github.io",
    );
    expect(corsLine([])).toContain("weitere Websites mit CORS_ORIGINS");
    expect(corsLine(["https://bennitut.github.io", "https://www.example.org"])).toBe("localhost und eigenes Netz, dazu https://bennitut.github.io, https://www.example.org");
    expect(startupMessage(base)).not.toContain("CORS");
  });

  it("zeigt im Container den Port statt WLAN, Firewall und Test am iPhone", () => {
    const text = startupMessage({
      port: 10000,
      addresses: ["172.17.0.2"],
      ai: { provider: null, model: null, state: "not_configured" },
      ollama: OLLAMA,
      envFile: null,
      platform: "win32",
      mail: false,
      container: true,
    });
    expect(text).toContain("Im Container:        Port 10000");
    expect(text).toContain("docker run -p 10000:10000");
    expect(text).toContain("Einstellungen:       Umgebungsvariablen (alle erklärt in .env.example)");
    expect(text).toContain("SMTP_* als Umgebungsvariablen");
    expect(text).toContain("ANTHROPIC_API_KEY setzen");
    for (const laptop of ["Im WLAN", "172.17.0.2", "localhost:10000", "Firewall", "iPhone", "winget", "server/.env"]) expect(text).not.toContain(laptop);
  });

  it("nennt im Container, wo Ollama läuft – ohne Zugangsdaten aus OLLAMA_URL", () => {
    const remote = { url: "https://nutzer:geheim@ollama.example.org/pfad?key=geheim", model: "gemma4:e4b" };
    const ready = aiLine({ provider: "ollama", model: "gemma4:e4b", state: "ready" }, remote, true);
    expect(ready).toBe("KI: Ollama mit gemma4:e4b unter https://ollama.example.org – kostenlos.");
    expect(aiLine({ provider: "ollama", model: "gemma4:e4b", state: "unreachable" }, remote, true)).not.toContain("geheim");
    expect(aiLine({ provider: "ollama", model: "gemma4:e4b", state: "model_missing" }, remote, true)).toContain("auf dem Rechner mit Ollama ausführen");
    expect(aiLine({ provider: "claude", model: "claude-opus-5-5", state: "not_configured" }, remote, true)).toContain("Umgebungsvariable ANTHROPIC_API_KEY");
    expect(displayUrl("kein url")).toBe("(keine gültige Adresse)");
    expect(displayUrl("http://127.0.0.1:11434")).toBe("http://127.0.0.1:11434");
  });

  it("nennt, ob und wie der Server hochgeladene Videos auswertet", () => {
    const limits = { maxBytes: 90 * 1024 * 1024, maxSeconds: 600 };
    const whisper = { url: "http://127.0.0.1:8080/inference", kind: "whisper.cpp" as const, model: "whisper-1", timeoutMs: 300_000 };
    expect(videoLine({ tools: { ok: true, version: "8.0" }, whisper, ...limits })).toBe(
      "an (ffmpeg 8.0), Gesprochenes mit Whisper unter http://127.0.0.1:8080; Videos bis 90 MB und 10 Minuten",
    );
    const noWhisper = videoLine({ tools: { ok: true, version: "8.0" }, whisper: null, ...limits });
    expect(noWhisper).toContain("ohne Spracherkennung");
    expect(noWhisper).toContain("WHISPER_URL");
    // Gefunden im Ordner von winget statt im PATH (Vorrang V3.2): steht dabei, damit klar ist, welches ffmpeg läuft.
    expect(videoLine({ tools: { ok: true, version: "8.0.1", source: "winget" }, whisper, ...limits })).toBe(
      "an (ffmpeg 8.0.1 aus dem Ordner von winget), Gesprochenes mit Whisper unter http://127.0.0.1:8080; Videos bis 90 MB und 10 Minuten",
    );
    expect(videoLine({ tools: { ok: true, version: "8.0.1", source: "PATH" }, whisper, ...limits })).toMatch(/^an \(ffmpeg 8\.0\.1\), /);
    // Unter Windows der nächste Schritt (start-test.cmd installiert ffmpeg selbst), im Container der Hinweis aufs Image.
    expect(videoLine({ tools: { ok: false, problem: "ffmpeg nicht gefunden (weder im PATH noch im Ordner von winget)" }, whisper: null, ...limits })).toBe(
      "aus – ffmpeg nicht gefunden (weder im PATH noch im Ordner von winget). start-test.cmd installiert es beim nächsten Start; " +
        "von Hand: winget install --id Gyan.FFmpeg -e, dann den Server neu starten.",
    );
    // Ein falscher FFMPEG_PATH ist eine Einstellung, kein fehlendes ffmpeg – start-test.cmd installiert dann nichts.
    expect(videoLine({ tools: { ok: false, problem: "ffmpeg nicht gefunden unter FFMPEG_PATH=D:\\ffmpeg\\ffmpeg.exe", explicit: true }, whisper: null, ...limits })).toBe(
      "aus – ffmpeg nicht gefunden unter FFMPEG_PATH=D:\\ffmpeg\\ffmpeg.exe. FFMPEG_PATH in server/.env prüfen oder löschen, dann den Server neu starten.",
    );
    expect(videoLine({ tools: { ok: false, problem: "ffmpeg nicht gefunden (nicht im PATH)" }, whisper: null, ...limits }, true)).not.toContain("winget");
    expect(videoLine({ tools: "off", whisper: null, ...limits })).toBe("aus (VIDEO_MAX_MB=0)");
    // Die Adresse von Whisper ohne Zugangsdaten und Pfad.
    expect(videoLine({ tools: { ok: true, version: "8.0" }, whisper: { ...whisper, url: "https://stt.example.org/geheim?key=abc", kind: "openai" }, ...limits })).not.toContain("geheim");
    // In der Startmeldung als eigene Zeile, wenn angegeben.
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    expect(startupMessage({ ...base, video: { tools: "off", whisper: null, ...limits } })).toContain("Video-Import:        aus (VIDEO_MAX_MB=0)");
    expect(startupMessage(base)).not.toContain("Video-Import");
  });

  it("sagt, wohin Nachrichten aus dem Kontaktformular gehen – ohne die Adresse selbst", () => {
    expect(contactLine({ mail: true, address: true })).toBe("per E-Mail an CONTACT_EMAIL, danach auf dem Server gelöscht");
    expect(contactLine({ mail: false, address: true })).toBe("im Admin-Bereich der App – zum Weiterleiten an CONTACT_EMAIL fehlt SMTP_* in server/.env");
    expect(contactLine({ mail: true, address: false })).toBe("im Admin-Bereich der App – per E-Mail weiterleiten: CONTACT_EMAIL in server/.env");
    expect(contactLine({ mail: false, address: false })).toBe("im Admin-Bereich der App – per E-Mail weiterleiten: SMTP_* und CONTACT_EMAIL in server/.env");
    expect(contactLine({ mail: false, address: false }, true)).toBe("im Admin-Bereich der App – per E-Mail weiterleiten: SMTP_* und CONTACT_EMAIL als Umgebungsvariablen");
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    expect(startupMessage({ ...base, mail: true, contact: { address: true } })).toContain("Kontaktformular:     per E-Mail an CONTACT_EMAIL");
    expect(startupMessage(base)).not.toContain("Kontaktformular");
  });

  it("sagt, ob es einen Lieferdienst gibt – den Demo-Anbieter nur mit DELIVERY_DEMO=1 (Backlog V0.1 Teil 3)", () => {
    expect(deliveryLine([])).toBe("keiner – „Liefern lassen“ ist in der App ausgeblendet (Demo zum Testen: DELIVERY_DEMO=1 in server/.env)");
    expect(deliveryLine([], true)).toBe("keiner – „Liefern lassen“ ist in der App ausgeblendet (Demo zum Testen: DELIVERY_DEMO=1 als Umgebungsvariable)");
    expect(deliveryLine([{ id: "demo", name: "Demo-Lieferdienst" }])).toBe("Demo-Lieferdienst (DELIVERY_DEMO=1) – nur zum Testen, bestellt und liefert nichts wirklich");
    expect(deliveryLine([{ id: "laden", name: "Laden ums Eck" }])).toBe("Laden ums Eck");
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    expect(startupMessage({ ...base, delivery: [] })).toContain("Lieferdienst:        keiner");
    expect(startupMessage(base)).not.toContain("Lieferdienst");
  });

  it("sagt, ob „Mit Google anmelden“ eingerichtet ist, und verweist sonst auf die Anleitung (Backlog V3.3)", () => {
    const id = "123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com";
    expect(googleLine({ otherClientIds: [] })).toBe(
      "aus – für den Knopf im Browser GOOGLE_WEB_CLIENT_ID in server/.env eintragen (kostenlos, Anleitung: docs/GOOGLE-ANMELDUNG.md)",
    );
    expect(googleLine({ otherClientIds: [] }, true)).toContain("GOOGLE_WEB_CLIENT_ID als Umgebungsvariable");
    expect(googleLine({ webClientId: id, otherClientIds: [] })).toBe("an – im Browser über https oder http://localhost:8081, nicht in Expo Go");
    expect(googleLine({ otherClientIds: ["1-ios.apps.googleusercontent.com"] })).toContain("nur für eigene Builds (GOOGLE_CLIENT_IDS)");
    // Die Vorlage vor dem 09.12.2026 hatte die Client-ID „Webanwendung“ unter GOOGLE_CLIENT_IDS: Die Zeile sagt, wie es geht.
    expect(googleLine({ otherClientIds: ["1-web.apps.googleusercontent.com"] })).toBe(
      "nur für eigene Builds (GOOGLE_CLIENT_IDS) – für den Knopf im Browser die Client-ID „Webanwendung“ unter " +
        "GOOGLE_WEB_CLIENT_ID in server/.env eintragen (steht sie unter GOOGLE_CLIENT_IDS, genügt es, den Namen zu " +
        "ändern; docs/GOOGLE-ANMELDUNG.md)",
    );
    expect(googleLine({ otherClientIds: ["1-web.apps.googleusercontent.com"] }, true)).toContain("unter GOOGLE_WEB_CLIENT_ID als Umgebungsvariable eintragen");
    expect(googleLine({ webClientId: "meine-client-id", otherClientIds: [], problem: "format" })).toContain("sieht nicht wie eine Client-ID aus");
    // Clientschlüssel statt Client-ID: aus, mit dem nächsten Schritt – den Schlüssel selbst kennt die Zeile nicht.
    const secret = googleLine({ otherClientIds: [], problem: "secret" });
    expect(secret).toMatch(/^aus – in GOOGLE_WEB_CLIENT_ID steht der Clientschlüssel/);
    expect(secret).toContain(".apps.googleusercontent.com");
    const base = { port: 3000, addresses: [], ai: { provider: null, model: null, state: "not_configured" } as const, ollama: OLLAMA, envFile: null, platform: "linux" as const };
    expect(startupMessage({ ...base, google: { webClientId: id, otherClientIds: [] } })).toContain("  Google-Anmeldung:    an – im Browser");
    expect(startupMessage(base)).not.toContain("Google-Anmeldung");
  });
});
