import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isDefaultOrder,
  moveCategory,
  readOrder,
  readShops,
  shopGroups,
  shopOrder,
  shopSorted,
  withShopOrder,
  type Category,
  type Shop,
} from "../src/lib/shopOrder";

// Einkaufsliste nach Laden sortieren (Backlog V5.4): Reihenfolge der Bereiche je Laden, Abgehaktes rutscht nach unten.

/** Die Standardreihenfolge, von Hand abgeschrieben (frisch zuerst, Vorratsschrank zuletzt). */
const DEFAULT: Category[] = ["gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat"];
/** Ein Laden, in dem man beim Vorratsschrank hineinkommt und Obst und Gemüse zuletzt holt. */
const VORRAT_ZUERST: Category[] = ["vorrat", "getreide", "huelsenfruechte", "nuesse_samen", "pflanzlich", "milch_ei", "fleisch", "fisch", "obst", "gemuese"];

describe("Reihenfolge der Bereiche lesen", () => {
  it("nimmt eine vollständige Reihenfolge, wie sie ist", () => {
    assert.deepEqual(readOrder(VORRAT_ZUERST), VORRAT_ZUERST);
  });

  it("lässt Unbekanntes und Doppeltes weg (das erste Vorkommen zählt)", () => {
    assert.deepEqual(readOrder(["vorrat", "getraenke", 3, null, ...VORRAT_ZUERST.slice(1), "vorrat", "obst"]), VORRAT_ZUERST);
  });

  it("setzt einen fehlenden Bereich hinter den, der ihm in der Standardreihenfolge vorausgeht", () => {
    // Ohne „Fisch“ (etwa von einer App, die ihn noch nicht kannte): Er kommt hinter „Fleisch“.
    const withoutFish = VORRAT_ZUERST.filter((c) => c !== "fisch");
    assert.deepEqual(readOrder(withoutFish), VORRAT_ZUERST);
    // Fehlen mehrere, reihen sie sich in der Standardreihenfolge hintereinander.
    assert.deepEqual(readOrder(["vorrat", "gemuese"]), ["vorrat", "gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen"]);
    // Geht ihm keiner voraus, kommt er nach vorn.
    assert.deepEqual(readOrder(["fisch", "obst"]), ["gemuese", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat", "obst", "milch_ei", "fleisch"]);
  });

  it("macht aus einer leeren Liste die Standardreihenfolge und lehnt anderes als eine Liste ab", () => {
    assert.deepEqual(readOrder([]), DEFAULT);
    for (const broken of [null, undefined, "gemuese", { 0: "gemuese" }, 7]) assert.equal(readOrder(broken), null, String(broken));
  });

  it("erkennt die Standardreihenfolge", () => {
    assert.equal(isDefaultOrder(DEFAULT), true);
    assert.equal(isDefaultOrder(VORRAT_ZUERST), false);
  });
});

describe("Reihenfolge ändern", () => {
  it("schiebt einen Bereich um eine Stelle nach oben bzw. unten", () => {
    assert.deepEqual(moveCategory(DEFAULT, "milch_ei", -1), ["gemuese", "milch_ei", "obst", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat"]);
    assert.deepEqual(moveCategory(DEFAULT, "milch_ei", 1), ["gemuese", "obst", "fleisch", "milch_ei", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat"]);
  });

  it("ändert am Rand nichts (dasselbe Array) und lässt die Eingabe unverändert", () => {
    const order = [...DEFAULT];
    assert.equal(moveCategory(order, "gemuese", -1), order);
    assert.equal(moveCategory(order, "vorrat", 1), order);
    moveCategory(order, "obst", 1);
    assert.deepEqual(order, DEFAULT);
  });
});

describe("Reihenfolge des gewählten Ladens", () => {
  const hofer: Shop = { id: "1", name: "", order: VORRAT_ZUERST };
  const markt: Shop = { id: "2", name: "Markt", order: ["obst", "gemuese", ...DEFAULT.slice(2)] };

  it("ist ohne Laden die Standardreihenfolge", () => {
    assert.deepEqual(shopOrder({ shops: [], shopId: "" }), DEFAULT);
  });

  it("nimmt den gewählten Laden, sonst den ersten", () => {
    assert.deepEqual(shopOrder({ shops: [hofer, markt], shopId: "2" }), markt.order);
    assert.deepEqual(shopOrder({ shops: [hofer, markt], shopId: "7" }), VORRAT_ZUERST);
    assert.deepEqual(shopOrder({ shops: [hofer, markt], shopId: "" }), VORRAT_ZUERST);
  });

  it("ergänzt eine unvollständige Reihenfolge, statt Bereiche zu verlieren", () => {
    // Ohne „Obst“: Es kommt hinter „Gemüse“, das ihm in der Standardreihenfolge vorausgeht.
    const order = shopOrder({ shops: [{ id: "1", name: "", order: VORRAT_ZUERST.filter((c) => c !== "obst") }], shopId: "1" });
    assert.deepEqual(order, ["vorrat", "getreide", "huelsenfruechte", "nuesse_samen", "pflanzlich", "milch_ei", "fleisch", "fisch", "gemuese", "obst"]);
  });

  it("legt beim ersten Ändern den Laden an und wählt ihn", () => {
    assert.deepEqual(withShopOrder({ shops: [], shopId: "" }, VORRAT_ZUERST), { shops: [{ id: "1", name: "", order: VORRAT_ZUERST }], shopId: "1" });
  });

  it("ändert nur den gewählten Laden – bzw. den ersten, wenn der gewählte fehlt", () => {
    const changed = withShopOrder({ shops: [hofer, markt], shopId: "2" }, DEFAULT);
    assert.deepEqual(changed, { shops: [hofer, { ...markt, order: DEFAULT }], shopId: "2" });
    const first = withShopOrder({ shops: [hofer, markt], shopId: "9" }, DEFAULT);
    assert.deepEqual(first, { shops: [{ ...hofer, order: DEFAULT }, markt], shopId: "1" });
  });

  it("legt für die Standardreihenfolge keinen Laden an", () => {
    const settings = { shops: [] as Shop[], shopId: "" };
    assert.deepEqual(withShopOrder(settings, DEFAULT), settings);
  });

  it("lässt die Läden unverändert, wenn sich die Reihenfolge nicht ändert (nichts abzugleichen)", () => {
    const settings = { shops: [hofer, markt], shopId: "1" };
    assert.equal(withShopOrder(settings, [...VORRAT_ZUERST]).shops, settings.shops);
  });

  it("speichert nur vollständige Reihenfolgen", () => {
    assert.deepEqual(withShopOrder({ shops: [], shopId: "" }, ["vorrat", "vorrat", "obst"]).shops[0]?.order, [
      "gemuese",
      "vorrat",
      "obst",
      "milch_ei",
      "fleisch",
      "fisch",
      "pflanzlich",
      "getreide",
      "huelsenfruechte",
      "nuesse_samen",
    ]);
  });
});

describe("Läden aus dem Speicher bzw. von einem anderen Gerät", () => {
  it("nimmt gültige Läden mit ergänzter Reihenfolge und gekürztem Namen", () => {
    const read = readShops([
      { id: "1", name: "  Hofer  ", order: VORRAT_ZUERST, neu: true },
      { id: "2", name: "x".repeat(50), order: ["obst"] },
    ]);
    assert.deepEqual(read, [
      { id: "1", name: "Hofer", order: VORRAT_ZUERST },
      { id: "2", name: "x".repeat(40), order: ["gemuese", "obst", ...DEFAULT.slice(2)] },
    ]);
  });

  it("lässt Unbrauchbares weg: falsche Kennung, doppelte Kennung, Name oder Reihenfolge kein Text bzw. keine Liste", () => {
    const read = readShops([
      { id: "1", name: "A", order: DEFAULT },
      { id: "1", name: "B", order: DEFAULT },
      { id: "Laden 2", name: "C", order: DEFAULT },
      { id: "", name: "D", order: DEFAULT },
      { id: "3", name: 3, order: DEFAULT },
      { id: "4", name: "E", order: "gemuese" },
      "5",
      null,
    ]);
    assert.deepEqual(read, [{ id: "1", name: "A", order: DEFAULT }]);
  });

  it("nimmt höchstens zehn Läden", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1), name: "", order: DEFAULT }));
    assert.deepEqual(readShops(many)?.map((s) => s.id), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
  });

  it("lehnt anderes als eine Liste ab", () => {
    assert.deepEqual(readShops([]), []);
    for (const broken of [null, undefined, "Hofer", { id: "1" }]) assert.equal(readShops(broken), null, String(broken));
  });
});

describe("Einkaufsliste in der Reihenfolge des Ladens", () => {
  interface Line {
    id: string;
    category?: Category;
    checked: boolean;
  }
  const line = (id: string, category: Category | undefined, checked = false): Line => ({ id, category, checked });
  const ids = (lines: Line[]) => lines.map((l) => l.id);
  const groups = (lines: Line[], order: Category[]) =>
    shopGroups(lines, (l) => l.category, (l) => l.checked, order).map((g) => ({ category: g.category, items: ids(g.items), done: g.done }));

  it("gruppiert nach Bereichen in der Reihenfolge des Ladens", () => {
    const lines = [line("apfel", "obst"), line("reis", "vorrat"), line("milch", "milch_ei"), line("karotte", "gemuese")];
    assert.deepEqual(groups(lines, VORRAT_ZUERST), [
      { category: "vorrat", items: ["reis"], done: false },
      { category: "milch_ei", items: ["milch"], done: false },
      { category: "obst", items: ["apfel"], done: false },
      { category: "gemuese", items: ["karotte"], done: false },
    ]);
  });

  it("zeigt in jedem Bereich zuerst, was noch fehlt, dann Abgehaktes – sonst in der Reihenfolge der Eingabe", () => {
    const lines = [line("apfel", "obst", true), line("banane", "obst"), line("birne", "obst", true), line("zitrone", "obst")];
    assert.deepEqual(groups(lines, DEFAULT), [{ category: "obst", items: ["banane", "zitrone", "apfel", "birne"], done: false }]);
  });

  it("schiebt Bereiche, in denen alles abgehakt ist, ans Ende – untereinander in der Reihenfolge des Ladens", () => {
    const lines = [line("karotte", "gemuese", true), line("apfel", "obst", true), line("milch", "milch_ei"), line("reis", "vorrat", true), line("tofu", "pflanzlich")];
    assert.deepEqual(groups(lines, DEFAULT), [
      { category: "milch_ei", items: ["milch"], done: false },
      { category: "pflanzlich", items: ["tofu"], done: false },
      { category: "gemuese", items: ["karotte"], done: true },
      { category: "obst", items: ["apfel"], done: true },
      { category: "vorrat", items: ["reis"], done: true },
    ]);
  });

  it("lässt Zeilen ohne bekannten Bereich weg", () => {
    assert.deepEqual(groups([line("x", undefined), line("reis", "vorrat")], DEFAULT), [{ category: "vorrat", items: ["reis"], done: false }]);
  });

  it("sortiert eine Liste ohne Gruppen: zuerst alles, was fehlt, in der Reihenfolge des Ladens, dann Abgehaktes", () => {
    const lines = [line("feta", "milch_ei", true), line("spinat", "gemuese"), line("reis", "vorrat"), line("eier", "milch_ei"), line("apfel", "obst", true), line("x", undefined)];
    assert.deepEqual(ids(shopSorted(lines, (l) => l.category, (l) => l.checked, VORRAT_ZUERST)), ["reis", "eier", "spinat", "x", "feta", "apfel"]);
  });
});
