import type { Db } from "../storage/db.js";

// Monatsdeckel für die Kosten der Claude-API (Backlog-Punkt 9, Teil 3; docs/MONETARISIERUNG.md): Der Server zählt je
// Kalendermonat (UTC, wie die Abrechnung bei Anthropic) die geschätzten Kosten jeder Anfrage an Claude – für alle
// zusammen und je Konto. Ohne Konto zählen alle Anfragen zusammen wie ein Konto: Dafür merkt sich der Server weder Gerät
// noch Adresse (beides ließe sich ohnehin wechseln), und wer ein Konto hat, kann weiter, auch wenn ohne Konto viel
// gefragt wurde. Ist ein Deckel erreicht, antworten die KI-Funktionen bis zum Monatsende mit 429 `ai_budget_exceeded`.
// Ollama kostet nichts und zählt nicht (ai/provider.ts). Gleichzeitige Anfragen können den Deckel um ein paar Cent
// überschreiten – geprüft wird vor, gezählt nach der Antwort.
// Gezählt wird in Millionstel Dollar als ganze Zahl (storage/db.ts: nur TEXT und INTEGER).

export interface AiBudgetSettings {
  /** Höchstens so viele US-Dollar im Monat für alle zusammen (AI_BUDGET_USD_PER_MONTH); 0 = kein Deckel. */
  totalUsd: number;
  /** Höchstens so viele US-Dollar im Monat je Konto und für alle ohne Konto zusammen (AI_BUDGET_USD_PER_ACCOUNT); 0 = kein Deckel. */
  perAccountUsd: number;
}

/**
 * Ohne Angabe: 5 $ im Monat für alle zusammen, 1 $ je Konto. Ein eifriges Konto braucht mit Sonnet 5.5 rund 0,78 $ im
 * Monat (docs/MONETARISIERUNG.md) – mehr kostet nur, wer es in server/.env einträgt.
 */
export const DEFAULT_AI_BUDGET: AiBudgetSettings = { totalUsd: 5, perAccountUsd: 1 };

/**
 * Größter Deckel: Postgres speichert INTEGER bis 2.147.483.647, in Millionstel Dollar also gut 2.147 $ je Monat. Ohne
 * Deckel und darüber zählt der Server nicht weiter (ai/provider.ts schreibt das ins Protokoll), die KI geht weiter.
 */
export const MAX_AI_BUDGET_USD = 2000;

const MICRO = 1_000_000;

/** AI_BUDGET_USD_PER_MONTH und AI_BUDGET_USD_PER_ACCOUNT: Beträge mit Komma oder Punkt, 0 = kein Deckel. */
export function parseAiBudget(env: NodeJS.ProcessEnv = process.env): { ok: true; budget: AiBudgetSettings } | { ok: false; problem: string } {
  const read = (name: string, fallback: number): number | string => {
    const value = env[name]?.trim() ?? "";
    if (value === "") return fallback;
    const amount = /^\d{1,6}([.,]\d{1,6})?$/.test(value) ? Number(value.replace(",", ".")) : Number.NaN;
    if (Number.isFinite(amount) && amount <= MAX_AI_BUDGET_USD) return amount;
    return `${name}="${value}" ist kein Betrag in US-Dollar (z. B. 5 oder 12,50; höchstens ${MAX_AI_BUDGET_USD}; 0 = kein Deckel).`;
  };
  const totalUsd = read("AI_BUDGET_USD_PER_MONTH", DEFAULT_AI_BUDGET.totalUsd);
  const perAccountUsd = read("AI_BUDGET_USD_PER_ACCOUNT", DEFAULT_AI_BUDGET.perAccountUsd);
  if (typeof totalUsd === "string") return { ok: false, problem: totalUsd };
  if (typeof perAccountUsd === "string") return { ok: false, problem: perAccountUsd };
  return { ok: true, budget: { totalUsd, perAccountUsd } };
}

/** Kalendermonat nach UTC, z. B. „2026-12“. */
export const budgetMonth = (now: number): string => new Date(now).toISOString().slice(0, 7);

const monthStart = (now: number, offset: number) => {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
};

/** Ab wann wieder gezählt wird: der Erste des nächsten Monats, 0 Uhr UTC (ISO). */
export const monthResetAt = (now: number): string => monthStart(now, 1).toISOString();

/** total – der Deckel für alle zusammen; account – der eines Kontos; anonymous – der für alle ohne Konto zusammen. */
export type AiBudgetScope = "total" | "account" | "anonymous";

/** Ein Deckel ist erreicht: 429 `ai_budget_exceeded` mit `scope`, `resetAt` und `retryAfter` (Sekunden, app.ts). */
export class AiBudgetError extends Error {
  readonly resetAt: string;
  readonly retryAfter: number;

  constructor(
    readonly scope: AiBudgetScope,
    now: number = Date.now(),
  ) {
    super(`ai_budget_exceeded: ${scope}`);
    this.resetAt = monthResetAt(now);
    this.retryAfter = Math.max(1, Math.ceil((Date.parse(this.resetAt) - now) / 1000));
  }
}

/** Stand eines Monats: geschätzte Kosten in US-Dollar und Zahl der Anfragen an Claude. */
export interface AiMonthSpend {
  month: string;
  usd: number;
  requests: number;
}

/** Zeilen in ai_spend: alle zusammen, alle ohne Konto zusammen, je Konto. */
const ALL = "all";
const ANONYMOUS = "anonymous";
const payerOf = (account: string | null) => (account === null ? ANONYMOUS : `user:${account}`);

/** Millionstel Dollar, aufgerundet (die kleinste Anfrage zählt mindestens 1); gegen Rundungsrauschen knapp darunter. */
const toMicro = (usd: number) => Math.max(0, Math.ceil(usd * MICRO - 1e-6));

interface SpendRow {
  month: string;
  micro_usd: number | string;
  requests: number | string;
}

const toSpend = (row: SpendRow): AiMonthSpend => ({ month: row.month, usd: Number(row.micro_usd) / MICRO, requests: Number(row.requests) });

const ADD = `INSERT INTO ai_spend (month, payer, micro_usd, requests) VALUES (?, ?, ?, 1)
  ON CONFLICT (month, payer) DO UPDATE SET micro_usd = ai_spend.micro_usd + excluded.micro_usd, requests = ai_spend.requests + 1`;

export class AiBudget {
  /** Für welchen Monat alte Zeilen schon gelöscht sind (einmal je Monat und Server reicht). */
  private purgedFor: string | null = null;

  constructor(
    readonly settings: AiBudgetSettings,
    private readonly db: Db,
    private readonly now: () => number = Date.now,
  ) {}

  /** Wirft AiBudgetError, wenn der Deckel für alle zusammen oder der des Kontos (bzw. ohne Konto) erreicht ist. */
  async check(account: string | null): Promise<void> {
    const { totalUsd, perAccountUsd } = this.settings;
    if (totalUsd <= 0 && perAccountUsd <= 0) return;
    const now = this.now();
    const payer = payerOf(account);
    const rows = await this.db.all<{ payer: string; micro_usd: number | string }>(
      "SELECT payer, micro_usd FROM ai_spend WHERE month = ? AND payer IN (?, ?)",
      [budgetMonth(now), ALL, payer],
    );
    const spent = (who: string) => Number(rows.find((r) => r.payer === who)?.micro_usd ?? 0);
    const reached = (who: string, limitUsd: number) => limitUsd > 0 && spent(who) >= Math.round(limitUsd * MICRO);
    // Zuerst der Deckel für alle – dagegen hilft auch kein Konto.
    if (reached(ALL, totalUsd)) throw this.blocked("total", now);
    if (reached(payer, perAccountUsd)) throw this.blocked(account === null ? "anonymous" : "account", now);
  }

  /** Zählt eine Anfrage an Claude mit ihren geschätzten Kosten und liefert den Stand des Monats für alle zusammen. */
  async add(account: string | null, usd: number): Promise<AiMonthSpend> {
    const now = this.now();
    const month = budgetMonth(now);
    const micro = toMicro(usd);
    await this.db.transaction(async (tx) => {
      await tx.run(ADD, [month, ALL, micro]);
      await tx.run(ADD, [month, payerOf(account), micro]);
    });
    await this.purge(now);
    return this.spent();
  }

  /** Stand des laufenden Monats für alle zusammen (Startmeldung, Serverfenster). */
  async spent(): Promise<AiMonthSpend> {
    const month = budgetMonth(this.now());
    const row = await this.db.get<SpendRow>("SELECT month, micro_usd, requests FROM ai_spend WHERE month = ? AND payer = ?", [month, ALL]);
    return row ? toSpend(row) : { month, usd: 0, requests: 0 };
  }

  /** Summen aller Monate für alle zusammen, der neueste zuerst. */
  async months(): Promise<AiMonthSpend[]> {
    return (await this.db.all<SpendRow>("SELECT month, micro_usd, requests FROM ai_spend WHERE payer = ? ORDER BY month DESC", [ALL])).map(toSpend);
  }

  /** „Meine Daten exportieren“: was zum Konto gezählt ist, der neueste Monat zuerst. */
  async exportFor(accountId: string): Promise<AiMonthSpend[]> {
    return (await this.db.all<SpendRow>("SELECT month, micro_usd, requests FROM ai_spend WHERE payer = ? ORDER BY month DESC", [payerOf(accountId)])).map(
      toSpend,
    );
  }

  /** Konto löschen: dessen Zählung mit (die Summe für alle bleibt). */
  async removeAccount(accountId: string): Promise<void> {
    await this.db.run("DELETE FROM ai_spend WHERE payer = ?", [payerOf(accountId)]);
  }

  private blocked(scope: AiBudgetScope, now: number): AiBudgetError {
    const err = new AiBudgetError(scope, now);
    const which = { total: "für alle zusammen", account: "eines Kontos", anonymous: "für alle ohne Konto" }[scope];
    console.log(`KI: Monatsdeckel ${which} erreicht – keine Anfrage an Claude bis ${err.resetAt.slice(0, 10)} (UTC)`);
    return err;
  }

  /**
   * Die Zählung je Konto und ohne Konto nur bis zum Ende des Folgemonats (so steht es in der Datenschutzerklärung, B3);
   * die Summen je Monat für alle zusammen bleiben – sie betreffen niemanden persönlich. index.ts ruft das beim Start und
   * einmal am Tag auf, damit es auch ohne neue Anfrage an Claude gilt.
   */
  async purgeOld(): Promise<void> {
    const now = this.now();
    await this.db.run("DELETE FROM ai_spend WHERE payer <> ? AND month < ?", [ALL, budgetMonth(monthStart(now, -1).getTime())]);
    this.purgedFor = budgetMonth(now);
  }

  /** Beim Zählen: höchstens einmal je Monat aufräumen. */
  private async purge(now: number) {
    if (this.purgedFor !== budgetMonth(now)) await this.purgeOld();
  }
}
