import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AiBudget } from "../src/ai/budget.js";
import { claudeGenerate } from "../src/ai/claude.js";
import type { FetchLike } from "../src/ai/ollama.js";
import { Ai, type AiSettings } from "../src/ai/provider.js";
import { transcribe, type WhisperSettings } from "../src/ai/whisper.js";
import { openSqlite } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";

// Backlog V0.3 Teil 5: „Abbrechen“ beendet auch die laufende KI-Anfrage. Vorher beendete „Abbrechen“ beim Video-Import
// nur ffmpeg; die Anfrage an die KI lief weiter (bei Claude kostete sie trotzdem, bei Ollama rechnete die Grafikkarte
// weiter), ebenso die Spracherkennung. Jetzt geht das Signal bis zu Claude, Ollama und Whisper.

const MODEL = "gemma4:e4b";
const Answer = z.object({ ok: z.boolean() });
const ANSWER = { ok: true };
const request = (over: { signal?: AbortSignal; text?: string; task?: "plan" | "translate" } = {}) => ({
  task: over.task ?? ("plan" as const),
  schema: Answer,
  system: "Antworte mit ok.",
  text: over.text ?? "Bist du da?",
  ...(over.signal ? { signal: over.signal } : {}),
});

/** Wartet `ms`, bricht wie `fetch` mit dem Grund des Signals ab. */
const sleep = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

/**
 * Nachgebautes Ollama: Eine Antwort dauert `chatMs`, das Laden des Modells `loadMs` (0 = schon geladen). Merkt sich die
 * Signale der Anfragen an /api/chat – ein abgebrochenes Signal heißt: Die Verbindung ist zu, Ollama hört auf zu rechnen.
 */
function slowOllama({ chatMs = 10_000, loadMs = 0 }: { chatMs?: number; loadMs?: number } = {}) {
  const chats: AbortSignal[] = [];
  let loaded = loadMs === 0;
  let loads = 0;
  const fetchFn: FetchLike = async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/api/tags") return Response.json({ models: [{ name: MODEL, model: MODEL }] });
    if (path === "/api/ps") {
      return Response.json({ models: loaded ? [{ name: MODEL, model: MODEL, size: 100, size_vram: 100, context_length: 16384 }] : [] });
    }
    if (path === "/api/generate") {
      loads++;
      await sleep(loadMs, init?.signal);
      loaded = true;
      return Response.json({ model: MODEL, response: "", done: true, done_reason: "load" });
    }
    if (path === "/api/chat") {
      chats.push(init!.signal!);
      await sleep(chatMs, init?.signal);
      return Response.json({ model: MODEL, message: { role: "assistant", content: JSON.stringify(ANSWER) }, done: true, done_reason: "stop" });
    }
    return new Response("not found", { status: 404 });
  };
  return { fetchFn, chats, loads: () => loads };
}

const ollamaSettings = (over: Partial<AiSettings["ollama"]> = {}): AiSettings => ({
  hasAnthropicKey: false,
  ollama: { url: "http://ollama.test:11434", model: MODEL, numCtx: 16384, timeoutMs: 1000, loadTimeoutMs: 5000, ...over },
});

/**
 * Nachgebautes Claude, das antwortet, sobald `release()` kommt – oder mit dem Grund des Signals abbricht, wie das SDK.
 * Merkt sich die Signale, die bei Claude ankommen.
 */
function heldClaude() {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  const signals: (AbortSignal | undefined)[] = [];
  const fn = vi.fn(async (req: { signal?: AbortSignal }, model: string) => {
    signals.push(req.signal);
    await new Promise<void>((resolve, reject) => {
      if (req.signal?.aborted) return reject(req.signal.reason);
      req.signal?.addEventListener("abort", () => reject(req.signal!.reason), { once: true });
      void released.then(resolve);
    });
    return { data: structuredClone(ANSWER), usage: { inputTokens: 10, outputTokens: 5, model } };
  });
  return { fn, signals, release };
}

const claudeSettings = (over: Partial<AiSettings> = {}): AiSettings => ({
  hasAnthropicKey: true,
  ollama: ollamaSettings().ollama,
  ...over,
});
const noOllama: FetchLike = async () => {
  throw new Error("Ollama darf hier nicht gefragt werden");
};

async function budget() {
  const db = openSqlite(":memory:");
  await migrate(db);
  return new AiBudget({ totalUsd: 5, perAccountUsd: 1 }, db);
}

afterEach(() => vi.restoreAllMocks());
const quiet = () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => [...log.mock.calls, ...warn.mock.calls].map((args) => args.join(" ")).join("\n");
};

describe("Ollama: „Abbrechen“ beendet die Anfrage (V0.3 Teil 5)", () => {
  it("trennt die Verbindung zu Ollama – gemeldet wird der Abbruch, keine Zeitüberschreitung", async () => {
    const window = quiet();
    const ollama = slowOllama();
    const ai = new Ai(ollamaSettings(), ollama.fetchFn);
    const controller = new AbortController();
    const answer = ai.generate(request({ signal: controller.signal }));
    await vi.waitFor(() => expect(ollama.chats).toHaveLength(1));
    controller.abort();
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    // Ollama sieht die getrennte Verbindung und hört auf zu rechnen.
    expect(ollama.chats[0]!.aborted).toBe(true);
    expect(window()).toMatch(/KI Ollama \(gemma4:e4b\), KI-Wünsche im Plan: abgebrochen nach \d+\.\d s$/m);
  });

  it("wartet nicht weiter auf das Laden des Modells – das Laden läuft für die nächste Anfrage weiter", async () => {
    quiet();
    const ollama = slowOllama({ chatMs: 0, loadMs: 1500 });
    const ai = new Ai(ollamaSettings(), ollama.fetchFn);
    const controller = new AbortController();
    const answer = ai.generate(request({ signal: controller.signal }));
    await vi.waitFor(() => expect(ollama.loads()).toBe(1));
    const aborted = Date.now();
    controller.abort();
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    expect(Date.now() - aborted).toBeLessThan(750);
    expect(ollama.chats).toHaveLength(0);
    // Die nächste Anfrage wartet auf dasselbe Laden, statt neu zu laden.
    await expect(ai.generate(request())).resolves.toEqual(ANSWER);
    expect(ollama.loads()).toBe(1);
  });

  it("schickt nichts an die KI, wenn schon vorher abgebrochen wurde", async () => {
    quiet();
    const ollama = slowOllama({ chatMs: 0 });
    const ai = new Ai(ollamaSettings(), ollama.fetchFn);
    await expect(ai.generate(request({ signal: AbortSignal.abort() }))).rejects.toMatchObject({ name: "AbortError" });
    expect(ollama.chats).toHaveLength(0);
  });
});

describe("Claude: „Abbrechen“ beendet die Anfrage (V0.3 Teil 5)", () => {
  /** Nachgebaute Claude-API, die nie antwortet – merkt sich, ob die App bzw. der Server die Verbindung getrennt hat. */
  let api: Server;
  const requests: { path: string; closed: boolean }[] = [];
  beforeAll(async () => {
    api = createServer((req, res) => {
      const seen = { path: req.url ?? "", closed: false };
      requests.push(seen);
      req.resume();
      res.on("close", () => {
        seen.closed = true;
      });
    });
    await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-0000");
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(api.address() as AddressInfo).port}`);
  });
  afterAll(() => {
    api.closeAllConnections();
    api.close();
    vi.unstubAllEnvs();
  });

  it("gibt das Signal an die Claude-API weiter: Die Verbindung wird getrennt, gemeldet wird der Abbruch", async () => {
    const controller = new AbortController();
    const answer = claudeGenerate(request({ signal: controller.signal }), "claude-sonnet-5-5");
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]!.path).toMatch(/^\/v1\/messages/);
    controller.abort();
    const notAborted = new Promise((_, reject) => setTimeout(() => reject(new Error("nicht abgebrochen")), 1500));
    await expect(Promise.race([answer, notAborted])).rejects.toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(requests[0]!.closed).toBe(true));
  });

  it("zählt eine abgebrochene Anfrage zum Monatsdeckel – geschätzt wie eine vollständige Antwort", async () => {
    const window = quiet();
    const claude = heldClaude();
    const spending = await budget();
    const ai = new Ai(claudeSettings(), noOllama, claude.fn as never);
    const controller = new AbortController();
    // 3000 Zeichen Text (÷ 3 = 1000 Tokens) und zwei Bilder (je 2600) = 6200 Tokens rein, dazu 2000 Tokens Antwort.
    const answer = ai.billedTo({ budget: spending, account: "konto-1" }).generate({
      task: "plan",
      schema: Answer,
      system: "s".repeat(2000),
      text: "t".repeat(1000),
      images: [
        { data: "aGFsbG8=", mediaType: "image/jpeg" },
        { data: "d2VsdA==", mediaType: "image/jpeg" },
      ],
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(claude.fn).toHaveBeenCalledTimes(1));
    controller.abort();
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    // Sonnet 5.5: 6200 × 2 $ + 2000 × 10 $ je Million = 0,0124 $ + 0,02 $.
    const spent = await spending.spent();
    expect(spent.requests).toBe(1);
    expect(spent.usd).toBeCloseTo(0.0324, 6);
    expect(window()).toMatch(/KI-Wünsche im Plan: abgebrochen nach \d+\.\d s – gezählt wie eine vollständige Antwort: rund 0,032 \$ – diesen Monat 0,032 \$ von 5 \$/);
  });

  it("zählt nichts und fragt nicht, wenn schon vor dem Senden abgebrochen wurde", async () => {
    quiet();
    const claude = heldClaude();
    const spending = await budget();
    const ai = new Ai(claudeSettings(), noOllama, claude.fn as never);
    const answer = ai.billedTo({ budget: spending, account: null }).generate(request({ signal: AbortSignal.abort() }));
    await expect(answer).rejects.toMatchObject({ name: "AbortError" });
    expect(claude.fn).not.toHaveBeenCalled();
    expect((await spending.spent()).requests).toBe(0);
  });
});

describe("Gleiche Anfragen, die gemeinsam warten (Zwischenspeicher, V0.3 Teil 5)", () => {
  const cached = (): AiSettings => claudeSettings({ cache: { ttlMs: 60 * 60_000, maxEntries: 10 } });

  it("bricht die gemeinsame Anfrage nicht ab, solange noch jemand darauf wartet", async () => {
    const window = quiet();
    const claude = heldClaude();
    const ai = new Ai(cached(), noOllama, claude.fn as never);
    const first = new AbortController();
    const second = new AbortController();
    const a = ai.generate(request({ task: "translate", signal: first.signal }));
    await vi.waitFor(() => expect(claude.fn).toHaveBeenCalledTimes(1));
    const b = ai.generate(request({ task: "translate", signal: second.signal }));
    await vi.waitFor(() => expect(window()).toContain("dieselbe Anfrage läuft schon"));
    first.abort();
    await expect(a).rejects.toMatchObject({ name: "AbortError" });
    expect(claude.signals[0]!.aborted).toBe(false);
    claude.release();
    await expect(b).resolves.toEqual(ANSWER);
    expect(claude.fn).toHaveBeenCalledTimes(1);
  });

  it("bricht sie ab, sobald niemand mehr wartet – eine neue gleiche Anfrage fragt dann neu", async () => {
    const window = quiet();
    const claude = heldClaude();
    const ai = new Ai(cached(), noOllama, claude.fn as never);
    const first = new AbortController();
    const second = new AbortController();
    const a = ai.generate(request({ task: "translate", signal: first.signal }));
    await vi.waitFor(() => expect(claude.fn).toHaveBeenCalledTimes(1));
    const b = ai.generate(request({ task: "translate", signal: second.signal }));
    await vi.waitFor(() => expect(window()).toContain("dieselbe Anfrage läuft schon"));
    first.abort();
    await expect(a).rejects.toMatchObject({ name: "AbortError" });
    expect(claude.signals[0]!.aborted).toBe(false);
    second.abort();
    await expect(b).rejects.toMatchObject({ name: "AbortError" });
    expect(claude.signals[0]!.aborted).toBe(true);

    const c = ai.generate(request({ task: "translate" }));
    await vi.waitFor(() => expect(claude.fn).toHaveBeenCalledTimes(2));
    claude.release();
    await expect(c).resolves.toEqual(ANSWER);
  });
});

describe("Whisper: „Abbrechen“ beendet die Spracherkennung (V0.3 Teil 5)", () => {
  const WHISPER: WhisperSettings = { url: "http://whisper.test:8080/inference", kind: "whisper.cpp", model: "whisper-1", timeoutMs: 1000 };

  it("trennt die Verbindung – gemeldet wird der Abbruch, nicht „Whisper nicht erreichbar“", async () => {
    const signals: AbortSignal[] = [];
    const fetchFn = async (_url: string, init?: RequestInit) => {
      signals.push(init!.signal!);
      await sleep(10_000, init?.signal);
      return Response.json({ text: "Zuerst Linsen kochen." });
    };
    const controller = new AbortController();
    const text = transcribe(WHISPER, new Uint8Array([82, 73, 70, 70]), fetchFn, controller.signal);
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    controller.abort();
    await expect(text).rejects.toMatchObject({ name: "AbortError" });
    expect(signals[0]!.aborted).toBe(true);
  });
});
