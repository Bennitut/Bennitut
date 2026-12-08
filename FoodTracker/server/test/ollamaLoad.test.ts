import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AI_CONSENT_HEADER, AI_CONSENT_VERSION } from "../src/ai/consent.js";
import { gpuShare, type FetchLike, type OllamaSettings } from "../src/ai/ollama.js";
import { Ai, aiSettingsFromEnv, type AiSettings } from "../src/ai/provider.js";
import { createRelayApp } from "../src/ai/relay.js";
import { translateRecipe } from "../src/ai/tasks.js";
import { AiError } from "../src/ai/types.js";
import { createApp } from "../src/app.js";
import { modelLoadedLine } from "../src/startInfo.js";

// Backlog V3.1 („The AI took too long“): Der erste Import mit Ollama brach nach 240 s ab, der zweite war in einer Minute
// fertig. Ollama lädt beim ersten Aufruf das Modell, und Benjamins Modell lag fast ganz im Arbeitsspeicher statt im
// Grafikspeicher (size_vram 0,4 GB). Hier: ein nachgebautes Ollama mit Zustand – das Modell ist erst nach dem Laden im
// Speicher, und eine Antwort auf ein nicht geladenes Modell lädt es erst, wie bei Ollama.

const MODEL = "gemma4:e4b";
/** Benjamins Laptop am 08.12.2026: 0,4 GB im Grafikspeicher (Gesamtgröße angenommen). */
const ON_CPU = { size: 7_600_000_000, vram: 406_700_686 };
/** Beispiel aus der Ollama-Doku zu /api/ps (gemma4, 8.0B, Q4_K_M): 19 %/81 % CPU/GPU. */
const ON_GPU = { size: 6_591_830_464, vram: 5_333_539_264 };

const OLLAMA: OllamaSettings = { url: "http://ollama.test:11434", model: MODEL, numCtx: 16384, timeoutMs: 100, loadTimeoutMs: 2000 };
const settings = (ollama: Partial<OllamaSettings> = {}): AiSettings => ({ hasAnthropicKey: false, ollama: { ...OLLAMA, ...ollama } });

const TEXT = { name: "Linsensuppe", steps: ["Linsen kochen"], otherIngredients: ["Salz"] };
const TRANSLATED = { name: "Lentil soup", steps: ["Cook the lentils"], otherIngredients: ["Salt"] };

/** Wartet `ms`, bricht wie `fetch` mit dem Grund des Signals ab (TimeoutError bei AbortSignal.timeout). */
const sleep = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });

interface Call {
  method: string;
  path: string;
  body?: Record<string, any>;
}

/**
 * Nachgebautes Ollama mit Arbeitsspeicher: GET /api/ps listet das Modell erst, wenn es geladen ist (mit der
 * Kontextlänge, mit der es geladen wurde); POST /api/generate ohne Prompt lädt es (`loadMs`); POST /api/chat lädt es
 * vorher selbst, falls nötig – auch mit anderer Kontextlänge, wie Ollama. `ps: false` = ältere Fassung bzw. ältere
 * Weiterleitung ohne /api/ps und /api/generate.
 */
function ollamaWithMemory({
  loadMs = 250,
  loadedWith = null as number | null,
  memory = ON_GPU,
  ps = true,
  load,
}: { loadMs?: number; loadedWith?: number | null; memory?: { size: number; vram: number }; ps?: boolean; load?: () => Response | Promise<Response> } = {}) {
  const calls: Call[] = [];
  let loaded = loadedWith;
  const loadModel = async (numCtx: number, signal?: AbortSignal | null) => {
    if (loaded === numCtx) return;
    loaded = null;
    await sleep(loadMs, signal);
    loaded = numCtx;
  };
  const fetchFn: FetchLike = async (url, init) => {
    const path = new URL(url).pathname;
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, any>) : undefined;
    calls.push({ method: init?.method ?? "GET", path, ...(body ? { body } : {}) });
    if (path === "/api/tags") return Response.json({ models: [{ name: MODEL, model: MODEL, size: 9_600_000_000 }] });
    if (!ps && (path === "/api/ps" || path === "/api/generate")) return new Response("404 page not found", { status: 404 });
    if (path === "/api/ps") {
      return Response.json({
        models:
          loaded === null
            ? []
            : [
                {
                  name: MODEL,
                  model: MODEL,
                  size: memory.size,
                  size_vram: memory.vram,
                  context_length: loaded,
                  digest: "c6eb396dbd5992bbe3f5cdb947e8bbc0ee413d7c17e2beaae69f5d569cf982eb",
                  details: { parent_model: "", format: "gguf", family: "gemma4", families: ["gemma4"], parameter_size: "8.0B", quantization_level: "Q4_K_M" },
                  expires_at: "2026-12-08T17:30:00.000000+09:00",
                },
              ],
      });
    }
    if (path === "/api/generate") {
      if (load) return load();
      await loadModel(body?.options?.num_ctx ?? 4096, init?.signal);
      return Response.json({ model: body?.model, created_at: "2026-12-08T08:00:00Z", response: "", done: true, done_reason: "load" });
    }
    if (path === "/api/chat") {
      await loadModel(body?.options?.num_ctx ?? 4096, init?.signal);
      return Response.json({
        model: MODEL,
        message: { role: "assistant", content: JSON.stringify(TRANSLATED) },
        done: true,
        done_reason: "stop",
        prompt_eval_count: 120,
        eval_count: 40,
      });
    }
    return new Response("404 page not found", { status: 404 });
  };
  const paths = () => calls.map((c) => `${c.method} ${c.path}`);
  /** Wie Ollama nach Ablauf von keep_alive: Das Modell ist wieder aus dem Speicher. */
  const unload = () => {
    loaded = null;
  };
  return { fetchFn, calls, paths, unload, loads: () => calls.filter((c) => c.path === "/api/generate") };
}

afterEach(() => vi.restoreAllMocks());
/** Serverfenster mitlesen statt ausgeben. */
const windowLines = () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => [...log.mock.calls, ...warn.mock.calls].map((args) => args.join(" ")).join("\n");
};

describe("Ollama: Modell laden vor der Antwort (V3.1)", () => {
  it("lädt das Modell mit eigenem Zeitlimit – das Zeitlimit für die Antwort gilt erst danach", async () => {
    windowLines();
    // Laden dauert 250 ms, die Antwort darf 100 ms dauern: Ohne eigenen Schritt fürs Laden liefe die Zeit ab.
    const ollama = ollamaWithMemory({ loadMs: 250 });
    expect(await translateRecipe(new Ai(settings(), ollama.fetchFn), TEXT, "en")).toEqual(TRANSLATED);
    expect(ollama.paths()).toEqual(["GET /api/tags", "GET /api/ps", "POST /api/generate", "GET /api/ps", "POST /api/chat"]);
    // Geladen wird wie in der Ollama-Doku („Load model“): nur das Modell, ohne Prompt – mit derselben Kontextlänge und
    // derselben Verweildauer wie die Anfragen, sonst lädt Ollama bei der ersten Anfrage noch einmal.
    expect(ollama.loads()[0]?.body).toEqual({ model: MODEL, keep_alive: "30m", options: { num_ctx: 16384 } });
  });

  it("lädt nicht noch einmal, wenn das Modell schon mit derselben Kontextlänge im Speicher ist", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadedWith: 16384 });
    expect(await translateRecipe(new Ai(settings(), ollama.fetchFn), TEXT, "en")).toEqual(TRANSLATED);
    expect(ollama.paths()).toEqual(["GET /api/tags", "GET /api/ps", "POST /api/chat"]);
  });

  it("lädt neu, wenn das Modell mit einer anderen Kontextlänge geladen ist (z. B. aus der Ollama-App)", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadedWith: 4096 });
    expect(await translateRecipe(new Ai(settings(), ollama.fetchFn), TEXT, "en")).toEqual(TRANSLATED);
    expect(ollama.loads().map((c) => c.body?.options)).toEqual([{ num_ctx: 16384 }]);
  });

  it("fragt ohne /api/ps (ältere Fassung oder Weiterleitung) direkt, wie bisher", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ ps: false, loadMs: 0 });
    expect(await translateRecipe(new Ai(settings(), ollama.fetchFn), TEXT, "en")).toEqual(TRANSLATED);
    expect(ollama.paths()).toEqual(["GET /api/tags", "GET /api/ps", "POST /api/chat"]);
  });

  it("lädt bei gleichzeitigen Anfragen nur einmal", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadMs: 100 });
    const ai = new Ai(settings({ timeoutMs: 1000 }), ollama.fetchFn);
    const results = await Promise.all([translateRecipe(ai, TEXT, "en"), translateRecipe(ai, { ...TEXT, name: "Kürbissuppe" }, "en")]);
    expect(results).toEqual([TRANSLATED, TRANSLATED]);
    expect(ollama.loads()).toHaveLength(1);
    expect(ollama.calls.filter((c) => c.path === "/api/chat")).toHaveLength(2);
  });

  it("nimmt OLLAMA_KEEP_ALIVE für Laden und Anfragen", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadMs: 0 });
    await translateRecipe(new Ai(settings({ keepAlive: "24h" }), ollama.fetchFn), TEXT, "en");
    expect(ollama.calls.filter((c) => c.method === "POST").map((c) => c.body?.keep_alive)).toEqual(["24h", "24h"]);
  });

  it("meldet ein Modell, das sich nicht in der Zeit laden lässt, als Zeitüberschreitung – ohne Anfrage an die KI", async () => {
    const lines = windowLines();
    const ollama = ollamaWithMemory({ loadMs: 500 });
    const err = await translateRecipe(new Ai(settings({ loadTimeoutMs: 50 }), ollama.fetchFn), TEXT, "en").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err).toMatchObject({ code: "timeout" });
    expect((err as AiError).message).toContain("nicht geladen");
    expect(ollama.calls.filter((c) => c.path === "/api/chat")).toHaveLength(0);
    expect(lines()).toContain("lädt gemma4:e4b");
  });

  it("gibt weiter, warum Ollama das Modell nicht lädt (z. B. zu wenig Arbeitsspeicher)", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ load: () => Response.json({ error: "model requires more system memory (7.6 GiB) than is available (5.1 GiB)" }, { status: 500 }) });
    const err = await translateRecipe(new Ai(settings(), ollama.fetchFn), TEXT, "en").catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "unavailable" });
    expect((err as AiError).message).toContain("more system memory");
  });
});

describe("Grafikkarte oder Prozessor (size_vram gegenüber size aus /api/ps)", () => {
  it("rechnet den Anteil im Grafikspeicher aus", () => {
    expect(gpuShare(ON_GPU)).toBeCloseTo(0.809, 3);
    expect(gpuShare(ON_CPU)).toBeCloseTo(0.0535, 3);
    expect(gpuShare({ size: 100, vram: 0 })).toBe(0);
    expect(gpuShare({ size: 100, vram: 100 })).toBe(1);
    // Mehr im Grafikspeicher als insgesamt bzw. gar keine Größe: unbekannt.
    expect(gpuShare({ size: 100, vram: 120 })).toBeNull();
    expect(gpuShare({ size: 0, vram: 0 })).toBeNull();
  });

  it("sagt im Serverfenster, wo das Modell rechnet – mit Hinweisen, wenn es der Prozessor ist", () => {
    const gpu = modelLoadedLine({ model: MODEL, seconds: 12.34, memory: ON_GPU, hints: true });
    expect(gpu).toBe("KI: gemma4:e4b ist geladen (nach 12,3 s) und rechnet auf der Grafikkarte (5,3 von 6,6 GB im Grafikspeicher).");
    expect(modelLoadedLine({ model: MODEL, seconds: 3, memory: { size: 100, vram: 100 }, hints: true })).toBe(
      "KI: gemma4:e4b ist geladen (nach 3 s) und rechnet ganz auf der Grafikkarte.",
    );
    const cpu = modelLoadedLine({ model: MODEL, seconds: 48.06, memory: ON_CPU, hints: true });
    expect(cpu.split("\n")[0]).toBe("KI: gemma4:e4b ist geladen (nach 48,1 s), rechnet aber größtenteils auf dem Prozessor: nur 0,4 von 7,6 GB im Grafikspeicher.");
    // Was Benjamin tun kann – nach der Ollama-Doku (FAQ, Windows, Hardware support).
    expect(cpu).toContain("ollama ps");
    expect(cpu).toContain("PROCESSOR");
    expect(cpu).toContain("winget upgrade Ollama.Ollama");
    expect(cpu).toContain("551.61");
    expect(cpu).toContain("%LOCALAPPDATA%\\Ollama\\server.log");
    expect(cpu).toContain("README");
    const none = modelLoadedLine({ model: MODEL, seconds: 5, memory: { size: 100, vram: 0 }, hints: false });
    expect(none).toBe("KI: gemma4:e4b ist geladen (nach 5 s), rechnet aber ganz auf dem Prozessor – Ollama nutzt keine Grafikkarte.");
    // Ohne Angaben aus /api/ps nur, dass es geladen ist.
    expect(modelLoadedLine({ model: MODEL, seconds: 7.5, memory: null, hints: true })).toBe("KI: gemma4:e4b ist geladen (nach 7,5 s).");
  });

  it("schreibt nach dem Laden ins Serverfenster, ob es auf dem Prozessor rechnet – die Hinweise nur beim ersten Mal", async () => {
    const lines = windowLines();
    const ollama = ollamaWithMemory({ loadMs: 0, memory: ON_CPU });
    const ai = new Ai(settings({ timeoutMs: 1000 }), ollama.fetchFn);
    await translateRecipe(ai, TEXT, "en");
    expect(lines()).toContain("größtenteils auf dem Prozessor");
    expect(lines().match(/winget upgrade Ollama\.Ollama/g)).toHaveLength(1);
    // Ollama entlädt das Modell (z. B. nach 30 Minuten), die nächste Anfrage lädt es neu: dieselbe Zeile, ohne Hinweise.
    ollama.unload();
    await translateRecipe(ai, TEXT, "en");
    expect(ollama.loads()).toHaveLength(2);
    expect(lines().match(/größtenteils auf dem Prozessor/g)).toHaveLength(2);
    expect(lines().match(/winget upgrade Ollama\.Ollama/g)).toHaveLength(1);
  });
});

describe("Vorladen und /api/ai/warmup (V3.1)", () => {
  const warmup = (app: ReturnType<typeof createApp>) =>
    app.request("/api/ai/warmup", { method: "POST", body: "{}", headers: { "Content-Type": "application/json", "X-Device-Id": "device-aaaaaaaa" } });

  it("lädt das Modell beim Start im Hintergrund vor und meldet Fehler nur im Fenster", async () => {
    const lines = windowLines();
    const ollama = ollamaWithMemory({ loadMs: 0 });
    await new Ai(settings(), ollama.fetchFn).preload();
    expect(ollama.loads()).toHaveLength(1);
    expect(lines()).toContain("KI: gemma4:e4b ist geladen");
    // Scheitert das Laden, wirft preload nicht (der Server läuft weiter), sondern schreibt es ins Fenster.
    const broken = ollamaWithMemory({ load: () => Response.json({ error: "out of memory" }, { status: 500 }) });
    await expect(new Ai(settings(), broken.fetchFn).preload()).resolves.toBeUndefined();
    expect(lines()).toContain("out of memory");
  });

  it("lädt über POST /api/ai/warmup – ohne Einwilligung, denn an die KI geht dabei nichts über Nutzer:innen", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadMs: 0 });
    const app = createApp({ ai: new Ai(settings(), ollama.fetchFn) });
    const res = await warmup(app);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(ollama.loads()).toHaveLength(1);
    expect(ollama.calls.filter((c) => c.path === "/api/chat")).toHaveLength(0);
    // Schon geladen: nichts zu tun.
    expect((await warmup(app)).status).toBe(200);
    expect(ollama.loads()).toHaveLength(1);
  });

  it("meldet bei /api/ai/warmup dieselben Fehler wie die KI-Funktionen", async () => {
    windowLines();
    const offline: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const none = await warmup(createApp({ ai: new Ai(settings(), offline) }));
    expect(none.status).toBe(503);
    expect(await none.json()).toEqual({ error: "ai_not_configured" });
    const slow = await warmup(createApp({ ai: new Ai(settings({ loadTimeoutMs: 20 }), ollamaWithMemory({ loadMs: 500 }).fetchFn) }));
    expect(slow.status).toBe(504);
    expect(await slow.json()).toEqual({ error: "ai_timeout" });
  });

  it("hat mit Claude nichts zu laden", async () => {
    const ollama = ollamaWithMemory();
    const res = await warmup(createApp({ ai: new Ai({ ...settings(), hasAnthropicKey: true }, ollama.fetchFn) }));
    expect(res.status).toBe(200);
    expect(ollama.calls).toHaveLength(0);
  });

  it("meldet in /api/health, ob das Modell geladen ist, ob es gerade lädt und wie viel im Grafikspeicher liegt", async () => {
    windowLines();
    const health = async (app: ReturnType<typeof createApp>) => ((await (await app.request("/api/health")).json()) as { ai: unknown }).ai;
    const ollama = ollamaWithMemory({ loadMs: 100, memory: ON_CPU });
    const ai = new Ai(settings(), ollama.fetchFn);
    const app = createApp({ ai });
    expect(await health(app)).toEqual({ provider: "ollama", model: MODEL, state: "ready", memory: { loaded: false, loading: false } });
    const loading = ai.preload();
    await sleep(20);
    expect(await health(app)).toEqual({ provider: "ollama", model: MODEL, state: "ready", memory: { loaded: false, loading: true } });
    await loading;
    expect(await health(app)).toEqual({
      provider: "ollama",
      model: MODEL,
      state: "ready",
      memory: { loaded: true, loading: false, size: ON_CPU.size, vram: ON_CPU.vram },
    });
    // Ältere Ollama-Fassung ohne /api/ps: keine Angabe statt einer falschen.
    expect(await health(createApp({ ai: new Ai(settings(), ollamaWithMemory({ ps: false }).fetchFn) }))).toEqual({ provider: "ollama", model: MODEL, state: "ready" });
  });
});

describe("Einstellungen für das Laden", () => {
  it("liest OLLAMA_KEEP_ALIVE wie Ollama: Dauer, Sekunden oder negativ für immer", () => {
    const keepAlive = (value?: string) => aiSettingsFromEnv(value === undefined ? {} : { OLLAMA_KEEP_ALIVE: value }).ollama.keepAlive;
    expect(keepAlive()).toBe("30m");
    expect(keepAlive(" 24h ")).toBe("24h");
    expect(keepAlive("1h30m")).toBe("1h30m");
    expect(keepAlive("3600")).toBe(3600);
    expect(keepAlive("-1")).toBe(-1);
    expect(keepAlive("0")).toBe(0);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(keepAlive("bald")).toBe("30m");
    expect(keepAlive("10 Minuten")).toBe("30m");
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("begrenzt OLLAMA_TIMEOUT_SECONDS auf 300 – so lange wartet die App", () => {
    expect(aiSettingsFromEnv({ OLLAMA_TIMEOUT_SECONDS: "900" }).ollama.timeoutMs).toBe(300_000);
    expect(aiSettingsFromEnv({ OLLAMA_TIMEOUT_SECONDS: "120" }).ollama.timeoutMs).toBe(120_000);
  });
});

describe("Weiterleitung zu Ollama: Laden und /api/ps (V3.1)", () => {
  const KEY = "k".repeat(43);
  const TARGET = "http://127.0.0.1:11434";

  it("lässt GET /api/ps und Laden über POST /api/generate durch, aber keine Antworten über /api/generate", async () => {
    const ollama = ollamaWithMemory({ loadMs: 0 });
    const upstream: FetchLike = (url, init) => ollama.fetchFn(url, init?.body instanceof ArrayBuffer ? { ...init, body: new TextDecoder().decode(init.body) } : init);
    const app = createRelayApp({ key: KEY, target: TARGET, fetchFn: upstream, log: () => {} });
    const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
    expect((await app.request("/api/ps", { headers })).status).toBe(200);
    const load = await app.request("/api/generate", { method: "POST", headers, body: JSON.stringify({ model: MODEL, keep_alive: "30m", options: { num_ctx: 16384 } }) });
    expect(load.status).toBe(200);
    for (const body of [{ model: MODEL, prompt: "Schreib ein Gedicht" }, { model: MODEL, images: ["AAAA"] }, { model: MODEL, raw: true, prompt: "x" }, { model: MODEL, system: "x" }]) {
      const res = await app.request("/api/generate", { method: "POST", headers, body: JSON.stringify(body) });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await app.request("/api/generate", { method: "POST", headers, body: "kein JSON" })).status).toBe(400);
    expect(ollama.paths()).toEqual(["GET /api/ps", "POST /api/generate"]);
  });

  it("lädt das Modell auch über die Weiterleitung und den Tunnel", async () => {
    windowLines();
    const ollama = ollamaWithMemory({ loadMs: 0 });
    const upstream: FetchLike = (url, init) => ollama.fetchFn(url, init?.body instanceof ArrayBuffer ? { ...init, body: new TextDecoder().decode(init.body) } : init);
    const app = createRelayApp({ key: KEY, target: TARGET, fetchFn: upstream, log: () => {} });
    const tunnel: FetchLike = async (url, init) => app.request(url.replace("https://beispiel.trycloudflare.com", ""), init);
    const ai = new Ai(settings({ url: "https://beispiel.trycloudflare.com", apiKey: KEY, timeoutMs: 1000 }), tunnel);
    const data = await ai.generate({ task: "translate", system: "Antworte als JSON.", text: "Suppe?", schema: z.object({ name: z.string() }) });
    expect(data).toMatchObject({ name: "Lentil soup" });
    expect(ollama.paths()).toEqual(["GET /api/tags", "GET /api/ps", "POST /api/generate", "GET /api/ps", "POST /api/chat"]);
  });
});

describe("Einwilligung bleibt Pflicht für echte KI-Anfragen", () => {
  it("lädt vor einer KI-Anfrage ohne Einwilligung nichts", async () => {
    const ollama = ollamaWithMemory({ loadMs: 0 });
    const app = createApp({ ai: new Ai(settings(), ollama.fetchFn) });
    const res = await app.request("/api/recipes/translate", {
      method: "POST",
      body: JSON.stringify({ text: TEXT, targetLanguage: "en" }),
      headers: { "Content-Type": "application/json", "X-Device-Id": "device-aaaaaaaa" },
    });
    expect(res.status).toBe(403);
    expect(ollama.loads()).toHaveLength(0);
    // Mit Einwilligung geht es durch (Header wie in der App).
    windowLines();
    const ok = await app.request("/api/recipes/translate", {
      method: "POST",
      body: JSON.stringify({ text: TEXT, targetLanguage: "en" }),
      headers: { "Content-Type": "application/json", "X-Device-Id": "device-aaaaaaaa", [AI_CONSENT_HEADER]: String(AI_CONSENT_VERSION) },
    });
    expect(ok.status).toBe(200);
  });
});
