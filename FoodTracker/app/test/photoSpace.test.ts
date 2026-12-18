import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nextPhotoQuotaNotice, photoSpaceMb, publishFailure, readPhotoQuota, readPhotoUsage } from "../src/lib/photoSpace";

// Platz für Fotos im Konto (V0.3 Teil 1b): Zeile im Profil, Hinweis nach einem Abgleich ohne Platz, Meldung der Galerie.

const MB = 1024 * 1024;

describe("Platz für Fotos: Antwort von GET /api/storage", () => {
  it("liest belegten Platz und Grenze – 0 heißt keine Grenze", () => {
    assert.deepEqual(readPhotoUsage({ photos: { usedBytes: 12_900_000, limitBytes: 50 * MB } }), { usedBytes: 12_900_000, limitBytes: 50 * MB });
    assert.deepEqual(readPhotoUsage({ photos: { usedBytes: 0, limitBytes: 0 } }), { usedBytes: 0, limitBytes: 0 });
  });

  it("zeigt bei unlesbaren Antworten nichts statt falscher Zahlen", () => {
    for (const raw of [null, undefined, "voll", {}, { photos: null }, { photos: { usedBytes: 5 } }, { photos: { usedBytes: -1, limitBytes: 10 } }, { photos: { usedBytes: "5", limitBytes: 10 } }, { photos: { usedBytes: 5, limitBytes: Number.NaN } }]) {
      assert.equal(readPhotoUsage(raw), null, JSON.stringify(raw));
    }
  });
});

describe("Platz für Fotos: Zahlen für „Fotos im Konto: 12,3 von 50 MB“", () => {
  it("rechnet in MB mit einer Nachkommastelle", () => {
    assert.deepEqual(photoSpaceMb({ usedBytes: 12.3 * MB, limitBytes: 50 * MB }), { used: 12.3, limit: 50 });
    assert.deepEqual(photoSpaceMb({ usedBytes: 0, limitBytes: 50 * MB }), { used: 0, limit: 50 });
    assert.deepEqual(photoSpaceMb({ usedBytes: 1_040_000, limitBytes: MB }), { used: 1, limit: 1 });
  });

  it("zeigt wenige Fotos nicht als 0 MB", () => {
    assert.deepEqual(photoSpaceMb({ usedBytes: 30_000, limitBytes: 50 * MB }), { used: 0.1, limit: 50 });
  });

  it("nennt ohne Grenze keine und zeigt auch mehr als die Grenze, wie es ist", () => {
    assert.deepEqual(photoSpaceMb({ usedBytes: 3 * MB, limitBytes: 0 }), { used: 3, limit: null });
    assert.deepEqual(photoSpaceMb({ usedBytes: 52.4 * MB, limitBytes: 50 * MB }), { used: 52.4, limit: 50 });
  });
});

describe("Platz für Fotos: Hinweis nach dem Abgleich", () => {
  it("liest aus der Antwort, wie viele Fotos keinen Platz hatten", () => {
    assert.deepEqual(readPhotoQuota({ refused: 2, usedBytes: 2400, limitBytes: 2500 }), { refused: 2, usedBytes: 2400, limitBytes: 2500 });
    for (const raw of [undefined, null, {}, { refused: 0, usedBytes: 1, limitBytes: 2 }, { refused: 1.5, usedBytes: 1, limitBytes: 2 }, { refused: 1, usedBytes: 1 }, { refused: 1, usedBytes: 1, limitBytes: 0 }]) {
      assert.equal(readPhotoQuota(raw), null, JSON.stringify(raw));
    }
  });

  it("zeigt den Hinweis, sobald ein Foto keinen Platz hatte, und behält ihn bei einem Abgleich ohne neue Fotos", () => {
    const full = nextPhotoQuotaNotice(null, "user:1", { photoQuota: { refused: 1, usedBytes: 2400, limitBytes: 2500 }, imagesSent: 1 });
    assert.deepEqual(full, { owner: "user:1", limitBytes: 2500 });
    assert.equal(nextPhotoQuotaNotice(full, "user:1", { photoQuota: null, imagesSent: 0 }), full);
  });

  it("nimmt ihn weg, sobald ein neues Foto Platz hatte", () => {
    const full = { owner: "user:1", limitBytes: 2500 };
    assert.equal(nextPhotoQuotaNotice(full, "user:1", { photoQuota: null, imagesSent: 2 }), null);
  });

  it("gilt nur für das Konto, bei dem es passiert ist", () => {
    const full = { owner: "user:1", limitBytes: 2500 };
    assert.equal(nextPhotoQuotaNotice(full, "user:2", { photoQuota: null, imagesSent: 0 }), null);
    assert.deepEqual(nextPhotoQuotaNotice(full, "user:2", { photoQuota: { refused: 1, usedBytes: 10, limitBytes: 50 * MB }, imagesSent: 1 }), { owner: "user:2", limitBytes: 50 * MB });
  });
});

describe("Platz für Fotos: öffentliches Foto für die Galerie", () => {
  it("sagt ohne Verbindung den bisherigen Satz, sonst die Meldung des Servers", () => {
    assert.equal(publishFailure({ code: "network" }), "offline");
    assert.equal(publishFailure({ code: "storage_full", details: { limitBytes: 50 * MB } }), "refused");
    assert.equal(publishFailure({ code: "photo_limit" }), "refused");
    assert.equal(publishFailure(new Error("kaputt")), "refused");
  });
});
