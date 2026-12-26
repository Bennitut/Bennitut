import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RECIPE_IMAGES } from "../src/data/recipeImages.js";
import {
  downloadCandidates,
  fetchPhoto,
  jpegSize,
  PHOTO_MAX_BYTES_TOTAL,
  PHOTO_MAX_WIDTH,
  planPhotos,
  renderPhotoModule,
  shrinkPhoto,
  type PhotoManifest,
} from "../scripts/recipePhotos.js";

// Rezeptfotos selbst ausliefern (Vorrang 2, Antwort 2 vom 24.11.2026): Die frei lizenzierten Katalogfotos liegen
// verkleinert in app/assets/recipes/, damit App und Web-Version keine Anfragen an Wikimedia oder Flickr schicken.
// `npm run photos:recipes` holt fehlende bzw. geänderte Fotos und schreibt app/src/lib/recipePhotoFiles.ts.

const APP = fileURLToPath(new URL("../../app/", import.meta.url));
const PHOTO_DIR = join(APP, "assets/recipes");
const MANIFEST_FILE = join(PHOTO_DIR, "quellen.json");
const MODULE_FILE = join(APP, "src/lib/recipePhotoFiles.ts");

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

/** Testbild als JPEG, von ffmpeg erzeugt. */
function testJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array(
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", `testsrc=size=${width}x${height}`, "-frames:v", "1", "-f", "image2pipe", "-c:v", "mjpeg", "-"]),
  );
}

const jpegResponse = (bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])) =>
  new Response(bytes, { status: 200, headers: { "content-type": "image/jpeg" } });

describe("Adressen zum Herunterladen", () => {
  it("nimmt bei Flickr die Größe „c“ (800 px), sonst die bisherige", () => {
    expect(downloadCandidates("https://live.staticflickr.com/2034/2306605339_3a51097b84_z.jpg")).toEqual([
      "https://live.staticflickr.com/2034/2306605339_3a51097b84_c.jpg",
      "https://live.staticflickr.com/2034/2306605339_3a51097b84_z.jpg",
    ]);
  });

  it("kennt Flickr-Adressen ohne Größe (500 px)", () => {
    expect(downloadCandidates("https://live.staticflickr.com/50/152446075_72c2a9a3d0.jpg")).toEqual([
      "https://live.staticflickr.com/50/152446075_72c2a9a3d0_c.jpg",
      "https://live.staticflickr.com/50/152446075_72c2a9a3d0_z.jpg",
      "https://live.staticflickr.com/50/152446075_72c2a9a3d0.jpg",
    ]);
  });

  it("nimmt bei Wikimedia das Vorschaubild in der Standardbreite 960 px, dann das Original, dann das bisherige", () => {
    const thumb = "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/%C3%84lplermagronen_2021.jpeg/500px-%C3%84lplermagronen_2021.jpeg";
    expect(downloadCandidates(thumb)).toEqual([
      "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/%C3%84lplermagronen_2021.jpeg/960px-%C3%84lplermagronen_2021.jpeg",
      "https://upload.wikimedia.org/wikipedia/commons/2/2a/%C3%84lplermagronen_2021.jpeg",
      thumb,
    ]);
  });

  it("lässt andere Adressen, wie sie sind", () => {
    expect(downloadCandidates("https://example.org/foto.jpg")).toEqual(["https://example.org/foto.jpg"]);
  });
});

describe("Was zu tun ist", () => {
  const images = {
    a: { uri: "https://example.org/a.jpg" },
    b: { uri: "https://example.org/b-neu.jpg" },
    c: { uri: "https://example.org/c.jpg" },
  };
  const manifest: PhotoManifest = {
    a: { original: "https://example.org/a.jpg", width: 800, height: 600 },
    b: { original: "https://example.org/b-alt.jpg", width: 800, height: 600 },
    weg: { original: "https://example.org/weg.jpg", width: 800, height: 600 },
  };

  it("holt fehlende und geänderte Fotos und löscht Dateien ohne Rezept", () => {
    expect(planPhotos(images, manifest, ["a.jpg", "b.jpg", "weg.jpg", "quellen.json"])).toEqual({
      download: ["b", "c"],
      remove: ["weg.jpg"],
    });
  });

  it("holt ein Foto neu, wenn die Datei fehlt, obwohl es in der Liste steht", () => {
    expect(planPhotos(images, manifest, ["b.jpg"]).download).toEqual(["a", "b", "c"]);
  });
});

describe("Modul für die App", () => {
  it("verweist je Original-Adresse auf die eigene Datei, nach Rezept sortiert", () => {
    const text = renderPhotoModule({
      zz: { original: "https://example.org/z.jpg", width: 800, height: 600 },
      aa: { original: "https://example.org/a.jpg?x=\"1\"", width: 640, height: 480 },
    });
    expect(text).toContain("export const RECIPE_PHOTO_FILES");
    const entries = text.split("\n").filter((line) => line.includes("require("));
    expect(entries).toEqual([
      `  "https://example.org/a.jpg?x=\\"1\\"": require("../../assets/recipes/aa.jpg"),`,
      `  "https://example.org/z.jpg": require("../../assets/recipes/zz.jpg"),`,
    ]);
  });
});

describe("Größe eines JPEG", () => {
  it("liest Breite und Höhe aus dem SOF-Eintrag", () => {
    // SOI, APP0 (Länge 4, 2 Byte Inhalt), SOF0 mit Höhe 0x0215 (533) und Breite 0x0320 (800)
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x15, 0x03, 0x20, 0x03]);
    expect(jpegSize(bytes)).toEqual({ width: 800, height: 533 });
  });

  it("gibt null für etwas, das kein JPEG ist", () => {
    expect(jpegSize(new TextEncoder().encode("<html>Fehler</html>"))).toBeNull();
  });
});

describe("Foto holen", () => {
  const noSleep = async () => {};

  it("nimmt die nächste Adresse, wenn eine fehlt", async () => {
    const asked: string[] = [];
    const result = await fetchPhoto(["https://x.org/1.jpg", "https://x.org/2.jpg"], {
      fetch: async (url) => {
        asked.push(url);
        return url.endsWith("1.jpg") ? new Response("nicht da", { status: 404 }) : jpegResponse();
      },
      sleep: noSleep,
    });
    expect(result.url).toBe("https://x.org/2.jpg");
    expect(asked).toEqual(["https://x.org/1.jpg", "https://x.org/2.jpg"]);
  });

  it("wartet bei HTTP 429 so lange wie verlangt und fragt dieselbe Adresse erneut", async () => {
    const waits: number[] = [];
    let calls = 0;
    const result = await fetchPhoto(["https://x.org/1.jpg"], {
      fetch: async () => (++calls === 1 ? new Response("langsam", { status: 429, headers: { "retry-after": "7" } }) : jpegResponse()),
      sleep: async (ms) => void waits.push(ms),
    });
    expect(result.url).toBe("https://x.org/1.jpg");
    expect(waits).toEqual([7000]);
  });

  it("gibt nach einigen Versuchen mit HTTP 429 auf und nimmt die nächste Adresse", async () => {
    const result = await fetchPhoto(["https://x.org/1.jpg", "https://x.org/2.jpg"], {
      fetch: async (url) => (url.endsWith("1.jpg") ? new Response("langsam", { status: 429 }) : jpegResponse()),
      sleep: noSleep,
    });
    expect(result.url).toBe("https://x.org/2.jpg");
  });

  it("nimmt nur Bilder ohne Weiterleitung (keine Fehlerseite, kein Platzhalter von woanders)", async () => {
    const asked: RequestInit[] = [];
    await expect(
      fetchPhoto(["https://x.org/1.jpg", "https://x.org/2.jpg"], {
        fetch: async (url, init) => {
          asked.push(init ?? {});
          return url.endsWith("1.jpg")
            ? new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } })
            : new Response(null, { status: 302, headers: { location: "https://anders.org/platzhalter.png" } });
        },
        sleep: noSleep,
      }),
    ).rejects.toThrow(/1\.jpg.*text\/html.*2\.jpg.*302/s);
    expect(asked.every((init) => init.redirect === "manual")).toBe(true);
  });
});

describe.skipIf(!hasFfmpeg)("Verkleinern mit ffmpeg", () => {
  it(`verkleinert breite Fotos auf ${PHOTO_MAX_WIDTH} px`, async () => {
    const small = await shrinkPhoto(testJpeg(1200, 900), "ffmpeg");
    expect(jpegSize(small)).toEqual({ width: PHOTO_MAX_WIDTH, height: 600 });
  });

  it("vergrößert kleinere nicht", async () => {
    expect(jpegSize(await shrinkPhoto(testJpeg(640, 480), "ffmpeg"))).toEqual({ width: 640, height: 480 });
  });
});

describe("Eigene Fotos im Projekt", () => {
  const manifest: PhotoManifest = existsSync(MANIFEST_FILE) ? JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) : {};
  const files = existsSync(PHOTO_DIR) ? readdirSync(PHOTO_DIR).filter((name) => name.endsWith(".jpg")) : [];

  it("gibt es für jedes Katalogfoto, passend zum Original in recipeImages.ts (sonst: npm run photos:recipes)", () => {
    expect(planPhotos(RECIPE_IMAGES, manifest, files)).toEqual({ download: [], remove: [] });
    expect(Object.keys(manifest).sort()).toEqual(Object.keys(RECIPE_IMAGES).sort());
  });

  it(`sind höchstens ${PHOTO_MAX_WIDTH} px breit, wie in quellen.json angegeben, und zusammen höchstens etwa 15 MB`, () => {
    let total = 0;
    for (const [id, entry] of Object.entries(manifest)) {
      const bytes = new Uint8Array(readFileSync(join(PHOTO_DIR, `${id}.jpg`)));
      expect(jpegSize(bytes), id).toEqual({ width: entry.width, height: entry.height });
      expect(entry.width, id).toBeLessThanOrEqual(PHOTO_MAX_WIDTH);
      total += statSync(join(PHOTO_DIR, `${id}.jpg`)).size;
    }
    expect(total).toBeLessThanOrEqual(PHOTO_MAX_BYTES_TOTAL);
  });

  it("stehen so in app/src/lib/recipePhotoFiles.ts, wie das Skript es schreibt", () => {
    expect(readFileSync(MODULE_FILE, "utf8")).toBe(renderPhotoModule(manifest));
  });
});
