import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PASSWORD_MAX_LENGTH as SERVER_MAX, PASSWORD_MIN_LENGTH as SERVER_MIN, passwordProblem as serverPasswordProblem } from "../../server/src/auth/password";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, accountExportName, errorKeys, errorParams, looksLikeEmail, passwordProblem, providerName, resetDate } from "../src/lib/account";

describe("Konto mit E-Mail und Passwort", () => {
  it("prüft Passwörter genau wie der Server", () => {
    assert.equal(PASSWORD_MIN_LENGTH, SERVER_MIN);
    assert.equal(PASSWORD_MAX_LENGTH, SERVER_MAX);
    const samples = [
      "",
      "123456789",
      "1234567890",
      "Käsespätzle",
      // Emojis zählen als ein Zeichen (in UTF-16 sind es zwei Einheiten).
      "🥕🥕🥕🥕🥕🥕🥕🥕🥕",
      "🥕🥕🥕🥕🥕🥕🥕🥕🥕🥕",
      // „e“ mit getrenntem Akzent ist nach NFKC ein Zeichen.
      "cafécaféab",
      "x".repeat(200),
      "x".repeat(201),
    ];
    for (const password of samples) assert.equal(passwordProblem(password), serverPasswordProblem(password), JSON.stringify(password));
  });

  it("nimmt die Mindestlänge des Servers, wenn er eine andere meldet", () => {
    assert.equal(passwordProblem("1234567890", 12), "too_short");
    assert.equal(passwordProblem("123456789012", 12), null);
  });

  it("erkennt Tippfehler in der E-Mail-Adresse vor dem Absenden", () => {
    for (const ok of ["benjamin@example.org", " a.b+test@mail.example.at ", "x_y@sub-domain.example.co"]) assert.equal(looksLikeEmail(ok), true, ok);
    for (const bad of ["", "benjamin", "benjamin@", "@example.org", "a@b", "a@example.o", "a b@example.org", "a@@example.org", "a..b@example.org"]) {
      assert.equal(looksLikeEmail(bad), false, bad);
    }
    assert.equal(looksLikeEmail(`${"a".repeat(250)}@example.org`), false);
  });

  it("nennt die Wartezeit nach zu vielen Versuchen in ganzen Minuten", () => {
    const video = { mb: 90, max: 10, limit: 50 };
    assert.deepEqual(errorParams({ retryAfter: 30 }), { minutes: 1, min: 10, ...video });
    assert.deepEqual(errorParams({ retryAfter: 900 }), { minutes: 15, min: 10, ...video });
    assert.deepEqual(errorParams({ retryAfter: 901, minLength: 12 }), { minutes: 16, min: 12, ...video });
    // Älterer Server ohne Angaben: Standardwerte statt „{minutes}“ im Text.
    assert.deepEqual(errorParams({}), { minutes: 1, min: 10, ...video });
    assert.deepEqual(errorParams({ retryAfter: "bald", minLength: -1 }), { minutes: 1, min: 10, ...video });
    // Grenzen für Videos (VIDEO_MAX_MB, VIDEO_MAX_MINUTES) in MB bzw. Minuten.
    assert.deepEqual(errorParams({ maxBytes: 50 * 1024 * 1024, maxSeconds: 300 }), { minutes: 1, min: 10, mb: 50, max: 5, limit: 50 });
    assert.deepEqual(errorParams({ maxBytes: 0, maxSeconds: "lang" }), { minutes: 1, min: 10, ...video });
  });

  it("nennt beim vollen Platz für Fotos die Grenze des Servers in MB", () => {
    // 413 storage_full mit usedBytes und limitBytes (PHOTO_QUOTA_MB im Server).
    assert.equal(errorParams({ usedBytes: 209_000_000, limitBytes: 200 * 1024 * 1024 }).limit, 200);
    assert.equal(errorParams({ usedBytes: 1_000_000, limitBytes: 1024 * 1024 }).limit, 1);
    // Ohne (lesbare) Angabe die Standardgrenze des Servers.
    assert.equal(errorParams({}).limit, 50);
    assert.equal(errorParams({ limitBytes: "viel" }).limit, 50);
  });

  it("wählt beim aufgebrauchten KI-Budget den Text je Bereich und fällt sonst auf den allgemeinen zurück", () => {
    assert.deepEqual(errorKeys("ai_budget_exceeded", { scope: "account" }), ["errors.ai_budget_exceeded_account", "errors.ai_budget_exceeded"]);
    assert.deepEqual(errorKeys("ai_budget_exceeded", { scope: "anonymous" }), ["errors.ai_budget_exceeded_anonymous", "errors.ai_budget_exceeded"]);
    assert.deepEqual(errorKeys("ai_budget_exceeded", {}), ["errors.ai_budget_exceeded"]);
    // Nur einfache Namen – nichts, was der Server nicht schicken würde.
    assert.deepEqual(errorKeys("ai_budget_exceeded", { scope: "../tabs" }), ["errors.ai_budget_exceeded"]);
    assert.deepEqual(errorKeys("network", { scope: 3 }), ["errors.network"]);
  });

  it("nennt den Tag, ab dem die KI wieder geht, in der Sprache der App", () => {
    const details = { resetAt: "2027-01-01T00:00:00.000Z" };
    assert.equal(resetDate(details, "de"), "1. Januar");
    assert.equal(resetDate(details, "en"), "January 1");
    assert.equal(resetDate(details, "fr"), "1 janvier");
    assert.equal(resetDate(details, "it"), "1 gennaio");
    assert.equal(resetDate(details, "es"), "1 de enero");
    // Ohne (lesbare) Angabe: der Erste des nächsten Monats – so rechnet auch der Server (UTC).
    assert.equal(resetDate({}, "de", new Date("2026-12-05T10:00:00Z")), "1. Januar");
    assert.equal(resetDate({ resetAt: "bald" }, "de", new Date("2027-01-31T23:00:00Z")), "1. Februar");
  });

  it("benennt Datei und Anmeldeart", () => {
    assert.equal(accountExportName("2026-11-26"), "foodtracker-konto-2026-11-26.json");
    assert.equal(providerName("password", "E-Mail"), "E-Mail");
    assert.equal(providerName("apple", "E-Mail"), "Apple");
    assert.equal(providerName("dev", "E-Mail"), "Test");
  });
});
