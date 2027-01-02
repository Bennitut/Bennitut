// Die Zeile zum Server im Profil: verbunden mit Claude, mit lokaler KI (Ollama), ohne KI oder nicht erreichbar.
// Ohne native Module, damit sie in test/ läuft.

/** Antwort von GET /api/health (siehe server/src/ai/provider.ts, AiStatus). */
export interface ServerHealth {
  ok: boolean;
  ai?: {
    provider: "claude" | "ollama" | null;
    model: string | null;
    state: "ready" | "not_configured" | "unreachable" | "model_missing";
    /**
     * Nur Ollama: ob das Modell geladen ist und wie viel davon im Grafikspeicher liegt (`vram` gegenüber `size`, Backlog
     * V3.1); ältere Server bzw. Ollama-Fassungen ohne.
     */
    memory?: { loaded: false; loading: boolean } | { loaded: true; loading: boolean; size: number; vram: number };
  };
  /**
   * Rezept-Import: Plattformen, deren Links der Server liest (lib/socialLink.ts, importPlatforms), und ob er
   * hochgeladene Videos auswertet (lib/videoJob.ts, videoImportSupport); ältere ohne.
   */
  import?: { platforms?: string[]; video?: { maxBytes: number; maxSeconds: number; transcription: boolean } };
  /** Kontaktformular (lib/contact.ts): true, wenn der Server POST /api/contact kennt; ältere ohne. */
  contact?: boolean;
  /** „Sicherung auf dem Server löschen“ (lib/diaryBackup.ts): `deleteDevice`, wenn der Server DELETE /api/diary/device kennt; ältere ohne. */
  diary?: { deleteDevice?: boolean };
  /** „Bewertung zurücknehmen“ (lib/ratings.ts): `remove`, wenn der Server DELETE …/rating kennt; ältere ohne. */
  ratings?: { remove?: boolean };
  /**
   * Arten von Einwilligungen, die der Server nachweist (/api/consents); ältere ohne. Mit „directory“ zeigt er im
   * Nutzerverzeichnis nur Konten, die zugestimmt haben (lib/directoryConsent.ts).
   */
  consents?: string[];
  /** Haushalt teilen (/api/household, lib/household.ts) mit seinen Grenzen; ältere Server ohne. */
  household?: { maxMembers: number; inviteDays: number };
}

export type ServerLineKey =
  | "profile.serverChecking"
  | "profile.serverClaude"
  | "profile.serverLocalAi"
  | "profile.serverLocalAiCpu"
  | "profile.serverModelMissing"
  | "profile.serverNoAi"
  | "profile.serverConnected"
  | "profile.serverOffline";

/**
 * Ob die lokale KI größtenteils auf dem Prozessor rechnet: weniger als die Hälfte des Modells im Grafikspeicher (wie
 * im Server, server/src/ai/ollama.ts, MOSTLY_GPU_SHARE). Ein Teil im Arbeitsspeicher ist normal.
 */
function onCpu(memory: NonNullable<ServerHealth["ai"]>["memory"]): boolean {
  return !!memory?.loaded && memory.size > 0 && memory.vram < memory.size * 0.5;
}

/**
 * Welcher Text im Profil steht. `health`: undefined = wird noch geprüft, null = keine Antwort.
 * Ein älterer Server ohne `ai` in der Antwort gilt nur als verbunden.
 */
export function serverLine(health: ServerHealth | null | undefined): { key: ServerLineKey; model: string } {
  if (health === undefined) return { key: "profile.serverChecking", model: "" };
  if (!health?.ok) return { key: "profile.serverOffline", model: "" };
  const ai = health.ai;
  const model = ai?.model ?? "";
  if (!ai) return { key: "profile.serverConnected", model };
  if (ai.state === "ready" && ai.provider === "claude") return { key: "profile.serverClaude", model };
  if (ai.state === "ready") return { key: onCpu(ai.memory) ? "profile.serverLocalAiCpu" : "profile.serverLocalAi", model };
  if (ai.state === "model_missing") return { key: "profile.serverModelMissing", model };
  return { key: "profile.serverNoAi", model };
}
