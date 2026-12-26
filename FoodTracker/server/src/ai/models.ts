import type { AiUsage } from "./types.js";

// Welches Claude-Modell welche KI-Funktion übernimmt und was eine Anfrage ungefähr kostet (Backlog-Punkt 9,
// docs/MONETARISIERUNG.md). Ollama ist kostenlos und nimmt für alles OLLAMA_MODEL.

/** Die KI-Funktionen des Servers (ai/tasks.ts). */
export type AiTask = "photo" | "receipt" | "import" | "plan" | "improve" | "translate";

export const AI_TASKS: readonly AiTask[] = ["photo", "receipt", "import", "plan", "improve", "translate"];

/** Namen fürs Serverfenster. */
export const AI_TASK_LABELS: Record<AiTask, string> = {
  photo: "Foto-Erkennung",
  receipt: "Kassenbon",
  import: "Rezept-Import",
  plan: "KI-Wünsche im Plan",
  improve: "Rezepttext verbessern",
  translate: "Übersetzen",
};

/**
 * Das günstigste Modell, das für die Funktion taugt (Stand 04.12.2026): Haiku 5.5 für reine Texte (Übersetzen, Text
 * verbessern), Sonnet 5.5 dort, wo Bilder gelesen oder Rezepte erdacht werden – ob Haiku Fotos, Kassenbons und
 * Texteinblendungen gut genug liest, ist noch nicht mit echten Fotos verglichen. Opus 5.5 kostet doppelt so viel wie
 * Sonnet und wird nur genommen, wenn es jemand einträgt (CLAUDE_MODEL bzw. CLAUDE_MODEL_<FUNKTION>).
 */
export const DEFAULT_CLAUDE_MODELS: Record<AiTask, string> = {
  photo: "claude-sonnet-5-5",
  receipt: "claude-sonnet-5-5",
  import: "claude-sonnet-5-5",
  plan: "claude-sonnet-5-5",
  improve: "claude-haiku-5-5",
  translate: "claude-haiku-5-5",
};

/** CLAUDE_MODEL_<FUNKTION> vor CLAUDE_MODEL (für alle) vor dem Standard; leere Werte zählen nicht. */
export function claudeModelsFromEnv(env: NodeJS.ProcessEnv = process.env): Record<AiTask, string> {
  const all = env.CLAUDE_MODEL?.trim();
  return Object.fromEntries(
    AI_TASKS.map((task) => [task, env[`CLAUDE_MODEL_${task.toUpperCase()}`]?.trim() || all || DEFAULT_CLAUDE_MODELS[task]]),
  ) as Record<AiTask, string>;
}

/** Fürs Serverfenster und /api/health: ein Modell für alles – oder welches Modell welche Funktionen übernimmt. */
export function describeClaudeModels(models: Record<AiTask, string>): string {
  const groups = new Map<string, string[]>();
  for (const task of AI_TASKS) groups.set(models[task], [...(groups.get(models[task]) ?? []), AI_TASK_LABELS[task]]);
  if (groups.size === 1) return [...groups.keys()][0]!;
  const list = (labels: string[]) => (labels.length > 1 ? `${labels.slice(0, -1).join(", ")} und ${labels.at(-1)}` : labels[0]);
  return [...groups].map(([model, labels]) => `${model} für ${list(labels)}`).join("; ");
}

/** US-Dollar je Million Tokens; `above` gilt, wenn die Eingabe einer Anfrage mehr als `above.from` Tokens hat. */
export interface ClaudePrice {
  input: number;
  output: number;
  above?: { from: number; input: number; output: number };
}

/** Preise der Claude-API laut https://platform.claude.com/docs/en/about-claude/pricing (abgerufen am 04.12.2026). */
export const CLAUDE_PRICES: Record<string, ClaudePrice> = {
  "claude-fable-5-2": { input: 8, output: 40 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, above: { from: 100_000, input: 0.5, output: 2.5 } },
};

/** Preis eines Modells, auch mit Datum dahinter (z. B. claude-sonnet-5-5-20260915); null = unbekannt. */
export function claudePrice(model: string): ClaudePrice | null {
  const id = Object.keys(CLAUDE_PRICES)
    .filter((known) => model === known || model.startsWith(`${known}-`))
    .sort((a, b) => b.length - a.length)[0];
  return id ? CLAUDE_PRICES[id]! : null;
}

/** Der höchste bekannte Preis (nach der Ausgabe) – für den Monatsdeckel, wenn ein Modell keinen Eintrag hat. */
export const HIGHEST_CLAUDE_PRICE: ClaudePrice = Object.values(CLAUDE_PRICES).reduce((a, b) => (b.output > a.output ? b : a));

/**
 * Geschätzte Kosten einer Anfrage in US-Dollar: jeder Versuch (bei einem Fallback auch der abgelehnte) zum Preis seines
 * Modells – eher etwas zu hoch, denn manche Ablehnungen berechnet Anthropic nicht. Ein Modell ohne bekannten Preis
 * kostet `fallbackPrice`; null = Preis (ohne `fallbackPrice`) oder Tokens unbekannt.
 */
export function estimateClaudeCost(usage: AiUsage, requestedModel: string, fallbackPrice?: ClaudePrice): number | null {
  const attempts = usage.attempts?.length
    ? usage.attempts
    : usage.inputTokens === undefined || usage.outputTokens === undefined
      ? null
      : [{ model: usage.model ?? requestedModel, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens }];
  if (!attempts) return null;
  let total = 0;
  for (const attempt of attempts) {
    const price = claudePrice(attempt.model) ?? fallbackPrice;
    if (!price) return null;
    const rate = price.above && attempt.inputTokens > price.above.from ? price.above : price;
    total += (attempt.inputTokens * rate.input + attempt.outputTokens * rate.output) / 1_000_000;
  }
  return total;
}

/**
 * Tokens je Bild für abgebrochene Anfragen: Claude rechnet etwa Breite × Höhe ÷ 750 – ein Foto einer Mahlzeit mit 1600 ×
 * 1200 Pixeln (größer schickt die App es nicht) also rund 2560, Einzelbilder aus Videos (höchstens 1280 Pixel) weniger.
 */
export const ABORTED_IMAGE_TOKENS = 2600;
/** Tokens der Antwort für abgebrochene Anfragen: mehr, als ein langes Rezept mit Zutaten und Schritten braucht. */
export const ABORTED_OUTPUT_TOKENS = 2000;

/**
 * Verbrauch einer abgebrochenen Anfrage an Claude für den Monatsdeckel (ai/budget.ts). Was Anthropic davon berechnet,
 * verrät die API nicht – gezählt wird deshalb wie für eine vollständige Antwort, eher zu hoch: ein Token je 3 Zeichen
 * Text, je Bild ABORTED_IMAGE_TOKENS, dazu ABORTED_OUTPUT_TOKENS Antwort.
 */
export function abortedUsage(req: { system: string; text: string; images?: readonly unknown[] }): AiUsage {
  return {
    inputTokens: Math.ceil((req.system.length + req.text.length) / 3) + (req.images?.length ?? 0) * ABORTED_IMAGE_TOKENS,
    outputTokens: ABORTED_OUTPUT_TOKENS,
  };
}

/** „0,0078 $“ – zwei geltende Ziffern reichen für eine Schätzung. */
export function formatUsd(amount: number): string {
  return `${amount.toLocaleString("de-AT", { maximumSignificantDigits: 2 })} $`;
}

/** Beträge für den Monatsdeckel: ab 1 $ mit höchstens zwei Nachkommastellen („12,5 $“), darunter wie formatUsd („0,42 $“). */
export function formatBudgetUsd(amount: number): string {
  return amount >= 1 ? `${amount.toLocaleString("de-AT", { maximumFractionDigits: 2 })} $` : formatUsd(amount);
}
