import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_CONSENT_HEADER, VIDEO_IMPORT_CONSENT_VERSION } from "../src/ai/consent.js";
import { Ai, type AiSettings } from "../src/ai/provider.js";
import type { WhisperSettings } from "../src/ai/whisper.js";
import { createApp } from "../src/app.js";

// Rezept-Import aus einem hochgeladenen Video (9.4 Teil 3): Auftrag anlegen, Video hochladen, Status abfragen. Ollama,
// Whisper und das Internet sind nachgebaut; die Tests mit echter Auswertung brauchen ffmpeg (sonst übersprungen) und
// nehmen selbst erzeugte Videos (Testbild mit Sinuston bzw. ohne Ton).

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const OLLAMA = { url: "http://ollama.test:11434", model: "gemma4:e4b", numCtx: 16384, timeoutMs: 5000 };
const AI_SETTINGS: AiSettings = { hasAnthropicKey: false, ollama: OLLAMA };
const WHISPER: WhisperSettings = { url: "http://whisper.test:8080/inference", kind: "whisper.cpp", model: "whisper-1", timeoutMs: 5000 };
const DEVICE = "device-aaaaaaaa";
const PATH = "/api/recipes/import/video";
/** Anfang einer MP4-Datei. */
const MP4_HEAD = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0]);

const DRAFT = {
  isRecipe: true,
  recipe: {
    name: "Linsen-Bolognese",
    mealTypes: ["dinner"],
    cookMinutes: 30,
    servings: 2,
    ingredients: [{ ingredientId: "kartoffeln", amount: 400 }],
    otherIngredients: ["Salz"],
    steps: ["Linsen kochen"],
    tags: [],
  },
};

/** Nachgebautes Ollama: Modell da, antwortet mit `answer` und merkt sich die Anfragen. */
function fakeOllama(answer: unknown = DRAFT, online = true) {
  const chats: { messages: { content: string; images?: string[] }[] }[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    if (!online) throw new TypeError("fetch failed");
    if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: OLLAMA.model, model: OLLAMA.model }] });
    if (url.endsWith("/api/chat")) {
      chats.push(JSON.parse(String(init?.body)));
      return Response.json({ message: { role: "assistant", content: JSON.stringify(answer) }, done: true, done_reason: "stop" });
    }
    return new Response("not found", { status: 404 });
  };
  return { ai: new Ai(AI_SETTINGS, fetchFn), chats };
}

/** Nachgebauter Whisper-Server. */
function fakeWhisper(respond: () => Response = () => Response.json({ text: " Zuerst 200 Gramm rote Linsen kochen. [BLANK_AUDIO]" })) {
  const forms: FormData[] = [];
  const fetchFn = async (_url: string, init?: RequestInit) => {
    forms.push(init?.body as FormData);
    return respond();
  };
  return { fetchFn, forms };
}

/** Internet ohne Antwort (alles 404) – für Links zu Beiträgen. */
const noInternet = async () => new Response("not found", { status: 404 });

let tmp: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "foodtracker-import-test-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(tmp, { recursive: true, force: true });
});

function setup({
  ollama = fakeOllama(),
  whisper = fakeWhisper(),
  withWhisper = true,
  maxBytes = 50 * 1024 * 1024,
  maxSeconds = 600,
  video = true,
}: { ollama?: ReturnType<typeof fakeOllama>; whisper?: ReturnType<typeof fakeWhisper>; withWhisper?: boolean; maxBytes?: number; maxSeconds?: number; video?: boolean } = {}) {
  const app = createApp({
    ai: ollama.ai,
    social: { fetchFn: noInternet },
    video: video
      ? { tools: { ffmpeg: "ffmpeg", ffprobe: "ffprobe" }, whisper: withWhisper ? WHISPER : null, maxBytes, maxSeconds, tmpDir: tmp, whisperFetch: whisper.fetchFn }
      : null,
  });
  const headers = (extra: Record<string, string> = {}, device = DEVICE) => ({ "X-Device-Id": device, ...extra });
  const create = (body: object = { language: "de" }, consent: string | null = String(VIDEO_IMPORT_CONSENT_VERSION), device = DEVICE) =>
    app.request(PATH, {
      method: "POST",
      body: JSON.stringify(body),
      headers: headers({ "Content-Type": "application/json", ...(consent === null ? {} : { [AI_CONSENT_HEADER]: consent }) }, device),
    });
  const upload = (id: string, bytes: Uint8Array<ArrayBuffer>, extra: Record<string, string> = {}, device = DEVICE) =>
    app.request(`${PATH}/${id}`, { method: "PUT", body: bytes, headers: headers({ "Content-Type": "video/mp4", ...extra }, device) });
  const status = (id: string, device = DEVICE) => app.request(`${PATH}/${id}`, { headers: headers({}, device) });
  /** Fragt wie die App nach, bis der Auftrag fertig ist. */
  const finished = async (id: string) => {
    for (let i = 0; i < 400; i++) {
      const body = await (await status(id)).json();
      if (body.status === "done" || body.status === "failed") return body;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error("Auftrag wird nicht fertig");
  };
  return { app, ollama, whisper, create, upload, status, finished, headers };
}

describe("Video-Import: Auftrag anlegen", () => {
  it("ohne ffmpeg: kein Video-Import in /api/health, Anfragen mit 503", async () => {
    const { app, create } = setup({ video: false });
    const health = await (await app.request("/api/health")).json();
    expect(health.import).toEqual({ platforms: ["instagram", "tiktok", "youtube"] });
    const res = await create();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "video_import_unavailable" });
  });

  it("nennt in /api/health Grenzen und ob das Gesprochene erkannt wird", async () => {
    const withWhisper = await (await setup({ maxBytes: 90 * 1024 * 1024, maxSeconds: 600 }).app.request("/api/health")).json();
    expect(withWhisper.import.video).toEqual({ maxBytes: 90 * 1024 * 1024, maxSeconds: 600, transcription: true });
    const without = await (await setup({ withWhisper: false }).app.request("/api/health")).json();
    expect(without.import.video.transcription).toBe(false);
  });

  it("legt einen Auftrag an und nennt, wohin das Video soll", async () => {
    const { create } = setup({ maxBytes: 1234 });
    const res = await create({ language: "de", caption: "Linsen-Bolognese", size: 1000, durationMs: 30_000 });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({ id: expect.any(String), status: "uploading", progress: 0, maxBytes: 1234 });
  });

  it("verlangt die Einwilligung in Fassung 3 – eine ältere deckt Ton und Video nicht", async () => {
    const { create } = setup();
    for (const consent of [null, "2", "abc"]) {
      const res = await create({ language: "de" }, consent);
      expect(res.status, String(consent)).toBe(403);
      expect(await res.json()).toEqual({ error: "ai_consent_required" });
    }
  });

  it("ohne KI gleich 503, bevor ein Video hochgeladen wird", async () => {
    const res = await setup({ ollama: fakeOllama(DRAFT, false) }).create();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "ai_not_configured" });
  });

  it("lehnt angekündigt zu große oder zu lange Videos und unbekannte Links gleich ab", async () => {
    const { create } = setup({ maxBytes: 1000, maxSeconds: 60 });
    const big = await create({ language: "de", size: 1001 });
    expect(big.status).toBe(413);
    expect(await big.json()).toEqual({ error: "payload_too_large", maxBytes: 1000 });
    const long = await create({ language: "de", durationMs: 61_000 });
    expect(long.status).toBe(422);
    expect(await long.json()).toEqual({ error: "video_too_long", maxSeconds: 60 });
    const link = await create({ language: "de", url: "https://example.com/rezept" });
    expect(link.status).toBe(422);
    expect(await link.json()).toMatchObject({ error: "social_unsupported_url" });
  });

  it("höchstens zwei offene Aufträge je Gerät", async () => {
    const { create } = setup();
    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(201);
    const third = await create();
    expect(third.status).toBe(429);
    expect(await third.json()).toMatchObject({ error: "video_import_busy" });
    expect(third.headers.get("Retry-After")).toBeTruthy();
  });
});

describe("Video-Import: Hochladen", () => {
  it("lehnt anderes als Videos ab und zu Großes – angekündigt und ohne Content-Length", async () => {
    const { create, upload } = setup({ maxBytes: 100 });
    const id = async () => (await (await create()).json()).id as string;
    const text = await upload(await id(), new TextEncoder().encode("#EXTM3U\n#EXTINF:1.0,\n/etc/passwd\n"));
    expect(text.status).toBe(415);
    expect(await text.json()).toEqual({ error: "video_unsupported" });
    const typed = await upload(await id(), MP4_HEAD, { "Content-Type": "text/plain" });
    expect(typed.status).toBe(415);
    const big = new Uint8Array(150);
    big.set(MP4_HEAD);
    const announced = await upload(await id(), big, { "Content-Length": "150" });
    expect(announced.status).toBe(413);
    expect(await announced.json()).toEqual({ error: "payload_too_large", maxBytes: 100 });
    const streamed = await upload(await id(), big);
    expect(streamed.status).toBe(413);
    expect(readdirSync(tmp)).toEqual([]);
  });

  it("puffert große Videos nicht im Speicher: die allgemeine Grenze von 512 KB gilt hier nicht", async () => {
    const { create, upload, finished } = setup({ maxBytes: 2 * 1024 * 1024 });
    const { id } = await (await create()).json();
    const big = new Uint8Array(600 * 1024);
    big.set(MP4_HEAD);
    const res = await upload(id, big);
    expect(res.status).toBe(202);
    // Nur Nullen nach dem Anfang: ffprobe liest das nicht.
    expect(await finished(id)).toMatchObject({ status: "failed", error: "video_unreadable" });
    expect(readdirSync(tmp)).toEqual([]);
  });

  it("zeigt Aufträge nur dem Gerät, das sie angelegt hat, und bricht auf Wunsch ab", async () => {
    const { app, create, upload, status, headers } = setup();
    const { id } = await (await create()).json();
    expect((await status(id, "device-bbbbbbbb")).status).toBe(404);
    expect((await upload(id, MP4_HEAD, {}, "device-bbbbbbbb")).status).toBe(404);
    expect((await app.request(`${PATH}/${id}`, { method: "DELETE", headers: headers({}, "device-bbbbbbbb") })).status).toBe(404);
    expect((await app.request(`${PATH}/${id}`, { method: "DELETE", headers: headers() })).status).toBe(204);
    expect((await status(id)).status).toBe(404);
  });
});

describe.skipIf(!hasFfmpeg)("Video-Import mit ffmpeg", () => {
  let videos: string;
  const read = (name: string) => new Uint8Array(readFileSync(join(videos, name)));
  const ffmpeg = (args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);

  beforeAll(() => {
    videos = mkdtempSync(join(tmpdir(), "foodtracker-import-videos-"));
    ffmpeg(["-f", "lavfi", "-i", "testsrc=size=360x640:rate=25:duration=6", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", join(videos, "reel.mp4")]);
    ffmpeg(["-f", "lavfi", "-i", "testsrc=size=320x240:rate=25:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", join(videos, "stumm.mp4")]);
  });
  afterAll(() => rmSync(videos, { recursive: true, force: true }));

  it("macht aus einem Video mit Ton ein Rezept: Standbilder und Gesprochenes gehen an die KI, das Video ist danach weg", async () => {
    const { create, upload, finished, ollama, whisper } = setup();
    const { id } = await (await create({ language: "de", caption: "Meine Linsen-Bolognese" })).json();
    const res = await upload(id, read("reel.mp4"));
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ id, status: expect.stringMatching(/queued|processing/) });

    const done = await finished(id);
    expect(done).toMatchObject({ id, status: "done", progress: 1, transcript: "ok", frames: 6, author: null });
    expect(done.recipe).toMatchObject({ name: "Linsen-Bolognese", language: "de", source: { kind: "import", platform: "video" } });
    // Ein Standbild ist das Foto des Rezepts.
    expect(done.recipe.media.image.uri).toMatch(/^data:image\/jpeg;base64,/);

    // Whisper bekam den Ton als WAV und soll die Sprache erkennen.
    const audio = whisper.forms[0]!.get("file") as File;
    expect(new TextDecoder().decode((await audio.arrayBuffer()).slice(0, 4))).toBe("RIFF");
    expect(whisper.forms[0]!.get("language")).toBe("auto");
    // Die KI bekam Standbilder, Beschreibung und das Gesprochene (ohne Markierungen).
    const message = ollama.chats[0]!.messages[1]!;
    expect(message.images).toHaveLength(6);
    expect(message.content).toContain("Meine Linsen-Bolognese");
    expect(message.content).toContain("Zuerst 200 Gramm rote Linsen kochen.");
    expect(message.content).not.toContain("BLANK_AUDIO");
    expect(readdirSync(tmp)).toEqual([]);
  });

  it("ohne Tonspur oder ohne Whisper: nur Bilder und Beschreibung, das Ergebnis sagt es", async () => {
    const silent = setup();
    const a = (await (await silent.create()).json()).id;
    await silent.upload(a, read("stumm.mp4"));
    expect(await silent.finished(a)).toMatchObject({ status: "done", transcript: "no_audio", frames: 6 });
    expect(silent.whisper.forms).toHaveLength(0);

    const noWhisper = setup({ withWhisper: false });
    const b = (await (await noWhisper.create()).json()).id;
    await noWhisper.upload(b, read("reel.mp4"));
    expect(await noWhisper.finished(b)).toMatchObject({ status: "done", transcript: "not_configured" });
    expect(noWhisper.ollama.chats[0]!.messages[1]!.content).not.toContain("Gesprochen");
  });

  it("fällt Whisper aus, kommt das Rezept trotzdem aus den Bildern", async () => {
    const { create, upload, finished, ollama } = setup({ whisper: fakeWhisper(() => new Response("kaputt", { status: 500 })) });
    const { id } = await (await create()).json();
    await upload(id, read("reel.mp4"));
    expect(await finished(id)).toMatchObject({ status: "done", transcript: "failed" });
    expect(ollama.chats).toHaveLength(1);
  });

  it("findet die KI kein Rezept, endet der Auftrag mit analysis_not_a_recipe", async () => {
    const { create, upload, finished } = setup({ ollama: fakeOllama({ isRecipe: false, recipe: null }) });
    const { id } = await (await create()).json();
    await upload(id, read("reel.mp4"));
    expect(await finished(id)).toMatchObject({ status: "failed", error: "analysis_not_a_recipe" });
    expect(readdirSync(tmp)).toEqual([]);
  });

  it("zu lange Videos enden mit video_too_long und der Grenze – ohne KI-Anfrage", async () => {
    const { create, upload, finished, ollama } = setup({ maxSeconds: 3 });
    const { id } = await (await create()).json();
    await upload(id, read("reel.mp4"));
    expect(await finished(id)).toEqual({ id, status: "failed", progress: expect.any(Number), error: "video_too_long", maxSeconds: 3 });
    expect(ollama.chats).toHaveLength(0);
  });

  it("mit Link zum Beitrag: Quelle und Link landen im Rezept, auch wenn der Beitrag selbst nichts verrät", async () => {
    const { create, upload, finished } = setup();
    const { id } = await (await create({ language: "de", url: "https://www.instagram.com/reel/ABC123/?igsh=xyz" })).json();
    await upload(id, read("reel.mp4"));
    const done = await finished(id);
    expect(done.recipe.source).toEqual({ kind: "import", url: "https://www.instagram.com/reel/ABC123/", platform: "instagram" });
    expect(done.recipe.media.videos).toEqual([{ platform: "instagram", url: "https://www.instagram.com/reel/ABC123/" }]);
  });

  describe("„Abbrechen“ beendet auch KI und Spracherkennung (V0.3 Teil 5)", () => {
    /** Wartet, bis die Verbindung getrennt wird – wie eine KI bzw. ein Whisper-Server, der noch rechnet. */
    const untilDisconnected = (signal: AbortSignal) => new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

    it("während die KI das Rezept schreibt: Die Verbindung zu Ollama wird sofort getrennt", async () => {
      const signals: AbortSignal[] = [];
      const fetchFn = async (url: string, init?: RequestInit) => {
        if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: OLLAMA.model, model: OLLAMA.model }] });
        if (url.endsWith("/api/chat")) {
          signals.push(init!.signal!);
          return untilDisconnected(init!.signal!);
        }
        return new Response("not found", { status: 404 });
      };
      const { app, create, upload, status, headers } = setup({ ollama: { ai: new Ai(AI_SETTINGS, fetchFn), chats: [] } });
      const { id } = await (await create()).json();
      await upload(id, read("reel.mp4"));
      await vi.waitFor(() => expect(signals).toHaveLength(1), { timeout: 15_000, interval: 25 });
      expect(await (await status(id)).json()).toMatchObject({ status: "processing", step: "recipe" });

      expect((await app.request(`${PATH}/${id}`, { method: "DELETE", headers: headers() })).status).toBe(204);
      // Vorher lief die Anfrage bis zum Zeitlimit weiter (hier 5 s, sonst bis zu 300 s) – bei Claude kostete sie trotzdem.
      await vi.waitFor(() => expect(signals[0]!.aborted).toBe(true), { timeout: 1000, interval: 10 });
      await vi.waitFor(() => expect(readdirSync(tmp)).toEqual([]), { timeout: 2000 });
    });

    it("während der Spracherkennung: Whisper wird sofort getrennt, danach geht nichts mehr an die KI", async () => {
      const signals: AbortSignal[] = [];
      const whisper = {
        forms: [] as FormData[],
        fetchFn: async (_url: string, init?: RequestInit) => {
          signals.push(init!.signal!);
          return untilDisconnected(init!.signal!);
        },
      };
      const { app, create, upload, headers, ollama } = setup({ whisper });
      const { id } = await (await create()).json();
      await upload(id, read("reel.mp4"));
      await vi.waitFor(() => expect(signals).toHaveLength(1), { timeout: 15_000, interval: 25 });

      expect((await app.request(`${PATH}/${id}`, { method: "DELETE", headers: headers() })).status).toBe(204);
      await vi.waitFor(() => expect(signals[0]!.aborted).toBe(true), { timeout: 1000, interval: 10 });
      await vi.waitFor(() => expect(readdirSync(tmp)).toEqual([]), { timeout: 2000 });
      expect(ollama.chats).toHaveLength(0);
    });
  });
});
