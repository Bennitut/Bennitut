import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DIRECTORY_CONSENT_VERSION,
  directoryStatus,
  fromServerDirectory,
  registrationBody,
  serverHasDirectoryConsent,
} from "../src/lib/directoryConsent";

// Nutzerverzeichnis nur mit Zustimmung (Backlog V0.2 Teil 5, Aufgabe 18 c; Datenschutzerklärung B2): Ins Verzeichnis
// kommt ein Konto nur, wenn es zustimmt – bei der Registrierung oder im Profil, voreingestellt aus. Wer drinsteht,
// entscheidet der Server (Einwilligung `directory`); die App weiß nur, was er dazu zuletzt gesagt hat.

const ACCOUNT = "user:42";
const event = (action: "given" | "withdrawn", version = 1) => ({ kind: "directory", action, version, at: "2026-12-18T03:00:00.000Z" });

describe("Steht das Konto im Nutzerverzeichnis?", () => {
  it("weiß es erst, wenn der Server für dieses Konto geantwortet hat", () => {
    assert.equal(directoryStatus(null, ACCOUNT), "unknown");
    assert.equal(directoryStatus(fromServerDirectory("user:43", event("given")), ACCOUNT), "unknown");
  });

  it("steht drin, wenn das Konto zuletzt zugestimmt hat – gleich welcher Fassung", () => {
    assert.equal(directoryStatus(fromServerDirectory(ACCOUNT, event("given")), ACCOUNT), "on");
    assert.equal(directoryStatus(fromServerDirectory(ACCOUNT, event("given", DIRECTORY_CONSENT_VERSION + 1)), ACCOUNT), "on");
  });

  it("steht ohne Zustimmung (voreingestellt) und nach einem Widerruf nicht drin", () => {
    assert.equal(directoryStatus(fromServerDirectory(ACCOUNT, undefined), ACCOUNT), "off");
    assert.equal(directoryStatus(fromServerDirectory(ACCOUNT, null), ACCOUNT), "off");
    assert.equal(directoryStatus(fromServerDirectory(ACCOUNT, event("withdrawn")), ACCOUNT), "off");
  });

  it("gibt es ohne Konto nicht", () => {
    assert.equal(fromServerDirectory("device:geraet0001", event("given")), null);
    assert.equal(directoryStatus(null, "device:geraet0001"), "unknown");
  });
});

describe("Kennt der Server die Zustimmung zum Nutzerverzeichnis?", () => {
  it("ja, wenn /api/health sie unter den Einwilligungen nennt", () => {
    assert.equal(serverHasDirectoryConsent({ ok: true, consents: ["diary", "sync", "ai", "directory"] }), true);
  });

  it("nein bei älteren Servern – die zeigen alle Konten – und ohne Antwort", () => {
    assert.equal(serverHasDirectoryConsent({ ok: true, consents: ["diary", "sync", "ai"] }), false);
    assert.equal(serverHasDirectoryConsent({ ok: true }), false);
    assert.equal(serverHasDirectoryConsent(null), false);
    assert.equal(serverHasDirectoryConsent(undefined), false);
  });
});

describe("Registrieren mit „Im Nutzerverzeichnis zeigen“", () => {
  it("schickt mit Haken die Fassung des Texts mit", () => {
    assert.deepEqual(registrationBody("lena@example.org", "ein langes Passwort", "Lena", true), {
      email: "lena@example.org",
      password: "ein langes Passwort",
      name: "Lena",
      directory: DIRECTORY_CONSENT_VERSION,
    });
  });

  it("schickt ohne Haken nichts dazu – auch keinen leeren Namen", () => {
    assert.deepEqual(registrationBody("lena@example.org", "ein langes Passwort", undefined, false), { email: "lena@example.org", password: "ein langes Passwort" });
  });
});
