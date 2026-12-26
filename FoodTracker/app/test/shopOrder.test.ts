import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addShop,
  chooseShop,
  chosenShopId,
  cleanShopName,
  isDefaultOrder,
  MAX_SHOPS,
  moveCategory,
  readOrder,
  readShops,
  removeShop,
  renameShop,
  shopGroups,
  shopNameProblem,
  shopOrder,
  shopSorted,
  showShopChips,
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

describe("Mehrere Läden (V5.4 Teil 2)", () => {
  /** Der erste Laden aus Teil 1: ohne Namen, mit eigener Reihenfolge. */
  const mine: Shop = { id: "1", name: "", order: VORRAT_ZUERST };
  const hofer: Shop = { id: "1", name: "Hofer", order: VORRAT_ZUERST };
  const billa: Shop = { id: "2", name: "Billa", order: ["obst", "gemuese", ...DEFAULT.slice(2)] };
  const markt: Shop = { id: "3", name: "Wochenmarkt", order: DEFAULT };

  describe("gewählter Laden", () => {
    it("ist der mit der gespeicherten Kennung, sonst der erste, ohne Läden keiner", () => {
      assert.equal(chosenShopId({ shops: [hofer, billa], shopId: "2" }), "2");
      assert.equal(chosenShopId({ shops: [hofer, billa], shopId: "7" }), "1");
      assert.equal(chosenShopId({ shops: [hofer, billa], shopId: "" }), "1");
      assert.equal(chosenShopId({ shops: [], shopId: "2" }), "");
    });

    it("wechselt auf einen anderen Laden – mit dessen Reihenfolge", () => {
      const chosen = chooseShop({ shops: [hofer, billa], shopId: "1" }, "2");
      assert.deepEqual(chosen, { shops: [hofer, billa], shopId: "2" });
      assert.deepEqual(shopOrder(chosen), billa.order);
    });

    it("ändert nichts bei einer unbekannten Kennung oder dem Laden, der schon gilt (nichts abzugleichen)", () => {
      const settings = { shops: [hofer, billa], shopId: "" };
      assert.deepEqual(chooseShop(settings, "9"), settings);
      // Ohne gespeicherte Kennung gilt der erste – ihn zu wählen ändert nichts.
      assert.deepEqual(chooseShop(settings, "1"), settings);
      assert.equal(chooseShop(settings, "1").shops, settings.shops);
    });
  });

  describe("Chips über der Einkaufsliste", () => {
    it("gibt es ab zwei Läden oder sobald der einzige Laden einen Namen hat", () => {
      assert.equal(showShopChips([]), false);
      assert.equal(showShopChips([mine]), false);
      assert.equal(showShopChips([hofer]), true);
      assert.equal(showShopChips([mine, billa]), true);
    });
  });

  describe("Namen", () => {
    it("ohne Leerzeichen am Rand, Leerraum innen zusammengefasst, höchstens 40 Zeichen", () => {
      assert.equal(cleanShopName("  Billa \n\t Bahnhof  "), "Billa Bahnhof");
      assert.equal(cleanShopName("x".repeat(45)), "x".repeat(40));
      // Kein Leerzeichen am Ende, wenn die Kürzung danach endet.
      assert.equal(cleanShopName(`${"x".repeat(39)} yz`), "x".repeat(39));
    });

    it("braucht einen Namen, den es noch nicht gibt (Groß- und Kleinschreibung zählt nicht)", () => {
      assert.equal(shopNameProblem([hofer, billa], "   "), "empty");
      assert.equal(shopNameProblem([hofer, billa], " billa "), "duplicate");
      assert.equal(shopNameProblem([hofer, billa], "Spar"), null);
      // Beim Umbenennen zählt der Laden selbst nicht als Doppel.
      assert.equal(shopNameProblem([hofer, billa], "BILLA", "2"), null);
      assert.equal(shopNameProblem([hofer, billa], "Hofer", "2"), "duplicate");
      // Ein Laden ohne Namen ist kein Doppel.
      assert.equal(shopNameProblem([mine], "Hofer"), null);
    });
  });

  describe("„＋ Laden“", () => {
    it("legt ohne Läden den ersten mit der Standardreihenfolge an und wählt ihn", () => {
      assert.deepEqual(addShop({ shops: [], shopId: "" }, "Hofer"), { shops: [{ id: "1", name: "Hofer", order: DEFAULT }], shopId: "1" });
    });

    it("hängt einen Laden an, wählt ihn und lässt die übrigen, wie sie sind", () => {
      const settings = { shops: [mine], shopId: "1" };
      const added = addShop(settings, "  Billa   Bahnhof ");
      assert.deepEqual(added, { shops: [mine, { id: "2", name: "Billa Bahnhof", order: DEFAULT }], shopId: "2" });
      assert.equal(added.shops[0], mine);
    });

    it("nimmt die kleinste freie Zahl als Kennung", () => {
      assert.equal(addShop({ shops: [hofer, markt], shopId: "1" }, "Spar").shopId, "2");
      assert.equal(addShop({ shops: [{ ...markt, id: "a" }, { ...hofer, id: "2" }], shopId: "2" }, "Spar").shopId, "1");
    });

    it("ändert nichts ohne Namen, bei einem doppelten Namen oder wenn schon zehn Läden da sind", () => {
      const settings = { shops: [hofer, billa], shopId: "2" };
      for (const name of ["", "  ", "hofer"]) {
        const same = addShop(settings, name);
        assert.deepEqual(same, settings, name);
        assert.equal(same.shops, settings.shops, name);
      }
      const full = { shops: Array.from({ length: MAX_SHOPS }, (_, i) => ({ id: String(i + 1), name: `Laden ${i + 1}`, order: DEFAULT })), shopId: "1" };
      assert.equal(addShop(full, "Noch einer").shops, full.shops);
    });
  });

  describe("Umbenennen", () => {
    it("ändert nur den Namen dieses Ladens", () => {
      const renamed = renameShop({ shops: [mine, billa], shopId: "2" }, "1", " Hofer ");
      assert.deepEqual(renamed, { shops: [{ ...mine, name: "Hofer" }, billa], shopId: "2" });
      assert.equal(renamed.shops[1], billa);
    });

    it("ändert nichts bei gleichem, leerem oder doppeltem Namen und bei einer unbekannten Kennung", () => {
      const settings = { shops: [hofer, billa], shopId: "1" };
      for (const [id, name] of [
        ["1", "Hofer "],
        ["1", "  "],
        ["1", "BILLA"],
        ["9", "Spar"],
      ] as const) {
        assert.equal(renameShop(settings, id, name).shops, settings.shops, `${id}: ${name}`);
      }
    });

    it("nimmt eine andere Schreibweise desselben Namens an", () => {
      assert.deepEqual(renameShop({ shops: [hofer, billa], shopId: "1" }, "1", "HOFER").shops, [{ ...hofer, name: "HOFER" }, billa]);
    });
  });

  describe("Löschen", () => {
    it("löscht einen Laden, der nicht gewählt ist – der gewählte bleibt", () => {
      assert.deepEqual(removeShop({ shops: [hofer, billa, markt], shopId: "3" }, "2"), { shops: [hofer, markt], shopId: "3" });
    });

    it("wählt danach den ersten, wenn der gelöschte gewählt war", () => {
      assert.deepEqual(removeShop({ shops: [hofer, billa, markt], shopId: "2" }, "2"), { shops: [hofer, markt], shopId: "1" });
      // Ohne gültige Kennung galt der erste – fällt er weg, gilt der nächste.
      assert.deepEqual(removeShop({ shops: [hofer, billa, markt], shopId: "9" }, "1"), { shops: [billa, markt], shopId: "2" });
    });

    it("lässt den letzten Laden stehen und ändert bei einer unbekannten Kennung nichts", () => {
      const one = { shops: [hofer], shopId: "1" };
      assert.equal(removeShop(one, "1").shops, one.shops);
      const two = { shops: [hofer, billa], shopId: "1" };
      assert.equal(removeShop(two, "9").shops, two.shops);
    });
  });
});
