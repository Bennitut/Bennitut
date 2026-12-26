import { randomUUID } from "node:crypto";
import { mkdtemp, open, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { containerOf, type Container } from "./tools.js";

/** Anfang der Ordner, die Aufträge anlegen – nur solche räumt removeStaleVideoDirs weg. */
const JOB_DIR_PREFIX = "foodtracker-video-";

/**
 * Beim Start: Ordner von Aufträgen, die ein abgestürzter bzw. hart beendeter Server liegen ließ (älter als
 * `olderThanMs`), löschen – sonst blieben hochgeladene Videos im Ordner für temporäre Dateien. Gibt die Anzahl zurück.
 */
export async function removeStaleVideoDirs(tmpDir: string, olderThanMs = 60 * 60_000, now = Date.now()): Promise<number> {
  let names: string[];
  try {
    names = await readdir(tmpDir);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of names.filter((n) => n.startsWith(JOB_DIR_PREFIX))) {
    const path = join(tmpDir, name);
    try {
      const info = await stat(path);
      if (!info.isDirectory() || now - info.mtimeMs < olderThanMs) continue;
      await rm(path, { recursive: true, force: true });
      removed++;
    } catch {
      // Gerade von einem anderen Server gelöscht o. Ä.
    }
  }
  return removed;
}

// Hintergrundaufträge für den Rezept-Import aus hochgeladenen Videos (Vorrang 1, 9.4 Teil 3). Die Auswertung (Ton,
// Standbilder, Spracherkennung, KI) dauert oft eine oder mehrere Minuten – länger, als eine Anfrage offen bleiben
// sollte (Cloudflare bricht nach rund zwei Minuten ab). Deshalb in drei Schritten:
//   1. Auftrag anlegen (POST, mit Sprache, Beschreibung, Link) → ID
//   2. Video hochladen (PUT, roher Inhalt): direkt in eine Datei, nie ganz im Arbeitsspeicher, mit Größengrenze
//   3. Status abfragen (GET), bis „done“ (mit Ergebnis) oder „failed“ (mit Fehlercode)
// Ausgewertet wird nacheinander (ffmpeg, Whisper und die KI brauchen Prozessor bzw. Grafikkarte); Video und
// Zwischendateien löscht der Server gleich nach der Auswertung, Ergebnisse vergisst er nach 30 Minuten. Alles nur im
// Speicher: Nach einem Neustart sind laufende Aufträge weg (die App sagt dann, dass es noch einmal versucht werden muss).

export type JobStatus = "uploading" | "queued" | "processing" | "done" | "failed";
/** Schritte der Auswertung (video/pipeline.ts) – die App zeigt dazu einen Text. */
export type JobStep = "probe" | "frames" | "audio" | "transcribe" | "recipe";

export interface JobContext<I> {
  input: I;
  /** Das hochgeladene Video. */
  file: string;
  /** Ordner nur für diesen Auftrag (Video, Standbilder, Ton) – der Server löscht ihn danach ganz. */
  dir: string;
  container: Container;
  /** Abgebrochen: laufende Programme beenden, das Ergebnis zählt nicht mehr. */
  signal: AbortSignal;
  /** Fortschritt für die Statusabfrage (0 bis 1). */
  report: (step: JobStep, progress: number) => void;
}

/** Fehler einer Auswertung, wie ihn die App bekommt (z. B. `analysis_not_a_recipe`, mit `maxSeconds`). */
export interface JobFailure {
  error: string;
  details?: Record<string, unknown>;
}

export interface JobView<R> {
  id: string;
  status: JobStatus;
  /** 0 bis 1 – nur die Auswertung; den Fortschritt beim Hochladen kennt die App selbst. */
  progress: number;
  step?: JobStep;
  /** Wartend: wie viele Aufträge vor diesem dran sind. */
  position?: number;
  result?: R;
  error?: string;
  details?: Record<string, unknown>;
}

export type UploadResult<R> =
  | { ok: true; job: JobView<R> }
  | { ok: false; reason: "not_found" | "conflict" | "too_large" | "unsupported" | "empty" | "aborted" };

export interface VideoJobsOptions<I, R> {
  /** Ordner für die Unterordner der Aufträge (z. B. os.tmpdir()). */
  tmpDir: string;
  /** Größtes Video in Bytes. */
  maxBytes: number;
  run: (ctx: JobContext<I>) => Promise<R>;
  failure: (err: unknown) => JobFailure;
  /** Offene Aufträge je Gerät bzw. Konto (Standard 2). */
  maxOpenPerOwner?: number;
  /** Offene Aufträge insgesamt (Standard 5) – jeder kann bis maxBytes auf der Platte belegen. */
  maxOpen?: number;
  /** So lange wartet ein Auftrag auf sein Video (Standard 15 Minuten). */
  uploadTtlMs?: number;
  /** So lange bleibt ein Ergebnis abrufbar (Standard 30 Minuten). */
  resultTtlMs?: number;
  now?: () => number;
}

interface Job<I, R> {
  id: string;
  owner: string;
  input: I;
  status: JobStatus;
  createdAt: number;
  finishedAt?: number;
  progress: number;
  step?: JobStep;
  result?: R;
  failure?: JobFailure;
  dir?: string;
  file?: string;
  container?: Container;
  /** Video kommt gerade an. */
  receiving?: ReadableStreamDefaultReader<Uint8Array>;
  abort?: AbortController;
  cancelled?: boolean;
}

/** Hochladen abgelehnt (Grund wie in UploadResult). */
class Rejected extends Error {
  constructor(readonly reason: "too_large" | "unsupported" | "empty") {
    super(reason);
  }
}

const OPEN: readonly JobStatus[] = ["uploading", "queued", "processing"];

export class VideoJobs<I, R> {
  private readonly jobs = new Map<string, Job<I, R>>();
  private queue: Job<I, R>[] = [];
  private active: Promise<void> | null = null;
  private readonly now: () => number;
  private readonly maxOpenPerOwner: number;
  private readonly maxOpen: number;
  private readonly uploadTtlMs: number;
  private readonly resultTtlMs: number;

  constructor(private readonly options: VideoJobsOptions<I, R>) {
    this.now = options.now ?? Date.now;
    this.maxOpenPerOwner = options.maxOpenPerOwner ?? 2;
    this.maxOpen = options.maxOpen ?? 5;
    this.uploadTtlMs = options.uploadTtlMs ?? 15 * 60_000;
    this.resultTtlMs = options.resultTtlMs ?? 30 * 60_000;
  }

  /** Warum `owner` gerade keinen Auftrag anlegen darf: busy – hat schon genug offene; full – der Server ist voll. */
  blocked(owner: string): "busy" | "full" | null {
    this.sweep();
    const open = [...this.jobs.values()].filter((j) => OPEN.includes(j.status));
    if (open.filter((j) => j.owner === owner).length >= this.maxOpenPerOwner) return "busy";
    if (open.length >= this.maxOpen) return "full";
    return null;
  }

  create(owner: string, input: I): { ok: true; job: JobView<R> } | { ok: false; reason: "busy" | "full" } {
    const reason = this.blocked(owner);
    if (reason) return { ok: false, reason };
    const job: Job<I, R> = { id: randomUUID(), owner, input, status: "uploading", createdAt: this.now(), progress: 0 };
    this.jobs.set(job.id, job);
    return { ok: true, job: this.viewOf(job) };
  }

  view(owner: string, id: string): JobView<R> | undefined {
    this.sweep();
    const job = this.jobs.get(id);
    return job && job.owner === owner ? this.viewOf(job) : undefined;
  }

  /**
   * Nimmt das Video an: schreibt es Stück für Stück in eine Datei im eigenen Ordner des Auftrags. `declaredBytes` aus
   * Content-Length lehnt zu Großes ab, ohne zu lesen. Danach wartet der Auftrag auf die Auswertung.
   */
  async upload(owner: string, id: string, body: ReadableStream<Uint8Array> | null, declaredBytes: number | null): Promise<UploadResult<R>> {
    this.sweep();
    const job = this.jobs.get(id);
    if (!job || job.owner !== owner) return { ok: false, reason: "not_found" };
    if (job.status !== "uploading" || job.receiving) return { ok: false, reason: "conflict" };
    if (declaredBytes !== null && declaredBytes > this.options.maxBytes) {
      this.jobs.delete(job.id);
      return { ok: false, reason: "too_large" };
    }
    if (!body) return { ok: false, reason: "empty" };

    // Den Auftrag belegen, bevor irgendetwas wartet: Sonst kämen zwei gleichzeitige Uploads beide an der Prüfung oben
    // vorbei, und dasselbe Video würde zweimal ausgewertet (doppelte KI-Kosten, ein Ordner bliebe liegen).
    const reader = body.getReader();
    job.receiving = reader;
    // Dann der Ordner – scheitert das (Platte voll, Ordner fehlt), bleibt kein halber Upload offen.
    let dir: string;
    try {
      dir = await mkdtemp(join(this.options.tmpDir, JOB_DIR_PREFIX));
    } catch (err) {
      job.receiving = undefined;
      await reader.cancel().catch(() => undefined);
      throw err;
    }
    const file = join(dir, "video");
    let container: Container | null = null;
    try {
      const handle = await open(file, "w");
      try {
        let size = 0;
        let head = new Uint8Array(0);
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > this.options.maxBytes) throw new Rejected("too_large");
          if (container === null) {
            // Erst die ersten Bytes: Was kein MP4/MOV oder WebM ist, landet gar nicht erst auf der Platte.
            const joined = new Uint8Array(Math.min(16, head.length + value.length));
            joined.set(head.subarray(0, joined.length));
            joined.set(value.subarray(0, joined.length - head.length), head.length);
            head = joined;
            container = containerOf(head);
            if (container === null && head.length >= 12) throw new Rejected("unsupported");
          }
          await handle.write(value);
        }
        if (size === 0) throw new Rejected("empty");
        if (container === null) throw new Rejected("unsupported");
      } finally {
        await handle.close();
      }
    } catch (err) {
      await reader.cancel().catch(() => undefined);
      await rm(dir, { recursive: true, force: true });
      job.receiving = undefined;
      if (err instanceof Rejected) {
        // Zu groß bzw. kein Video: Der Auftrag ist erledigt (sonst blockierte er bis zum Ablauf einen Platz).
        if (err.reason !== "empty") this.jobs.delete(job.id);
        return { ok: false, reason: err.reason };
      }
      // Verbindung abgerissen: Der Auftrag wartet weiter auf sein Video.
      return { ok: false, reason: "aborted" };
    }
    job.receiving = undefined;
    if (job.cancelled) {
      await rm(dir, { recursive: true, force: true });
      return { ok: false, reason: "not_found" };
    }
    Object.assign(job, { dir, file, container, status: "queued" as const });
    this.queue.push(job);
    this.pump();
    return { ok: true, job: this.viewOf(job) };
  }

  /** Bricht ab und vergisst den Auftrag; Video und Zwischendateien werden gelöscht. */
  async cancel(owner: string, id: string): Promise<boolean> {
    const job = this.jobs.get(id);
    if (!job || job.owner !== owner) return false;
    this.jobs.delete(id);
    job.cancelled = true;
    if (job.receiving) await job.receiving.cancel().catch(() => undefined);
    if (job.status === "queued") {
      this.queue = this.queue.filter((j) => j !== job);
      if (job.dir) await rm(job.dir, { recursive: true, force: true });
    }
    job.abort?.abort();
    return true;
  }

  /** Wartet, bis keine Auswertung mehr läuft (für Tests und beim Beenden). */
  async idle(): Promise<void> {
    while (this.active) await this.active;
  }

  private pump(): void {
    if (this.active || this.queue.length === 0) return;
    const job = this.queue.shift()!;
    this.active = this.process(job).finally(() => {
      this.active = null;
      this.pump();
    });
  }

  private async process(job: Job<I, R>): Promise<void> {
    const abort = new AbortController();
    Object.assign(job, { status: "processing" as const, abort });
    let outcome: Pick<Job<I, R>, "status" | "result" | "failure">;
    try {
      const result = await this.options.run({
        input: job.input,
        file: job.file!,
        dir: job.dir!,
        container: job.container!,
        signal: abort.signal,
        report: (step, progress) => {
          job.step = step;
          job.progress = Math.max(job.progress, Math.min(1, Math.max(0, progress)));
        },
      });
      outcome = { status: "done", result };
    } catch (err) {
      outcome = { status: "failed", failure: job.cancelled ? { error: "cancelled" } : this.options.failure(err) };
    }
    // Erst aufräumen, dann das Ergebnis zeigen: „fertig“ heißt, das Video ist schon gelöscht.
    if (job.dir) await rm(job.dir, { recursive: true, force: true }).catch(() => undefined);
    Object.assign(job, outcome, { step: undefined, abort: undefined, dir: undefined, file: undefined, finishedAt: this.now() });
    if (outcome.status === "done") job.progress = 1;
  }

  /** Vergisst Aufträge ohne Video nach uploadTtlMs und Ergebnisse nach resultTtlMs. */
  private sweep(): void {
    const now = this.now();
    for (const job of this.jobs.values()) {
      const expired =
        (job.status === "uploading" && !job.receiving && now - job.createdAt > this.uploadTtlMs) ||
        (job.finishedAt !== undefined && now - job.finishedAt > this.resultTtlMs);
      if (expired) this.jobs.delete(job.id);
    }
  }

  private viewOf(job: Job<I, R>): JobView<R> {
    const view: JobView<R> = { id: job.id, status: job.status, progress: job.progress };
    if (job.step && job.status === "processing") view.step = job.step;
    if (job.status === "queued") view.position = this.queue.indexOf(job) + (this.active ? 1 : 0);
    if (job.status === "done") view.result = job.result;
    if (job.status === "failed" && job.failure) {
      view.error = job.failure.error;
      if (job.failure.details) view.details = job.failure.details;
    }
    return view;
  }
}
