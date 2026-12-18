import type { z } from "zod";
import { displayUrl } from "../urls.js";
import { redact } from "../log.js";
import type { AiBudget } from "./budget.js";
import { AiCache, CACHED_TASKS, aiCacheSettingsFromEnv, aiRequestKey, type AiCacheSettings } from "./cache.js";
import { claudeGenerate } from "./claude.js";
import {
  AI_TASK_LABELS,
  DEFAULT_CLAUDE_MODELS,
  HIGHEST_CLAUDE_PRICE,
  abortedUsage,
  claudeModelsFromEnv,
  describeClaudeModels,
  estimateClaudeCost,
  formatBudgetUsd,
  formatUsd,
  type AiTask,
} from "./models.js";
import { modelLoadedLine } from "../startInfo.js";
import {
  DEFAULT_KEEP_ALIVE,
  MOSTLY_GPU_SHARE,
  gpuShare,
  loadModel,
  ollamaConfigProblem,
  ollamaGenerate,
  parseKeepAlive,
  probeOllama,
  runningModel,
  type FetchLike,
  type OllamaSettings,
  type RunningModel,
} from "./ollama.js";
import { AiError, AnalysisError, type AiErrorCode, type AiRequest, type AiResult, type AiUsage } from "./types.js";

// Die eine Stelle, über die alle KI-Funktionen laufen (Foto, Kassenbon, Import, Übersetzen, Verbessern, KI-Wünsche):
// Claude (ANTHROPIC_API_KEY, kostet API-Guthaben) oder Ollama (kostenlos, lokal). Auswahl über AI_PROVIDER;
// ohne Angabe Claude, wenn ein Schlüssel gesetzt ist, sonst Ollama, wenn es unter OLLAMA_URL antwortet.

export type AiProviderName = "claude" | "ollama";

export interface AiSettings {
  /** Fest gewählter Anbieter; undefined = automatisch. */
  provider?: AiProviderName;
  hasAnthropicKey: boolean;
  /** Claude-Modell je Funktion (ai/models.ts); ohne Angabe DEFAULT_CLAUDE_MODELS. */
  claudeModels?: Record<AiTask, string>;
  ollama: OllamaSettings;
  /** Zwischenspeicher für gleiche Anfragen (ai/cache.ts); ohne Angabe oder mit ttlMs 0 keiner. */
  cache?: AiCacheSettings;
}

export const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";
export const DEFAULT_OLLAMA_MODEL = "gemma4:e4b";

const positiveInt = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Längstes Zeitlimit für die Antwort: So lange wartet die App auf eine KI-Anfrage (app/src/lib/api.ts, etwas mehr). */
export const MAX_OLLAMA_TIMEOUT_SECONDS = 300;

/** Einstellungen aus der Umgebung bzw. server/.env (siehe .env.example). */
export function aiSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): AiSettings {
  const provider = env.AI_PROVIDER?.trim().toLowerCase() || undefined;
  if (provider && provider !== "claude" && provider !== "ollama") {
    console.warn(`AI_PROVIDER="${env.AI_PROVIDER}" ist unbekannt (erlaubt: claude oder ollama) – wähle automatisch.`);
  }
  const keepAlive = parseKeepAlive(env.OLLAMA_KEEP_ALIVE);
  if (keepAlive === null) {
    console.warn(`OLLAMA_KEEP_ALIVE="${env.OLLAMA_KEEP_ALIVE}" ist unlesbar (z. B. 30m, 24h, 3600 oder -1) – nehme ${DEFAULT_KEEP_ALIVE}.`);
  }
  return {
    provider: provider === "claude" || provider === "ollama" ? provider : undefined,
    hasAnthropicKey: Boolean(env.ANTHROPIC_API_KEY?.trim()),
    claudeModels: claudeModelsFromEnv(env),
    ollama: {
      url: (env.OLLAMA_URL?.trim() || DEFAULT_OLLAMA_URL).replace(/\/+$/, ""),
      model: env.OLLAMA_MODEL?.trim() || DEFAULT_OLLAMA_MODEL,
      numCtx: positiveInt(env.OLLAMA_NUM_CTX, 16384),
      timeoutMs: Math.min(positiveInt(env.OLLAMA_TIMEOUT_SECONDS, 240), MAX_OLLAMA_TIMEOUT_SECONDS) * 1000,
      keepAlive: keepAlive ?? DEFAULT_KEEP_ALIVE,
      apiKey: env.OLLAMA_API_KEY?.trim() || undefined,
    },
    cache: aiCacheSettingsFromEnv(env),
  };
}

/** Ob der Server Ollama fragt: fest gewählt oder automatisch ohne Claude-Schlüssel. */
export const usesOllama = (settings: AiSettings) => settings.provider === "ollama" || (!settings.provider && !settings.hasAnthropicKey);

/**
 * Was an den KI-Einstellungen so falsch ist, dass der Server lieber nicht startet (z. B. ein Schlüssel für Ollama, der
 * unverschlüsselt durchs Internet ginge) – sonst null. Nur, wenn Ollama überhaupt gefragt wird.
 */
export function aiConfigProblem(settings: AiSettings): string | null {
  return usesOllama(settings) ? ollamaConfigProblem(settings.ollama) : null;
}

/**
 * Zustand für /api/health und die Profilzeile der App: ready – nutzbar; not_configured – keine KI eingerichtet;
 * unreachable – Ollama fest gewählt, antwortet aber nicht; model_missing – Ollama läuft, das Modell fehlt.
 * `reason: "unauthorized"` (bei unreachable): Die Weiterleitung vor Ollama lehnt OLLAMA_API_KEY ab.
 */
export interface AiStatus {
  provider: AiProviderName | null;
  model: string | null;
  state: "ready" | "not_configured" | "unreachable" | "model_missing";
  reason?: "unauthorized";
  /**
   * Nur Ollama und nur mit `status({ memory: true })` (für /api/health): ob das Modell gerade im Speicher ist
   * (GET /api/ps), ob der Server es gerade lädt, wie groß es im Speicher ist und wie viel davon im Grafikspeicher liegt
   * (`vram` klein gegenüber `size` = rechnet auf dem Prozessor, langsam). Fehlt, wenn Ollama es nicht verrät.
   */
  memory?: { loaded: false; loading: boolean } | { loaded: true; loading: boolean; size: number; vram: number };
}

type ClaudeGenerate = <T extends z.ZodType>(req: AiRequest<T>, model: string) => Promise<AiResult<z.infer<T>>>;

/** Wer Anfragen an Claude bezahlt (Monatsdeckel, ai/budget.ts): ein Konto – oder null für alle ohne Konto zusammen. */
export interface AiBilling {
  budget: AiBudget;
  account: string | null;
}

/** Was KI-Funktionen und Routen von der KI brauchen: `Ai` selbst (ohne Monatsdeckel) oder `ai.billedTo(…)`. */
export interface AiClient {
  generate<T extends z.ZodType>(req: AiRequest<T>): Promise<z.infer<T>>;
  require(): Promise<AiStatus & { provider: AiProviderName }>;
  /** KI bereit machen (Ollama: Modell laden, falls nötig) – wirft wie `require`. */
  warmUp(): Promise<void>;
}

/**
 * Eine Anfrage an die KI, auf die eine oder mehrere gleiche Anfragen warten (Zwischenspeicher). Abgebrochen wird sie
 * erst, wenn niemand mehr wartet – „Abbrechen“ auf einem Gerät soll die Antwort für ein anderes nicht verhindern.
 */
interface SharedRequest {
  answer: Promise<unknown>;
  waiting: number;
  abort: AbortController;
}

/** Wartet auf `promise`, hört aber mit dem Grund des Signals auf, sobald abgebrochen wird. */
function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export class Ai {
  /** Antworten auf gleiche Anfragen (ai/cache.ts); null = aus. */
  private readonly cache: AiCache | null;
  /** Anfragen, die gerade an der KI laufen, nach Prüfsumme – eine gleiche Anfrage wartet darauf statt neu zu fragen. */
  private readonly running = new Map<string, SharedRequest>();
  /** Ollama: Prüfen und ggf. Laden des Modells, das gerade läuft – gleichzeitige Anfragen warten darauf (ensureLoaded). */
  private loading: Promise<void> | null = null;
  /** Ollama lädt das Modell gerade (für /api/health). */
  private modelLoading = false;
  /** Die Hinweise zu „rechnet auf dem Prozessor“ stehen schon im Serverfenster – danach nur noch die eine Zeile. */
  private cpuHintsShown = false;

  constructor(
    readonly settings: AiSettings,
    private readonly fetchFn: FetchLike = (input, init) => fetch(input, init),
    private readonly claude: ClaudeGenerate = claudeGenerate,
  ) {
    this.cache = settings.cache && settings.cache.ttlMs > 0 ? new AiCache(settings.cache) : null;
  }

  /** Claude-Modell je Funktion. */
  private get claudeModels(): Record<AiTask, string> {
    return this.settings.claudeModels ?? DEFAULT_CLAUDE_MODELS;
  }

  /**
   * Welche KI gerade nutzbar ist. Fragt Ollama jedes Mal kurz an – wer es später startet, muss nichts neu starten.
   * Bei Claude steht in `model`, welches Modell welche Funktionen übernimmt (describeClaudeModels).
   */
  async status(options: { memory?: boolean } = {}): Promise<AiStatus> {
    const { provider, hasAnthropicKey, ollama } = this.settings;
    if (provider === "claude" || (!provider && hasAnthropicKey)) {
      return { provider: "claude", model: describeClaudeModels(this.claudeModels), state: hasAnthropicKey ? "ready" : "not_configured" };
    }
    const state = await probeOllama(ollama, this.fetchFn);
    // Ein abgelehnter Schlüssel heißt: Da ist eine Weiterleitung eingerichtet, sie passt nur nicht – nicht „keine KI“.
    if (state === "unauthorized") return { provider: "ollama", model: ollama.model, state: "unreachable", reason: "unauthorized" };
    if (!provider && state === "unreachable") return { provider: null, model: null, state: "not_configured" };
    if (!options.memory || state !== "ready") return { provider: "ollama", model: ollama.model, state };
    const running = await runningModel(ollama, this.fetchFn);
    if (running === "unknown") return { provider: "ollama", model: ollama.model, state };
    const memory: AiStatus["memory"] = running
      ? { loaded: true, loading: this.modelLoading, size: running.size, vram: running.vram }
      : { loaded: false, loading: this.modelLoading };
    return { provider: "ollama", model: ollama.model, state, memory };
  }

  /**
   * Dieselbe KI, deren Anfragen an Claude auf `billing` gehen: vorher den Monatsdeckel prüfen, danach die geschätzten
   * Kosten zählen (ai/budget.ts). Ollama kostet nichts und zählt nicht.
   */
  billedTo(billing: AiBilling): AiClient {
    return {
      generate: <T extends z.ZodType>(req: AiRequest<T>) => this.generate(req, billing),
      require: () => this.require(billing),
      warmUp: () => this.warmUp(billing),
    };
  }

  /**
   * KI bereit machen, bevor eine Anfrage kommt (POST /api/ai/warmup, die App ruft das vor jeder KI-Funktion auf): Mit
   * Ollama lädt der Server das Modell, falls es nicht im Speicher ist – mit eigenem Zeitlimit (Backlog V3.1). Mit
   * Claude gibt es nichts zu laden. Wirft wie `require`, z. B. AiError ohne KI oder AiBudgetError.
   */
  async warmUp(billing?: AiBilling): Promise<void> {
    const { provider } = await this.require(billing);
    if (provider === "ollama") await this.ensureLoaded();
  }

  /**
   * Beim Start des Servers im Hintergrund (index.ts): Modell vorladen, damit schon die erste Anfrage schnell geht, und
   * ins Serverfenster schreiben, wann es bereit ist und ob es auf der Grafikkarte rechnet. Wirft nie.
   */
  async preload(): Promise<void> {
    try {
      await this.ensureLoaded();
    } catch {
      // Was schiefging, steht schon im Serverfenster (loadIfNeeded); die erste Anfrage versucht es noch einmal.
    }
  }

  /**
   * Vor jeder Anfrage an Ollama: Ist das Modell mit unserer Kontextlänge im Speicher (GET /api/ps)? Sonst laden – mit
   * eigenem Zeitlimit, damit das Zeitlimit der Antwort nur für die Antwort gilt. Gleichzeitige Anfragen warten auf
   * dasselbe Laden. Verrät Ollama nichts (ältere Fassung), fragt die Anfrage direkt wie früher.
   */
  private ensureLoaded(): Promise<void> {
    this.loading ??= this.loadIfNeeded().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async loadIfNeeded(): Promise<void> {
    const { ollama } = this.settings;
    const running = await runningModel(ollama, this.fetchFn);
    if (running === "unknown") return;
    if (running && (running.contextLength === undefined || running.contextLength === ollama.numCtx)) return;
    console.log(`KI: Ollama lädt ${ollama.model} in den Speicher … (je nach Rechner Sekunden bis wenige Minuten)`);
    const started = Date.now();
    this.modelLoading = true;
    try {
      if (!(await loadModel(ollama, this.fetchFn))) return;
    } catch (err) {
      console.warn(`KI: ${ollama.model} ließ sich nicht laden – ${redact(err instanceof Error ? err.message : String(err))}`);
      throw err;
    } finally {
      this.modelLoading = false;
    }
    const seconds = (Date.now() - started) / 1000;
    const after = await runningModel(ollama, this.fetchFn);
    const memory: RunningModel | null = after === "unknown" ? null : after;
    const share = memory ? gpuShare(memory) : null;
    const hints = share !== null && share < MOSTLY_GPU_SHARE && !this.cpuHintsShown;
    if (hints) this.cpuHintsShown = true;
    console.log(modelLoadedLine({ model: ollama.model, seconds, memory, hints }));
  }

  /**
   * Wirft AiError, wenn keine KI nutzbar ist – damit KI-Endpunkte früh und verständlich abbrechen; mit `billing` und
   * Claude auch AiBudgetError, wenn der Monatsdeckel erreicht ist (z. B. bevor ein Beitrag oder Video geladen wird).
   */
  async require(billing?: AiBilling): Promise<AiStatus & { provider: AiProviderName }> {
    const status = await this.status();
    if (status.state === "ready" && status.provider) {
      if (billing && status.provider === "claude") await billing.budget.check(billing.account);
      return { ...status, provider: status.provider };
    }
    throw this.unusable(status);
  }

  /**
   * Fehler für eine KI, die gerade nicht nutzbar ist. Die App meldet das allgemein („nicht eingerichtet“, „nicht
   * erreichbar“) – das sehen auch Tester:innen über den Tunnel –, was zu tun ist, steht hier im Serverfenster.
   */
  private unusable(status: AiStatus): AiError {
    const where = displayUrl(this.settings.ollama.url);
    const [code, detail]: [AiErrorCode, string] =
      status.state === "model_missing"
        ? ["model_missing", `${status.model} fehlt – „ollama pull ${status.model}“`]
        : status.reason === "unauthorized"
          ? ["unavailable", `Ollama unter ${where} lehnt den Schlüssel ab – stimmt OLLAMA_API_KEY?`]
          : status.state === "unreachable"
            ? ["unavailable", `Ollama unter ${where} antwortet nicht`]
            : status.provider === "claude"
              ? ["not_configured", "Claude gewählt (AI_PROVIDER=claude), aber ANTHROPIC_API_KEY fehlt"]
              : ["not_configured", "keine KI eingerichtet – ANTHROPIC_API_KEY eintragen (kostet API-Guthaben) oder Ollama starten (kostenlos, siehe Startmeldung)"];
    console.warn(`KI-Anfrage abgelehnt: ${detail}`);
    return new AiError(code, detail);
  }

  /**
   * Strukturierte Antwort von der gerade nutzbaren KI – bei Claude mit dem Modell der Funktion. Protokolliert Dauer,
   * Tokens und die geschätzten Kosten im Serverfenster (Ollama ist kostenlos). Gleiche Anfragen beantwortet der
   * Zwischenspeicher (ai/cache.ts, nur für CACHED_TASKS); läuft dieselbe Anfrage gerade, wartet sie darauf. Mit
   * `billing` gilt der Monatsdeckel (ai/budget.ts) – nur für Anfragen, die wirklich an Claude gehen. Mit `req.signal`
   * („Abbrechen“) endet die Anfrage sofort mit dessen Grund, und die Verbindung zur KI wird getrennt (V0.3 Teil 5).
   */
  async generate<T extends z.ZodType>(req: AiRequest<T>, billing?: AiBilling): Promise<z.infer<T>> {
    req.signal?.throwIfAborted();
    const { provider } = await this.require();
    const model = provider === "claude" ? this.claudeModels[req.task] : this.settings.ollama.model;
    const label = `KI ${provider === "claude" ? "Claude" : "Ollama"} (${model}), ${AI_TASK_LABELS[req.task]}`;
    // Nur Claude kostet Geld; Antworten aus dem Zwischenspeicher und das Warten auf eine laufende Anfrage kosten nichts.
    const metered = provider === "claude" ? billing : undefined;
    const cache = CACHED_TASKS.has(req.task) ? this.cache : null;
    if (!cache) return this.ask(provider, model, req, label, metered);
    const key = aiRequestKey(provider, model, req);
    const cached = cache.get(key);
    if (cached !== undefined) {
      console.log(`${label}: aus dem Zwischenspeicher – keine neue Anfrage an die KI, kostenlos`);
      return cached as z.infer<T>;
    }
    let shared = this.running.get(key);
    if (shared) {
      console.log(`${label}: dieselbe Anfrage läuft schon – wartet auf deren Antwort statt neu zu fragen`);
    } else {
      // Die Anfrage an die KI bekommt ein eigenes Signal: Sie gehört allen, die darauf warten (SharedRequest).
      const abort = new AbortController();
      const entry: SharedRequest = { waiting: 0, abort, answer: Promise.resolve() };
      entry.answer = this.ask(provider, model, { ...req, signal: abort.signal }, label, metered)
        .then((data) => {
          cache.set(key, data);
          return data;
        })
        .finally(() => {
          if (this.running.get(key) === entry) this.running.delete(key);
        });
      // Wer abgebrochen hat, wartet nicht mehr auf den Fehler – er gilt trotzdem als behandelt.
      entry.answer.catch(() => undefined);
      this.running.set(key, entry);
      shared = entry;
    }
    shared.waiting++;
    try {
      // Jede wartende Anfrage bekommt ihre eigene Kopie.
      return structuredClone(await untilAborted(shared.answer, req.signal)) as z.infer<T>;
    } finally {
      shared.waiting--;
      // Wartet niemand mehr auf eine Anfrage, die noch läuft: abbrechen – eine neue gleiche Anfrage fragt dann neu.
      if (shared.waiting === 0 && this.running.get(key) === shared) {
        this.running.delete(key);
        shared.abort.abort(req.signal?.reason);
      }
    }
  }

  /**
   * Eine Anfrage an die KI, mit Dauer, Tokens und Kosten im Serverfenster. Mit `billing` (nur bei Claude) vorher den
   * Monatsdeckel prüfen und danach die Kosten zählen – auch die einer unbrauchbaren oder abgebrochenen Antwort.
   */
  private async ask<T extends z.ZodType>(provider: AiProviderName, model: string, req: AiRequest<T>, label: string, billing?: AiBilling): Promise<z.infer<T>> {
    if (billing) await billing.budget.check(billing.account);
    // Erst das Modell laden (eigenes Zeitlimit), dann zählt die Zeit für die Antwort. Wer abbricht, wartet nicht weiter –
    // das Laden läuft für die nächste Anfrage weiter.
    if (provider === "ollama") await untilAborted(this.ensureLoaded(), req.signal);
    // Bis hier ist nichts an die KI gegangen – also auch nichts zu zählen.
    req.signal?.throwIfAborted();
    const started = Date.now();
    const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
    try {
      const { data, usage } = provider === "claude" ? await this.claude(req, model) : await ollamaGenerate(this.settings.ollama, req, this.fetchFn);
      const tokens = `${usage.inputTokens ?? "?"} Tokens rein, ${usage.outputTokens ?? "?"} raus`;
      const month = billing ? await charge(billing, usage, model) : "";
      console.log(`${label}: ${seconds()} s, ${tokens}, ${provider === "claude" ? claudeCost(usage, model) : "kostenlos"}${month}`);
      return data;
    } catch (err) {
      if (req.signal?.aborted) {
        // Was Anthropic für eine abgebrochene Anfrage berechnet, sagt die API nicht: zählen wie eine vollständige Antwort.
        let cost = "";
        if (provider === "claude") {
          const usage = abortedUsage(req);
          cost = billing
            ? ` – gezählt wie eine vollständige Antwort: ${claudeCost(usage, model)}${await charge(billing, usage, model)}`
            : ` – geschätzt wie eine vollständige Antwort: ${claudeCost(usage, model)}`;
        }
        console.log(`${label}: abgebrochen nach ${seconds()} s${cost}`);
        throw err;
      }
      if (billing && err instanceof AnalysisError && err.usage) await charge(billing, err.usage, model);
      console.warn(`${label}: fehlgeschlagen nach ${seconds()} s – ${redact(err instanceof Error ? err.message : String(err))}`);
      throw err;
    }
  }
}

/**
 * Kosten einer Anfrage zum Monatsdeckel zählen (ai/budget.ts) – ein Modell ohne bekannten Preis zum höchsten bekannten,
 * lieber zu viel als gar nichts. Liefert „ – diesen Monat 0,42 $ von 5 $“ fürs Serverfenster. Scheitert die Datenbank,
 * nur ein Hinweis: Die Antwort ist schon da und bezahlt.
 */
async function charge(billing: AiBilling, usage: AiUsage, model: string): Promise<string> {
  try {
    const spent = await billing.budget.add(billing.account, estimateClaudeCost(usage, model, HIGHEST_CLAUDE_PRICE) ?? 0);
    const { totalUsd } = billing.budget.settings;
    return ` – diesen Monat ${formatBudgetUsd(spent.usd)}${totalUsd > 0 ? ` von ${formatBudgetUsd(totalUsd)}` : ""}`;
  } catch (err) {
    console.warn(`KI-Kosten nicht zum Monatsdeckel gezählt – ${redact(err instanceof Error ? err.message : String(err))}`);
    return "";
  }
}

/**
 * „rund 0,0078 $“ – oder warum es keine Schätzung gibt; nach einem serverseitigen Fallback dazu, welches Modell
 * geantwortet hat (dieselbe Fassung mit Datum dahinter ist kein Fallback).
 */
function claudeCost(usage: AiResult<unknown>["usage"], model: string): string {
  const cost = estimateClaudeCost(usage, model);
  const text = cost === null ? "Kosten unbekannt (Preis des Modells fehlt in ai/models.ts)" : `rund ${formatUsd(cost)}`;
  const answered = usage.model;
  return answered && answered !== model && !answered.startsWith(`${model}-`) ? `${text} – geantwortet hat ${answered} (Fallback)` : text;
}
