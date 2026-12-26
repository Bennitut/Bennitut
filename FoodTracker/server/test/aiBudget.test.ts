import { newDb } from "pg-mem";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { AiBudget, AiBudgetError, DEFAULT_AI_BUDGET, budgetMonth, monthResetAt, parseAiBudget, type AiBudgetSettings } from "../src/ai/budget.js";
import { AI_CONSENT_HEADER, AI_CONSENT_VERSION } from "../src/ai/consent.js";
import { DEFAULT_CLAUDE_MODELS } from "../src/ai/models.js";
import type { FetchLike } from "../src/ai/ollama.js";
import { Ai, type AiSettings } from "../src/ai/provider.js";
import { analyzeMealPhoto, translateRecipe } from "../src/ai/tasks.js";
import { AnalysisError } from "../src/ai/types.js";
import { aiBudgetLine } from "../src/startInfo.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";
import { videoJobFailure } from "../src/video/pipeline.js";

// Backlog-Punkt 9, Teil 3: Monatsdeckel für die Kosten der Claude-API – für alle zusammen und je Konto; ohne Konto
// zählen alle Anfragen zusammen wie ein Konto (der Server merkt sich dafür weder Gerät noch Adresse).

const DEC_5 = Date.parse("2026-12-05T10:00:00Z");
const OLLAMA = { url: "http://ollama.test:11434", model: "gemma4:e4b", numCtx: 16384, timeoutMs: 5000 };
/** Claude ohne Zwischenspeicher – jede Anfrage geht an die KI und kostet. */
const settings = (over: Partial<AiSettings> = {}): AiSettings => ({ hasAnthropicKey: true, ollama: OLLAMA, ...over });
const noOllama: FetchLike = async () => {
  throw new Error("Ollama darf hier nicht gefragt werden");
};

const MEAL = {
  description: "Linsensuppe",
  items: [{ name: "Linsen", estimatedGrams: 200, nutrients: { kcal: 230, protein: 18, carbs: 40, fat: 1 } }],
  total: { kcal: 230, protein: 18, carbs: 40, fat: 1 },
  confidence: "mittel" as const,
  notes: "",
};
const TEXT = { name: "Linsensuppe", steps: ["Linsen kochen"], otherIngredients: ["Salz"] };
const TRANSLATED = { name: "Lentil soup", steps: ["Cook the lentils"], otherIngredients: ["Salt"] };
const photo = (n: number) => ({ data: Buffer.from(`foto-${n}`).toString("base64"), mediaType: "image/jpeg" as const });

/**
 * Nachgebautes Claude: 250.000 Tokens Eingabe je Anfrage – mit Sonnet 5.5 (2 $ je Million, Foto-Erkennung) also genau
 * 0,50 $, mit Haiku 5.5 über 100.000 Tokens (0,50 $ je Million, Übersetzen) 0,125 $.
 */
const fakeClaude = () =>
  vi.fn(async (req: { task: string }, model: string) => ({
    data: structuredClone(req.task === "translate" ? TRANSLATED : MEAL),
    usage: { inputTokens: 250_000, outputTokens: 0, model },
  }));

function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}

const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

async function budgetWith(limits: AiBudgetSettings, makeDb: () => Db = () => openSqlite(":memory:")) {
  const db = makeDb();
  await migrate(db);
  let now = DEC_5;
  const budget = new AiBudget(limits, db, () => now);
  return { db, budget, setNow: (iso: string) => (now = Date.parse(iso)) };
}

const quiet = () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Einstellungen des Monatsdeckels (AI_BUDGET_USD_PER_MONTH, AI_BUDGET_USD_PER_ACCOUNT)", () => {
  it("ist ohne Angabe an: 5 $ im Monat für alle zusammen, 1 $ je Konto", () => {
    expect(DEFAULT_AI_BUDGET).toEqual({ totalUsd: 5, perAccountUsd: 1 });
    expect(parseAiBudget({})).toEqual({ ok: true, budget: DEFAULT_AI_BUDGET });
    expect(parseAiBudget({ AI_BUDGET_USD_PER_MONTH: " ", AI_BUDGET_USD_PER_ACCOUNT: "" })).toEqual({ ok: true, budget: DEFAULT_AI_BUDGET });
  });

  it("nimmt Beträge mit Komma oder Punkt, 0 heißt kein Deckel", () => {
    expect(parseAiBudget({ AI_BUDGET_USD_PER_MONTH: "12,50", AI_BUDGET_USD_PER_ACCOUNT: "0.75" })).toEqual({
      ok: true,
      budget: { totalUsd: 12.5, perAccountUsd: 0.75 },
    });
    expect(parseAiBudget({ AI_BUDGET_USD_PER_MONTH: "0", AI_BUDGET_USD_PER_ACCOUNT: "0" })).toEqual({ ok: true, budget: { totalUsd: 0, perAccountUsd: 0 } });
  });

  it("lässt den Server mit einem unklaren Betrag nicht starten – lieber gar nicht als ungeschützt", () => {
    for (const value of ["viel", "-1", "5 $", "1e3", "100001"]) {
      const result = parseAiBudget({ AI_BUDGET_USD_PER_MONTH: value });
      expect(result.ok, value).toBe(false);
      if (!result.ok) expect(result.problem).toContain("AI_BUDGET_USD_PER_MONTH");
    }
    const perAccount = parseAiBudget({ AI_BUDGET_USD_PER_ACCOUNT: "zwei" });
    expect(perAccount.ok).toBe(false);
    if (!perAccount.ok) expect(perAccount.problem).toContain("AI_BUDGET_USD_PER_ACCOUNT");
  });

  it("rechnet in Kalendermonaten nach UTC – wie die Abrechnung der Claude-API", () => {
    expect(budgetMonth(DEC_5)).toBe("2026-12");
    expect(budgetMonth(Date.parse("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(budgetMonth(Date.parse("2027-01-01T00:00:00Z"))).toBe("2027-01");
    expect(monthResetAt(DEC_5)).toBe("2027-01-01T00:00:00.000Z");
    expect(monthResetAt(Date.parse("2027-01-31T12:00:00Z"))).toBe("2027-02-01T00:00:00.000Z");
  });
});

describe.each(BACKENDS)("Monatsdeckel für die KI-Kosten (%s)", (_name, makeDb) => {
  it("zählt die Kosten je Konto und für alle zusammen", async () => {
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    await budget.add("konto-a", 0.4);
    await budget.add("konto-a", 0.35);
    await budget.add(null, 0.2);
    expect(await budget.spent()).toEqual({ month: "2026-12", usd: 0.95, requests: 3 });
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 0.75, requests: 2 }]);
    expect(await budget.exportFor("konto-b")).toEqual([]);
  });

  it("rundet auf Millionstel Dollar auf – auch die kleinste Anfrage zählt", async () => {
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    await budget.add("konto-a", 0.0000001);
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 0.000001, requests: 1 }]);
  });

  it("lässt ein Konto bis zu seinem Deckel zu, danach nicht mehr – andere Konten und Anfragen ohne Konto schon", async () => {
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    await budget.add("konto-a", 0.6);
    await expect(budget.check("konto-a")).resolves.toBeUndefined();
    await budget.add("konto-a", 0.4);
    const err = await budget.check("konto-a").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiBudgetError);
    expect(err).toMatchObject({ scope: "account", resetAt: "2027-01-01T00:00:00.000Z", retryAfter: (Date.parse("2027-01-01T00:00:00Z") - DEC_5) / 1000 });
    await expect(budget.check("konto-b")).resolves.toBeUndefined();
    await expect(budget.check(null)).resolves.toBeUndefined();
  });

  it("zählt alle Anfragen ohne Konto zusammen wie ein Konto", async () => {
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    await budget.add(null, 0.5);
    await budget.add(null, 0.5);
    await expect(budget.check(null)).rejects.toMatchObject({ scope: "anonymous" });
    await expect(budget.check("konto-a")).resolves.toBeUndefined();
  });

  it("sperrt alle, sobald der Deckel für alle zusammen erreicht ist", async () => {
    const { budget } = await budgetWith({ totalUsd: 2, perAccountUsd: 5 }, makeDb);
    await budget.add("konto-a", 1);
    await budget.add("konto-b", 1);
    await expect(budget.check("konto-c")).rejects.toMatchObject({ scope: "total" });
    await expect(budget.check(null)).rejects.toMatchObject({ scope: "total" });
  });

  it("nennt den Deckel für alle zuerst – dagegen hilft auch kein Konto", async () => {
    const { budget } = await budgetWith({ totalUsd: 1, perAccountUsd: 1 }, makeDb);
    await budget.add(null, 1);
    await expect(budget.check(null)).rejects.toMatchObject({ scope: "total" });
  });

  it("beginnt jeden Monat von vorn", async () => {
    const { budget, setNow } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    setNow("2026-12-31T23:59:59Z");
    await budget.add("konto-a", 1);
    await expect(budget.check("konto-a")).rejects.toMatchObject({ scope: "account", retryAfter: 1 });
    setNow("2027-01-01T00:00:00Z");
    await expect(budget.check("konto-a")).resolves.toBeUndefined();
    expect(await budget.spent()).toEqual({ month: "2027-01", usd: 0, requests: 0 });
  });

  it("0 heißt kein Deckel – gezählt wird trotzdem, fürs Serverfenster", async () => {
    const { budget } = await budgetWith({ totalUsd: 0, perAccountUsd: 0 }, makeDb);
    await budget.add("konto-a", 250);
    await budget.add(null, 250);
    await expect(budget.check("konto-a")).resolves.toBeUndefined();
    await expect(budget.check(null)).resolves.toBeUndefined();
    expect((await budget.spent()).usd).toBe(500);
  });

  it("löscht mit dem Konto dessen Zählung, die Summe für alle bleibt", async () => {
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    await budget.add("konto-a", 0.5);
    await budget.add("konto-b", 0.25);
    await budget.removeAccount("konto-a");
    expect(await budget.exportFor("konto-a")).toEqual([]);
    expect(await budget.exportFor("konto-b")).toEqual([{ month: "2026-12", usd: 0.25, requests: 1 }]);
    expect((await budget.spent()).usd).toBe(0.75);
  });

  it("vergisst die Zählung je Konto nach dem Folgemonat (Datenschutzerklärung), die Summen je Monat bleiben", async () => {
    const { budget, setNow } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    setNow("2026-10-15T12:00:00Z");
    await budget.add("konto-a", 0.1);
    await budget.add(null, 0.1);
    setNow("2026-11-15T12:00:00Z");
    await budget.add("konto-a", 0.2);
    setNow("2026-12-15T12:00:00Z");
    await budget.add("konto-b", 0.3);
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-11", usd: 0.2, requests: 1 }]);
    expect(await budget.months()).toEqual([
      { month: "2026-12", usd: 0.3, requests: 1 },
      { month: "2026-11", usd: 0.2, requests: 1 },
      { month: "2026-10", usd: 0.2, requests: 2 },
    ]);
  });

  it("räumt auch ohne neue Anfrage auf – beim Start und einmal am Tag (index.ts)", async () => {
    const { budget, setNow } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 }, makeDb);
    setNow("2026-10-15T12:00:00Z");
    await budget.add("konto-a", 0.1);
    setNow("2026-11-30T23:59:59Z");
    await budget.purgeOld();
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-10", usd: 0.1, requests: 1 }]);
    setNow("2026-12-01T00:00:00Z");
    await budget.purgeOld();
    expect(await budget.exportFor("konto-a")).toEqual([]);
    expect(await budget.months()).toEqual([{ month: "2026-10", usd: 0.1, requests: 1 }]);
  });
});

describe("Monatsdeckel in der KI-Stelle (ai/provider.ts)", () => {
  it("rechnet jede Anfrage an Claude dem Konto zu und fragt Claude nicht mehr, sobald sein Deckel erreicht ist", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 });
    const claude = fakeClaude();
    const ai = new Ai(settings(), noOllama, claude as never);
    const billed = ai.billedTo({ budget, account: "konto-a" });
    await analyzeMealPhoto(billed, photo(1), "de");
    await analyzeMealPhoto(billed, photo(2), "de");
    await expect(analyzeMealPhoto(billed, photo(3), "de")).rejects.toMatchObject({ scope: "account" });
    expect(claude).toHaveBeenCalledTimes(2);
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 1, requests: 2 }]);
    // Ein anderes Konto darf weiter.
    await analyzeMealPhoto(ai.billedTo({ budget, account: "konto-b" }), photo(4), "de");
    expect(claude).toHaveBeenCalledTimes(3);
  });

  it("prüft den Deckel schon bei require() – Import und Video brechen ab, bevor sie etwas laden", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 });
    await budget.add(null, 1);
    const ai = new Ai(settings(), noOllama, fakeClaude() as never);
    await expect(ai.billedTo({ budget, account: null }).require()).rejects.toMatchObject({ scope: "anonymous" });
    await expect(ai.billedTo({ budget, account: "konto-a" }).require()).resolves.toMatchObject({ provider: "claude", state: "ready" });
  });

  it("zählt bei Ollama nichts und sperrt nichts – lokal kostet die KI kein Geld", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 0.000001, perAccountUsd: 0.000001 });
    await budget.add(null, 1);
    const fetchFn: FetchLike = async (url) =>
      url.endsWith("/api/tags")
        ? Response.json({ models: [{ name: "gemma4:e4b", model: "gemma4:e4b" }] })
        : Response.json({ model: "gemma4:e4b", message: { role: "assistant", content: JSON.stringify(TRANSLATED) }, done: true, prompt_eval_count: 100, eval_count: 50 });
    const ai = new Ai(settings({ provider: "ollama", hasAnthropicKey: false }), fetchFn);
    const billed = ai.billedTo({ budget, account: null });
    await expect(billed.require()).resolves.toMatchObject({ provider: "ollama" });
    expect(await translateRecipe(billed, TEXT, "en")).toEqual(TRANSLATED);
    expect(await budget.spent()).toEqual({ month: "2026-12", usd: 1, requests: 1 });
  });

  it("Antworten aus dem Zwischenspeicher kosten nichts – sie kommen auch nach erreichtem Deckel", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 0.125 });
    const claude = fakeClaude();
    const ai = new Ai(settings({ cache: { ttlMs: 60 * 60_000, maxEntries: 10 } }), noOllama, claude as never);
    const billed = ai.billedTo({ budget, account: "konto-a" });
    expect(await translateRecipe(billed, TEXT, "en")).toEqual(TRANSLATED);
    expect(await translateRecipe(billed, TEXT, "en")).toEqual(TRANSLATED);
    expect(claude).toHaveBeenCalledTimes(1);
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 0.125, requests: 1 }]);
    await expect(translateRecipe(billed, TEXT, "fr")).rejects.toMatchObject({ scope: "account" });
  });

  it("zählt auch abgelehnte oder abgebrochene Antworten – die Tokens kosten trotzdem", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 });
    const claude = vi.fn(async () => {
      throw new AnalysisError("too_long", { inputTokens: 250_000, outputTokens: 0, model: "claude-sonnet-5-5" });
    });
    const ai = new Ai(settings(), noOllama, claude as never);
    await expect(analyzeMealPhoto(ai.billedTo({ budget, account: "konto-a" }), photo(1), "de")).rejects.toBeInstanceOf(AnalysisError);
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 0.5, requests: 1 }]);
  });

  it("rechnet ein Modell ohne bekannten Preis zum teuersten bekannten Preis – lieber zu viel als gar nichts", async () => {
    quiet();
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 10 });
    const ai = new Ai(settings({ claudeModels: { ...DEFAULT_CLAUDE_MODELS, photo: "claude-neu-6" } }), noOllama, fakeClaude() as never);
    await analyzeMealPhoto(ai.billedTo({ budget, account: "konto-a" }), photo(1), "de");
    // Fable 5.2: 8 $ je Million Tokens Eingabe.
    expect(await budget.exportFor("konto-a")).toEqual([{ month: "2026-12", usd: 2, requests: 1 }]);
  });

  it("schreibt den Stand des Monats ins Serverfenster", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { budget } = await budgetWith({ totalUsd: 10, perAccountUsd: 1 });
    const ai = new Ai(settings(), noOllama, fakeClaude() as never);
    await analyzeMealPhoto(ai.billedTo({ budget, account: "konto-a" }), photo(1), "de");
    expect(log.mock.calls[0]![0]).toMatch(/^KI Claude \(claude-sonnet-5-5\), Foto-Erkennung: .*, rund 0,5 \$ – diesen Monat 0,5 \$ von 10 \$$/);
  });

  it("ohne Abrechnung (z. B. in Skripten) zählt und prüft nichts", async () => {
    quiet();
    const claude = fakeClaude();
    const ai = new Ai(settings(), noOllama, claude as never);
    await analyzeMealPhoto(ai, photo(1), "de");
    expect(claude).toHaveBeenCalledTimes(1);
  });
});

describe("Monatsdeckel über die Schnittstelle", () => {
  const consent = { "Content-Type": "application/json", [AI_CONSENT_HEADER]: String(AI_CONSENT_VERSION) };
  const meal = (app: ReturnType<typeof createApp>, n: number, token?: string) =>
    app.request("/api/analyze/meal", {
      method: "POST",
      headers: { ...consent, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ imageBase64: photo(n).data, mediaType: "image/jpeg", language: "de" }),
    });

  it("antwortet mit 429 ai_budget_exceeded, dem Bereich und dem Tag, ab dem es wieder geht", async () => {
    quiet();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(DEC_5);
    const claude = fakeClaude();
    const app = createApp({ ai: new Ai(settings(), noOllama, claude as never), aiBudget: { totalUsd: 10, perAccountUsd: 0.5 } });
    expect((await meal(app, 1)).status).toBe(200);
    const res = await meal(app, 2);
    expect(res.status).toBe(429);
    const retryAfter = (Date.parse("2027-01-01T00:00:00Z") - DEC_5) / 1000;
    expect(res.headers.get("Retry-After")).toBe(String(retryAfter));
    expect(await res.json()).toEqual({ error: "ai_budget_exceeded", scope: "anonymous", resetAt: "2027-01-01T00:00:00.000Z", retryAfter });
    expect(claude).toHaveBeenCalledTimes(1);
  });

  it("bricht den Import aus einem Link ab, bevor der Beitrag geladen wird", async () => {
    quiet();
    const db = openSqlite(":memory:");
    await migrate(db);
    await new AiBudget({ totalUsd: 1, perAccountUsd: 1 }, db).add(null, 1);
    const social = vi.fn<FetchLike>(async () => {
      throw new Error("Der Beitrag darf nicht geladen werden");
    });
    const app = createApp({ db, ai: new Ai(settings(), noOllama, fakeClaude() as never), aiBudget: { totalUsd: 1, perAccountUsd: 1 }, social: { fetchFn: social } });
    const res = await app.request("/api/recipes/import", {
      method: "POST",
      headers: consent,
      body: JSON.stringify({ url: "https://www.instagram.com/reel/ABC123/", language: "de" }),
    });
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: "ai_budget_exceeded", scope: "total" });
    expect(social).not.toHaveBeenCalled();
  });

  it("zeigt die Zählung im Export des Kontos und löscht sie mit dem Konto", async () => {
    quiet();
    const db = openSqlite(":memory:");
    const app = createApp({
      db,
      ai: new Ai(settings(), noOllama, fakeClaude() as never),
      aiBudget: { totalUsd: 10, perAccountUsd: 5 },
      passwordCost: { N: 1024, r: 8, p: 1 },
    });
    const registered = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "budget@example.com", password: "Linsen-Dal 2026" }),
    });
    const { token } = (await registered.json()) as { token: string };
    const { id } = (await (await app.request("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })).json()) as { id: string };
    expect((await meal(app, 1, token)).status).toBe(200);
    const exported = (await (await app.request("/api/auth/export", { headers: { Authorization: `Bearer ${token}` } })).json()) as { aiSpend: unknown };
    expect(exported.aiSpend).toEqual([{ month: budgetMonth(Date.now()), usd: 0.5, requests: 1 }]);
    const deleted = await app.request("/api/auth/me", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password: "Linsen-Dal 2026" }),
    });
    expect(deleted.status).toBe(204);
    expect(await new AiBudget({ totalUsd: 10, perAccountUsd: 5 }, db).exportFor(id)).toEqual([]);
  });

  it("meldet den Deckel auch beim Video-Import mit Bereich und Datum", () => {
    const failure = videoJobFailure(new AiBudgetError("account", DEC_5));
    expect(failure).toEqual({ error: "ai_budget_exceeded", details: { scope: "account", resetAt: "2027-01-01T00:00:00.000Z" } });
  });
});

describe("Startmeldung zum Monatsdeckel", () => {
  it("nennt beide Deckel und den Stand des Monats", () => {
    expect(aiBudgetLine({ totalUsd: 5, perAccountUsd: 1 }, { month: "2026-12", usd: 0.42, requests: 12 })).toBe(
      "höchstens 5 $ im Monat für alle zusammen und 1 $ je Konto (ohne Konto alle zusammen wie ein Konto) – diesen Monat bisher 0,42 $ für 12 Anfragen",
    );
  });

  it("sagt, wenn es keinen Deckel gibt", () => {
    expect(aiBudgetLine({ totalUsd: 0, perAccountUsd: 0 }, { month: "2026-12", usd: 0, requests: 0 })).toBe(
      "kein Deckel (AI_BUDGET_USD_PER_MONTH=0, AI_BUDGET_USD_PER_ACCOUNT=0) – diesen Monat bisher 0 $ für 0 Anfragen",
    );
    expect(aiBudgetLine({ totalUsd: 20, perAccountUsd: 0 }, { month: "2026-12", usd: 1.5, requests: 1 })).toBe(
      "höchstens 20 $ im Monat für alle zusammen, je Konto kein Deckel – diesen Monat bisher 1,5 $ für 1 Anfrage",
    );
  });
});
