import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aiStartingStore, warmUpAi } from "../src/lib/aiWarmup";

// Backlog V3.1: Vor jeder KI-Funktion macht der Server die KI bereit (POST /api/ai/warmup – mit Ollama lädt er das
// Modell). Dauert das, zeigt die App „Die KI wird gestartet …“ statt nur zu warten.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Fehler wie ApiError aus lib/api.ts (der Test kann api.ts nicht laden – dort stecken native Module). */
const apiError = (code: string) => Object.assign(new Error(code), { code, details: {} });

/** Jeder Wechsel von „wird gestartet“, wie ihn ein Bildschirm über useSyncExternalStore sieht. */
function watchStarting() {
  const seen: boolean[] = [];
  const stop = aiStartingStore.subscribe(() => seen.push(aiStartingStore.get()));
  return { seen, stop };
}

describe("KI vor der Anfrage bereit machen", () => {
  it("zeigt nichts, wenn die KI gleich bereit ist", async () => {
    const watch = watchStarting();
    await warmUpAi(() => sleep(5), 50);
    watch.stop();
    assert.deepEqual(watch.seen, []);
    assert.equal(aiStartingStore.get(), false);
  });

  it("zeigt „wird gestartet“, solange das Laden länger als einen Moment dauert", async () => {
    const watch = watchStarting();
    let during = false;
    await warmUpAi(async () => {
      await sleep(80);
      during = aiStartingStore.get();
    }, 20);
    watch.stop();
    assert.equal(during, true);
    assert.deepEqual(watch.seen, [true, false]);
    assert.equal(aiStartingStore.get(), false);
  });

  it("übergeht Fehler beim Vorbereiten und beendet den Hinweis – die KI-Anfrage danach meldet sie wie bisher", async () => {
    // Keine KI, Budget aufgebraucht, keine Verbindung oder ein älterer Server ohne /api/ai/warmup: Die eigentliche
    // Anfrage geht trotzdem hinaus und bringt dieselbe Meldung wie vor V3.1 (die Einwilligung gilt für sie).
    await warmUpAi(async () => {
      await sleep(40);
      throw apiError("ai_not_configured");
    }, 10);
    assert.equal(aiStartingStore.get(), false);
    for (const code of ["network", "internal", "ai_budget_exceeded"]) await warmUpAi(() => Promise.reject(apiError(code)), 10);
    assert.equal(aiStartingStore.get(), false);
  });

  it("zeigt den Hinweis, bis die letzte von mehreren gleichzeitigen Vorbereitungen fertig ist", async () => {
    const first = warmUpAi(() => sleep(60), 10);
    const second = warmUpAi(() => sleep(120), 10);
    await first;
    assert.equal(aiStartingStore.get(), true);
    await second;
    assert.equal(aiStartingStore.get(), false);
  });
});
