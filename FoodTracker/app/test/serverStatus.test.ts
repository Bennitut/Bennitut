import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serverLine } from "../src/lib/serverStatus";

describe("Profilzeile zum Server", () => {
  it("zeigt, ob und mit welcher KI der Server verbunden ist", () => {
    assert.deepEqual(serverLine(undefined), { key: "profile.serverChecking", model: "" });
    assert.deepEqual(serverLine(null), { key: "profile.serverOffline", model: "" });
    assert.deepEqual(serverLine({ ok: true, ai: { provider: "claude", model: "claude-opus-5-5", state: "ready" } }).key, "profile.serverClaude");
    assert.deepEqual(serverLine({ ok: true, ai: { provider: "ollama", model: "gemma4:e4b", state: "ready" } }), { key: "profile.serverLocalAi", model: "gemma4:e4b" });
    assert.deepEqual(serverLine({ ok: true, ai: { provider: "ollama", model: "gemma4:e4b", state: "model_missing" } }), {
      key: "profile.serverModelMissing",
      model: "gemma4:e4b",
    });
    assert.equal(serverLine({ ok: true, ai: { provider: null, model: null, state: "not_configured" } }).key, "profile.serverNoAi");
    assert.equal(serverLine({ ok: true, ai: { provider: "ollama", model: "gemma4:e4b", state: "unreachable" } }).key, "profile.serverNoAi");
    assert.equal(serverLine({ ok: true, ai: { provider: "claude", model: "claude-opus-5-5", state: "not_configured" } }).key, "profile.serverNoAi");
  });

  it("nimmt einen älteren Server ohne KI-Angabe als verbunden", () => {
    assert.equal(serverLine({ ok: true }).key, "profile.serverConnected");
  });

  it("sagt, wenn die lokale KI ohne Grafikkarte rechnet – dann dauern Antworten länger (Backlog V3.1)", () => {
    const local = (memory: NonNullable<NonNullable<Parameters<typeof serverLine>[0]>["ai"]>["memory"]) =>
      serverLine({ ok: true, ai: { provider: "ollama", model: "gemma4:e4b", state: "ready", memory } });
    // Benjamins Laptop am 08.12.2026: 0,4 GB im Grafikspeicher.
    assert.deepEqual(local({ loaded: true, loading: false, size: 7_600_000_000, vram: 406_700_686 }), { key: "profile.serverLocalAiCpu", model: "gemma4:e4b" });
    assert.equal(local({ loaded: true, loading: false, size: 7_600_000_000, vram: 0 }).key, "profile.serverLocalAiCpu");
    // Beispiel der Ollama-Doku: 81 % im Grafikspeicher – normal.
    assert.equal(local({ loaded: true, loading: false, size: 6_591_830_464, vram: 5_333_539_264 }).key, "profile.serverLocalAi");
    // Nicht geladen bzw. ohne Angabe: Ob es auf der Grafikkarte rechnet, weiß noch niemand.
    assert.equal(local({ loaded: false, loading: true }).key, "profile.serverLocalAi");
    assert.equal(local(undefined).key, "profile.serverLocalAi");
  });
});
