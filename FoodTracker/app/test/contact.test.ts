import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  contactMailto,
  contactPayload,
  contactProblem,
  contactRoute,
  replyMailto,
  type ContactDraft,
} from "../src/lib/contact";

// Kontaktformular (Vorrang 2, Antwort 6): Prüfen wie der Server, was an den Server geht, und der Weg über die
// E-Mail-App, wenn es keinen Server gibt oder er das Formular noch nicht kennt.

const draft = (overrides: Partial<ContactDraft> = {}): ContactDraft => ({
  topic: "question",
  name: "",
  email: "",
  message: "Wie stelle ich die Portionen auf zwei Personen um?",
  ...overrides,
});

describe("Kontaktformular", () => {
  it("prüft die Eingaben wie der Server – Länge ohne Leerraum am Rand", () => {
    assert.equal(contactProblem(draft()), null);
    assert.equal(contactProblem(draft({ message: "   kurz      " })), "tooShort");
    assert.equal(contactProblem(draft({ message: "x".repeat(CONTACT_MESSAGE_MIN_LENGTH) })), null);
    assert.equal(contactProblem(draft({ message: "x".repeat(CONTACT_MESSAGE_MAX_LENGTH) })), null);
    assert.equal(contactProblem(draft({ message: "x".repeat(CONTACT_MESSAGE_MAX_LENGTH + 1) })), "tooLong");
    assert.equal(contactProblem(draft({ email: "anna(at)example.com" })), "invalidEmail");
    assert.equal(contactProblem(draft({ email: "anna@example" })), "invalidEmail");
    assert.equal(contactProblem(draft({ email: "  anna@example.com " })), null);
    assert.equal(contactProblem(draft({ name: "N".repeat(CONTACT_NAME_MAX_LENGTH + 1) })), "nameTooLong");
  });

  it("schickt dem Server die bereinigten Felder, Sprache und Gerät", () => {
    const payload = contactPayload(draft({ name: "  Anna ", email: " anna@example.com ", message: "  Hallo, eine Frage zur App.  " }), "de-AT", "web");
    assert.deepEqual(payload, {
      topic: "question",
      name: "Anna",
      email: "anna@example.com",
      message: "Hallo, eine Frage zur App.",
      language: "de-AT",
      platform: "web",
    });
    // Andere Plattformen (z. B. Windows) kennt der Server nicht – dann ohne Angabe.
    assert.equal("platform" in contactPayload(draft(), "de", "windows"), false);
  });

  it("geht an den Server, wenn er das Formular kennt – sonst über die E-Mail-App", () => {
    assert.equal(contactRoute(false, undefined), "email");
    assert.equal(contactRoute(true, undefined), "checking");
    assert.equal(contactRoute(true, null), "email");
    assert.equal(contactRoute(true, { ok: true }), "email");
    assert.equal(contactRoute(true, { ok: true, contact: true }), "server");
  });

  it("baut die E-Mail für den Weg ohne Server: Betreff, Nachricht und Name, Leerzeichen als %20", () => {
    const url = contactMailto(draft({ name: " Anna ", message: " Zeile 1\nZeile 2 & mehr? 100% + 1 " }), { to: "kontakt@example.org", subject: "FoodTracker: Frage" });
    assert.ok(url.startsWith("mailto:kontakt@example.org?subject="), url);
    assert.ok(!url.includes("+"), "kein + statt Leerzeichen");
    const params = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    assert.equal(params.get("subject"), "FoodTracker: Frage");
    assert.equal(params.get("body"), "Zeile 1\nZeile 2 & mehr? 100% + 1\n\n– Anna");
    const anonymous = new URLSearchParams(contactMailto(draft(), { to: "kontakt@example.org", subject: "x" }).split("?")[1]);
    assert.equal(anonymous.get("body"), "Wie stelle ich die Portionen auf zwei Personen um?");
  });

  it("antwortet im Admin-Bereich per E-Mail an die angegebene Adresse", () => {
    const url = replyMailto("anna@example.com", "Re: FoodTracker – Frage");
    assert.equal(url, "mailto:anna@example.com?subject=Re%3A%20FoodTracker%20%E2%80%93%20Frage");
  });
});
