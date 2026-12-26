import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { claudeUsage, toAiError } from "../src/ai/claude.js";
import { AI_TASKS, claudeModelsFromEnv, claudePrice, describeClaudeModels, estimateClaudeCost, formatUsd, type AiTask } from "../src/ai/models.js";
import type { FetchLike } from "../src/ai/ollama.js";
import { Ai, type AiSettings } from "../src/ai/provider.js";
import { analyzeMealPhoto, translateRecipe } from "../src/ai/tasks.js";

// Backlog-Punkt 9, Teil 1: Claude-Modell je KI-Funktion und geschätzte Kosten jeder Anfrage im Serverfenster.

const OLLAMA = { url: "http://ollama.test:11434", model: "gemma4:e4b", numCtx: 16384, timeoutMs: 5000 };
const settings = (over: Partial<AiSettings> = {}): AiSettings => ({ hasAnthropicKey: true, ollama: OLLAMA, ...over });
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

afterEach(() => vi.restoreAllMocks());

describe("Claude-Modell je KI-Funktion", () => {
  it("nimmt für reine Textaufgaben ein günstigeres Modell als für Bilder – und von sich aus nie Opus oder Fable", () => {
    const models = claudeModelsFromEnv({});
    const inputPrice = (task: AiTask) => claudePrice(models[task])!.input;
    expect(inputPrice("translate")).toBeLessThan(inputPrice("photo"));
    expect(inputPrice("improve")).toBeLessThan(inputPrice("photo"));
    for (const task of AI_TASKS) expect(models[task]).not.toMatch(/opus|fable/);
  });

  it("CLAUDE_MODEL gilt für alle Funktionen, CLAUDE_MODEL_<FUNKTION> geht vor, leere Werte zählen nicht", () => {
    const models = claudeModelsFromEnv({
      CLAUDE_MODEL: " claude-opus-5-5 ",
      CLAUDE_MODEL_TRANSLATE: "claude-haiku-5-5",
      CLAUDE_MODEL_PHOTO: "   ",
    });
    expect(models).toEqual({
      photo: "claude-opus-5-5",
      receipt: "claude-opus-5-5",
      import: "claude-opus-5-5",
      plan: "claude-opus-5-5",
      improve: "claude-opus-5-5",
      translate: "claude-haiku-5-5",
    });
  });

  it("schickt jede Anfrage mit dem Modell ihrer Funktion an Claude", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const claude = vi.fn(async (req: { task: AiTask }, _model: string) =>
      req.task === "translate" ? { data: TRANSLATED, usage: { inputTokens: 10, outputTokens: 5 } } : { data: MEAL, usage: { inputTokens: 10, outputTokens: 5 } },
    );
    const models = { ...claudeModelsFromEnv({}), photo: "claude-sonnet-5-5", translate: "claude-haiku-5-5" };
    const ai = new Ai(settings({ claudeModels: models }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    await analyzeMealPhoto(ai, PHOTO, "de");
    expect(claude.mock.calls.map(([req, model]) => [(req as { task: string }).task, model])).toEqual([
      ["translate", "claude-haiku-5-5"],
      ["photo", "claude-sonnet-5-5"],
    ]);
  });

  it("nennt beim Start und in /api/health, welches Modell welche Funktion übernimmt", async () => {
    const one = Object.fromEntries(AI_TASKS.map((t) => [t, "claude-opus-5-5"])) as Record<AiTask, string>;
    expect(describeClaudeModels(one)).toBe("claude-opus-5-5");
    const two = { ...one, improve: "claude-haiku-5-5", translate: "claude-haiku-5-5" };
    expect(describeClaudeModels(two)).toBe(
      "claude-opus-5-5 für Foto-Erkennung, Kassenbon, Rezept-Import und KI-Wünsche im Plan; claude-haiku-5-5 für Rezepttext verbessern und Übersetzen",
    );
    const status = await new Ai(settings({ claudeModels: two }), noOllama).status();
    expect(status).toEqual({ provider: "claude", model: describeClaudeModels(two), state: "ready" });
  });
});

describe("Kosten einer KI-Anfrage", () => {
  it("rechnet mit den Preisen der Claude-API je Million Tokens", () => {
    // Sonnet 5.5: 2 $ rein, 10 $ raus → 1.400 × 2 + 500 × 10 = 7.800 $ je Million Anfragen
    expect(estimateClaudeCost({ inputTokens: 1400, outputTokens: 500 }, "claude-sonnet-5-5")).toBeCloseTo(0.0078, 10);
    // Haiku 5.5: 0,10 $ rein, 0,50 $ raus
    expect(estimateClaudeCost({ inputTokens: 1400, outputTokens: 500 }, "claude-haiku-5-5")).toBeCloseTo(0.00039, 10);
    // Opus 5.5: 4 $ rein, 20 $ raus
    expect(estimateClaudeCost({ inputTokens: 1400, outputTokens: 500 }, "claude-opus-5-5")).toBeCloseTo(0.0156, 10);
  });

  it("nimmt bei Haiku 5.5 über 100.000 Tokens Eingabe den höheren Preis (0,50 $ / 2,50 $)", () => {
    expect(estimateClaudeCost({ inputTokens: 100_000, outputTokens: 1000 }, "claude-haiku-5-5")).toBeCloseTo(0.0105, 10);
    expect(estimateClaudeCost({ inputTokens: 150_000, outputTokens: 1000 }, "claude-haiku-5-5")).toBeCloseTo(0.0775, 10);
  });

  it("kennt Modelle auch mit Datum dahinter, schätzt bei unbekannten Modellen oder fehlenden Tokens nichts", () => {
    expect(estimateClaudeCost({ inputTokens: 1400, outputTokens: 500 }, "claude-sonnet-5-5-20260915")).toBeCloseTo(0.0078, 10);
    expect(estimateClaudeCost({ inputTokens: 1400, outputTokens: 500 }, "claude-unbekannt-9")).toBeNull();
    expect(estimateClaudeCost({ outputTokens: 500 }, "claude-sonnet-5-5")).toBeNull();
  });

  it("zählt bei einem Fallback jeden Versuch zum Preis seines Modells", () => {
    const usage = {
      inputTokens: 1400,
      outputTokens: 500,
      model: "claude-opus-5-5",
      attempts: [
        { model: "claude-sonnet-5-5", inputTokens: 1400, outputTokens: 0 },
        { model: "claude-opus-5-5", inputTokens: 1400, outputTokens: 500 },
      ],
    };
    // Sonnet 1.400 × 2 = 0,0028 $ plus Opus 1.400 × 4 + 500 × 20 = 0,0156 $
    expect(estimateClaudeCost(usage, "claude-sonnet-5-5")).toBeCloseTo(0.0184, 10);
  });

  it("schreibt Beträge mit zwei geltenden Ziffern und Komma", () => {
    expect(formatUsd(0.0078)).toBe("0,0078 $");
    expect(formatUsd(0.0184)).toBe("0,018 $");
    expect(formatUsd(0.00039)).toBe("0,00039 $");
    expect(formatUsd(1.6232)).toBe("1,6 $");
    expect(formatUsd(0)).toBe("0 $");
  });

  it("liest Modell und Versuche aus der Antwort der Claude-API (auch nach einem Fallback)", () => {
    // Antwort wie im Beispiel der Claude-Doku „Refusals and fallback“: Fable lehnt ab, Opus 4.8 antwortet.
    const response = {
      model: "claude-opus-4-8",
      usage: {
        input_tokens: 412,
        output_tokens: 264,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
        iterations: [
          { type: "message", model: "claude-fable-5", input_tokens: 535, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
          { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 412, output_tokens: 264, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        ],
      },
    };
    expect(claudeUsage(response, "claude-fable-5")).toEqual({
      inputTokens: 412,
      outputTokens: 264,
      model: "claude-opus-4-8",
      attempts: [
        { model: "claude-fable-5", inputTokens: 535, outputTokens: 0 },
        { model: "claude-opus-4-8", inputTokens: 412, outputTokens: 264 },
      ],
    });
    // Ohne Fallback: kein iterations-Feld, ein Versuch mit dem Modell der Antwort.
    expect(claudeUsage({ model: "claude-haiku-5-5", usage: { input_tokens: 30, output_tokens: 7, iterations: null } }, "claude-haiku-5-5")).toEqual({
      inputTokens: 30,
      outputTokens: 7,
      model: "claude-haiku-5-5",
    });
  });

  it("schreibt die geschätzten Kosten jeder Anfrage ins Serverfenster", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    // Die API nennt oft die Fassung mit Datum – das ist dasselbe Modell, kein Fallback.
    const claude = vi.fn(async () => ({ data: TRANSLATED, usage: { inputTokens: 1400, outputTokens: 500, model: "claude-haiku-5-5-20261007" } }));
    const ai = new Ai(settings({ claudeModels: { ...claudeModelsFromEnv({}), translate: "claude-haiku-5-5" } }), noOllama, claude as never);
    await translateRecipe(ai, TEXT, "en");
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]![0]).toMatch(/^KI Claude \(claude-haiku-5-5\), Übersetzen: .*1400 Tokens rein, 500 raus, rund 0,00039 \$$/);
  });

  it("nennt nach einem Fallback das Modell, das geantwortet hat, und rechnet beide Versuche", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const usage = {
      inputTokens: 1400,
      outputTokens: 500,
      model: "claude-opus-5-5",
      attempts: [
        { model: "claude-sonnet-5-5", inputTokens: 1400, outputTokens: 0 },
        { model: "claude-opus-5-5", inputTokens: 1400, outputTokens: 500 },
      ],
    };
    const claude = vi.fn(async () => ({ data: MEAL, usage }));
    const ai = new Ai(settings({ claudeModels: { ...claudeModelsFromEnv({}), photo: "claude-sonnet-5-5" } }), noOllama, claude as never);
    await analyzeMealPhoto(ai, PHOTO, "de");
    expect(log.mock.calls[0]![0]).toMatch(/^KI Claude \(claude-sonnet-5-5\), Foto-Erkennung: .*, rund 0,018 \$ – geantwortet hat claude-opus-5-5 \(Fallback\)$/);
  });

  it("schreibt bei Ollama „kostenlos“ dazu", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetchFn: FetchLike = async (url) =>
      url.endsWith("/api/tags")
        ? Response.json({ models: [{ name: "gemma4:e4b", model: "gemma4:e4b" }] })
        : Response.json({ model: "gemma4:e4b", message: { role: "assistant", content: JSON.stringify(TRANSLATED) }, done: true, done_reason: "stop", prompt_eval_count: 120, eval_count: 40 });
    await translateRecipe(new Ai(settings({ hasAnthropicKey: false }), fetchFn), TEXT, "en");
    expect(log.mock.calls[0]![0]).toMatch(/120 Tokens rein, 40 raus, kostenlos/);
  });
});

describe("Fehler der Claude-API", () => {
  it("meldet ein unbekanntes Modell (404) als „KI nicht eingerichtet“ mit dem Namen fürs Protokoll", () => {
    const err = new Anthropic.NotFoundError(404, { type: "error", error: { type: "not_found_error", message: "model: claude-sonet-5-5" } }, "model: claude-sonet-5-5", new Headers());
    expect(toAiError(err, "claude-sonet-5-5")).toMatchObject({ code: "not_configured", detail: expect.stringContaining("claude-sonet-5-5") });
  });
});
