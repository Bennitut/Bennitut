import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { draftOf, typeText, withValue } from "../src/lib/syncedText";

// Aufgabe 13: Wünsche im Plan und Anzeigename im Profil kommen mit dem Konto auch von anderen Geräten. Das offene Feld
// zeigt dann den neuen Text – vorher blieb der alte stehen, und Weitertippen schrieb ihn zurück.

describe("Textfelder für abgeglichene Einstellungen", () => {
  it("zeigen beim Öffnen den gespeicherten Wert", () => {
    assert.deepEqual(draftOf("Mehr Linsen"), { text: "Mehr Linsen", saved: "Mehr Linsen" });
  });

  it("behalten beim eigenen Tippen, was im Feld steht – auch ein Leerzeichen am Ende, das nicht gespeichert wird", () => {
    // Anzeigename: Der Zustand bekommt den Text ohne Leerzeichen am Ende, im Feld bleibt es stehen.
    const draft = typeText("Max ", "Max");
    assert.equal(withValue(draft, "Max"), draft);
    assert.equal(withValue(draft, "Max").text, "Max ");
  });

  it("übernehmen einen neuen Wert vom Abgleich", () => {
    const draft = typeText("Mehr Linsen", "Mehr Linsen");
    assert.deepEqual(withValue(draft, "Weniger Zucker"), { text: "Weniger Zucker", saved: "Weniger Zucker" });
    // Auch einen geleerten Wert.
    assert.deepEqual(withValue(draft, ""), { text: "", saved: "" });
    // Und einen Wert, der erst nach dem Öffnen geladen wurde.
    assert.deepEqual(withValue(draftOf(""), "Max"), { text: "Max", saved: "Max" });
  });

  it("bauen beim Weitertippen nach dem Abgleich auf dem neuen Text auf", () => {
    const synced = withValue(typeText("Mehr Linsen", "Mehr Linsen"), "Weniger Zucker");
    // Was das Feld nach dem nächsten Tastendruck meldet, beginnt mit dem angezeigten Text.
    const next = typeText(`${synced.text}!`, `${synced.text}!`);
    assert.equal(next.saved, "Weniger Zucker!");
    assert.equal(withValue(next, "Weniger Zucker!"), next);
  });

  it("stehen in keinem Bildschirm mehr als unkontrolliertes Feld (defaultValue) für Einstellungen", () => {
    const dir = join(import.meta.dirname, "..", "src", "app");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
    const found = files.filter((file) => /defaultValue=\{\s*settings\./.test(readFileSync(join(dir, file), "utf8")));
    assert.deepEqual(found, []);
  });
});
