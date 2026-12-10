import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkVideoTools,
  containerOf,
  extractAudio,
  extractFrames,
  frameCountFor,
  frameTimes,
  probeVideo,
  videoToolsFromEnv,
  type VideoTools,
} from "../src/video/tools.js";
import { videoLimitsFromEnv } from "../src/video/settings.js";

// Rezept-Import aus hochgeladenen Videos (9.4 Teil 3): Video erkennen, Standbilder und Ton mit ffmpeg herausziehen.
// Die Tests mit ffmpeg laufen nur, wo ffmpeg und ffprobe installiert sind (sonst übersprungen, z. B. auf einem Laptop
// ohne ffmpeg); die Videos erzeugt ffmpeg selbst (Testbild und Sinuston).

const TOOLS: VideoTools = { ffmpeg: "ffmpeg", ffprobe: "ffprobe" };
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    execFileSync("ffprobe", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const bytes = (text: string) => new Uint8Array([...text].map((ch) => ch.charCodeAt(0)));

describe("Video-Werkzeuge aus der Umgebung", () => {
  it("findet ffmpeg und ffprobe über PATH oder nimmt FFMPEG_PATH und FFPROBE_PATH", () => {
    expect(videoToolsFromEnv({})).toEqual({ ffmpeg: "ffmpeg", ffprobe: "ffprobe" });
    expect(videoToolsFromEnv({ FFMPEG_PATH: "/opt/ffmpeg/bin/ffmpeg", FFPROBE_PATH: "/usr/bin/ffprobe" })).toEqual({
      ffmpeg: "/opt/ffmpeg/bin/ffmpeg",
      ffprobe: "/usr/bin/ffprobe",
    });
    // Nur FFMPEG_PATH: ffprobe liegt daneben (bei den Windows-Fassungen im selben Ordner „bin“).
    expect(videoToolsFromEnv({ FFMPEG_PATH: "/opt/ffmpeg/bin/ffmpeg" }).ffprobe).toBe("/opt/ffmpeg/bin/ffprobe");
    expect(videoToolsFromEnv({ FFMPEG_PATH: "C:\\ffmpeg\\bin\\ffmpeg.exe" }).ffprobe).toBe("C:\\ffmpeg\\bin\\ffprobe.exe");
  });
});

describe("Grenzen für Videos aus der Umgebung", () => {
  it("nimmt 90 MB und 10 Minuten, wenn nichts anderes gesetzt ist", () => {
    expect(videoLimitsFromEnv({})).toEqual({ ok: true, maxBytes: 90 * 1024 * 1024, maxSeconds: 600 });
    expect(videoLimitsFromEnv({ VIDEO_MAX_MB: " 50 ", VIDEO_MAX_MINUTES: "3" })).toEqual({ ok: true, maxBytes: 50 * 1024 * 1024, maxSeconds: 180 });
    // 0 = Video-Import aus.
    expect(videoLimitsFromEnv({ VIDEO_MAX_MB: "0" })).toEqual({ ok: true, maxBytes: 0, maxSeconds: 600 });
  });

  it("startet bei unklaren Werten lieber nicht", () => {
    for (const env of [{ VIDEO_MAX_MB: "viel" }, { VIDEO_MAX_MB: "-5" }, { VIDEO_MAX_MB: "1,5" }, { VIDEO_MAX_MB: "5000" }, { VIDEO_MAX_MINUTES: "0" }, { VIDEO_MAX_MINUTES: "abc" }, { VIDEO_MAX_MINUTES: "500" }]) {
      const limits = videoLimitsFromEnv(env);
      expect(limits.ok, JSON.stringify(env)).toBe(false);
      expect((limits as { problem: string }).problem).toMatch(/VIDEO_MAX_(MB|MINUTES)/);
    }
  });
});

describe("Container erkennen", () => {
  it("erkennt MP4, MOV und 3GP an „ftyp“ und WebM bzw. Matroska an der EBML-Kennung", () => {
    expect(containerOf(bytes("\0\0\0\x18ftypisom\0\0\x02\0"))).toBe("mov");
    expect(containerOf(bytes("\0\0\0\x14ftypqt  \0\0\x02\0"))).toBe("mov");
    expect(containerOf(bytes("\0\0\0\x1cftyp3gp4\0\0\0\0"))).toBe("mov");
    expect(containerOf(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]))).toBe("matroska");
  });

  it("lehnt alles andere ab – auch Playlists, mit denen ffmpeg sonst Dateien des Servers läse", () => {
    expect(containerOf(bytes("#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n"))).toBeNull();
    expect(containerOf(bytes("RIFF\x10\0\0\0AVI LIST"))).toBeNull();
    expect(containerOf(bytes("\x89PNG\r\n\x1a\n\0\0\0\rIHDR"))).toBeNull();
    expect(containerOf(bytes("ffconcat version 1.0\n"))).toBeNull();
    expect(containerOf(bytes("\0\0\0\x18ft"))).toBeNull();
    expect(containerOf(new Uint8Array(0))).toBeNull();
  });
});

describe("Standbilder: Anzahl und Zeitpunkte", () => {
  it("nimmt für längere Videos mehr Bilder", () => {
    expect(frameCountFor(5)).toBe(6);
    expect(frameCountFor(19.9)).toBe(6);
    expect(frameCountFor(20)).toBe(8);
    expect(frameCountFor(89)).toBe(8);
    expect(frameCountFor(90)).toBe(10);
    expect(frameCountFor(600)).toBe(10);
  });

  it("verteilt die Bilder gleichmäßig, ohne den ersten und letzten Augenblick", () => {
    expect(frameTimes(7, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(frameTimes(3, 2)).toEqual([1, 2]);
    expect(frameTimes(0, 3)).toEqual([]);
  });
});

describe.skipIf(!hasFfmpeg)("mit ffmpeg", () => {
  let dir: string;
  const file = (name: string) => join(dir, name);
  const ffmpeg = (args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "foodtracker-video-test-"));
    // Hochkant wie ein Reel, mit Ton.
    ffmpeg(["-f", "lavfi", "-i", "testsrc=size=360x640:rate=25:duration=6", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file("reel.mp4")]);
    // Quer, groß, ohne Ton (z. B. eine Bildschirmaufnahme ohne Mikrofon).
    ffmpeg(["-f", "lavfi", "-i", "testsrc=size=1920x1080:rate=25:duration=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-an", file("quer.mp4")]);
    // WebM wie aus dem Browser.
    ffmpeg(["-f", "lavfi", "-i", "testsrc=size=320x240:rate=25:duration=4", "-f", "lavfi", "-i", "sine=duration=4", "-c:v", "libvpx", "-c:a", "libopus", "-shortest", file("browser.webm")]);
    // Eine Playlist, getarnt als Video, die eine Datei des Servers einbinden will.
    writeFileSync(file("geheim.txt"), "GEHEIM");
    writeFileSync(file("playlist.mp4"), `#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:1.0,\n${file("geheim.txt")}\n#EXT-X-ENDLIST\n`);
    // Abgeschnittenes Video.
    writeFileSync(file("kaputt.mp4"), readFileSync(file("reel.mp4")).subarray(0, 2000));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("meldet die Fassung von ffmpeg – oder dass es fehlt", async () => {
    const ok = await checkVideoTools(TOOLS);
    expect(ok).toMatchObject({ ok: true });
    expect((ok as { version: string }).version).toMatch(/^\d/);
    expect(await checkVideoTools({ ffmpeg: file("gibt-es-nicht"), ffprobe: "ffprobe" })).toEqual({ ok: false, problem: expect.stringMatching(/ffmpeg/) });
    expect(await checkVideoTools({ ffmpeg: "ffmpeg", ffprobe: file("gibt-es-nicht") })).toEqual({ ok: false, problem: expect.stringMatching(/ffprobe/) });
  });

  it("liest Dauer, Größe und ob es Ton gibt", async () => {
    expect(await probeVideo(TOOLS, file("reel.mp4"), "mov")).toEqual({ durationSeconds: 6, hasVideo: true, hasAudio: true, width: 360, height: 640 });
    expect(await probeVideo(TOOLS, file("quer.mp4"), "mov")).toMatchObject({ durationSeconds: 3, hasAudio: false, width: 1920, height: 1080 });
    expect(await probeVideo(TOOLS, file("browser.webm"), "matroska")).toMatchObject({ hasVideo: true, hasAudio: true, width: 320, height: 240 });
  });

  it("lehnt Unlesbares ab, auch als Video getarnte Playlists", async () => {
    await expect(probeVideo(TOOLS, file("kaputt.mp4"), "mov")).rejects.toMatchObject({ code: "unreadable" });
    await expect(probeVideo(TOOLS, file("playlist.mp4"), "mov")).rejects.toMatchObject({ code: "unreadable" });
    await expect(probeVideo(TOOLS, file("browser.webm"), "mov")).rejects.toMatchObject({ code: "unreadable" });
  });

  it("zieht Standbilder als JPEG, die lange Seite höchstens 1280 Pixel", async () => {
    const out = mkdtempSync(join(dir, "bilder-"));
    const frames = await extractFrames(TOOLS, file("quer.mp4"), "mov", frameTimes(3, 2), out);
    expect(frames).toHaveLength(2);
    for (const frame of frames) {
      expect(frame.mediaType).toBe("image/jpeg");
      const jpeg = Buffer.from(frame.data, "base64");
      expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    }
    const size = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", join(out, readdirSync(out)[0]!)]).toString().trim();
    expect(size).toBe("1280,720");
    // Hochkant bleibt hochkant und wird nicht vergrößert.
    const reel = await extractFrames(TOOLS, file("reel.mp4"), "mov", [1, 2, 3], mkdtempSync(join(dir, "reel-")));
    expect(reel).toHaveLength(3);
  });

  it("lässt Zeitpunkte hinter dem Ende einfach aus", async () => {
    const frames = await extractFrames(TOOLS, file("reel.mp4"), "mov", [1, 60], mkdtempSync(join(dir, "ende-")));
    expect(frames).toHaveLength(1);
  });

  it("zieht den Ton als WAV mit 16 kHz mono für Whisper – ohne Tonspur gibt es keins", async () => {
    const wav = file("ton.wav");
    expect(await extractAudio(TOOLS, file("reel.mp4"), "mov", wav, 600)).toBe(true);
    const info = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels", "-of", "csv=p=0", wav]).toString().trim();
    expect(info).toBe("pcm_s16le,16000,1");
    expect(await extractAudio(TOOLS, file("browser.webm"), "matroska", file("ton2.wav"), 600)).toBe(true);
    expect(await extractAudio(TOOLS, file("quer.mp4"), "mov", file("ton3.wav"), 600)).toBe(false);
  });
});
