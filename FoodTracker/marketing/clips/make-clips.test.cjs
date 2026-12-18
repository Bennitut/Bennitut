// Tests für die Bildnachweise der Promo-Clips: node --test FoodTracker/marketing/clips/make-clips.test.cjs
// Seit 04.12.2026 kommen die Rezeptfotos aus dem eigenen Projekt (app/assets/recipes, in der Web-Version als
// /assets/assets/recipes/<rezept>.<hash>.jpg) statt von Wikimedia oder Flickr. CC BY und CC BY-SA verlangen trotzdem die
// Namensnennung – fehlt ein Foto in bildnachweise.md, darf der Clip so nicht veröffentlicht werden.
// Braucht weder Chromium noch ffmpeg und keinen Web-Export.
const assert = require("node:assert/strict");
const { describe, it } = require("node:test");
const { creditsFor } = require("./make-clips.cjs");

const HASH = "0123456789abcdef0123456789abcdef";
const CAPRESE = { id: "caprese", credit: "avlxyz · CC BY-SA 2.0 · Flickr", source: "https://www.flickr.com/photos/10559879@N00/3042662667" };
const BIRCHER = { id: "bircher_muesli", credit: "David Blaikie · CC BY 2.0 · Flickr", source: "https://www.flickr.com/photos/12568962@N00/412416958" };

describe("Bildnachweise der Promo-Clips (creditsFor)", () => {
  it("erkennt Rezeptfotos aus dem Web-Export am Dateinamen", () => {
    assert.deepEqual(creditsFor([`http://127.0.0.1:43210/assets/assets/recipes/caprese.${HASH}.jpg`]), [CAPRESE]);
  });

  it("erkennt sie auch unter dem Pfad der Web-Version auf GitHub Pages", () => {
    assert.deepEqual(creditsFor([`https://bennitut.github.io/Bennitut/assets/assets/recipes/bircher_muesli.${HASH}.jpg`]), [BIRCHER]);
  });

  it("erkennt weiter die Adresse des Originals (ältere Web-Exporte)", () => {
    assert.deepEqual(creditsFor(["https://live.staticflickr.com/3245/3042662667_bc51f47029_z.jpg"]), [CAPRESE]);
  });

  it("nennt jedes Foto einmal, in der Reihenfolge des ersten Ladens", () => {
    const urls = [
      `http://127.0.0.1:1/assets/assets/recipes/bircher_muesli.${HASH}.jpg`,
      `http://127.0.0.1:1/assets/assets/recipes/caprese.${HASH}.jpg`,
      `http://127.0.0.1:1/assets/assets/recipes/bircher_muesli.${HASH}.jpg`,
      "https://live.staticflickr.com/3245/3042662667_bc51f47029_z.jpg",
    ];
    assert.deepEqual(creditsFor(urls), [BIRCHER, CAPRESE]);
  });

  it("übergeht Bilder, die keine Rezeptfotos sind", () => {
    const urls = [
      "http://127.0.0.1:1/favicon.ico",
      "http://127.0.0.1:1/icons/icon-192.png",
      "data:image/png;base64,iVBORw0KGgo=",
      "https://example.org/bild.jpg",
    ];
    assert.deepEqual(creditsFor(urls), []);
  });

  it("bricht bei einem Rezeptfoto ohne Bildnachweis ab, statt es wegzulassen", () => {
    assert.throws(() => creditsFor([`http://127.0.0.1:1/assets/assets/recipes/unbekannt.${HASH}.jpg`]), /unbekannt/);
  });
});
