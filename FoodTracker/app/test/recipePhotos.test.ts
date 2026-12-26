import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { RECIPES } from "../src/lib/catalog";
import { photoSource, withPhotoFile } from "../src/lib/recipePhotos";

// Rezeptfotos selbst ausliefern (Vorrang 2, Antwort 2 vom 24.11.2026): Katalogfotos von Wikimedia und Flickr zeigt die
// App aus den eigenen Dateien in assets/recipes (lib/recipePhotoFiles.ts, erzeugt von `npm run photos:recipes` im
// Server). Die Tabelle hier ist nachgebaut: Die echte braucht Metro (require von JPEG-Dateien).

const FLICKR = "https://live.staticflickr.com/2034/2306605339_3a51097b84_z.jpg";
const FILES = { [FLICKR]: 17 };

describe("Rezeptfotos aus dem eigenen Projekt", () => {
  it("nimmt für ein Katalogfoto die eigene Datei und behält Bildnachweis und Link zur Quelle", () => {
    const image = { uri: FLICKR, credit: "avlxyz · CC BY-SA 2.0 · Flickr", source: "https://www.flickr.com/photos/10559879@N00/2306605339" };
    assert.deepEqual(withPhotoFile(image, FILES), { ...image, file: 17 });
  });

  it("lässt andere Fotos, wie sie sind (eigene, aus dem Bildspeicher des Servers, unbekannte Adressen)", () => {
    for (const uri of ["data:image/jpeg;base64,/9j/4AAQ", "http://192.168.1.23:3000/api/images/a.jpg", "https://example.org/foto.jpg", "file:///foto.jpg"]) {
      assert.deepEqual(withPhotoFile({ uri }, FILES), { uri });
    }
    assert.equal(withPhotoFile(undefined, FILES), undefined);
  });

  it("findet keine Datei über Namen wie „toString“", () => {
    assert.deepEqual(withPhotoFile({ uri: "toString" }, FILES), { uri: "toString" });
  });

  it("gibt <Image> die eigene Datei, sonst die Adresse", () => {
    assert.equal(photoSource({ uri: FLICKR, file: 17 }), 17);
    assert.deepEqual(photoSource({ uri: "https://example.org/foto.jpg" }), { uri: "https://example.org/foto.jpg" });
  });

  it("hat für jedes Katalogfoto eine eigene Datei (sonst: cd server && npm run photos:recipes)", () => {
    const files = readFileSync(new URL("../src/lib/recipePhotoFiles.ts", import.meta.url), "utf8");
    const keys = new Set([...files.matchAll(/^ {2}("(?:[^"\\]|\\.)*"): require\(/gm)].map((m) => JSON.parse(m[1]!) as string));
    const photos = RECIPES.flatMap((r) => (r.media?.image ? [r.media.image.uri] : []));
    assert.ok(photos.length > 150, `nur ${photos.length} Katalogfotos`);
    assert.deepEqual(photos.filter((uri) => !keys.has(uri)), []);
  });
});
