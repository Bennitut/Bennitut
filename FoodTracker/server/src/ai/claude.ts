import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AiError, AnalysisError, type AiRequest, type AiResult, type AiUsage } from "./types.js";

// Liest ANTHROPIC_API_KEY aus der Umgebung (oder aus server/.env). Der Schlüssel bleibt auf dem Server,
// die App spricht nur mit diesem Backend. Erst bei Bedarf erzeugen, damit alles andere ohne Schlüssel läuft.
let client: Anthropic | undefined;
const getClient = () => (client ??= new Anthropic());

/**
 * Strukturierte Antwort von Claude (kostet API-Guthaben bei Anthropic). Welches Modell, entscheidet `Ai` je Funktion
 * (ai/models.ts, CLAUDE_MODEL bzw. CLAUDE_MODEL_<FUNKTION>).
 */
export async function claudeGenerate<T extends z.ZodType>(req: AiRequest<T>, model: string): Promise<AiResult<z.infer<T>>> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...(req.images ?? []).map(
      ({ data, mediaType }): Anthropic.Beta.BetaContentBlockParam => ({ type: "image", source: { type: "base64", media_type: mediaType, data } }),
    ),
    { type: "text", text: req.text },
  ];
  let response;
  try {
    response = await getClient().beta.messages.parse(
      {
        model,
        max_tokens: 16000,
        // Lehnt das Modell eine Anfrage ab, übernimmt serverseitig ein passendes Ersatzmodell (Haiku 5.5 hat keins –
        // dort bleibt es bei der Ablehnung).
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: req.system,
        messages: [{ role: "user", content }],
        output_config: { format: betaZodOutputFormat(req.schema) },
      },
      // „Abbrechen“ trennt die Verbindung zu Anthropic, statt nur das Ergebnis zu verwerfen.
      { signal: req.signal },
    );
  } catch (err) {
    if (req.signal?.aborted) throw req.signal.reason;
    throw toAiError(err, model);
  }
  // Auch unbrauchbare Antworten kosten Tokens – der Verbrauch geht mit, damit er zum Monatsdeckel zählt (ai/budget.ts).
  const usage = claudeUsage(response, model);
  if (response.stop_reason === "refusal") throw new AnalysisError("refused", usage);
  if (response.stop_reason === "max_tokens") throw new AnalysisError("too_long", usage);
  if (!response.parsed_output) throw new AnalysisError("unreadable", usage);
  return { data: response.parsed_output as z.infer<T>, usage };
}

/** Der Teil einer Antwort der Claude-API, aus dem Tokens und Modell kommen. */
interface UsageSource {
  model?: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    iterations?: readonly { model?: string | null; input_tokens: number; output_tokens: number }[] | null;
  };
}

/**
 * Tokens und Modell einer Antwort – nach einem Fallback mit jedem Versuch (usage.iterations), denn laut Claude-Doku
 * beschreibt das obere `usage` nur den Versuch, der die Antwort geliefert hat.
 */
export function claudeUsage(response: UsageSource, requestedModel: string): AiUsage {
  const usage: AiUsage = {
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    model: response.model || requestedModel,
  };
  const iterations = response.usage.iterations ?? [];
  if (iterations.length > 0) {
    usage.attempts = iterations.map((it) => ({ model: it.model || requestedModel, inputTokens: it.input_tokens, outputTokens: it.output_tokens }));
  }
  return usage;
}

/** Fehler der Claude-API in verständliche Codes für die App übersetzen; Unbekanntes bleibt „internal“. */
export function toAiError(err: unknown, model: string): unknown {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new AiError("not_configured", "Claude lehnt ANTHROPIC_API_KEY ab");
  }
  if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message)) {
    return new AiError("not_configured", "kein API-Guthaben bei Anthropic");
  }
  // Ein vertipptes CLAUDE_MODEL bzw. CLAUDE_MODEL_<FUNKTION> – oder ein Modell, das es nicht mehr gibt.
  if (err instanceof Anthropic.NotFoundError) {
    return new AiError("not_configured", `Claude kennt das Modell „${model}“ nicht – CLAUDE_MODEL bzw. CLAUDE_MODEL_<FUNKTION> prüfen`);
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) return new AiError("timeout", "Claude");
  if (err instanceof Anthropic.APIConnectionError || err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError) {
    return new AiError("unavailable", `Claude: ${err.message}`);
  }
  return err;
}
