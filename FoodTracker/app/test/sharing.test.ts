import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canMakePublic, shareAccess, sharedName } from "../src/lib/sharing";

// Öffentliche Fotos und geteilte Rezepte nur mit Konto (Backlog V0.3 Teil 2): Löschen, Moderation und der Platz für
// Fotos hängen dann an einem Konto statt an einer frei erfindbaren Geräte-Kennung.

describe("Rezepte teilen und öffentliche Fotos", () => {
  it("gehen mit Server nur mit Konto – ohne Konto sagt die App, wofür es eins braucht", () => {
    assert.equal(shareAccess({ server: true, signedIn: true }), "ok");
    assert.equal(shareAccess({ server: true, signedIn: false }), "account");
  });

  it("ohne Server „bald verfügbar“, auch mit einer gespeicherten Anmeldung", () => {
    assert.equal(shareAccess({ server: false, signedIn: false }), "server");
    assert.equal(shareAccess({ server: false, signedIn: true }), "server");
  });
});

describe("„Öffentlich machen“ bei eigenen Fotos der Galerie", () => {
  const privateHere = { public: false, uri: "data:image/jpeg;base64,/9j/4AAQ" };

  it("für private Fotos auf diesem Gerät mit Server und Konto", () => {
    assert.equal(canMakePublic(privateHere, "ok"), true);
    assert.equal(canMakePublic({ ...privateHere, uri: "DATA:image/png;base64,iVBOR" }, "ok"), true);
  });

  it("nicht ohne Konto und nicht ohne Server", () => {
    assert.equal(canMakePublic(privateHere, "account"), false);
    assert.equal(canMakePublic(privateHere, "server"), false);
  });

  it("nicht für öffentliche Fotos und nicht für Fotos, die hier nur als Pfad im Bildspeicher da sind", () => {
    assert.equal(canMakePublic({ ...privateHere, public: true }, "ok"), false);
    // Mit Konto kommen eigene Fotos anderer Geräte als Pfad (lib/dataSync.ts) – öffentlich machen geht nur, wo es liegt.
    assert.equal(canMakePublic({ public: false, uri: "/api/images/3f2a.jpg" }, "ok"), false);
  });
});

describe("Name beim Teilen", () => {
  it("der Anzeigename, sonst der Name des Kontos – der Server verlangt einen und nimmt mit Konto ohnehin dessen Namen", () => {
    assert.equal(sharedName("Lena", "Lena Muster"), "Lena");
    assert.equal(sharedName("  Lena  ", "Lena Muster"), "Lena");
    assert.equal(sharedName("", "Lena Muster"), "Lena Muster");
    assert.equal(sharedName("   ", "Lena Muster"), "Lena Muster");
  });
});
