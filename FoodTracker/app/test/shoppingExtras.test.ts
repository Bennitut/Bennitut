import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addToPantry, totalOf } from "../src/lib/pantry";
import {
  addMissing,
  bookExtras,
  extraLines,
  missingOnList,
  readShoppingExtra,
  readShoppingExtras,
  removeExtra,
  toggleExtra,
  type ShoppingExtra,
} from "../src/lib/shoppingExtras";
import { ingredient } from "./fixtures";

// „Fehlendes auf die Einkaufsliste“ (Backlog V5.2 Teil 4): Zeilen „Zusätzlich“ neben dem Wocheneinkauf des Plans.

const ingredients = new Map(
  [
    ingredient({ id: "feta", category: "milch_ei", packSize: 200, packPrice: 2.49 }),
    ingredient({ id: "eier", category: "milch_ei", unit: "stk", packSize: 10, packPrice: 3.29 }),
    ingredient({ id: "spinat", packSize: 250, packPrice: 1.99 }),
  ].map((i) => [i.id, i]),
);
const NOW = "2026-12-26T02:30:00.000Z";
const LATER = "2026-12-26T09:00:00.000Z";

/** Fehlendes eines Vorschlags in Kurzform: Zutat → Menge. */
const missing = (items: Record<string, number>) => Object.entries(items).map(([ingredientId, amount]) => ({ ingredientId, amount }));
const row = (extras: readonly ShoppingExtra[], id: string) => extras.find((e) => e.ingredientId === id);

describe("Fehlendes auf die Einkaufsliste – hinzufügen", () => {
  it("legt je fehlender Zutat eine Zeile an, die sich das Rezept und seine Menge merkt", () => {
    const extras = addMissing([], "omelett", missing({ feta: 100, eier: 2 }), ingredients, NOW);
    assert.deepEqual(extras, [
      { ingredientId: "feta", needs: { omelett: 100 }, checked: false, addedAt: NOW },
      { ingredientId: "eier", needs: { omelett: 2 }, checked: false, addedAt: NOW },
    ]);
  });

  it("ändert nichts, wenn dasselbe Rezept noch einmal kommt (nichts doppelt)", () => {
    const once = addMissing([], "omelett", missing({ feta: 100, eier: 2 }), ingredients, NOW);
    const twice = addMissing(once, "omelett", missing({ feta: 100, eier: 2 }), ingredients, LATER);
    assert.equal(twice, once);
    assert.equal(extraLines(twice, ingredients).find((l) => l.ingredientId === "feta")?.packs, 1);
  });

  it("zählt zwei Rezepte mit derselben Zutat in einer Zeile zusammen", () => {
    const a = addMissing([], "omelett", missing({ feta: 100 }), ingredients, NOW);
    const b = addMissing(a, "salat", missing({ feta: 150, spinat: 100 }), ingredients, LATER);
    assert.deepEqual(row(b, "feta"), { ingredientId: "feta", needs: { omelett: 100, salat: 150 }, checked: false, addedAt: NOW });
    const feta = extraLines(b, ingredients).find((l) => l.ingredientId === "feta");
    assert.deepEqual(feta && { amount: feta.amount, packs: feta.packs, recipeIds: feta.recipeIds }, { amount: 250, packs: 2, recipeIds: ["omelett", "salat"] });
  });

  it("nimmt bei einem Rezept, das schon da ist, die größere Menge – nie weniger", () => {
    const first = addMissing([], "omelett", missing({ feta: 100 }), ingredients, NOW);
    assert.deepEqual(row(addMissing(first, "omelett", missing({ feta: 160 }), ingredients, LATER), "feta")?.needs, { omelett: 160 });
    assert.equal(addMissing(first, "omelett", missing({ feta: 60 }), ingredients, LATER), first);
  });

  it("hakt eine abgehakte Zeile wieder ab, wenn mehr Packungen nötig werden – sonst bleibt der Haken", () => {
    const checked = toggleExtra(addMissing([], "omelett", missing({ feta: 100 }), ingredients, NOW), "feta");
    const samePack = addMissing(checked, "salat", missing({ feta: 80 }), ingredients, LATER);
    assert.equal(row(samePack, "feta")?.checked, true, "180 g passen noch in die eine Packung im Wagen");
    const morePacks = addMissing(samePack, "pasta", missing({ feta: 50 }), ingredients, LATER);
    assert.equal(row(morePacks, "feta")?.checked, false, "230 g brauchen eine zweite Packung");
  });

  it("übergeht Mengen ohne Bedarf und Zutaten, die der Katalog nicht kennt", () => {
    assert.deepEqual(addMissing([], "omelett", missing({ feta: 0, einhorn: 5, eier: -1 }), ingredients, NOW), []);
  });
});

describe("Fehlendes auf die Einkaufsliste – steht es schon drauf?", () => {
  const extras = addMissing([], "omelett", missing({ feta: 100, eier: 2 }), ingredients, NOW);

  it("ja, wenn jede fehlende Zutat mit mindestens dieser Menge für das Rezept auf der Liste steht", () => {
    assert.equal(missingOnList(extras, "omelett", missing({ feta: 100, eier: 2 })), true);
    assert.equal(missingOnList(extras, "omelett", missing({ feta: 90 })), true);
  });

  it("nein, wenn etwas fehlt, mehr fehlt oder es für ein anderes Rezept draufsteht", () => {
    assert.equal(missingOnList(extras, "omelett", missing({ feta: 100, spinat: 50 })), false);
    assert.equal(missingOnList(extras, "omelett", missing({ feta: 120 })), false);
    assert.equal(missingOnList(extras, "salat", missing({ feta: 100 })), false);
  });
});

describe("Fehlendes auf die Einkaufsliste – Zeilen", () => {
  it("rechnet ganze Packungen und den Richtpreis aus der Summe", () => {
    const extras = addMissing([], "omelett", missing({ feta: 250, eier: 2 }), ingredients, NOW);
    assert.deepEqual(extraLines(extras, ingredients), [
      { ingredientId: "feta", amount: 250, packs: 2, packSize: 200, price: 4.98, recipeIds: ["omelett"], checked: false },
      { ingredientId: "eier", amount: 2, packs: 1, packSize: 10, price: 3.29, recipeIds: ["omelett"], checked: false },
    ]);
  });

  it("zeigt keine Zeile für eine Zutat, die der Katalog nicht mehr kennt", () => {
    const extras: ShoppingExtra[] = [{ ingredientId: "einhorn", needs: { omelett: 1 }, checked: false, addedAt: NOW }];
    assert.deepEqual(extraLines(extras, ingredients), []);
  });
});

describe("Fehlendes auf die Einkaufsliste – abhaken, entfernen, in den Vorrat", () => {
  const extras = addMissing(addMissing([], "omelett", missing({ feta: 250, eier: 2 }), ingredients, NOW), "salat", missing({ spinat: 100 }), ingredients, NOW);

  it("hakt eine Zeile ab und wieder an; eine unbekannte Zeile ändert nichts", () => {
    const checked = toggleExtra(extras, "eier");
    assert.equal(row(checked, "eier")?.checked, true);
    assert.equal(row(toggleExtra(checked, "eier"), "eier")?.checked, false);
    assert.equal(toggleExtra(extras, "einhorn"), extras);
  });

  it("nimmt eine Zeile von der Liste", () => {
    assert.deepEqual(
      removeExtra(extras, "feta").map((e) => e.ingredientId),
      ["eier", "spinat"],
    );
    assert.equal(removeExtra(extras, "einhorn"), extras);
  });

  it("bucht Abgehaktes als Packungen × Packungsgröße und nimmt es von der Liste – nichts doppelt", () => {
    const checked = toggleExtra(toggleExtra(extras, "feta"), "spinat");
    const booking = bookExtras(checked, ingredients);
    assert.deepEqual(booking.items, [
      { ingredientId: "feta", amount: 400 },
      { ingredientId: "spinat", amount: 250 },
    ]);
    assert.deepEqual(
      booking.extras.map((e) => e.ingredientId),
      ["eier"],
    );
    let stock = addToPantry([], booking.items, "2026-12-26");
    const again = bookExtras(booking.extras, ingredients);
    stock = addToPantry(stock, again.items, "2026-12-26");
    assert.equal(again.extras, booking.extras, "nichts mehr abgehakt: dieselbe Liste");
    assert.equal(totalOf(stock, "feta"), 400);
  });

  it("bucht nichts ohne Haken", () => {
    const booking = bookExtras(extras, ingredients);
    assert.deepEqual(booking.items, []);
    assert.equal(booking.extras, extras);
  });
});

describe("Fehlendes auf die Einkaufsliste – aus dem Speicher", () => {
  it("übernimmt gültige Zeilen und lässt Unbrauchbares weg", () => {
    const raw = [
      { ingredientId: "feta", needs: { omelett: 100, "kaputt id!": 5, salat: -3, pasta: "viel" }, checked: true, addedAt: NOW },
      { ingredientId: "Feta mit Leerzeichen", needs: { omelett: 1 }, checked: false, addedAt: NOW },
      { ingredientId: "eier", needs: {}, checked: false, addedAt: NOW },
      { ingredientId: "spinat", needs: { salat: 100 } },
      "unsinn",
      null,
    ];
    assert.deepEqual(readShoppingExtras(raw), [
      { ingredientId: "feta", needs: { omelett: 100 }, checked: true, addedAt: NOW },
      { ingredientId: "spinat", needs: { salat: 100 }, checked: false, addedAt: "" },
    ]);
  });

  it("legt doppelte Zeilen einer Zutat zusammen (die größere Menge je Rezept)", () => {
    const raw = [
      { ingredientId: "feta", needs: { omelett: 100 }, checked: false, addedAt: NOW },
      { ingredientId: "feta", needs: { omelett: 150, salat: 50 }, checked: true, addedAt: LATER },
    ];
    assert.deepEqual(readShoppingExtras(raw), [{ ingredientId: "feta", needs: { omelett: 150, salat: 50 }, checked: false, addedAt: NOW }]);
  });

  it("ohne Liste: keine Zeilen", () => {
    assert.deepEqual(readShoppingExtras(undefined), []);
    assert.deepEqual(readShoppingExtras({ feta: 1 }), []);
  });

  it("lässt Mengen weg, die gerundet 0 sind – eine Zeile nur mit solchen fällt weg", () => {
    const raw = [
      { ingredientId: "feta", needs: { omelett: 100, salat: 0.04 }, checked: false, addedAt: NOW },
      { ingredientId: "spinat", needs: { salat: 0.04 }, checked: false, addedAt: NOW },
    ];
    assert.deepEqual(readShoppingExtras(raw), [{ ingredientId: "feta", needs: { omelett: 100 }, checked: false, addedAt: NOW }]);
  });
});

describe("Fehlendes auf die Einkaufsliste – von einem anderen Gerät (Abgleich mit dem Konto)", () => {
  it("übernimmt eine Zeile mit Rezepten und Mengen, Haken und Zeitpunkt – Felder einer neueren App fallen weg", () => {
    assert.deepEqual(readShoppingExtra("feta", { needs: { omelett: 100.04, salat: 50, "kaputt id!": 5 }, checked: true, addedAt: NOW, note: "Bio" }), {
      ingredientId: "feta",
      needs: { omelett: 100, salat: 50 },
      checked: true,
      addedAt: NOW,
    });
    assert.deepEqual(readShoppingExtra("feta", { needs: { omelett: 100 }, checked: false, addedAt: "" }), { ingredientId: "feta", needs: { omelett: 100 }, checked: false, addedAt: "" });
  });

  it("übergeht Unbrauchbares: ohne Zutat, Rezept mit Menge, Haken oder Zeitpunkt", () => {
    const valid = { needs: { omelett: 100 }, checked: false, addedAt: NOW };
    assert.equal(readShoppingExtra("Feta", valid), null);
    assert.equal(readShoppingExtra("feta@2026-12-26", valid), null);
    const bad = [
      null,
      "feta",
      [valid],
      { ...valid, needs: [100] },
      { ...valid, needs: {} },
      { ...valid, needs: { omelett: 0.04 } },
      { ...valid, needs: { omelett: -1 } },
      { ...valid, needs: { omelett: 1_000_001 } },
      { needs: valid.needs, addedAt: NOW },
      { ...valid, checked: "ja" },
      { needs: valid.needs, checked: false },
      { ...valid, addedAt: 5 },
      { ...valid, addedAt: "x".repeat(41) },
    ];
    for (const raw of bad) assert.equal(readShoppingExtra("feta", raw), null, JSON.stringify(raw));
  });
});
