import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VideoJobs, removeStaleVideoDirs, type JobContext } from "../src/video/jobs.js";

// Hintergrundaufträge für den Video-Import (9.4 Teil 3): Hochladen in eine Datei, Warteschlange, Status, Abbrechen und
// Aufräumen – ohne ffmpeg, die Auswertung ist nachgebaut.

/** Anfang einer MP4-Datei – reicht für die Erkennung des Formats beim Hochladen. */
const MP4_HEAD = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0]);
const video = (size = 64) => {
  const bytes = new Uint8Array(size);
  bytes.set(MP4_HEAD);
  return bytes;
};
/** Inhalt einer Anfrage in Stücken, wie er über das Netz ankommt. */
const stream = (bytes: Uint8Array, chunk = 16) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunk) controller.enqueue(bytes.slice(i, i + chunk));
      controller.close();
    },
  });

/** Auswertung, die erst auf Zuruf fertig wird. */
function gate<T>() {
  let open!: (value: T) => void;
  let fail!: (err: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    open = resolve;
    fail = reject;
  });
  return { promise, open, fail };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "foodtracker-jobs-test-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function setup(options: { run?: (ctx: JobContext<{ name: string }>) => Promise<string>; maxBytes?: number; now?: () => number } = {}) {
  const seen: JobContext<{ name: string }>[] = [];
  const jobs = new VideoJobs<{ name: string }, string>({
    tmpDir: dir,
    maxBytes: options.maxBytes ?? 1000,
    now: options.now,
    run: async (ctx) => {
      seen.push(ctx);
      return options.run ? options.run(ctx) : `Rezept aus ${ctx.input.name}`;
    },
    failure: (err) => ({ error: err instanceof Error ? err.message : "internal" }),
  });
  return { jobs, seen };
}

const created = (result: ReturnType<VideoJobs<{ name: string }, string>["create"]>) => {
  if (!result.ok) throw new Error(`nicht angelegt: ${result.reason}`);
  return result.job;
};

describe("Video-Aufträge", () => {
  it("nimmt ein Video an, wertet es im Hintergrund aus und räumt danach auf", async () => {
    const { jobs, seen } = setup();
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    expect(job).toMatchObject({ status: "uploading", progress: 0 });
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "uploading" });

    const uploaded = await jobs.upload("gerät-a", job.id, stream(video(100)), 100);
    expect(uploaded).toMatchObject({ ok: true, job: { status: expect.stringMatching(/queued|processing/) } });
    await jobs.idle();

    expect(jobs.view("gerät-a", job.id)).toEqual({ id: job.id, status: "done", progress: 1, result: "Rezept aus reel" });
    // Die Auswertung bekam die Datei samt Format; danach ist alles gelöscht.
    expect(seen[0]).toMatchObject({ container: "mov", input: { name: "reel" } });
    expect(existsSync(seen[0]!.file)).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("zeigt Aufträge nur dem Gerät bzw. Konto, das sie angelegt hat", async () => {
    const { jobs } = setup();
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    expect(jobs.view("gerät-b", job.id)).toBeUndefined();
    expect(await jobs.upload("gerät-b", job.id, stream(video()), null)).toEqual({ ok: false, reason: "not_found" });
    expect(await jobs.cancel("gerät-b", job.id)).toBe(false);
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "uploading" });
    expect(jobs.view("gerät-a", "gibt-es-nicht")).toBeUndefined();
  });

  it("lehnt zu große Videos ab – angekündigt gleich, sonst beim Lesen – und behält nichts davon", async () => {
    const { jobs } = setup({ maxBytes: 100 });
    const announced = created(jobs.create("gerät-a", { name: "groß" }));
    expect(await jobs.upload("gerät-a", announced.id, stream(video(64)), 101)).toEqual({ ok: false, reason: "too_large" });
    expect(jobs.view("gerät-a", announced.id)).toBeUndefined();

    const streamed = created(jobs.create("gerät-a", { name: "groß" }));
    expect(await jobs.upload("gerät-a", streamed.id, stream(video(150)), null)).toEqual({ ok: false, reason: "too_large" });
    expect(jobs.view("gerät-a", streamed.id)).toBeUndefined();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("nimmt nur MP4/MOV und WebM an – erkannt an den ersten Bytes", async () => {
    const { jobs, seen } = setup();
    const text = created(jobs.create("gerät-a", { name: "text" }));
    const playlist = new TextEncoder().encode("#EXTM3U\n#EXTINF:1.0,\n/etc/passwd\n");
    expect(await jobs.upload("gerät-a", text.id, stream(playlist), null)).toEqual({ ok: false, reason: "unsupported" });
    expect(jobs.view("gerät-a", text.id)).toBeUndefined();

    const webm = created(jobs.create("gerät-a", { name: "webm" }));
    const bytes = new Uint8Array(40);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
    expect(await jobs.upload("gerät-a", webm.id, stream(bytes, 1), null)).toMatchObject({ ok: true });
    await jobs.idle();
    expect(seen.map((s) => s.container)).toEqual(["matroska"]);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("nimmt jedes Video nur einmal an, ein leerer Upload darf wiederholt werden", async () => {
    const { jobs } = setup();
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    expect(await jobs.upload("gerät-a", job.id, stream(new Uint8Array(0)), 0)).toEqual({ ok: false, reason: "empty" });
    expect(await jobs.upload("gerät-a", job.id, null, null)).toEqual({ ok: false, reason: "empty" });
    expect(await jobs.upload("gerät-a", job.id, stream(video()), null)).toMatchObject({ ok: true });
    expect(await jobs.upload("gerät-a", job.id, stream(video()), null)).toEqual({ ok: false, reason: "conflict" });
    await jobs.idle();
  });

  it("nimmt bei zwei gleichzeitigen Uploads für denselben Auftrag nur einen an und wertet nur einmal aus", async () => {
    const { jobs, seen } = setup();
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    const results = await Promise.all([jobs.upload("gerät-a", job.id, stream(video()), null), jobs.upload("gerät-a", job.id, stream(video()), null)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, reason: "conflict" }]);
    await jobs.idle();
    expect(seen).toHaveLength(1);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("bricht ab, wenn die Verbindung beim Hochladen abreißt – der Auftrag wartet dann auf einen neuen Versuch", async () => {
    const { jobs } = setup();
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    const broken = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(video(32));
        controller.error(new Error("Verbindung weg"));
      },
    });
    expect(await jobs.upload("gerät-a", job.id, broken, null)).toEqual({ ok: false, reason: "aborted" });
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "uploading" });
    expect(readdirSync(dir)).toEqual([]);
    expect(await jobs.upload("gerät-a", job.id, stream(video()), null)).toMatchObject({ ok: true });
    await jobs.idle();
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "done" });
  });

  it("bleibt nicht hängen, wenn der Ordner für temporäre Dateien fehlt", async () => {
    const jobs = new VideoJobs<{ name: string }, string>({
      tmpDir: join(dir, "gibt-es-nicht"),
      maxBytes: 1000,
      run: async () => "nie",
      failure: () => ({ error: "internal" }),
    });
    const job = created(jobs.create("gerät-a", { name: "reel" }));
    await expect(jobs.upload("gerät-a", job.id, stream(video()), null)).rejects.toThrow();
    // Kein halber Upload mehr offen: Ein neuer Versuch ist möglich, und der Auftrag läuft wie üblich ab.
    await expect(jobs.upload("gerät-a", job.id, stream(video()), null)).rejects.toThrow();
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "uploading" });
  });

  it("wertet nacheinander aus und nennt den Platz in der Warteschlange und den Fortschritt", async () => {
    const first = gate<string>();
    const { jobs } = setup({
      run: (ctx) => {
        if (ctx.input.name !== "erstes") return Promise.resolve("zweites fertig");
        ctx.report("recipe", 0.6);
        return first.promise;
      },
    });
    const a = created(jobs.create("gerät-a", { name: "erstes" }));
    const b = created(jobs.create("gerät-b", { name: "zweites" }));
    await jobs.upload("gerät-a", a.id, stream(video()), null);
    await jobs.upload("gerät-b", b.id, stream(video()), null);
    expect(jobs.view("gerät-a", a.id)).toMatchObject({ status: "processing", step: "recipe", progress: 0.6 });
    expect(jobs.view("gerät-b", b.id)).toMatchObject({ status: "queued", position: 1 });
    first.open("erstes fertig");
    await jobs.idle();
    expect(jobs.view("gerät-a", a.id)).toMatchObject({ status: "done", result: "erstes fertig" });
    expect(jobs.view("gerät-b", b.id)).toMatchObject({ status: "done", result: "zweites fertig" });
  });

  it("meldet „fertig“ bzw. „gescheitert“ erst, wenn Video und Zwischendateien gelöscht sind", async () => {
    for (const outcome of ["done", "failed"] as const) {
      const { jobs, seen } = setup({ run: () => (outcome === "done" ? Promise.resolve("ok") : Promise.reject(new Error("kaputt"))) });
      const job = created(jobs.create("gerät-a", { name: outcome }));
      await jobs.upload("gerät-a", job.id, stream(video()), null);
      // Wie die App: so lange nachfragen, bis der Auftrag nicht mehr läuft – keinen Augenblick zu früh.
      for (;;) {
        const view = jobs.view("gerät-a", job.id)!;
        if (view.status === outcome) break;
        expect(view.status).toBe("processing");
        await new Promise((resolve) => setImmediate(resolve));
      }
      expect(existsSync(seen[0]!.dir), outcome).toBe(false);
      await jobs.idle();
    }
  });

  it("meldet Fehler der Auswertung mit Code und räumt trotzdem auf", async () => {
    const { jobs } = setup({ run: () => Promise.reject(new Error("analysis_not_a_recipe")) });
    const job = created(jobs.create("gerät-a", { name: "katze" }));
    await jobs.upload("gerät-a", job.id, stream(video()), null);
    await jobs.idle();
    expect(jobs.view("gerät-a", job.id)).toMatchObject({ status: "failed", error: "analysis_not_a_recipe" });
    expect(readdirSync(dir)).toEqual([]);
  });

  it("begrenzt offene Aufträge je Gerät und insgesamt", async () => {
    const { jobs } = setup();
    created(jobs.create("gerät-a", { name: "1" }));
    created(jobs.create("gerät-a", { name: "2" }));
    expect(jobs.create("gerät-a", { name: "3" })).toEqual({ ok: false, reason: "busy" });
    for (const device of ["b", "c", "d"]) created(jobs.create(`gerät-${device}`, { name: device }));
    expect(jobs.create("gerät-e", { name: "e" })).toEqual({ ok: false, reason: "full" });
  });

  it("bricht wartende und laufende Aufträge ab, ohne Reste", async () => {
    const running = gate<string>();
    let aborted = false;
    const { jobs } = setup({
      run: (ctx) => {
        ctx.signal.addEventListener("abort", () => {
          aborted = true;
          running.fail(new Error("abgebrochen"));
        });
        return running.promise;
      },
    });
    const a = created(jobs.create("gerät-a", { name: "läuft" }));
    const b = created(jobs.create("gerät-b", { name: "wartet" }));
    await jobs.upload("gerät-a", a.id, stream(video()), null);
    await jobs.upload("gerät-b", b.id, stream(video()), null);
    expect(await jobs.cancel("gerät-b", b.id)).toBe(true);
    expect(jobs.view("gerät-b", b.id)).toBeUndefined();
    expect(await jobs.cancel("gerät-a", a.id)).toBe(true);
    expect(aborted).toBe(true);
    await jobs.idle();
    expect(jobs.view("gerät-a", a.id)).toBeUndefined();
    expect(readdirSync(dir)).toEqual([]);
    // Abgebrochenes zählt nicht mehr als offen.
    created(jobs.create("gerät-a", { name: "neu" }));
    created(jobs.create("gerät-a", { name: "neu 2" }));
  });

  it("vergisst nicht hochgeladene Aufträge nach 15 Minuten und Ergebnisse nach 30 Minuten", async () => {
    let now = 1_000_000;
    const { jobs } = setup({ now: () => now });
    const waiting = created(jobs.create("gerät-a", { name: "wartet" }));
    const done = created(jobs.create("gerät-b", { name: "fertig" }));
    await jobs.upload("gerät-b", done.id, stream(video()), null);
    await jobs.idle();
    now += 15 * 60_000 + 1;
    expect(jobs.view("gerät-a", waiting.id)).toBeUndefined();
    expect(jobs.view("gerät-b", done.id)).toMatchObject({ status: "done" });
    now += 15 * 60_000;
    expect(jobs.view("gerät-b", done.id)).toBeUndefined();
    // Platz für neue Aufträge.
    created(jobs.create("gerät-a", { name: "1" }));
    created(jobs.create("gerät-a", { name: "2" }));
  });
});

describe("Reste nach einem Absturz", () => {
  it("löscht beim Start Ordner von Aufträgen, die älter als eine Stunde sind – und nur diese", async () => {
    const old = join(dir, "foodtracker-video-alt");
    const fresh = join(dir, "foodtracker-video-neu");
    const other = join(dir, "anderes-programm");
    for (const folder of [old, fresh, other]) {
      mkdirSync(folder);
      writeFileSync(join(folder, "video"), "x");
    }
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60_000);
    utimesSync(old, twoHoursAgo, twoHoursAgo);
    utimesSync(other, twoHoursAgo, twoHoursAgo);
    expect(await removeStaleVideoDirs(dir)).toBe(1);
    expect(readdirSync(dir).sort()).toEqual(["anderes-programm", "foodtracker-video-neu"]);
    // Ein Ordner, den es nicht gibt, ist kein Fehler.
    expect(await removeStaleVideoDirs(join(dir, "gibt-es-nicht"))).toBe(0);
  });
});
