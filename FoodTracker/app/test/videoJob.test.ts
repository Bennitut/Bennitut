import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { translate, type TKey } from "../src/i18n";
import {
  PHASE_KEYS,
  TRANSCRIPT_KEYS,
  VideoJobError,
  abortableSleep,
  megabytes,
  parseUploadResponse,
  phaseText,
  runVideoJob,
  transcriptNote,
  uploadContentType,
  videoImportSupport,
  videoPlan,
  type VideoJobClient,
  type VideoJobPhase,
  type VideoJobView,
} from "../src/lib/videoJob";

const MB = 1024 * 1024;
const SUPPORT = { maxBytes: 90 * MB, maxSeconds: 600, transcription: true };

/** Fehler wie ApiError aus lib/api.ts (der Test kann api.ts nicht laden – dort stecken native Module). */
const apiError = (code: string, details: Record<string, unknown> = {}) => Object.assign(new Error(code), { code, details });

/** Nachgebauter Server: Antworten der Statusabfrage der Reihe nach, alles Aufgerufene im Protokoll. */
function fakeClient(polls: (VideoJobView | Error)[], overrides: Partial<VideoJobClient> = {}) {
  const log: string[] = [];
  const sleeps: number[] = [];
  const client: VideoJobClient = {
    create: async () => {
      log.push("create");
      return { id: "job-1", status: "uploading", progress: 0 };
    },
    upload: async (id, onProgress) => {
      log.push(`upload ${id}`);
      onProgress(0.5);
      onProgress(1);
      return { id, status: "queued", progress: 0, position: 1 };
    },
    status: async (id) => {
      log.push(`status ${id}`);
      const next = polls.shift();
      if (!next) throw new Error("keine Antwort mehr nachgebildet");
      if (next instanceof Error) throw next;
      return next;
    },
    cancel: async (id) => {
      log.push(`cancel ${id}`);
    },
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    ...overrides,
  };
  return { client, log, sleeps };
}

const done: VideoJobView = { id: "job-1", status: "done", progress: 1, recipe: { id: "r" }, author: null, transcript: "ok", frames: 6 };

describe("Rezept-Import aus einem hochgeladenen Video", () => {
  it("liest aus /api/health, ob und bis zu welcher Größe der Server Videos annimmt", () => {
    assert.deepEqual(videoImportSupport({ import: { video: { maxBytes: 90 * MB, maxSeconds: 600, transcription: true } } }), SUPPORT);
    assert.deepEqual(videoImportSupport({ import: { video: { maxBytes: 10 * MB, maxSeconds: 60 } } }), {
      maxBytes: 10 * MB,
      maxSeconds: 60,
      transcription: false,
    });
    // Ältere Server, keine Antwort, Unsinn: Einzelbilder wie bisher.
    for (const health of [null, undefined, {}, { import: {} }, { import: { platforms: ["instagram"] } }]) assert.equal(videoImportSupport(health), null);
    for (const video of [null, "ja", { maxBytes: 0, maxSeconds: 600 }, { maxBytes: 90 * MB, maxSeconds: -1 }, { maxBytes: "90", maxSeconds: 600 }, { maxBytes: Number.NaN, maxSeconds: 600 }]) {
      assert.equal(videoImportSupport({ import: { video } }), null, JSON.stringify(video));
    }
  });

  it("lädt das Video hoch, wenn der Server es kann und es klein und kurz genug ist – sonst Einzelbilder", () => {
    assert.deepEqual(videoPlan(SUPPORT, 40 * MB, 42_000), { mode: "upload" });
    assert.deepEqual(videoPlan(SUPPORT, 90 * MB, 600_000), { mode: "upload" });
    // Größe bzw. Dauer unbekannt: hochladen, der Server prüft selbst.
    assert.deepEqual(videoPlan(SUPPORT, null, null), { mode: "upload" });
    assert.deepEqual(videoPlan(null, 1 * MB, 10_000), { mode: "frames", reason: "server" });
    assert.deepEqual(videoPlan(SUPPORT, 90 * MB + 1, 42_000), { mode: "frames", reason: "too_large" });
    assert.deepEqual(videoPlan(SUPPORT, 40 * MB, 600_001), { mode: "frames", reason: "too_long" });
  });

  it("schickt das Video mit seinem Typ, Unbekanntes als application/octet-stream", () => {
    assert.equal(uploadContentType("video/quicktime"), "video/quicktime");
    assert.equal(uploadContentType("Video/MP4"), "Video/MP4");
    for (const mime of [null, undefined, "", "image/jpeg", "text/html"]) assert.equal(uploadContentType(mime), "application/octet-stream");
  });

  it("rechnet Bytes in MB wie der Server (1 MB = 1024 × 1024 Bytes), unter 10 MB mit einer Nachkommastelle", () => {
    assert.equal(megabytes(90 * MB), 90);
    assert.equal(megabytes(48.4 * MB), 48);
    assert.equal(megabytes(5.26 * MB), 5.3);
    assert.equal(megabytes(1000), 0.1);
  });

  it("liest die Antwort auf das Hochladen: 202 mit Stand, sonst den Fehler für die App", () => {
    assert.deepEqual(parseUploadResponse(202, JSON.stringify({ id: "job-1", status: "queued", progress: 0, position: 0 })), {
      id: "job-1",
      status: "queued",
      progress: 0,
      position: 0,
    });
    const failure = (status: number, body: string) => {
      try {
        parseUploadResponse(status, body);
      } catch (e) {
        assert.ok(e instanceof VideoJobError);
        return { code: e.code, details: e.details };
      }
      throw new Error("kein Fehler");
    };
    assert.deepEqual(failure(413, JSON.stringify({ error: "payload_too_large", maxBytes: 90 * MB })), { code: "video_too_large", details: { maxBytes: 90 * MB } });
    assert.deepEqual(failure(415, JSON.stringify({ error: "video_unsupported" })), { code: "video_unsupported", details: {} });
    // 404: Der Server kennt den Auftrag nicht mehr (neu gestartet bzw. abgelaufen).
    assert.deepEqual(failure(404, JSON.stringify({ error: "not_found" })), { code: "video_job_lost", details: {} });
    // Ohne lesbares JSON nach dem Status (z. B. Seite eines Proxys).
    assert.deepEqual(failure(413, "<html>Request Entity Too Large</html>"), { code: "video_too_large", details: {} });
    assert.deepEqual(failure(502, "Bad Gateway"), { code: "internal", details: {} });
    assert.deepEqual(failure(202, "kein JSON"), { code: "internal", details: {} });
  });

  it("legt den Auftrag an, lädt hoch, fragt nach, bis das Rezept fertig ist – und meldet jeden Schritt", async () => {
    const { client, log, sleeps } = fakeClient([
      { id: "job-1", status: "queued", progress: 0, position: 1 },
      { id: "job-1", status: "processing", progress: 0.08, step: "frames" },
      { id: "job-1", status: "processing", progress: 0.6, step: "recipe" },
      done,
    ]);
    const phases: VideoJobPhase[] = [];
    const result = await runVideoJob(client, { signal: new AbortController().signal, onPhase: (p) => phases.push(p), pollMs: 2000 });
    assert.deepEqual(result, done);
    assert.deepEqual(log, ["create", "upload job-1", "status job-1", "status job-1", "status job-1", "status job-1"]);
    assert.deepEqual(sleeps, [2000, 2000, 2000, 2000]);
    assert.deepEqual(phases, [
      { phase: "creating" },
      { phase: "uploading", fraction: 0 },
      { phase: "uploading", fraction: 0.5 },
      { phase: "uploading", fraction: 1 },
      { phase: "queued", position: 1 },
      { phase: "queued", position: 1 },
      { phase: "processing", step: "frames", progress: 0.08 },
      { phase: "processing", step: "recipe", progress: 0.6 },
    ]);
  });

  it("meldet den Fehler der Auswertung mit seinen Angaben, ohne den Auftrag zu löschen", async () => {
    const { client, log } = fakeClient([{ id: "job-1", status: "failed", progress: 0.02, error: "video_too_long", maxSeconds: 600 }]);
    await assert.rejects(runVideoJob(client, { signal: new AbortController().signal, onPhase: () => {} }), (e: unknown) => {
      assert.ok(e instanceof VideoJobError);
      assert.equal(e.code, "video_too_long");
      assert.deepEqual(e.details, { maxSeconds: 600 });
      return true;
    });
    assert.ok(!log.some((l) => l.startsWith("cancel")));
  });

  it("sagt bei 404, dass der Server den Auftrag nicht mehr kennt (z. B. neu gestartet)", async () => {
    const { client, log } = fakeClient([apiError("not_found")]);
    await assert.rejects(runVideoJob(client, { signal: new AbortController().signal, onPhase: () => {} }), { code: "video_job_lost" });
    assert.ok(!log.some((l) => l.startsWith("cancel")));
  });

  it("übersteht kurze Aussetzer der Verbindung beim Nachfragen, gibt nach mehreren hintereinander auf und löscht den Auftrag", async () => {
    const ok = fakeClient([apiError("network"), apiError("network"), done]);
    assert.deepEqual(await runVideoJob(ok.client, { signal: new AbortController().signal, onPhase: () => {} }), done);

    const gone = fakeClient([apiError("network"), apiError("network"), apiError("network"), apiError("network"), apiError("network"), done]);
    await assert.rejects(runVideoJob(gone.client, { signal: new AbortController().signal, onPhase: () => {} }), { code: "network" });
    assert.equal(gone.log.at(-1), "cancel job-1");
  });

  it("löscht den Auftrag, wenn das Hochladen scheitert – sonst belegt er bis zu 15 Minuten einen Platz", async () => {
    const { client, log } = fakeClient([], {
      upload: async () => {
        throw apiError("network");
      },
    });
    await assert.rejects(runVideoJob(client, { signal: new AbortController().signal, onPhase: () => {} }), { code: "network" });
    assert.deepEqual(log, ["create", "cancel job-1"]);
  });

  it("nennt Ablehnungen beim Anlegen so, wie der Server sie meldet – zu große Videos als video_too_large", async () => {
    const busy = fakeClient([], {
      create: async () => {
        throw apiError("video_import_busy", { retryAfter: 60 });
      },
    });
    await assert.rejects(runVideoJob(busy.client, { signal: new AbortController().signal, onPhase: () => {} }), { code: "video_import_busy" });
    const large = fakeClient([], {
      create: async () => {
        throw apiError("payload_too_large", { maxBytes: 90 * MB });
      },
    });
    await assert.rejects(runVideoJob(large.client, { signal: new AbortController().signal, onPhase: () => {} }), (e: unknown) => {
      assert.ok(e instanceof VideoJobError);
      assert.deepEqual([e.code, e.details], ["video_too_large", { maxBytes: 90 * MB }]);
      return true;
    });
  });

  it("bricht auf Wunsch ab: löscht den Auftrag auf dem Server und meldet „cancelled“", async () => {
    const controller = new AbortController();
    const { client, log } = fakeClient(
      [
        { id: "job-1", status: "processing", progress: 0.3, step: "transcribe" },
        { id: "job-1", status: "processing", progress: 0.3, step: "transcribe" },
      ],
      {
        sleep: async () => {
          if (log.filter((l) => l.startsWith("status")).length === 1) controller.abort();
          if (controller.signal.aborted) throw new VideoJobError("cancelled");
        },
      },
    );
    await assert.rejects(runVideoJob(client, { signal: controller.signal, onPhase: () => {} }), { code: "cancelled" });
    assert.equal(log.at(-1), "cancel job-1");
    assert.equal(log.filter((l) => l.startsWith("status")).length, 1);
  });

  it("bricht auch ab, wenn das Anlegen noch läuft – der Auftrag wird danach gleich gelöscht", async () => {
    const controller = new AbortController();
    const { client, log } = fakeClient([], {
      create: async () => {
        controller.abort();
        log.push("create");
        return { id: "job-1", status: "uploading", progress: 0 };
      },
    });
    await assert.rejects(runVideoJob(client, { signal: controller.signal, onPhase: () => {} }), { code: "cancelled" });
    assert.deepEqual(log, ["create", "cancel job-1"]);
  });

  it("zeigt zu jedem Schritt einen Text", () => {
    assert.deepEqual(phaseText({ phase: "creating" }), { key: "import.phaseCreating", params: {} });
    assert.deepEqual(phaseText({ phase: "uploading", fraction: 0.456 }), { key: "import.phaseUploading", params: { percent: 46 } });
    assert.deepEqual(phaseText({ phase: "uploading", fraction: 7 }), { key: "import.phaseUploading", params: { percent: 100 } });
    assert.deepEqual(phaseText({ phase: "queued", position: 2 }), { key: "import.phaseQueued", params: { n: 2 } });
    assert.deepEqual(phaseText({ phase: "queued", position: 0 }), { key: "import.phaseStarting", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: "probe", progress: 0.02 }), { key: "import.phaseFrames", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: "frames", progress: 0.08 }), { key: "import.phaseFrames", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: "audio", progress: 0.25 }), { key: "import.phaseAudio", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: "transcribe", progress: 0.3 }), { key: "import.phaseTranscribe", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: "recipe", progress: 0.6 }), { key: "import.phaseRecipe", params: {} });
    assert.deepEqual(phaseText({ phase: "processing", step: null, progress: 0 }), { key: "import.phaseStarting", params: {} });
  });

  it("sagt nach der Auswertung, ob der Ton dabei war", () => {
    assert.deepEqual(transcriptNote("ok", 6), { key: "import.transcriptOk", params: { n: 6 } });
    assert.deepEqual(transcriptNote("not_configured", 8), { key: "import.transcriptNotConfigured", params: { n: 8 } });
    assert.deepEqual(transcriptNote("no_audio", 6), { key: "import.transcriptNoAudio", params: { n: 6 } });
    assert.deepEqual(transcriptNote("empty", 6), { key: "import.transcriptEmpty", params: { n: 6 } });
    assert.deepEqual(transcriptNote("failed", 10), { key: "import.transcriptFailed", params: { n: 10 } });
    // Neuere Angaben eines späteren Servers: lieber nichts sagen als etwas Falsches.
    assert.equal(transcriptNote("irgendwas", 6), null);
    assert.equal(transcriptNote(undefined, 6), null);
  });

  it("hat für jeden Schritt und jeden Hinweis einen Text in der App", () => {
    for (const key of [...PHASE_KEYS, ...Object.values(TRANSCRIPT_KEYS)] as TKey[]) assert.notEqual(translate("de", key), key, key);
  });

  it("wartet zwischen den Abfragen und hört beim Abbrechen sofort auf", async () => {
    const started = Date.now();
    await abortableSleep(20, new AbortController().signal);
    assert.ok(Date.now() - started >= 15);
    const controller = new AbortController();
    const waiting = abortableSleep(10_000, controller.signal);
    controller.abort();
    await assert.rejects(waiting, { code: "cancelled" });
    await assert.rejects(abortableSleep(10, controller.signal), { code: "cancelled" });
  });
});
