import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { findVideoTools, versionOf, videoToolCandidates, type DirReader } from "../src/video/tools.js";

// Vorrang V3.2 (08.12.2026): Der Video-Upload scheiterte auf Benjamins Laptop an „ffmpeg nicht gefunden (nicht im PATH)“.
// winget legt Gyan.FFmpeg in einen eigenen Ordner; der PATH dorthin wirkt erst in neuen Fenstern und zeigt manchmal auf
// den falschen Ordner (winget-pkgs, Issue 120360). Deshalb sucht der Server nach dem PATH selbst in den Ordnern von
// winget – Verknüpfungen („Links“), dann die Pakete –, und start-test.cmd installiert ffmpeg nur, wenn er es nirgends
// findet (npm run ffmpeg:check). Die Tests mit dem echten ffmpeg legen Verknüpfungen an und laufen deshalb nicht unter
// Windows (dort bräuchte das Administrator- oder Entwicklerrechte).

const SERVER = join(dirname(fileURLToPath(import.meta.url)), "..");
const GYAN = "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe";

/** Nachgebautes Dateisystem aus einer Liste von Dateien (Ordner ergeben sich daraus). */
function fakeDirs(files: string[]): DirReader {
  const all = files.map((f) => normalize(f));
  return {
    list(dir) {
      const prefix = normalize(dir).replace(/[\\/]+$/, "") + sep;
      return [...new Set(all.filter((f) => f.startsWith(prefix)).map((f) => f.slice(prefix.length).split(sep)[0]!))];
    },
    exists: (file) => all.includes(normalize(file)),
  };
}

/** Wo ein Programm im PATH dieses Rechners liegt (für Verknüpfungen auf das echte ffmpeg). */
function onPath(name: string): string | null {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (dir && existsSync(join(dir, name))) return join(dir, name);
  }
  return null;
}

const realFfmpeg = onPath("ffmpeg");
const realFfprobe = onPath("ffprobe");
const hasFfmpeg = (() => {
  if (process.platform === "win32" || !realFfmpeg || !realFfprobe) return false;
  try {
    execFileSync(realFfmpeg, ["-version"], { stdio: "ignore" });
    execFileSync(realFfprobe, ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const temps: string[] = [];
const tempDir = (name: string) => {
  const dir = mkdtempSync(join(tmpdir(), `foodtracker-${name}-`));
  temps.push(dir);
  return dir;
};
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/** Ordner wie nach „winget install --id Gyan.FFmpeg -e“ für einen Benutzer, mit Verknüpfungen auf das echte ffmpeg. */
function wingetInstall(): { localAppData: string; bin: string } {
  const localAppData = tempDir("winget");
  const bin = join(localAppData, "Microsoft", "WinGet", "Packages", GYAN, "ffmpeg-8.0.1-full_build", "bin");
  mkdirSync(bin, { recursive: true });
  symlinkSync(realFfmpeg!, join(bin, "ffmpeg"));
  symlinkSync(realFfprobe!, join(bin, "ffprobe"));
  return { localAppData, bin };
}

describe("Wo der Server ffmpeg und ffprobe sucht", () => {
  it("sucht ohne Angaben nur im PATH (Linux, macOS, im Container)", () => {
    expect(videoToolCandidates({}, "linux", fakeDirs([]))).toEqual([{ ffmpeg: "ffmpeg", ffprobe: "ffprobe", source: "PATH" }]);
  });

  it("nimmt mit FFMPEG_PATH nur diesen Ort – wer ihn einträgt, will genau dieses ffmpeg", () => {
    const L = "/Users/test/AppData/Local";
    const dirs = fakeDirs([`${L}/Microsoft/WinGet/Links/ffmpeg.exe`, `${L}/Microsoft/WinGet/Links/ffprobe.exe`]);
    expect(videoToolCandidates({ FFMPEG_PATH: "C:\\ffmpeg\\bin\\ffmpeg.exe", LOCALAPPDATA: L }, "win32", dirs)).toEqual([
      { ffmpeg: "C:\\ffmpeg\\bin\\ffmpeg.exe", ffprobe: "C:\\ffmpeg\\bin\\ffprobe.exe", source: "FFMPEG_PATH" },
    ]);
  });

  it("sucht unter Windows nach dem PATH in den Ordnern von winget: Verknüpfungen, dann Pakete, neueste Fassung zuerst, erst Benutzer, dann alle", () => {
    const L = "/Users/test/AppData/Local";
    const P = "/Program Files";
    const user = `${L}/Microsoft/WinGet`;
    const machine = `${P}/WinGet`;
    const dirs = fakeDirs([
      `${user}/Links/ffmpeg.exe`,
      `${user}/Links/ffprobe.exe`,
      `${user}/Links/ollama.exe`,
      `${user}/Packages/${GYAN}/ffmpeg-7.1-full_build/bin/ffmpeg.exe`,
      `${user}/Packages/${GYAN}/ffmpeg-7.1-full_build/bin/ffprobe.exe`,
      `${user}/Packages/${GYAN}/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe`,
      `${user}/Packages/${GYAN}/ffmpeg-8.0.1-full_build/bin/ffprobe.exe`,
      `${user}/Packages/Ollama.Ollama_Microsoft.Winget.Source_8wekyb3d8bbwe/ollama.exe`,
      `${machine}/Packages/Gyan.FFmpeg.Essentials_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0-essentials_build/bin/ffmpeg.exe`,
      `${machine}/Packages/Gyan.FFmpeg.Essentials_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-8.0-essentials_build/bin/ffprobe.exe`,
    ]);
    const found = videoToolCandidates({ LOCALAPPDATA: L, ProgramFiles: P }, "win32", dirs);
    expect(found.map((c) => [c.ffmpeg, c.source])).toEqual([
      ["ffmpeg", "PATH"],
      [join(user, "Links", "ffmpeg.exe"), "winget"],
      [join(user, "Packages", GYAN, "ffmpeg-8.0.1-full_build", "bin", "ffmpeg.exe"), "winget"],
      [join(user, "Packages", GYAN, "ffmpeg-7.1-full_build", "bin", "ffmpeg.exe"), "winget"],
      [join(machine, "Packages", "Gyan.FFmpeg.Essentials_Microsoft.Winget.Source_8wekyb3d8bbwe", "ffmpeg-8.0-essentials_build", "bin", "ffmpeg.exe"), "winget"],
    ]);
    // ffprobe immer aus demselben Ordner wie ffmpeg.
    for (const c of found) expect(c.ffprobe).toBe(c.ffmpeg.replace(/ffmpeg(\.exe)?$/, "ffprobe$1"));
  });

  it("übergeht Ordner, in denen ffprobe fehlt", () => {
    const L = "/Users/test/AppData/Local";
    const dirs = fakeDirs([`${L}/Microsoft/WinGet/Links/ffmpeg.exe`, `${L}/Microsoft/WinGet/Packages/${GYAN}/ffmpeg-8.0.1-full_build/bin/ffmpeg.exe`]);
    expect(videoToolCandidates({ LOCALAPPDATA: L }, "win32", dirs)).toEqual([{ ffmpeg: "ffmpeg", ffprobe: "ffprobe", source: "PATH" }]);
  });
});

describe("Fassung von ffmpeg für die Startmeldung", () => {
  it("nimmt nur die Nummer, ohne Zusätze der Builds", () => {
    expect(versionOf("ffmpeg version 8.0.1-full_build-www.gyan.dev Copyright (c) 2000-2025 the FFmpeg developers")).toBe("8.0.1");
    expect(versionOf("ffmpeg version 6.1.1-3ubuntu5 Copyright (c) 2000-2023 the FFmpeg developers")).toBe("6.1.1");
    expect(versionOf("ffmpeg version n7.1 Copyright (c) 2000-2024 the FFmpeg developers")).toBe("7.1");
    // Entwicklungsstände haben keine Nummer – dann die Kennung, wie sie ist.
    expect(versionOf("ffmpeg version N-118448-g1a2b3c4d5e-20250101 Copyright")).toBe("N-118448-g1a2b3c4d5e-20250101");
    expect(versionOf("etwas anderes")).toBe("?");
  });
});

describe("ffmpeg finden", () => {
  it("sagt, wo es überall gesucht hat, wenn ffmpeg nirgends liegt", async () => {
    const empty = tempDir("leer");
    expect(await findVideoTools({ PATH: empty, LOCALAPPDATA: tempDir("winget-leer") }, "linux")).toEqual({
      ok: false,
      problem: "ffmpeg nicht gefunden (weder im PATH noch im Ordner von winget)",
      explicit: false,
    });
    expect(await findVideoTools({ PATH: empty }, "linux")).toEqual({ ok: false, problem: "ffmpeg nicht gefunden (nicht im PATH)", explicit: false });
  });

  it("weicht bei falschem FFMPEG_PATH nicht aus, sondern meldet ihn", async () => {
    const found = await findVideoTools({ PATH: process.env.PATH, FFMPEG_PATH: join(tempDir("falsch"), "ffmpeg") }, "linux");
    expect(found).toEqual({ ok: false, problem: expect.stringContaining("FFMPEG_PATH="), explicit: true });
  });

  it.skipIf(!hasFfmpeg)("findet ffmpeg im Ordner von winget, wenn es nicht im PATH liegt – wie direkt nach der Installation", async () => {
    const { localAppData, bin } = wingetInstall();
    const found = await findVideoTools({ PATH: tempDir("leer"), LOCALAPPDATA: localAppData }, "linux");
    expect(found).toMatchObject({ ok: true, source: "winget", tools: { ffmpeg: join(bin, "ffmpeg"), ffprobe: join(bin, "ffprobe") } });
    expect((found as { version: string }).version).toMatch(/^\d+(\.\d+)*$/);
  });

  it.skipIf(!hasFfmpeg)("nimmt zuerst das ffmpeg aus dem PATH", async () => {
    const { localAppData } = wingetInstall();
    expect(await findVideoTools({ PATH: process.env.PATH, LOCALAPPDATA: localAppData }, "linux")).toMatchObject({
      ok: true,
      source: "PATH",
      tools: { ffmpeg: "ffmpeg", ffprobe: "ffprobe" },
    });
  });
});

describe.skipIf(!hasFfmpeg)("npm run ffmpeg:check (für start-test.cmd)", () => {
  /** Startet scripts/ffmpeg-check.ts wie npm run, ohne Einstellungen aus server/.env, die den Test verfälschen würden. */
  const check = (env: Record<string, string>) => {
    const result = spawnSync(process.execPath, [join(SERVER, "node_modules/tsx/dist/cli.mjs"), "scripts/ffmpeg-check.ts"], {
      cwd: SERVER,
      env: { ...process.env, FFMPEG_PATH: "", FFPROBE_PATH: "", VIDEO_MAX_MB: "", VIDEO_MAX_MINUTES: "", LOCALAPPDATA: "", ProgramFiles: "", ...env },
      encoding: "utf8",
      timeout: 60_000,
    });
    return { status: result.status, out: `${result.stdout}${result.stderr}` };
  };

  it("meldet 0, wenn ffmpeg da ist – auch nur im Ordner von winget", () => {
    const { localAppData } = wingetInstall();
    const found = check({ PATH: tempDir("leer"), LOCALAPPDATA: localAppData });
    expect(found.status, found.out).toBe(0);
    expect(found.out).toMatch(/^Video-Import: ffmpeg \d[\d.]* gefunden \(im Ordner von winget\)\.$/m);
  });

  it("meldet 1, wenn ffmpeg fehlt – dann installiert start-test.cmd es mit winget", () => {
    const missing = check({ PATH: tempDir("leer"), LOCALAPPDATA: tempDir("winget-leer") });
    expect(missing.status, missing.out).toBe(1);
    expect(missing.out).toContain("Video-Import: ffmpeg nicht gefunden (weder im PATH noch im Ordner von winget).");
  });

  it("meldet 2 bei falschem FFMPEG_PATH – dann nichts installieren, die Einstellung ist falsch", () => {
    const wrong = check({ FFMPEG_PATH: join(tempDir("falsch"), "ffmpeg") });
    expect(wrong.status, wrong.out).toBe(2);
    expect(wrong.out).toContain("FFMPEG_PATH=");
  });

  it("meldet 0 ohne Suche, wenn der Video-Import aus ist (VIDEO_MAX_MB=0)", () => {
    const off = check({ PATH: tempDir("leer"), VIDEO_MAX_MB: "0" });
    expect(off.status, off.out).toBe(0);
    expect(off.out).toContain("Video-Import: aus (VIDEO_MAX_MB=0)");
  });
});
