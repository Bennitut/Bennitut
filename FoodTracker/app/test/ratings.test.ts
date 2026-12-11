import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canRemoveRating, serverRemovesRatings } from "../src/lib/ratings";

// „Bewertung zurücknehmen“ für Rezepte und Fotos (Backlog V0.1 Teil 2b; Benjamins Antwort 3 vom 10.12.2026: Sterne
// bleiben, bis man sie oder das Konto löscht).

describe("Ob der Server eigene Sterne zurücknehmen kann", () => {
  it("nur, wenn er es in /api/health nennt – ältere Server kennen DELETE …/rating nicht", () => {
    assert.equal(serverRemovesRatings({ ok: true, ratings: { remove: true } }), true);
    for (const health of [
      undefined,
      null,
      { ok: false, ratings: { remove: true } },
      { ok: true },
      { ok: true, ratings: {} },
      { ok: true, diary: { deleteDevice: true } },
    ]) {
      assert.equal(serverRemovesRatings(health), false, JSON.stringify(health));
    }
  });
});

describe("„Bewertung zurücknehmen“", () => {
  it("erscheint nur mit eigenen Sternen", () => {
    for (const mine of [1, 3, 5]) assert.equal(canRemoveRating(true, mine), true, String(mine));
    for (const mine of [null, undefined, 0]) assert.equal(canRemoveRating(true, mine), false, String(mine));
  });

  it("erscheint nicht bei einem Server, der es nicht kann – auch mit eigenen Sternen", () => {
    assert.equal(canRemoveRating(false, 4), false);
  });
});
