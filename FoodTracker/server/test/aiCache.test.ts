import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { AiCache, aiCacheSettingsFromEnv } from "../src/ai/cache.js";
import { AI_CONSENT_HEADER, AI_CONSENT_VERSION } from "../src/ai/consent.js";
import type { AiTask } from "../src/ai/models.js";
import type { FetchLike } from "../src/ai/ollama.js";
import { Ai, aiSettingsFromEnv, type AiSettings } from "../src/ai/provider.js";
import { analyzeMealPhoto, generateRecipes, translateRecipe } from "../src/ai/tasks.js";
import { AiError } from "../src/ai/types.js";

// Backlog-Punkt 9, Teil 2: Gleiche Anfragen gehen nur einmal an die KI (Kosten bei Claude, Wartezeit bei Ollama).

const HOUR = 60 * 60_000;
const OLLAMA = { url: "http://ollama.test:11434", model: "gemma4:e4b", numCtx: 16384, timeoutMs: 5000 };
const CACHE = { ttlMs: 24 * HOUR, maxEntries: 500 };
const settings = (over: Partial<AiSettings> = {}): AiSettings => ({ hasAnthropicKey: true, ollama: OLLAMA, cache: CACHE, ...over });
const noOllama: FetchLike = async () => {
  throw new Error("Ollama darf hier nicht gefragt werden");
};

const TEXT = { name: "Linsensuppe", steps: ["Linsen kochen"], otherIngredients: ["Salz"] };
const TRANSLATED = { name: "Lentil soup", steps: ["Cook the lentils"], otherIngredients: ["Salt"] };
const MEAL = {
  description: "Linsensuppe",
  items: [{ name: "Linsen", estimatedGrams: 200, nutrients: { kcal: 230, protein: 18, carbs: 40, fat: 1 } }],
  total: { kcal: 230, protein: 18, carbs: 40, fat: 1 },
  confidence: "mittel" as const,
  notes: "",
};
const PHOTO = { data: "aGFsbG8=", mediaType: "image/jpeg" as const };
const OTHER_PHOTO = { data: "d2VsdA==", mediaType: "image/jpeg" as const };
const ANSWERS: Record<AiTask, unknown> = {
  photo: MEAL,
  receipt: { store: null, date: null, currency: null, items: [], total: null },
  import: { isRecipe: false, recipe: null },
  plan: { recipes: [] },
  improve: { name: "Linsensuppe", steps: ["Linsen weich kochen"], otherIngredients: ["Salz"], changes: [], remainingIssues: [] },
  translate: TRANSLATED,
};

/** Nachgebautes Claude: zählt die Anfragen und antwortet je Funktion mit einer frischen Kopie der festen Antwort. */
const fakeClaude = () =>
  vi.fn(async (req: { task: AiTask }, _model: string) => ({ data: structuredClone(ANSWERS[req.task]), usage: { inputTokens: 10, outputTokens: 5 } }));

const quiet = () => vi.spyOn(console, "log").mockImplementation(() => {});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("KI-Zwischenspeicher für gleiche Anfragen", () => {
  it("fragt die KI bei derselben Anfrage nur einmal und gibt beide Male dieselbe Antwort", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(settings(), noOllama, claude as never);
    expect(await translateRecipe(ai, TEXT, "en")).toEqual(TRANSLATED);
    expect(await translateRecipe(ai, TEXT, "en")).toEqual(TRANSLATED);
    expect(claude).toHaveBeenCalledTimes(1);
  });

  it("fragt neu, sobald sich die Anfrage unterscheidet – andere Zielsprache, anderer Text oder anderes Foto", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(settings(), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    await translateRecipe(ai, TEXT, "fr");
    await translateRecipe(ai, { ...TEXT, steps: ["Linsen 20 Minuten kochen"] }, "en");
    await analyzeMealPhoto(ai, PHOTO, "de");
    await analyzeMealPhoto(ai, OTHER_PHOTO, "de");
    expect(claude).toHaveBeenCalledTimes(5);
    // Dieselben Anfragen noch einmal: alle aus dem Zwischenspeicher.
    await translateRecipe(ai, TEXT, "fr");
    await analyzeMealPhoto(ai, PHOTO, "de");
    expect(claude).toHaveBeenCalledTimes(5);
  });

  it("fragt bei KI-Wünschen im Plan jedes Mal neu – ein neuer Plan soll neue Vorschläge bringen", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(settings(), noOllama, claude as never);
    await generateRecipes(ai, "mehr Eiweiß", 8, "de");
    await generateRecipes(ai, "mehr Eiweiß", 8, "de");
    expect(claude).toHaveBeenCalledTimes(2);
  });

  it("merkt sich keine Fehler: nach einem Ausfall geht dieselbe Anfrage wieder an die KI", async () => {
    quiet();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const claude = fakeClaude();
    claude.mockRejectedValueOnce(new AiError("unavailable", "Claude: überlastet"));
    const ai = new Ai(settings(), noOllama, claude as never);
    await expect(translateRecipe(ai, TEXT, "en")).rejects.toMatchObject({ code: "unavailable" });
    expect(await translateRecipe(ai, TEXT, "en")).toEqual(TRANSLATED);
    expect(await translateRecipe(ai, TEXT, "en")).toEqual(TRANSLATED);
    expect(claude).toHaveBeenCalledTimes(2);
  });

  it("schickt gleichzeitige gleiche Anfragen nur einmal an die KI, beide bekommen die Antwort", async () => {
    quiet();
    let answer!: () => void;
    const claude = vi.fn(
      (_req: unknown, _model: string) =>
        new Promise<{ data: unknown; usage: { inputTokens: number; outputTokens: number } }>((resolve) => {
          answer = () => resolve({ data: structuredClone(TRANSLATED), usage: { inputTokens: 10, outputTokens: 5 } });
        }),
    );
    const ai = new Ai(settings(), noOllama, claude as never);
    const first = translateRecipe(ai, TEXT, "en");
    const second = translateRecipe(ai, TEXT, "en");
    await vi.waitFor(() => expect(claude).toHaveBeenCalled());
    answer();
    expect(await first).toEqual(TRANSLATED);
    expect(await second).toEqual(TRANSLATED);
    expect(claude).toHaveBeenCalledTimes(1);
  });

  it("gibt jedes Mal eine eigene Kopie heraus – Änderungen an einer Antwort landen nicht im Zwischenspeicher", async () => {
    quiet();
    const ai = new Ai(settings(), noOllama, fakeClaude() as never);
    const first = await translateRecipe(ai, TEXT, "en");
    first.steps!.push("geändert");
    const second = await translateRecipe(ai, TEXT, "en");
    second.name = "geändert";
    expect(await translateRecipe(ai, TEXT, "en")).toEqual(TRANSLATED);
  });

  it("vergisst eine Antwort nach der eingestellten Zeit", async () => {
    quiet();
    vi.useFakeTimers();
    const claude = fakeClaude();
    const ai = new Ai(settings({ cache: { ttlMs: 2 * HOUR, maxEntries: 500 } }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    vi.advanceTimersByTime(2 * HOUR - 1000);
    await translateRecipe(ai, TEXT, "en");
    expect(claude).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    await translateRecipe(ai, TEXT, "en");
    expect(claude).toHaveBeenCalledTimes(2);
  });

  it("hält höchstens die eingestellte Zahl an Antworten – die älteste fällt zuerst weg", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(settings({ cache: { ttlMs: 24 * HOUR, maxEntries: 2 } }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    await translateRecipe(ai, TEXT, "fr");
    await translateRecipe(ai, TEXT, "it");
    expect(claude).toHaveBeenCalledTimes(3);
    await translateRecipe(ai, TEXT, "it");
    expect(claude).toHaveBeenCalledTimes(3);
    await translateRecipe(ai, TEXT, "en");
    expect(claude).toHaveBeenCalledTimes(4);
  });

  it("sagt im Serverfenster, dass eine Antwort aus dem Zwischenspeicher kam und nichts gekostet hat", async () => {
    const log = quiet();
    const ai = new Ai(settings(), noOllama, fakeClaude() as never);
    await translateRecipe(ai, TEXT, "en");
    expect(log.mock.calls.at(-1)?.[0]).toMatch(/rund .* \$/);
    await translateRecipe(ai, TEXT, "en");
    const line = String(log.mock.calls.at(-1)?.[0]);
    expect(line).toMatch(/Übersetzen: aus dem Zwischenspeicher/);
    expect(line).not.toMatch(/\$/);
  });

  it("vergisst abgelaufene Antworten auch ohne weitere Anfragen (Datenschutzerklärung: höchstens 24 Stunden)", () => {
    vi.useFakeTimers();
    const cache = new AiCache({ ttlMs: HOUR, maxEntries: 10 });
    cache.set("a", { x: 1 });
    vi.advanceTimersByTime(HOUR / 2);
    cache.set("b", { x: 2 });
    vi.advanceTimersByTime(HOUR / 2);
    expect(cache.size).toBe(1);
    vi.advanceTimersByTime(HOUR / 2);
    expect(cache.size).toBe(0);
  });
});

describe("KI-Zwischenspeicher über die Schnittstelle", () => {
  it("übersetzt dasselbe Rezept für zwei Geräte mit einer KI-Anfrage", async () => {
    quiet();
    const claude = fakeClaude();
    const app = createApp({ ai: new Ai(settings(), noOllama, claude as never) });
    const translate = (device: string) =>
      app.request("/api/recipes/translate", {
        method: "POST",
        body: JSON.stringify({ text: TEXT, targetLanguage: "en" }),
        headers: { "Content-Type": "application/json", "X-Device-Id": device, [AI_CONSENT_HEADER]: String(AI_CONSENT_VERSION) },
      });
    for (const device of ["device-aaaaaaaa", "device-bbbbbbbb"]) {
      const res = await translate(device);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(TRANSLATED);
    }
    expect(claude).toHaveBeenCalledTimes(1);
  });
});

describe("Einstellungen des KI-Zwischenspeichers (AI_CACHE_HOURS, AI_CACHE_ENTRIES)", () => {
  it("ist ohne Angabe an: 24 Stunden, höchstens 500 Antworten", () => {
    expect(aiCacheSettingsFromEnv({})).toEqual({ ttlMs: 24 * HOUR, maxEntries: 500 });
  });

  it("nimmt Stunden auch mit Komma-Anteil, ungültige Werte zählen nicht", () => {
    expect(aiCacheSettingsFromEnv({ AI_CACHE_HOURS: "1.5", AI_CACHE_ENTRIES: "50" })).toEqual({ ttlMs: 1.5 * HOUR, maxEntries: 50 });
    expect(aiCacheSettingsFromEnv({ AI_CACHE_HOURS: "-3", AI_CACHE_ENTRIES: "0" })).toEqual({ ttlMs: 24 * HOUR, maxEntries: 500 });
    expect(aiCacheSettingsFromEnv({ AI_CACHE_HOURS: "einen Tag", AI_CACHE_ENTRIES: "viele" })).toEqual({ ttlMs: 24 * HOUR, maxEntries: 500 });
  });

  it("AI_CACHE_HOURS=0 schaltet ihn ab: jede Anfrage geht an die KI", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(aiSettingsFromEnv({ ANTHROPIC_API_KEY: "sk-test", AI_CACHE_HOURS: "0" }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    await translateRecipe(ai, TEXT, "en");
    expect(claude).toHaveBeenCalledTimes(2);
  });

  it("gilt mit den Einstellungen aus der Umgebung ohne weitere Angabe", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(aiSettingsFromEnv({ ANTHROPIC_API_KEY: "sk-test" }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    await translateRecipe(ai, TEXT, "en");
    expect(claude).toHaveBeenCalledTimes(1);
  });
});
