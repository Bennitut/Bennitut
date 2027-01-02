import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserStore } from "../../server/src/auth/users";
import { HouseholdStore } from "../../server/src/household/store";
import { openSqlite } from "../../server/src/storage/db";
import { MemoryImageStore, imageKeyOf } from "../../server/src/storage/images";
import { migrate } from "../../server/src/storage/migrations";
import { PhotoQuota } from "../../server/src/storage/photoQuota";
import { SyncStore } from "../../server/src/storage/sync";
import { sharedPlanning } from "../../server/src/sync/household";
import {
  MAX_PLAN_RECIPES as SERVER_MAX_PLAN_RECIPES,
  SHARED_KINDS as SERVER_SHARED_KINDS,
  USER_DATA,
  UserDataSyncBody,
  householdOwner,
  syncUserData,
} from "../../server/src/sync/userData";
import {
  DATA_KINDS,
  MAX_JSON,
  MAX_PLAN_RECIPES,
  SHARED_KINDS,
  SYNC_IDS,
  UPLOAD_CHARS,
  applyRemote,
  emptyDataSync,
  lastSynced,
  parseTextId,
  pendingChanges,
  readDataSync,
  readPhoto,
  readRecipe,
  readSettings,
  recordsOf,
  syncData,
  syncedWith,
  trackChanges,
  unknownKindsIn,
  uploadRecords,
  userRecipeList,
  withPastDaysKept,
  type DataSyncRequest,
  type DataSyncResponse,
  type SyncedData,
  type SyncedState,
} from "../src/lib/dataSync";
import { SyncResetError } from "../src/lib/diary";
import { addToPantry, type StockItem } from "../src/lib/pantry";
import type { PastMeal } from "../src/lib/planHistory";
import { addMissing, bookExtras, removeExtra, toggleExtra, type ShoppingExtra } from "../src/lib/shoppingExtras";
import { MAX_MEAL_PEOPLE, type MealType, type MonthPlan, type MyPhoto, type Recipe, type ShoppingItem } from "../src/lib/types";
import { ingredient, meal, recipe, settings } from "./fixtures";

// Abgleich von Einstellungen, Plan mit Einkaufsliste und Vorrat (Vorrang 1, 9.2 Teil 4), eigenen Rezepten mit Fotos,
// Favoriten und Rezepttexten (Teil 5) und eigenen Fotos der Galerie (Teil 6) mit dem Konto.

const shopping = (ingredientId: string): ShoppingItem => ({
  ingredientId,
  unit: "g",
  needed: 400,
  fromPantry: 0,
  packs: 1,
  packSize: 500,
  price: 1.5,
  leftover: 100,
  durable: true,
});
const monthPlan = (startDate: string, recipeId = "shakshuka"): MonthPlan => ({
  startDate,
  weeks: [
    {
      startDay: 0,
      days: 7,
      meals: [meal({ recipeId, day: 0, mealType: "lunch" }), meal({ recipeId: "linsen_dal", day: 1, mealType: "dinner" })],
      shoppingList: [shopping("reis"), shopping("milch")],
      totalPrice: 3,
      wasteRatio: 0,
      unusedPantry: [],
      dailyKcalPerPerson: [2000, 2000, 2000, 2000, 2000, 2000, 2000],
      spoilageWarnings: [],
      endPantry: [],
    },
  ],
});
const post = (ingredientId: string, amount: number, addedAt = "2026-11-27"): StockItem => ({ ingredientId, amount, addedAt });

/** Ein Gerät: Zustand wie in store.tsx, Änderungen wie über `update` (mit Zeitpunkt). */
class Device {
  state: SyncedState;
  constructor(data: Partial<SyncedData> = {}, legacy = false) {
    const base: SyncedData = {
      settings: settings({ onboarded: false }),
      plan: null,
      planRecipes: [],
      eatenMeals: [],
      shoppingChecked: [],
      shoppingBooked: [],
      pantry: [],
      myRecipes: [],
      shared: {},
      favoriteIds: [],
      savedRecipes: [],
      translations: {},
      textOverrides: {},
      myPhotos: [],
      planHistory: {},
      shoppingExtras: [],
      ...data,
    };
    // Daten von vor dem Abgleich tragen den Zeitpunkt 0; ein neues Gerät hat noch nichts.
    this.state = { ...base, dataSync: legacy ? readDataSync(undefined, base) : emptyDataSync() };
  }
  change(patch: Partial<SyncedData> | ((s: SyncedState) => Partial<SyncedData>), now = Date.now()) {
    const next = { ...this.state, ...(typeof patch === "function" ? patch(this.state) : patch) };
    this.state = { ...next, dataSync: trackChanges(this.state.dataSync, this.state, next, now) };
  }
  pending() {
    return DATA_KINDS.flatMap((kind) => this.state.dataSync[kind].pending).sort();
  }
}

/**
 * Derselbe Abgleich wie im Server (POST /api/sync, Datenbank SQLite im Speicher) – mit derselben Prüfung der Anfrage.
 * `gallery`: öffentliche Fotos der Galerie (ID → Rezept und Pfad), wie sie der Server in recipe_photos findet.
 * `photoQuotaBytes`: Platz für Fotos je Konto wie PHOTO_QUOTA_MB (server/src/storage/photoQuota.ts); ohne keine Grenze.
 */
async function server(options: { photoQuotaBytes?: number } = {}) {
  const db = openSqlite(":memory:");
  await migrate(db);
  const store = new SyncStore(db);
  const images = new MemoryImageStore();
  const quota = options.photoQuotaBytes === undefined ? undefined : new PhotoQuota(db, images, options.photoQuotaBytes);
  const gallery = new Map<string, { recipeId: string; uri: string }>();
  const lookup = async (ids: readonly string[]) => new Map(ids.flatMap((id) => (gallery.has(id) ? [[id, gallery.get(id)!] as const] : [])));
  const requests: DataSyncRequest[] = [];
  const call =
    (owner: string) =>
    async (request: DataSyncRequest): Promise<DataSyncResponse> => {
      requests.push(request);
      // Wie über HTTP: JSON hin und zurück, und der Server prüft die Anfrage (400 bei allem, was er nicht annimmt).
      const body = UserDataSyncBody.parse(JSON.parse(JSON.stringify(request)));
      return JSON.parse(JSON.stringify(await syncUserData(store, owner, body, images, lookup, quota))) as DataSyncResponse;
    };
  const run = async (device: Device, owner = "user:1") => {
    device.state = (await syncData(device.state, owner, call(owner))).apply(device.state);
  };
  return { store, images, gallery, requests, call, run };
}

const data = (d: Device) => {
  const { settings: s, plan, planRecipes, eatenMeals, shoppingChecked, shoppingBooked, pantry } = d.state;
  return { settings: s, plan, planRecipes, eatenMeals: [...eatenMeals].sort(), shoppingChecked: [...shoppingChecked].sort(), shoppingBooked: [...shoppingBooked].sort(), pantry: [...pantry].sort((a, b) => a.ingredientId.localeCompare(b.ingredientId) || a.addedAt.localeCompare(b.addedAt)) };
};
const byId = (a: Recipe, b: Recipe) => a.id.localeCompare(b.id);
/** Rezepte, Favoriten und Texte zum Vergleichen – Fotos ohne den Pfad, den sich nur das Gerät merkt. */
const recipesOf = (d: Device) => ({
  myRecipes: [...d.state.myRecipes].sort(byId),
  shared: d.state.shared,
  favoriteIds: [...d.state.favoriteIds].sort(),
  savedRecipes: [...d.state.savedRecipes].sort(byId),
  translations: d.state.translations,
  textOverrides: d.state.textOverrides,
});

describe("Abgleich: Einträge aus dem Zustand", () => {
  it("leitet Einstellungen, Plan mit Häkchen und Vorratsposten ab – in der Form, die der Server annimmt", () => {
    const own = recipe({ id: "ki_bowl", ingredients: [{ ingredientId: "reis", amount: 80 }], media: { image: { uri: "data:image/jpeg;base64,AAAA" } } });
    const d: SyncedData = {
      settings: settings(),
      plan: monthPlan("2026-11-27"),
      planRecipes: [own],
      eatenMeals: ["0:lunch"],
      shoppingChecked: ["0:reis"],
      shoppingBooked: ["0:reis"],
      pantry: [post("reis", 250), post("reis", 250.04), post("milch", 1000, "2026-11-20"), post("eier", 0)],
      myRecipes: [],
      shared: {},
      favoriteIds: [],
      savedRecipes: [],
      translations: {},
      textOverrides: {},
      myPhotos: [],
      planHistory: {},
      shoppingExtras: [],
    };
    assert.deepEqual([...recordsOf("settings", d).keys()], ["settings"]);
    const plan = recordsOf("plan", d);
    assert.deepEqual([...plan.keys()].sort(), ["b:2026-11-27:0:reis", "c:2026-11-27:0:reis", "e:2026-11-27:0:lunch", "plan"]);
    // Fotos vom Gerät bleiben auf dem Gerät.
    assert.equal((plan.get("plan") as { recipes: { media?: { image?: unknown } }[] }).recipes[0]?.media?.image, undefined);
    assert.deepEqual(Object.fromEntries(recordsOf("pantry", d)), { "reis@2026-11-27": { amount: 500 }, "milch@2026-11-20": { amount: 1000 } });
    // Vor dem Fragebogen gibt es keine Einstellungen zum Abgleichen – sonst ersetzten die Voreinstellungen eines neuen
    // Geräts die des Kontos.
    assert.equal(recordsOf("settings", { ...d, settings: settings({ onboarded: false }) }).size, 0);
    assert.equal(recordsOf("plan", { ...d, plan: null }).size, 0);
  });

  it("nimmt genau die IDs an, die auch der Server annimmt", () => {
    const samples: Record<(typeof DATA_KINDS)[number], string[]> = {
      settings: ["settings", "settings2", "profil"],
      plan: ["plan", "e:2026-11-27:29:dinner", "e:2026-11-27:0:brunch", "c:2026-11-27:3:kichererbsen_dose", "b:2026-11-27:0:reis", "c:2026-11-27:12:reis", "x:2026-11-27:0:reis", "c:27.11.2026:0:reis"],
      pantry: ["reis@2026-11-27", "Reis@2026-11-27", "reis", "reis@27.11.2026"],
      recipes: ["eigen_lr8x2k9abc12", "import_mf3k2", "community_3f9c2a10-1111-4222-8333-444455556666", "linsen dal", "eigen:1", "x".repeat(101), ""],
      favorites: ["linsen_dal", "community_3f9c2a10-1111-4222-8333-444455556666", "eigen_ä", "a/b"],
      texts: ["t:en:linsen_dal", "o:de:eigen_lr8x2k9abc12", "t:de-AT:linsen_dal", "x:en:linsen_dal", "t:english:linsen_dal", "t:en:", "t:EN:linsen_dal", "o:de:eigen:1"],
      photos: ["mi8x2k3fa1b2c3", "lr8x2k9abc12", "p_1", "p:1", "foto 1", "x".repeat(101), ""],
      history: ["2026-12-08", "2026-12-8", "08.12.2026", "2026-12-08x", "plan", ""],
      extras: ["spinat", "kichererbsen_dose", "Spinat", "spinat@2026-12-26", "c:2026-11-27:0:spinat", "x".repeat(60), "x".repeat(61), ""],
    };
    assert.deepEqual([...DATA_KINDS].sort(), Object.keys(samples).sort());
    for (const kind of DATA_KINDS) {
      for (const id of samples[kind]) assert.equal(SYNC_IDS[kind].test(id), USER_DATA[kind].validId(id), `${kind}: ${id}`);
    }
  });
});

describe("Abgleich: Änderungen merken", () => {
  it("merkt Geändertes und Gelöschtes mit Zeitpunkt, Unverändertes nicht", () => {
    const d = new Device({ settings: settings(), plan: monthPlan("2026-11-27"), pantry: [post("reis", 500)] }, true);
    const before = d.state.dataSync;
    d.change((s) => ({ shoppingChecked: [...s.shoppingChecked] }), 1000);
    assert.equal(d.state.dataSync, before, "nichts geändert – derselbe Stand");
    d.change({ shoppingChecked: ["0:reis"] }, 1000);
    d.change({ pantry: [post("reis", 300)] }, 1001);
    assert.deepEqual(d.pending(), ["c:2026-11-27:0:reis", "reis@2026-11-27"]);
    assert.equal(d.state.dataSync.plan.at["c:2026-11-27:0:reis"], 1000);
    d.change({ shoppingChecked: [] }, 900); // Uhr geht nach: trotzdem später als die gemerkte Fassung
    assert.equal(d.state.dataSync.plan.at["c:2026-11-27:0:reis"], 1001);
    assert.equal(d.state.dataSync.plan.at.plan, 0, "Plan selbst unverändert");
    // Neuer Plan mit anderem Startdatum: Häkchen des alten Plans werden zu Löschmarken.
    d.change({ shoppingChecked: ["0:milch"] }, 2000);
    d.change({ plan: monthPlan("2026-12-01"), shoppingChecked: [] }, 3000);
    assert.equal(d.state.dataSync.plan.at.plan, 3000);
    assert.ok(d.pending().includes("c:2026-11-27:0:milch"));
  });
});

describe("Abgleich mit dem Konto auf dem Server", () => {
  it("bringt Einstellungen, Plan, Häkchen und Vorrat auf ein neues Gerät und Änderungen in beide Richtungen", async () => {
    const { run } = await server();
    // Handy mit Daten von vor dem Abgleich, dann angemeldet.
    const phone = new Device(
      { settings: settings({ people: 2, diet: "vegetarisch" }), plan: monthPlan("2026-11-27"), eatenMeals: ["0:lunch"], shoppingChecked: ["0:reis"], pantry: [post("reis", 500)] },
      true,
    );
    await run(phone);
    assert.deepEqual(phone.pending(), []);
    assert.ok(DATA_KINDS.every((kind) => phone.state.dataSync[kind].mark?.owner === "user:1"));

    // Browser (neu oder Browserdaten gelöscht): nach dem Anmelden ist alles da – nichts muss wieder hoch.
    const browser = new Device();
    await run(browser);
    assert.deepEqual(data(browser), data(phone));
    assert.deepEqual(browser.pending(), []);

    // Im Browser: Milch abgehakt, 200 g Reis gekocht. Das Handy bekommt beides.
    browser.change({ shoppingChecked: ["0:reis", "0:milch"], pantry: [post("reis", 300)] });
    await run(browser);
    await run(phone);
    assert.deepEqual(data(phone).shoppingChecked, ["0:milch", "0:reis"]);
    assert.deepEqual(phone.state.pantry, [post("reis", 300)]);

    // Am Handy Reis wieder abgehakt und den Vorrat leer gekocht – im Browser verschwindet beides.
    phone.change({ shoppingChecked: ["0:milch"], pantry: [] });
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.shoppingChecked, ["0:milch"]);
    assert.deepEqual(browser.state.pantry, []);

    // Am Handy ein neuer Monat: Im Browser gilt der neue Plan, die alten Häkchen sind weg (auch aus dem Abgleich-Stand).
    phone.change({ plan: monthPlan("2026-12-01", "kaiserschmarrn"), eatenMeals: [], shoppingChecked: [], shoppingBooked: [] });
    phone.change({ shoppingChecked: ["0:reis"] });
    await run(phone);
    await run(browser);
    assert.equal(browser.state.plan?.startDate, "2026-12-01");
    assert.deepEqual(browser.state.shoppingChecked, ["0:reis"]);
    assert.deepEqual(browser.state.eatenMeals, []);
    assert.deepEqual(Object.keys(browser.state.dataSync.plan.at).sort(), ["c:2026-12-01:0:reis", "plan"]);
    assert.deepEqual(data(browser), data(phone));
  });

  it("bringt einen geänderten Tag (V4.2) mit entfernter Mahlzeit auf das andere Gerät", async () => {
    const { run } = await server();
    const phone = new Device({ settings: settings({ people: 2 }), plan: monthPlan("2026-11-27") }, true);
    await run(phone);
    const browser = new Device();
    await run(browser);
    // Am Handy: Mittagessen an Tag 0 entfernt, Abendessen an Tag 1 ersetzt (wie lib/dayEdit.ts).
    phone.change((s) => {
      const week = s.plan!.weeks[0]!;
      const meals = week.meals.filter((m) => m.day !== 0).map((m) => ({ ...m, recipeId: "kaiserschmarrn", recipeName: "kaiserschmarrn", locked: true }));
      return { plan: { ...s.plan!, weeks: [{ ...week, meals, shoppingList: [shopping("reis")] }], skipped: ["0:lunch"] } };
    });
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.plan?.skipped, ["0:lunch"]);
    assert.deepEqual(
      browser.state.plan?.weeks[0]!.meals.map((m) => [m.day, m.mealType, m.recipeId, m.locked]),
      [[1, "dinner", "kaiserschmarrn", true]],
    );
    assert.deepEqual(data(browser), data(phone));
  });

  it("bringt Gäste an einem Tag (V4.3) auf das andere Gerät", async () => {
    const { run } = await server();
    const phone = new Device({ settings: settings({ people: 2 }), plan: monthPlan("2026-11-27") }, true);
    await run(phone);
    const browser = new Device();
    await run(browser);
    // Am Handy: Abendessen an Tag 1 für sechs Personen (wie lib/dayEdit.ts: dreifache Portionen, mehr auf der Liste).
    phone.change((s) => {
      const week = s.plan!.weeks[0]!;
      const meals = week.meals.map((m) => (m.day === 1 && m.mealType === "dinner" ? { ...m, portions: m.portions * 3 } : m));
      return { plan: { ...s.plan!, weeks: [{ ...week, meals, shoppingList: [shopping("reis")] }], slotPeople: { "1:dinner": 6 } } };
    });
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.plan?.slotPeople, { "1:dinner": 6 });
    assert.deepEqual(data(browser), data(phone));
  });

  it("übernimmt beim ersten Abgleich den Stand des ersten Geräts, Vorrat von beiden kommt zusammen", async () => {
    const { run } = await server();
    const laptop = new Device({ settings: settings({ people: 2 }), plan: monthPlan("2026-11-24"), pantry: [post("reis", 500, "2026-11-20")] }, true);
    const phone = new Device({ settings: settings({ people: 4 }), plan: monthPlan("2026-11-27"), shoppingChecked: ["0:milch"], pantry: [post("milch", 1000)] }, true);
    await run(laptop);
    await run(phone);
    await run(laptop);
    for (const d of [laptop, phone]) {
      assert.equal(d.state.settings.people, 2, "Einstellungen des ersten Geräts");
      assert.equal(d.state.plan?.startDate, "2026-11-24", "Plan des ersten Geräts");
      assert.deepEqual(d.state.shoppingChecked, [], "Häkchen des anderen Plans gelten nicht");
      assert.deepEqual(data(d).pantry, [post("milch", 1000), post("reis", 500, "2026-11-20")]);
      assert.deepEqual(d.pending(), []);
    }
  });

  it("nimmt bei Änderungen auf beiden Geräten die neuere – auch nach einer Zeit ohne Verbindung", async () => {
    const { run } = await server();
    const a = new Device({ settings: settings() }, true);
    const b = new Device();
    await run(a);
    await run(b);
    b.change({ settings: { ...b.state.settings, people: 3 } }, Date.parse("2026-11-27T10:00:00Z"));
    a.change({ settings: { ...a.state.settings, people: 5 } }, Date.parse("2026-11-27T11:00:00Z"));
    await run(b);
    await run(a);
    await run(b);
    assert.equal(a.state.settings.people, 5);
    assert.equal(b.state.settings.people, 5);
    assert.deepEqual([...a.pending(), ...b.pending()], []);
  });

  it("verwirft Häkchen des alten Plans, wenn ein neuerer Plan kommt, ohne die des neuen zu löschen", async () => {
    const { run } = await server();
    const a = new Device({ settings: settings(), plan: monthPlan("2026-11-01") }, true);
    const b = new Device();
    await run(a);
    await run(b);
    // A plant den neuen Monat und hakt Reis ab; B (ohne Verbindung) hakt danach noch im alten Plan Reis ab.
    a.change({ plan: monthPlan("2026-11-27") }, Date.parse("2026-11-27T08:00:00Z"));
    a.change({ shoppingChecked: ["0:reis"] }, Date.parse("2026-11-27T08:01:00Z"));
    b.change({ shoppingChecked: ["0:reis"] }, Date.parse("2026-11-27T09:00:00Z"));
    await run(a);
    await run(b);
    assert.equal(b.state.plan?.startDate, "2026-11-27");
    assert.deepEqual(b.state.shoppingChecked, ["0:reis"], "Häkchen des neuen Plans von A");
    assert.deepEqual(b.pending(), []);
    await run(a);
    assert.deepEqual(a.state.shoppingChecked, ["0:reis"], "B hat es nicht gelöscht");
  });

  it("behält, was während des Abgleichs dazukam, und schickt es beim nächsten Mal", async () => {
    const { call, run, store } = await server();
    const d = new Device({ settings: settings() }, true);
    const { apply } = await syncData(d.state, "user:1", call("user:1"));
    d.change({ pantry: [post("reis", 500)] });
    d.state = apply(d.state);
    assert.deepEqual(d.pending(), ["reis@2026-11-27"]);
    await run(d);
    assert.deepEqual(d.pending(), []);
    assert.equal(await store.count(USER_DATA.pantry, "user:1"), 1);
  });

  it("schickt nichts, was der Server ablehnen würde, und lässt ohne Verbindung alles offen", async () => {
    const { run, requests } = await server();
    const d = new Device({ settings: settings() }, true);
    await run(d);
    // Viel zu lange Wünsche (über 20 000 Zeichen): bleiben auf dem Gerät, statt jeden Abgleich scheitern zu lassen.
    d.change({ settings: { ...d.state.settings, preferences: "mehr Gemüse ".repeat(2000) } });
    await run(d);
    assert.deepEqual(d.pending(), []);
    assert.deepEqual(requests.at(-1)?.kinds.settings?.changes, []);
    // Ohne Verbindung bleibt alles, wie es war.
    d.change({ pantry: [post("reis", 500)] });
    const before = d.state;
    await assert.rejects(syncData(d.state, "user:1", async () => Promise.reject(new Error("network"))));
    assert.equal(d.state, before);
    assert.deepEqual(d.pending(), ["reis@2026-11-27"]);
  });

  it("lädt bei einem anderen Konto alles hoch und holt alles von dort", async () => {
    const { run, store } = await server();
    const d = new Device({ settings: settings(), plan: monthPlan("2026-11-27"), pantry: [post("reis", 500)] }, true);
    await run(d, "user:1");
    await run(d, "user:2");
    assert.equal(await store.count(USER_DATA.pantry, "user:2"), 1);
    assert.equal(await store.count(USER_DATA.plan, "user:2"), 1);
    assert.ok(DATA_KINDS.every((kind) => d.state.dataSync[kind].mark?.owner === "user:2"));
  });
});

describe("Abgleich: was vom Server kommt", () => {
  const base = () => new Device({ settings: settings({ people: 2 }), plan: monthPlan("2026-11-27"), shoppingChecked: ["0:reis"], pantry: [post("reis", 500)] }, true).state;
  const at = (n: number) => new Date(n).toISOString();

  it("übergeht Unbrauchbares und ältere Fassungen", () => {
    let s = base();
    s = { ...s, dataSync: trackChanges(s.dataSync, s, { ...s, pantry: [post("reis", 400)] }, 5000) };
    const kept = applyRemote(s, "pantry", [{ id: "reis@2026-11-27", updatedAt: at(4000), data: { amount: 1 } }]);
    assert.equal(kept, s, "eigene Fassung ist neuer");
    assert.equal(applyRemote(s, "pantry", [{ id: "reis@2026-11-27", updatedAt: at(6000), data: { amount: -3 } }]), s);
    assert.equal(applyRemote(s, "plan", [{ id: "plan", updatedAt: at(6000), data: { plan: { startDate: "2026-12-01", weeks: [{}] }, recipes: [] } }]), s);
    assert.equal(applyRemote(s, "plan", [{ id: "c:2026-12-01:0:milch", updatedAt: at(6000), data: {} }]), s, "Häkchen eines anderen Plans");
    assert.equal(applyRemote(s, "settings", [{ id: "settings", updatedAt: at(6000), data: null }]), s, "Einstellungen werden nie gelöscht");
    const newer = applyRemote(s, "pantry", [{ id: "reis@2026-11-27", updatedAt: at(6000), data: { amount: 250 } }]);
    assert.deepEqual(newer.pantry, [post("reis", 250)]);
    assert.deepEqual(newer.dataSync.pantry.pending, [], "die neuere Fassung vom Server ersetzt die eigene");
  });

  it("übernimmt entfernte Mahlzeiten eines Plans (V4.2) und übergeht ungültige Einträge", () => {
    const s = base();
    const record = (skipped: unknown) => [{ id: "plan", updatedAt: at(6000), data: { plan: { ...monthPlan("2026-11-27"), skipped }, recipes: [] } }];
    // Der Plan hier hat eine Woche (Tage 0 bis 6).
    const valid = applyRemote(s, "plan", record(["2:breakfast", 5, "7:lunch", "3:brunch", "6:dinner", "x:lunch"]));
    assert.deepEqual(valid.plan?.skipped, ["2:breakfast", "6:dinner"]);
    for (const skipped of ["2:breakfast", { 0: "2:breakfast" }, [], null]) {
      const next = applyRemote(s, "plan", record(skipped));
      assert.equal(next.plan?.startDate, "2026-11-27", JSON.stringify(skipped));
      assert.ok(!("skipped" in next.plan!), JSON.stringify(skipped));
    }
  });

  it("übernimmt die Mahlzeiten, mit denen ein Plan geplant wurde (V4.2 Teil 3), nur wenn sie stimmen", () => {
    const s = base();
    const record = (mealTypes: unknown) => [{ id: "plan", updatedAt: at(6000), data: { plan: { ...monthPlan("2026-11-27"), mealTypes }, recipes: [] } }];
    assert.deepEqual(applyRemote(s, "plan", record(["lunch", "dinner"])).plan?.mealTypes, ["lunch", "dinner"]);
    // Sonst hielte die App beim nächsten Neuplanen Falsches für hinzugefügt (lib/replan.ts) oder stürzte ab.
    for (const mealTypes of ["lunch", ["lunch", "brunch"], ["lunch", 3], [], { 0: "lunch" }, null]) {
      const next = applyRemote(s, "plan", record(mealTypes));
      assert.equal(next.plan?.startDate, "2026-11-27", JSON.stringify(mealTypes));
      assert.ok(!("mealTypes" in next.plan!), JSON.stringify(mealTypes));
    }
  });

  it("übernimmt die Personen je Platz eines Plans (Gäste, V4.3) und übergeht ungültige Einträge", () => {
    const s = base();
    const record = (slotPeople: unknown) => [{ id: "plan", updatedAt: at(6000), data: { plan: { ...monthPlan("2026-11-27"), slotPeople }, recipes: [] } }];
    // Der Plan hier hat eine Woche (Tage 0 bis 6); höchstens MAX_MEAL_PEOPLE Personen, ganze Zahlen.
    const valid = applyRemote(
      s,
      "plan",
      record({ "2:dinner": 6, "6:lunch": 1, "0:breakfast": MAX_MEAL_PEOPLE, "7:lunch": 4, "3:brunch": 5, "x:lunch": 3, "4:dinner": 0, "5:dinner": MAX_MEAL_PEOPLE + 1, "1:lunch": 2.5, "1:dinner": "6" }),
    );
    assert.deepEqual(valid.plan?.slotPeople, { "2:dinner": 6, "6:lunch": 1, "0:breakfast": MAX_MEAL_PEOPLE });
    for (const slotPeople of [["2:dinner", 6], "2:dinner", {}, { "4:dinner": 0 }, null]) {
      const next = applyRemote(s, "plan", record(slotPeople));
      assert.equal(next.plan?.startDate, "2026-11-27", JSON.stringify(slotPeople));
      assert.ok(!("slotPeople" in next.plan!), JSON.stringify(slotPeople));
    }
  });

  it("übernimmt, für wie viele Personen eine Woche geplant ist (V4.3 Teil 3a), nur als ganze Zahl von 1 bis MAX_MEAL_PEOPLE", () => {
    const s = base();
    const record = (people: unknown) => {
      const plan = monthPlan("2026-11-27");
      return [{ id: "plan", updatedAt: at(6000), data: { plan: { ...plan, weeks: plan.weeks.map((w) => ({ ...w, people })) }, recipes: [] } }];
    };
    for (const people of [1, 3, MAX_MEAL_PEOPLE]) assert.equal(applyRemote(s, "plan", record(people)).plan?.weeks[0]?.people, people);
    // Sonst rechneten Tagesdialog und Gäste mit einer unsinnigen Zahl (lib/dayEdit.ts); ohne Angabe gilt der Fragebogen.
    for (const people of [0, -2, MAX_MEAL_PEOPLE + 1, 2.5, "2", null, [2]]) {
      const next = applyRemote(s, "plan", record(people));
      assert.equal(next.plan?.startDate, "2026-11-27", JSON.stringify(people));
      assert.equal(next.plan?.weeks.length, 1, JSON.stringify(people));
      assert.ok(!("people" in next.plan!.weeks[0]!), JSON.stringify(people));
    }
  });

  it("übernimmt, was ein Gericht aus Vorrat nimmt, den der Plan nicht kennt (V5.2 Teil 3b), nur mit gültigen Mengen", () => {
    const s = base();
    const record = (fromStock: unknown) => {
      const plan = monthPlan("2026-11-27");
      const [first, ...rest] = plan.weeks[0]!.meals;
      return [{ id: "plan", updatedAt: at(6000), data: { plan: { ...plan, weeks: [{ ...plan.weeks[0]!, meals: [{ ...first!, fromStock }, ...rest] }] }, recipes: [] } }];
    };
    const meal0 = (next: SyncedState) => next.plan!.weeks[0]!.meals[0]!;
    const valid = applyRemote(
      s,
      "plan",
      record([
        { ingredientId: "feta", amount: 60 },
        { ingredientId: "eier", amount: 0 },
        { ingredientId: "", amount: 5 },
        { ingredientId: "milch", amount: -1 },
        { ingredientId: "reis", amount: "100" },
        { ingredientId: "spinat", amount: Number.POSITIVE_INFINITY },
        "feta",
        { ingredientId: "paprika", amount: 0.5 },
      ]),
    );
    assert.deepEqual(meal0(valid).fromStock, [
      { ingredientId: "feta", amount: 60 },
      { ingredientId: "paprika", amount: 0.5 },
    ]);
    // Sonst rechnete die Einkaufsliste mit Unsinn (lib/dayEdit.ts); ohne Angabe kauft sie alles ein, wie bisher.
    for (const fromStock of [[], [{ ingredientId: "feta", amount: 0 }], "feta", { feta: 60 }, null]) {
      const next = applyRemote(s, "plan", record(fromStock));
      assert.equal(next.plan?.startDate, "2026-11-27", JSON.stringify(fromStock));
      assert.equal(next.plan?.weeks[0]?.meals.length, 2, JSON.stringify(fromStock));
      assert.ok(!("fromStock" in meal0(next)), JSON.stringify(fromStock));
    }
  });

  it("übernimmt doppelt gekochte Gerichte und ihre Reste (V5.3) nur als gültiges Paar", () => {
    const s = base();
    // Tag 1 abends doppelt gekocht, Reste an Tag 2 mittags.
    const DISH = { day: 1, mealType: "dinner" };
    const REST = { day: 2, mealType: "lunch" };
    const record = (dish: Record<string, unknown>, rest: Record<string, unknown>) => {
      const plan = monthPlan("2026-11-27");
      const meals = [
        { ...meal({ recipeId: "linsen_dal", day: 1, mealType: "dinner", portions: 2, locked: true }), ...dish },
        { ...meal({ recipeId: "linsen_dal", day: 2, mealType: "lunch", portions: 2, locked: true }), ...rest },
      ];
      return [{ id: "plan", updatedAt: at(6000), data: { plan: { ...plan, weeks: [{ ...plan.weeks[0]!, meals }] }, recipes: [] } }];
    };
    const meals = (next: SyncedState) => next.plan!.weeks[0]!.meals;
    const valid = applyRemote(s, "plan", record({ leftovers: { ...REST, portions: 2.4, neu: 1 } }, { leftoverOf: { ...DISH, neu: 1 } }));
    assert.deepEqual(meals(valid)[0]!.leftovers, { ...REST, portions: 2.4 });
    assert.deepEqual(meals(valid)[1]!.leftoverOf, DISH);
    // Sonst kauften Reste nichts ein, ohne dass ein Gericht für sie kocht (lib/dayEdit.ts) – ohne gültiges Paar sind beide
    // eigene Gerichte wie in älteren Plänen.
    const later = { day: 6, mealType: "lunch" };
    for (const [dish, rest] of [
      [{ leftovers: { ...REST, portions: 2 } }, {}],
      [{}, { leftoverOf: DISH }],
      [{ leftovers: { ...REST, portions: 2 } }, { leftoverOf: { day: 1, mealType: "lunch" } }],
      [{ leftovers: { ...REST, portions: 2 } }, { leftoverOf: DISH, recipeId: "shakshuka" }],
      [{ leftovers: { ...REST, portions: 0 } }, { leftoverOf: DISH }],
      [{ leftovers: { ...REST, portions: "2" } }, { leftoverOf: DISH }],
      [{ leftovers: { day: 2.5, mealType: "lunch", portions: 2 } }, { leftoverOf: DISH }],
      [{ leftovers: { day: 2, mealType: "brunch", portions: 2 } }, { leftoverOf: DISH }],
      [{ leftovers: "2:lunch" }, { leftoverOf: DISH }],
      [{ leftovers: { ...REST, portions: 2 }, leftoverOf: REST }, { leftoverOf: DISH, leftovers: { ...DISH, portions: 2 } }],
      [{ leftovers: { ...later, portions: 2 } }, { day: 6, leftoverOf: DISH }],
    ] as [Record<string, unknown>, Record<string, unknown>][]) {
      const next = applyRemote(s, "plan", record(dish, rest));
      const label = JSON.stringify([dish, rest]);
      assert.equal(meals(next).length, 2, label);
      for (const m of meals(next)) assert.ok(!("leftovers" in m) && !("leftoverOf" in m), label);
    }
  });

  it("übernimmt Reste, deren Gericht vor dem Plan liegt (V5.3 Teil 5), nur wenn sie dorthin passen", () => {
    const s = base();
    // „Neu planen“ am 27.11.: Die Reste vom Vorabend stehen an Tag 0 zu Mittag, das Gericht (Tag -1) nicht mehr im Plan.
    const record = (rest: Record<string, unknown>) => {
      const plan = monthPlan("2026-11-27");
      const meals = [{ ...meal({ recipeId: "linsen_dal", day: 0, mealType: "lunch", portions: 2.4 }), ...rest }];
      return [{ id: "plan", updatedAt: at(6000), data: { plan: { ...plan, weeks: [{ ...plan.weeks[0]!, meals }] }, recipes: [] } }];
    };
    const meal0 = (next: SyncedState) => next.plan!.weeks[0]!.meals[0]!;
    const valid = applyRemote(s, "plan", record({ leftoverOf: { day: -1, mealType: "dinner", neu: 1 } }));
    assert.deepEqual(meal0(valid).leftoverOf, { day: -1, mealType: "dinner" });
    // Drei Tage davor geht noch, auch zu Mittag nach einem Frühstück.
    assert.deepEqual(meal0(applyRemote(s, "plan", record({ leftoverOf: { day: -3, mealType: "breakfast" } }))).leftoverOf, { day: -3, mealType: "breakfast" });
    for (const rest of [
      { leftoverOf: { day: -4, mealType: "dinner" } },
      { leftoverOf: { day: -1.5, mealType: "dinner" } },
      { leftoverOf: { day: -1, mealType: "brunch" } },
      { leftoverOf: "-1:dinner" },
      { leftoverOf: { day: -1, mealType: "dinner" }, portions: 0 },
      { leftoverOf: { day: -1, mealType: "dinner" }, leftovers: { day: 1, mealType: "lunch", portions: 2 } },
    ]) {
      const next = applyRemote(s, "plan", record(rest));
      const label = JSON.stringify(rest);
      assert.equal(next.plan?.weeks[0]?.meals.length, 1, label);
      assert.ok(!("leftoverOf" in meal0(next)) && !("leftovers" in meal0(next)), label);
    }
  });

  it("prüft Einstellungen Feld für Feld", () => {
    const current = settings({ people: 2, language: "de", region: "AT" });
    const read = readSettings({ people: "viele", language: "kl", region: "AT", diet: "vegan", allergens: ["nuesse", 3], body: { sex: "w" }, neu: true }, current);
    assert.equal(read.people, 2);
    assert.equal(read.language, "de");
    assert.equal(read.diet, "vegan");
    assert.deepEqual(read.allergens, []);
    assert.equal(read.body, null);
    assert.equal("neu" in read, false);
    assert.deepEqual(readSettings([1, 2], current), current);
  });

  it("übernimmt die Darstellung (hell, dunkel, wie das Gerät) nur mit bekanntem Wert", () => {
    const current = settings({ theme: "auto" });
    assert.equal(readSettings({ theme: "dark" }, current).theme, "dark");
    assert.equal(readSettings({ theme: "light" }, settings({ theme: "dark" })).theme, "light");
    for (const broken of ["lila", "Dark", "", 1, null, {}]) assert.equal(readSettings({ theme: broken }, current).theme, "auto", String(broken));
    // Ein älteres Gerät kennt die Darstellung noch nicht und schickt sie nicht mit: Die eigene Wahl bleibt.
    assert.equal(readSettings({ people: 3 }, settings({ theme: "dark" })).theme, "dark");
  });

  it("übernimmt „Reste einplanen“ nur als Ja oder Nein; ein älteres Gerät ohne die Angabe ändert nichts (V5.3 Teil 4)", () => {
    assert.equal(readSettings({ planLeftovers: true }, settings()).planLeftovers, true);
    assert.equal(readSettings({ planLeftovers: false }, settings({ planLeftovers: true })).planLeftovers, false);
    for (const broken of ["ja", 1, null, {}]) assert.equal(readSettings({ planLeftovers: broken }, settings()).planLeftovers, false, String(broken));
    assert.equal(readSettings({ people: 3 }, settings({ planLeftovers: true })).planLeftovers, true);
  });

  it("übernimmt Glasgröße und Tagesziel fürs Trinken nur als gültige Mengen; ein älteres Gerät ohne sie ändert nichts (V5.5)", () => {
    const own = settings({ waterGlassMl: 330, waterGoalMl: 2500 });
    const read = readSettings({ waterGlassMl: 500, waterGoalMl: 3000 }, own);
    assert.deepEqual([read.waterGlassMl, read.waterGoalMl], [500, 3000]);
    for (const broken of [0, 2001, 12.5, "250", null]) assert.equal(readSettings({ waterGlassMl: broken }, own).waterGlassMl, 330, String(broken));
    for (const broken of [499, 6001, 2000.5, "2000", null]) assert.equal(readSettings({ waterGoalMl: broken }, own).waterGoalMl, 2500, String(broken));
    const older = readSettings({ people: 3 }, own);
    assert.deepEqual([older.waterGlassMl, older.waterGoalMl], [330, 2500]);
  });

  it("übernimmt die Einheit fürs Gewicht nur als kg oder lb; ein älteres Gerät ohne sie ändert nichts (V5.6)", () => {
    assert.equal(readSettings({ weightUnit: "lb" }, settings()).weightUnit, "lb");
    assert.equal(readSettings({ weightUnit: "kg" }, settings({ weightUnit: "lb" })).weightUnit, "kg");
    for (const broken of ["st", "KG", "", null, 1]) assert.equal(readSettings({ weightUnit: broken }, settings({ weightUnit: "lb" })).weightUnit, "lb", String(broken));
    assert.equal(readSettings({ people: 3 }, settings({ weightUnit: "lb" })).weightUnit, "lb");
  });

  it("übernimmt Läden mit ihrer Reihenfolge geprüft und ergänzt; Unbrauchbares behält die eigenen (V5.4)", () => {
    const own = settings({ shops: [{ id: "1", name: "", order: ["vorrat", "gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen"] }], shopId: "1" });
    // Vom anderen Gerät: ein zweiter Laden mit unvollständiger Reihenfolge und einem Feld einer neueren App.
    const read = readSettings({ shops: [{ id: "1", name: " Hofer ", order: ["obst"] }, { id: "2", name: "Markt", order: ["fisch", "gemuese"], neu: 1 }], shopId: "2" }, own);
    assert.deepEqual(read.shops, [
      { id: "1", name: "Hofer", order: ["gemuese", "obst", "milch_ei", "fleisch", "fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat"] },
      { id: "2", name: "Markt", order: ["fisch", "pflanzlich", "getreide", "huelsenfruechte", "nuesse_samen", "vorrat", "gemuese", "obst", "milch_ei", "fleisch"] },
    ]);
    assert.equal(read.shopId, "2");
    for (const broken of ["Hofer", null, { id: "1" }, 3]) assert.deepEqual(readSettings({ shops: broken }, own).shops, own.shops, String(broken));
    for (const broken of ["Laden 2", "x".repeat(21), 2, null]) assert.equal(readSettings({ shopId: broken }, own).shopId, "1", String(broken));
    // Ein älteres Gerät kennt keine Läden und schickt sie nicht mit: Die eigenen bleiben.
    assert.deepEqual(readSettings({ people: 3 }, own).shops, own.shops);
    assert.equal(readSettings({ shopId: "" }, own).shopId, "");
  });

  it("liest einen gespeicherten Abgleich-Stand und ergänzt fehlende Zeitpunkte", () => {
    const d = new Device({ settings: settings(), pantry: [post("reis", 500)] }).state;
    const saved = { pantry: { at: { "milch@2026-11-01": 7, kaputt: "x" }, pending: ["milch@2026-11-01", "unbekannt", 3], mark: { owner: "user:1", rev: 4, at: "2026-11-27T08:00:00.000Z" } } };
    const sync = readDataSync(saved, d);
    assert.deepEqual(sync.pantry.at, { "milch@2026-11-01": 7, "reis@2026-11-27": 0 });
    assert.deepEqual(sync.pantry.pending, ["milch@2026-11-01"]);
    assert.equal(sync.pantry.mark?.rev, 4);
    assert.deepEqual(sync.settings.at, { settings: 0 });
    assert.equal(sync.plan.mark, null);
    assert.deepEqual(readDataSync("kaputt", d).pantry.at, { "reis@2026-11-27": 0 });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Eigene Rezepte mit Fotos, Favoriten und Rezepttexte (9.2 Teil 5)
// --------------------------------------------------------------------------------------------------------------

/** Kleines „JPEG“ als data-URI (der Server erkennt das Format an den ersten Bytes); `n` macht es eindeutig. */
const jpeg = (n: number, padding = 0) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, ...new Array<number>(padding).fill(7)]).toString("base64")}`;
const own = (id: string, patch: Partial<Recipe> = {}) => recipe({ id, name: `Rezept ${id}`, ingredients: [{ ingredientId: "reis", amount: 80 }], steps: ["Kochen"], ...patch });
const withPhoto = (id: string, uri: string, patch: Partial<Recipe> = {}) => own(id, { media: { image: { uri } }, ...patch });
const COMMUNITY = "community_3f9c2a10-1111-4222-8333-444455556666";
const photoUri = (r: Recipe | undefined) => r?.media?.image?.uri;
const findOwn = (d: Device, id: string) => d.state.myRecipes.find((r) => r.id === id);

describe("Abgleich eigener Rezepte, Favoriten und Texte: Einträge", () => {
  it("leitet Rezepte (mit Foto bzw. Pfad), Favoriten und Texte ab", () => {
    const saved = own(COMMUNITY, { source: { kind: "community", communityId: "3f9c2a10-1111-4222-8333-444455556666", author: "Lena" }, media: { image: { uri: jpeg(9) } } });
    const d = new Device({
      myRecipes: [
        withPhoto("eigen_foto", jpeg(1)),
        withPhoto("eigen_bekannt", jpeg(2)),
        withPhoto("eigen_datei", "file:///var/mobile/foto.jpg"),
        withPhoto("eigen_katalog", "https://upload.wikimedia.org/foto.jpg"),
        own("eigen_ohne"),
      ],
      shared: { eigen_foto: "c-1", geloescht: "c-2" },
      favoriteIds: ["linsen_dal", COMMUNITY],
      savedRecipes: [saved],
      translations: { linsen_dal: { en: { name: "Lentil dal", steps: ["Cook"] } } },
      textOverrides: { eigen_foto: { de: { name: "Besser" } } },
    }).state;
    // Ein Foto, dessen Pfad die App schon kennt.
    d.myRecipes[1] = { ...d.myRecipes[1]!, media: { image: { uri: jpeg(2), server: "/api/images/aaaaaaaa-1111-4222-8333-444455556666.jpg" } } };
    const recipes = recordsOf("recipes", d) as Map<string, { recipe: Recipe; sharedAs?: string }>;
    assert.deepEqual([...recipes.keys()].sort(), ["eigen_bekannt", "eigen_datei", "eigen_foto", "eigen_katalog", "eigen_ohne"]);
    assert.equal(photoUri(recipes.get("eigen_foto")?.recipe), jpeg(1), "data-URI geht hoch, der Server legt sie in den Bildspeicher");
    assert.equal(recipes.get("eigen_foto")?.sharedAs, "c-1");
    assert.equal(recipes.get("eigen_foto")?.recipe, d.myRecipes[0], "unverändert dasselbe Objekt");
    assert.deepEqual(recipes.get("eigen_bekannt")?.recipe.media?.image, { uri: "/api/images/aaaaaaaa-1111-4222-8333-444455556666.jpg" }, "bekannter Pfad statt Foto");
    assert.equal(recipes.get("eigen_datei")?.recipe.media, undefined, "Datei auf dem Gerät bleibt hier");
    assert.equal(photoUri(recipes.get("eigen_katalog")?.recipe), "https://upload.wikimedia.org/foto.jpg");
    // Erster Abgleich mit einem Konto: das Foto selbst, ohne den Pfad (der Server kennt ihn vielleicht nicht).
    assert.deepEqual((recordsOf("recipes", d, true).get("eigen_bekannt") as { recipe: Recipe }).recipe.media?.image, { uri: jpeg(2) });

    const favorites = recordsOf("favorites", d) as Map<string, { recipe?: Recipe }>;
    assert.deepEqual(favorites.get("linsen_dal"), {});
    assert.equal(favorites.get(COMMUNITY)?.recipe?.name, saved.name);
    assert.equal(favorites.get(COMMUNITY)?.recipe?.media?.image, undefined, "Fotos vom Gerät bleiben auf dem Gerät");

    assert.deepEqual(Object.fromEntries(recordsOf("texts", d)), { "t:en:linsen_dal": { name: "Lentil dal", steps: ["Cook"] }, "o:de:eigen_foto": { name: "Besser" } });
    assert.deepEqual(parseTextId("o:de:eigen_foto"), { field: "textOverrides", language: "de", recipeId: "eigen_foto" });
    assert.equal(parseTextId("t:de"), null);
  });

  it("merkt nur das geänderte Rezept – auch bei großen Fotos ohne alles zu vergleichen", () => {
    const d = new Device({ myRecipes: [withPhoto("eigen_a", jpeg(1, 50_000)), withPhoto("eigen_b", jpeg(2, 50_000))] });
    d.change((s) => ({ myRecipes: [...s.myRecipes] }), 1000);
    assert.deepEqual(d.pending(), [], "dieselben Rezepte in einer neuen Liste");
    d.change((s) => ({ myRecipes: s.myRecipes.map((r) => (r.id === "eigen_b" ? { ...r, name: "Neu" } : r)) }), 1001);
    assert.deepEqual(d.pending(), ["eigen_b"]);
    d.change((s) => ({ myRecipes: s.myRecipes.filter((r) => r.id !== "eigen_a"), favoriteIds: ["linsen_dal"] }), 1002);
    assert.deepEqual(d.pending(), ["eigen_a", "eigen_b", "linsen_dal"]);
    d.change({ translations: { linsen_dal: { en: { name: "Dal" } } } }, 1003);
    d.change({ textOverrides: { eigen_b: { de: { name: "Besser" } } } }, 1004);
    d.change({ textOverrides: { eigen_b: {} } }, 1005);
    assert.deepEqual(d.pending(), ["eigen_a", "eigen_b", "linsen_dal", "o:de:eigen_b", "t:en:linsen_dal"]);
    assert.equal(d.state.dataSync.texts.at["o:de:eigen_b"], 1005, "zurückgesetzter Text wird zur Löschmarke");
  });

  it("schickt nichts, was der Server ablehnen würde", () => {
    const d = new Device({
      myRecipes: [own("eigen_gut"), own("eigen_gross", { steps: ["x".repeat(100_001)] }), withPhoto("eigen_riesig", jpeg(1, 1_600_000)), own("eigen:ungueltig")],
      translations: { linsen_dal: { en: { name: "x".repeat(501) }, it: { name: "Dal", steps: ["y".repeat(5001)] }, fr: { name: "Dal" } } },
    }).state;
    const recipes = uploadRecords("recipes", d);
    assert.deepEqual(recipes.skipped.sort(), ["eigen:ungueltig", "eigen_gross"]);
    // Ein zu großes Foto bleibt auf dem Gerät, das Rezept geht ohne.
    assert.equal(recipes.records.find((r) => r.id === "eigen_riesig")?.data && (recipes.records.find((r) => r.id === "eigen_riesig")!.data as { recipe: Recipe }).recipe.media, undefined);
    assert.deepEqual(uploadRecords("texts", d).skipped.sort(), ["t:en:linsen_dal", "t:it:linsen_dal"]);
  });

  it("prüft Rezepte von anderen Geräten", () => {
    const good = own("eigen_a", { media: { image: { uri: "/api/images/x.jpg", server: "/api/images/fremd.jpg" } } });
    assert.deepEqual(readRecipe(good)?.media?.image, { uri: "/api/images/x.jpg" }, "den Pfad eines anderen Geräts merkt sich die App nicht");
    const { steps: _steps, tags: _tags, ...withoutLists } = own("eigen_b");
    assert.deepEqual(readRecipe(withoutLists)?.steps, []);
    assert.equal(readRecipe({ ...own("eigen_c"), ingredients: [{ ingredientId: "reis" }] }), null);
    assert.equal(readRecipe({ ...own("eigen_c"), source: "eigen" }), null);
    assert.equal(readRecipe({ ...own("eigen_c"), media: { image: { uri: 3 } } }), null);
    assert.equal(readRecipe({ ...own("eigen_c"), steps: [1] }), null);
    assert.equal(readRecipe([own("eigen_c")]), null);
  });
});

describe("Abgleich eigener Rezepte, Favoriten und Texte mit dem Konto", () => {
  it("bringt Rezepte mit Foto, Favoriten und Texte auf ein neues Gerät – das Foto bleibt auf dem Handy offline sichtbar", async () => {
    const { run, images, requests } = await server();
    const saved = own(COMMUNITY, { source: { kind: "community", communityId: "3f9c2a10-1111-4222-8333-444455556666", author: "Lena" } });
    // Handy mit Daten von vor dem Abgleich (Zeitpunkt 0), dann angemeldet.
    const phone = new Device(
      {
        settings: settings(),
        myRecipes: [withPhoto("eigen_spaetzle", jpeg(1)), own("eigen_suppe")],
        shared: { eigen_spaetzle: "c-1" },
        favoriteIds: ["linsen_dal", COMMUNITY],
        savedRecipes: [saved],
        translations: { linsen_dal: { en: { name: "Lentil dal" } } },
        textOverrides: { eigen_suppe: { de: { name: "Suppe wie bei Oma", steps: ["Lange köcheln"] } } },
      },
      true,
    );
    await run(phone);
    assert.deepEqual(phone.pending(), []);
    // Auf dem Handy bleibt das Foto (data-URI), daneben merkt es sich den Pfad im Bildspeicher.
    const mine = findOwn(phone, "eigen_spaetzle")?.media?.image;
    assert.equal(mine?.uri, jpeg(1));
    assert.match(mine?.server ?? "", /^\/api\/images\/[0-9a-f-]{36}\.jpg$/);
    assert.deepEqual(images.keys(), [imageKeyOf(mine!.server!)]);

    // Neuer Browser: bekommt alles, das Foto als Pfad.
    const browser = new Device();
    await run(browser);
    assert.equal(photoUri(findOwn(browser, "eigen_spaetzle")), mine?.server);
    const plain = (d: Device) => ({ ...recipesOf(d), myRecipes: recipesOf(d).myRecipes.map((r) => ({ ...r, media: undefined })) });
    assert.deepEqual(plain(browser), plain(phone));
    assert.deepEqual(browser.state.shared, { eigen_spaetzle: "c-1" });
    assert.deepEqual(browser.pending(), []);

    // Im Browser nur den Namen geändert: Das Handy bekommt ihn und behält sein Foto (derselbe Pfad).
    browser.change((s) => ({ myRecipes: s.myRecipes.map((r) => (r.id === "eigen_spaetzle" ? { ...r, name: "Spätzle neu" } : r)) }));
    await run(browser);
    await run(phone);
    assert.equal(findOwn(phone, "eigen_spaetzle")?.name, "Spätzle neu");
    assert.deepEqual(findOwn(phone, "eigen_spaetzle")?.media?.image, mine);
    assert.deepEqual(images.keys(), [imageKeyOf(mine!.server!)], "keine neue Datei");

    // Am Handy den Namen noch einmal geändert: geht mit dem Pfad hoch, nicht mit dem Foto.
    phone.change((s) => ({ myRecipes: s.myRecipes.map((r) => (r.id === "eigen_spaetzle" ? { ...r, name: "Spätzle" } : r)) }));
    await run(phone);
    const sent = requests.at(-1)?.kinds.recipes?.changes ?? [];
    assert.deepEqual(sent.map((r) => [r.id, photoUri((r.data as { recipe: Recipe }).recipe)]), [["eigen_spaetzle", mine?.server]]);
    await run(browser);
    assert.equal(findOwn(browser, "eigen_spaetzle")?.name, "Spätzle");
    assert.deepEqual(images.keys(), [imageKeyOf(mine!.server!)]);

    // Im Browser ein neues Foto: Das Handy zeigt danach das neue (vom Server), die alte Datei ist weg.
    browser.change((s) => ({ myRecipes: s.myRecipes.map((r) => (r.id === "eigen_spaetzle" ? { ...r, media: { image: { uri: jpeg(2) } } } : r)) }));
    await run(browser);
    const fresh = findOwn(browser, "eigen_spaetzle")?.media?.image;
    assert.equal(fresh?.uri, jpeg(2));
    assert.ok(fresh?.server && fresh.server !== mine?.server);
    await run(phone);
    assert.equal(photoUri(findOwn(phone, "eigen_spaetzle")), fresh?.server);
    assert.deepEqual(images.keys(), [imageKeyOf(fresh!.server!)]);

    // Am Handy: Favorit entfernt, verbesserten Text zurückgesetzt, Rezept gelöscht – im Browser verschwindet alles,
    // auch das Foto auf dem Server.
    phone.change((s) => ({
      favoriteIds: s.favoriteIds.filter((id) => id !== COMMUNITY),
      savedRecipes: [],
      textOverrides: { eigen_suppe: {} },
      myRecipes: s.myRecipes.filter((r) => r.id !== "eigen_spaetzle"),
      shared: {},
    }));
    await run(phone);
    await run(browser);
    assert.deepEqual(recipesOf(browser), recipesOf(phone));
    assert.deepEqual(browser.state.favoriteIds, ["linsen_dal"]);
    assert.deepEqual(browser.state.textOverrides, { eigen_suppe: {} });
    assert.deepEqual(images.keys(), []);
  });

  it("gibt der Kopie eines geteilten Rezepts ein eigenes Foto im Konto", async () => {
    const { run, images } = await server();
    const community = "11111111-2222-4333-8444-555555555555.jpg";
    await images.put(community, { type: "image/jpeg", bytes: new Uint8Array(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1])) });
    const d = new Device({ settings: settings(), myRecipes: [withPhoto("eigen_kopie", `/api/images/${community}`)] }, true);
    await run(d);
    const uri = photoUri(findOwn(d, "eigen_kopie"));
    assert.ok(uri?.startsWith("/api/images/") && uri !== `/api/images/${community}`, "eigener Pfad statt dem des Community-Rezepts");
    await images.delete(community);
    assert.ok(await images.get(imageKeyOf(uri!)!), "bleibt, auch wenn das Original verschwindet");
    assert.deepEqual(d.pending(), []);
  });

  it("behält beim erneuten ersten Abgleich die Fotos des Geräts und lädt sie nicht doppelt", async () => {
    const { run, images } = await server();
    const d = new Device({ settings: settings(), myRecipes: [withPhoto("eigen_a", jpeg(1))] }, true);
    await run(d, "user:1");
    const known = findOwn(d, "eigen_a")?.media?.image;
    // Abgemeldet und wieder angemeldet: Das Gerät schickt noch einmal alles (mit dem Foto selbst) …
    d.state = { ...d.state, dataSync: { ...d.state.dataSync, recipes: { ...d.state.dataSync.recipes, mark: null } } };
    await run(d, "user:1");
    // … der Server kennt diese Fassung schon: keine neue Datei, das Gerät behält Foto und Pfad.
    assert.deepEqual(images.keys(), [imageKeyOf(known!.server!)]);
    assert.deepEqual(findOwn(d, "eigen_a")?.media?.image, known);
    // Ein anderes Konto bekommt eine eigene Datei.
    await run(d, "user:2");
    assert.equal(images.keys().length, 2);
    assert.notEqual(findOwn(d, "eigen_a")?.media?.image?.server, known?.server);
    assert.equal(photoUri(findOwn(d, "eigen_a")), jpeg(1));
  });

  it("meldet Fotos, die im Konto keinen Platz mehr hatten – sie bleiben auf dem Gerät (V0.3 Teil 1b)", async () => {
    const { call } = await server({ photoQuotaBytes: 2500 });
    // Je rund 1500 Bytes: Das erste passt, das zweite nicht mehr.
    const d = new Device({ settings: settings(), myRecipes: [withPhoto("eigen_a", jpeg(1, 1500)), withPhoto("eigen_b", jpeg(2, 1500))] }, true);
    const first = await syncData(d.state, "user:1", call("user:1"));
    d.state = first.apply(d.state);
    assert.deepEqual(first.photoQuota, { refused: 1, usedBytes: 1505, limitBytes: 2500 });
    assert.equal(first.imagesSent, 2);
    // Beide Fotos bleiben auf dem Gerät; einen Pfad im Konto hat nur das, das Platz hatte.
    assert.equal(photoUri(findOwn(d, "eigen_a")), jpeg(1, 1500));
    assert.equal(photoUri(findOwn(d, "eigen_b")), jpeg(2, 1500));
    assert.equal(["eigen_a", "eigen_b"].filter((id) => findOwn(d, id)?.media?.image?.server).length, 1);
    assert.deepEqual(d.pending(), []);

    // Ohne neue Fotos meldet der Abgleich nichts – auch nicht, wenn ein Rezept mit Foto im Konto geändert wird (es geht
    // mit dem Pfad hoch, nicht mit dem Foto).
    const stored = ["eigen_a", "eigen_b"].find((id) => findOwn(d, id)?.media?.image?.server)!;
    d.change((s) => ({ favoriteIds: ["linsen_dal"], myRecipes: s.myRecipes.map((r) => (r.id === stored ? { ...r, name: "Umbenannt" } : r)) }));
    const quiet = await syncData(d.state, "user:1", call("user:1"));
    d.state = quiet.apply(d.state);
    assert.equal(quiet.photoQuota, null);
    assert.equal(quiet.imagesSent, 0);

    // Platz geschaffen (das Rezept mit Foto im Konto gelöscht), dann ein neues „Nur ich“-Foto: Es hat Platz.
    const photo: MyPhoto = { id: "foto-1", recipeId: "shakshuka", uri: jpeg(3, 500), public: false, remoteId: null, createdAt: "2026-12-18T01:00:00.000Z" };
    d.change((s) => ({ myRecipes: s.myRecipes.filter((r) => r.id !== stored), myPhotos: [photo] }));
    const freed = await syncData(d.state, "user:1", call("user:1"));
    assert.equal(freed.photoQuota, null);
    assert.equal(freed.imagesSent, 1);
  });

  it("zählt Fotos ohne Platz über mehrere Anfragen eines Abgleichs zusammen", async () => {
    // Fotos mit je rund 1,4 MB: höchstens zwei je Anfrage (UPLOAD_CHARS), Platz für eines.
    const { call, requests } = await server({ photoQuotaBytes: 1_500_000 });
    const big = [1, 2, 3].map((n) => withPhoto(`eigen_${n}`, jpeg(n, 1_400_000)));
    const d = new Device({ settings: settings(), myRecipes: big }, true);
    const outcome = await syncData(d.state, "user:1", call("user:1"));
    assert.ok(requests.length >= 2, `${requests.length} Anfragen`);
    assert.equal(outcome.photoQuota?.refused, 2);
    assert.equal(outcome.photoQuota?.limitBytes, 1_500_000);
    assert.equal(outcome.imagesSent, 3);
  });

  it("teilt viele große Fotos auf mehrere Anfragen auf", async () => {
    const { run, requests, store } = await server();
    const many = Array.from({ length: 12 }, (_, i) => withPhoto(`eigen_${i}`, jpeg(i, 600_000)));
    const d = new Device({ settings: settings(), myRecipes: many }, true);
    await run(d);
    const sizes = requests.map((r) => JSON.stringify(r.kinds.recipes?.changes ?? []).length);
    assert.ok(requests.length >= 3, `${requests.length} Anfragen`);
    assert.ok(sizes.every((n) => n <= UPLOAD_CHARS + 1_000_000), JSON.stringify(sizes));
    const { USER_DATA } = await import("../../server/src/sync/userData");
    assert.equal(await store.count(USER_DATA.recipes, "user:1"), 12);
    assert.deepEqual(d.pending(), []);
  });
});

describe("Abgleich eigener Rezepte: was vom Server kommt", () => {
  const at = (n: number) => new Date(n).toISOString();
  it("behält das Foto des Geräts nur für dieselbe Fassung oder denselben Pfad", () => {
    let s = new Device({ myRecipes: [withPhoto("eigen_a", jpeg(1))] }).state;
    s = { ...s, dataSync: trackChanges(s.dataSync, s, { ...s, myRecipes: [withPhoto("eigen_a", jpeg(1), { name: "x" })] }, 5000) };
    s = { ...s, myRecipes: [withPhoto("eigen_a", jpeg(1), { name: "x" })] };
    const path = "/api/images/aaaaaaaa-1111-4222-8333-444455556666.jpg";
    // Dieselbe Fassung, der Server hat das Foto in den Bildspeicher gelegt: Foto bleibt, Pfad gemerkt.
    const same = applyRemote(s, "recipes", [{ id: "eigen_a", updatedAt: at(5000), data: { recipe: withPhoto("eigen_a", path, { name: "x" }) } }]);
    assert.deepEqual(findOwnIn(same, "eigen_a")?.media?.image, { uri: jpeg(1), server: path });
    // Dieselbe Fassung, der Server konnte das Foto nicht lesen: Foto bleibt.
    const dropped = applyRemote(s, "recipes", [{ id: "eigen_a", updatedAt: at(5000), data: { recipe: own("eigen_a", { name: "x" }) } }]);
    assert.deepEqual(findOwnIn(dropped, "eigen_a")?.media?.image, { uri: jpeg(1) });
    // Neuere Fassung mit demselben Pfad: Foto bleibt; mit anderem Pfad oder ohne Foto: die des anderen Geräts.
    const newer = (uri?: string) => applyRemote(same, "recipes", [{ id: "eigen_a", updatedAt: at(6000), data: { recipe: uri ? withPhoto("eigen_a", uri, { name: "y" }) : own("eigen_a", { name: "y" }) } }]);
    assert.deepEqual(findOwnIn(newer(path), "eigen_a")?.media?.image, { uri: jpeg(1), server: path });
    assert.equal(findOwnIn(newer(path), "eigen_a")?.name, "y");
    assert.equal(photoUri(findOwnIn(newer("/api/images/bbbbbbbb-1111-4222-8333-444455556666.jpg"), "eigen_a")), "/api/images/bbbbbbbb-1111-4222-8333-444455556666.jpg");
    assert.equal(findOwnIn(newer(), "eigen_a")?.media, undefined);
    // Unbrauchbares und ältere Fassungen ändern nichts; eine Löschmarke entfernt Rezept und Community-ID.
    assert.equal(applyRemote(s, "recipes", [{ id: "eigen_a", updatedAt: at(4000), data: { recipe: own("eigen_a", { name: "alt" }) } }]), s);
    assert.equal(applyRemote(s, "recipes", [{ id: "eigen_a", updatedAt: at(7000), data: { recipe: own("eigen_b") } }]), s);
    const shared = { ...s, shared: { eigen_a: "c-1" } };
    const gone = applyRemote(shared, "recipes", [{ id: "eigen_a", updatedAt: at(7000), data: null }]);
    assert.deepEqual([gone.myRecipes, gone.shared], [[], {}]);
  });

  it("übernimmt Favoriten und Texte, prüft sie Feld für Feld", () => {
    const s = new Device({ favoriteIds: ["linsen_dal"], translations: { linsen_dal: { en: { name: "Dal" } } } }).state;
    const next = applyRemote(s, "favorites", [
      { id: COMMUNITY, updatedAt: at(1), data: { recipe: own(COMMUNITY) } },
      { id: "linsen_dal", updatedAt: at(1), data: null },
      { id: "kaputt", updatedAt: at(1), data: { recipe: own("anderes") } },
    ]);
    assert.deepEqual(next.favoriteIds, [COMMUNITY]);
    assert.deepEqual(next.savedRecipes.map((r) => r.id), [COMMUNITY]);
    const texts = applyRemote(s, "texts", [
      { id: "t:fr:linsen_dal", updatedAt: at(1), data: { name: "Dal aux lentilles", steps: ["Cuire"] } },
      { id: "t:en:linsen_dal", updatedAt: at(1), data: null },
      { id: "o:de:linsen_dal", updatedAt: at(1), data: { steps: ["ohne Namen"] } },
      { id: "o:it:linsen_dal", updatedAt: at(1), data: { name: "Dal", steps: [1] } },
    ]);
    assert.deepEqual(texts.translations, { linsen_dal: { fr: { name: "Dal aux lentilles", steps: ["Cuire"] } } });
    assert.deepEqual(texts.textOverrides, {});
  });
});

// --------------------------------------------------------------------------------------------------------------
// Eigene Fotos der Galerie (9.2 Teil 6)
// --------------------------------------------------------------------------------------------------------------

const TAKEN = "2026-11-27T08:00:00.000Z";
const shot = (id: string, uri: string, patch: Partial<MyPhoto> = {}): MyPhoto => ({ id, recipeId: "shakshuka", uri, public: false, remoteId: null, createdAt: TAKEN, ...patch });
const SERVER_PATH = "/api/images/aaaaaaaa-1111-4222-8333-444455556666.jpg";
const GALLERY_PATH = "/api/images/bbbbbbbb-1111-4222-8333-444455556666.jpg";
const GALLERY_PATH_2 = "/api/images/cccccccc-1111-4222-8333-444455556666.jpg";
const photoOf = (d: Device, id: string) => d.state.myPhotos.find((p) => p.id === id);

describe("Abgleich eigener Fotos der Galerie: Einträge", () => {
  it("leitet private Fotos mit Foto bzw. Pfad ab, öffentliche nur mit der ID in der Galerie", () => {
    const d = new Device({
      myPhotos: [
        shot("p_neu", jpeg(1)),
        shot("p_bekannt", jpeg(2), { server: SERVER_PATH }),
        shot("p_anderes_geraet", SERVER_PATH),
        shot("p_datei", "file:///var/mobile/foto.jpg"),
        shot("p_oeffentlich", jpeg(3), { public: true, remoteId: "g-1", server: GALLERY_PATH }),
      ],
    }).state;
    const base = { recipeId: "shakshuka", createdAt: TAKEN, public: false };
    assert.deepEqual(Object.fromEntries(recordsOf("photos", d)), {
      p_neu: { ...base, uri: jpeg(1) },
      p_bekannt: { ...base, uri: SERVER_PATH },
      p_anderes_geraet: { ...base, uri: SERVER_PATH },
      p_datei: base,
      p_oeffentlich: { ...base, public: true, remoteId: "g-1" },
    });
    // Erster Abgleich mit einem Konto: das Foto selbst (der Server kennt den Pfad vielleicht nicht).
    assert.deepEqual(recordsOf("photos", d, true).get("p_bekannt"), { ...base, uri: jpeg(2) });
  });

  it("merkt nur das geänderte Foto und schickt nichts, was der Server ablehnen würde", () => {
    const d = new Device({ myPhotos: [shot("p_a", jpeg(1, 50_000)), shot("p_b", jpeg(2, 50_000))] });
    d.change((s) => ({ myPhotos: [...s.myPhotos] }), 1000);
    assert.deepEqual(d.pending(), [], "dieselben Fotos in einer neuen Liste");
    d.change((s) => ({ myPhotos: s.myPhotos.map((p) => (p.id === "p_b" ? { ...p, public: true, remoteId: "g-9" } : p)) }), 1001);
    assert.deepEqual(d.pending(), ["p_b"]);
    d.change((s) => ({ myPhotos: s.myPhotos.filter((p) => p.id !== "p_a") }), 1002);
    assert.deepEqual(d.pending(), ["p_a", "p_b"]);
    assert.equal(d.state.dataSync.photos.at.p_a, 1002, "gelöschtes Foto wird zur Löschmarke");

    const bad = new Device({
      myPhotos: [shot("p_gut", jpeg(1)), shot("p_ohne_id", jpeg(2), { public: true }), shot("p:ungueltig", jpeg(3)), shot("p_riesig", jpeg(4, 1_600_000)), shot("p_rezept", jpeg(5), { recipeId: "linsen dal" })],
    }).state;
    const upload = uploadRecords("photos", bad);
    assert.deepEqual(upload.skipped.sort(), ["p:ungueltig", "p_ohne_id", "p_rezept"]);
    // Ein zu großes Foto bleibt auf dem Gerät, der Eintrag geht ohne.
    assert.deepEqual(upload.records.find((r) => r.id === "p_riesig")?.data, { recipeId: "shakshuka", createdAt: TAKEN, public: false });
  });

  it("prüft Fotos von anderen Geräten und zeigt nur, was ein Foto hat", () => {
    const at = (n: number) => new Date(n).toISOString();
    assert.deepEqual(readPhoto("p1", { recipeId: "shakshuka", createdAt: TAKEN, public: false, uri: SERVER_PATH, neu: 1 }), {
      id: "p1",
      recipeId: "shakshuka",
      createdAt: TAKEN,
      public: false,
      remoteId: null,
      uri: SERVER_PATH,
    });
    assert.equal(readPhoto("p1", { recipeId: "shakshuka", createdAt: TAKEN, public: true }), null, "öffentlich ohne ID in der Galerie");
    assert.equal(readPhoto("p1", { recipeId: "linsen dal", createdAt: TAKEN, public: false }), null);
    assert.equal(readPhoto("p1", { recipeId: "shakshuka", createdAt: TAKEN, public: "ja" }), null);
    assert.equal(readPhoto("p1", { recipeId: "shakshuka", public: false }), null);
    assert.equal(readPhoto("p1", { recipeId: "shakshuka", createdAt: TAKEN, public: false, uri: 3 }), null);
    assert.equal(readPhoto("p1", [1]), null);
    // Ohne Foto vom Server (z. B. öffentlich, aber nicht mehr in der Galerie): ein neues kommt nicht an, ein bekanntes
    // behält sein Foto und übernimmt den Rest.
    const s = new Device({ myPhotos: [shot("p_da", SERVER_PATH)] }).state;
    const next = applyRemote(s, "photos", [
      { id: "p_neu", updatedAt: at(1), data: { recipeId: "shakshuka", createdAt: TAKEN, public: true, remoteId: "g-1" } },
      { id: "p_da", updatedAt: at(1), data: { recipeId: "shakshuka", createdAt: TAKEN, public: true, remoteId: "g-2" } },
    ]);
    assert.deepEqual(next.myPhotos, [shot("p_da", SERVER_PATH, { public: true, remoteId: "g-2" })]);
    assert.deepEqual(applyRemote(next, "photos", [{ id: "p_da", updatedAt: at(2), data: null }]).myPhotos, []);
  });
});

describe("Abgleich eigener Fotos der Galerie mit dem Konto", () => {
  it("bringt private und öffentliche Fotos auf ein neues Gerät – auf dem Handy bleiben sie offline sichtbar, löschen geht überall", async () => {
    const { run, images, gallery, requests } = await server();
    gallery.set("g-1", { recipeId: "shakshuka", uri: GALLERY_PATH });
    // Handy mit Fotos von vor dem Abgleich (Zeitpunkt 0), dann angemeldet.
    const phone = new Device({ settings: settings(), myPhotos: [shot("p_privat", jpeg(1)), shot("p_oeffentlich", jpeg(2), { public: true, remoteId: "g-1" })] }, true);
    await run(phone);
    assert.deepEqual(phone.pending(), []);
    // Das private Foto liegt als Datei im Bildspeicher, das Handy behält seine data-URI und merkt sich den Pfad.
    const mine = photoOf(phone, "p_privat");
    assert.equal(mine?.uri, jpeg(1));
    assert.match(mine?.server ?? "", /^\/api\/images\/[0-9a-f-]{36}\.jpg$/);
    assert.deepEqual(images.keys(), [imageKeyOf(mine!.server!)]);
    // Vom öffentlichen geht nur die ID in der Galerie hoch; der Pfad kommt vom Server.
    const sent = requests[0]?.kinds.photos?.changes.find((r) => r.id === "p_oeffentlich")?.data as { uri?: string } | undefined;
    assert.equal(sent?.uri, undefined);
    assert.deepEqual([photoOf(phone, "p_oeffentlich")?.uri, photoOf(phone, "p_oeffentlich")?.server], [jpeg(2), GALLERY_PATH]);

    // Neuer Browser: bekommt beide Fotos als Pfad.
    const browser = new Device();
    await run(browser);
    assert.deepEqual(photoOf(browser, "p_privat"), shot("p_privat", mine!.server!));
    assert.deepEqual(photoOf(browser, "p_oeffentlich"), shot("p_oeffentlich", GALLERY_PATH, { public: true, remoteId: "g-1" }));
    assert.deepEqual(browser.pending(), []);

    // Am Handy das private Foto öffentlich gemacht (die App lädt es dafür in die Galerie): Die eigene Datei ist weg, der
    // Browser zeigt es aus der Galerie, das Handy weiter seine data-URI.
    gallery.set("g-2", { recipeId: "shakshuka", uri: GALLERY_PATH_2 });
    phone.change((s) => ({ myPhotos: s.myPhotos.map((p) => (p.id === "p_privat" ? { ...p, public: true, remoteId: "g-2" } : p)) }));
    await run(phone);
    assert.deepEqual(images.keys(), []);
    assert.deepEqual([photoOf(phone, "p_privat")?.uri, photoOf(phone, "p_privat")?.server], [jpeg(1), GALLERY_PATH_2]);
    await run(browser);
    assert.deepEqual(photoOf(browser, "p_privat"), shot("p_privat", GALLERY_PATH_2, { public: true, remoteId: "g-2" }));

    // Im Browser ein öffentliches Foto gelöscht: Am Handy ist es danach auch weg.
    browser.change((s) => ({ myPhotos: s.myPhotos.filter((p) => p.id !== "p_oeffentlich") }));
    await run(browser);
    await run(phone);
    assert.deepEqual(phone.state.myPhotos.map((p) => p.id), ["p_privat"]);
    assert.deepEqual(phone.pending(), []);
  });

  it("behält beim erneuten ersten Abgleich die Fotos des Geräts und legt keine zweite Datei an", async () => {
    const { run, images } = await server();
    const d = new Device({ settings: settings(), myPhotos: [shot("p_a", jpeg(1))] }, true);
    await run(d, "user:1");
    const known = photoOf(d, "p_a");
    // Abgemeldet und wieder angemeldet: Das Gerät schickt noch einmal alles (mit dem Foto selbst) …
    d.state = { ...d.state, dataSync: { ...d.state.dataSync, photos: { ...d.state.dataSync.photos, mark: null } } };
    await run(d, "user:1");
    // … der Server kennt diese Fassung schon: keine neue Datei, das Gerät behält Foto und Pfad.
    assert.deepEqual(images.keys(), [imageKeyOf(known!.server!)]);
    assert.deepEqual(photoOf(d, "p_a"), known);
    // Ein anderes Konto bekommt eine eigene Datei.
    await run(d, "user:2");
    assert.equal(images.keys().length, 2);
    assert.equal(photoOf(d, "p_a")?.uri, jpeg(1));
  });
});

const findOwnIn = (s: SyncedState, id: string) => s.myRecipes.find((r) => r.id === id);

describe("Abgleich mit dem Konto: neuer Server, neue Datenbank (Abgleich-Marken mit Kennung)", () => {
  it("gleicht nach dem Umzug auf eine leere Datenbank alle Arten von vorn ab – eigene Fotos gehen als Bild mit", async () => {
    const laptop = await server();
    const phone = new Device({ settings: settings(), plan: monthPlan("2026-11-27"), pantry: [post("reis", 500)], myRecipes: [withPhoto("eigen_umzug", jpeg(7))] }, true);
    await laptop.run(phone);
    const laptopDb = phone.state.dataSync.settings.mark?.db;
    assert.match(laptopDb ?? "", /^[0-9a-f-]{36}$/);
    assert.ok(DATA_KINDS.every((kind) => phone.state.dataSync[kind].mark?.db === laptopDb), "jede Marke kennt die Datenbank");
    const laptopPath = findOwn(phone, "eigen_umzug")?.media?.image?.server;
    assert.ok(laptopPath);
    // Schon abgeglichen; danach nur noch am Vorrat etwas geändert.
    phone.change({ pantry: [post("reis", 300)] });

    // Der Server zieht um (z. B. Render mit Neon): neue, leere Datenbank und ein leerer Bildspeicher.
    const cloud = await server();
    await cloud.run(phone);
    assert.equal(cloud.requests[0]?.database, laptopDb, "die App nennt die Datenbank ihrer Marken");
    const again = cloud.requests[1]!;
    assert.ok(DATA_KINDS.every((kind) => again.kinds[kind]?.since === 0), "nach reset alle Arten von vorn");
    const sentRecipe = again.kinds.recipes?.changes.find((r) => r.id === "eigen_umzug");
    assert.equal(photoUri((sentRecipe?.data as { recipe: Recipe }).recipe), jpeg(7), "das Foto selbst – den Pfad kennt der neue Server nicht");
    const cloudDb = phone.state.dataSync.settings.mark?.db;
    assert.ok(cloudDb && cloudDb !== laptopDb);
    assert.equal(again.database, cloudDb);
    assert.deepEqual(phone.pending(), []);
    const cloudPath = findOwn(phone, "eigen_umzug")?.media?.image?.server;
    assert.ok(cloudPath && cloudPath !== laptopPath);
    assert.equal(photoUri(findOwn(phone, "eigen_umzug")), jpeg(7), "auf dem Handy bleibt das Foto");
    assert.deepEqual(cloud.images.keys(), [imageKeyOf(cloudPath)]);

    // Ein neues Gerät bekommt vom neuen Server alles, das Foto aus dessen Bildspeicher.
    const browser = new Device();
    await cloud.run(browser);
    assert.deepEqual(data(browser), data(phone));
    assert.equal(photoUri(findOwn(browser, "eigen_umzug")), cloudPath);

    // Danach wieder nur Neues, mit der Kennung der neuen Datenbank.
    cloud.requests.length = 0;
    phone.change({ pantry: [post("reis", 200)] });
    await cloud.run(phone);
    assert.equal(cloud.requests.length, 1);
    assert.equal(cloud.requests[0]?.database, cloudDb);
    assert.deepEqual(cloud.requests[0]?.kinds.pantry?.changes.map((r) => r.id), ["reis@2026-11-27"]);
  });

  it("bringt beim Umzug das Foto auch dann ins Konto, wenn zuerst ein Gerät abgleicht, das es nur als Pfad kennt", async () => {
    const laptop = await server();
    const phone = new Device({ settings: settings(), myRecipes: [withPhoto("eigen_zuerst", jpeg(8))] }, true);
    await laptop.run(phone);
    const browser = new Device();
    await laptop.run(browser);
    const laptopPath = photoUri(findOwn(browser, "eigen_zuerst"));
    assert.match(laptopPath ?? "", /^\/api\/images\//, "der Browser kennt das Foto nur als Pfad");

    const cloud = await server();
    // Der Browser gleicht zuerst mit dem neuen Server ab: Den Pfad kennt der nicht, das Rezept kommt ohne Foto an.
    await cloud.run(browser);
    assert.equal(photoUri(findOwn(browser, "eigen_zuerst")), undefined);
    assert.deepEqual(cloud.images.keys(), []);
    // Dann das Handy mit dem Foto selbst (dieselbe Fassung): Das Konto bekommt das Foto doch.
    await cloud.run(phone);
    const cloudPath = findOwn(phone, "eigen_zuerst")?.media?.image?.server;
    assert.ok(cloudPath && cloudPath !== laptopPath);
    assert.deepEqual(cloud.images.keys(), [imageKeyOf(cloudPath)]);
    assert.equal(photoUri(findOwn(phone, "eigen_zuerst")), jpeg(8), "auf dem Handy bleibt das Foto");
    // Der Browser bekommt es beim nächsten Abgleich.
    await cloud.run(browser);
    assert.equal(photoUri(findOwn(browser, "eigen_zuerst")), cloudPath);
    assert.deepEqual(phone.pending(), []);
    assert.deepEqual(browser.pending(), []);
  });

  it("gleicht Marken ohne Kennung (ältere App-Fassung) einmal von vorn ab, eine abweichende Art allein", async () => {
    const { run, requests } = await server();
    const d = new Device({ settings: settings(), pantry: [post("reis", 500)] }, true);
    await run(d);
    // Wie von einer älteren Fassung gespeichert: Marken ohne Kennung.
    const saved = JSON.parse(JSON.stringify(d.state.dataSync)) as Record<string, { mark: Record<string, unknown> }>;
    for (const kind of DATA_KINDS) delete saved[kind]!.mark.db;
    d.state = { ...d.state, dataSync: readDataSync(saved, d.state) };
    assert.ok(DATA_KINDS.every((kind) => d.state.dataSync[kind].mark !== null && d.state.dataSync[kind].mark!.db === undefined));
    requests.length = 0;
    await run(d);
    assert.equal(requests[0]?.database, undefined);
    assert.ok(DATA_KINDS.every((kind) => requests[0]?.kinds[kind]?.since === 0), "einmal von vorn");
    const db = d.state.dataSync.pantry.mark?.db;
    assert.ok(DATA_KINDS.every((kind) => d.state.dataSync[kind].mark?.db === db && typeof db === "string"));

    // Eine Art, die zuletzt mit einer anderen Datenbank abglich, fängt allein von vorn an.
    d.state = { ...d.state, dataSync: { ...d.state.dataSync, pantry: { ...d.state.dataSync.pantry, mark: { ...d.state.dataSync.pantry.mark!, db: "eine-andere" } } } };
    requests.length = 0;
    d.change({ settings: { ...d.state.settings, people: 3 } });
    await run(d);
    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.database, db);
    assert.equal(requests[0]?.kinds.pantry?.since, 0);
    assert.ok((requests[0]?.kinds.settings?.since ?? 0) > 0);
    assert.deepEqual(requests[0]?.kinds.settings?.changes.map((r) => r.id), ["settings"]);
    assert.equal(d.state.dataSync.pantry.mark?.db, db);
  });

  it("gleicht mit einem älteren Server ohne Kennung weiter nur Neues ab und gibt nach zweimal reset auf", async () => {
    const { call } = await server();
    const requests: DataSyncRequest[] = [];
    // Älterer Server: kennt keine Kennung und antwortet ohne.
    const old = async (request: DataSyncRequest): Promise<DataSyncResponse> => {
      requests.push(request);
      const { database: _db, ...response } = await call("user:1")(request);
      return response;
    };
    const d = new Device({ settings: settings(), pantry: [post("reis", 500)] }, true);
    d.state = (await syncData(d.state, "user:1", old)).apply(d.state);
    assert.ok(DATA_KINDS.every((kind) => d.state.dataSync[kind].mark?.db === null));
    d.change({ pantry: [post("reis", 400)] });
    d.state = (await syncData(d.state, "user:1", old)).apply(d.state);
    assert.equal(requests.length, 2);
    assert.equal(requests[1]?.database, undefined);
    assert.deepEqual(requests[1]?.kinds.pantry?.changes.map((r) => r.id), ["reis@2026-11-27"]);
    assert.ok((requests[1]?.kinds.settings?.since ?? 0) > 0, "kein ständiges Von-vorn");
    // Sagt der Server immer wieder reset, gibt die App auf (später noch einmal) und ändert nichts.
    const before = d.state;
    await assert.rejects(syncData(d.state, "user:1", async () => ({ owner: "user:1", database: `db-${Math.random()}`, reset: true, kinds: {} })), SyncResetError);
    assert.equal(d.state, before);
  });
});

/** Fehler wie ApiError aus lib/api.ts (das in den Tests nicht läuft): Code und die ganze Antwort des Servers. */
class HttpError extends Error {
  constructor(
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

describe("Abgleich: neuere App, älterer Server", () => {
  /** Ein Gerät mit Daten aller Arten von vor dem Abgleich, darunter ein privates Foto der Galerie. */
  const device = () => new Device({ settings: settings(), pantry: [post("reis", 500)], favoriteIds: ["shakshuka"], myPhotos: [shot("p_alt", jpeg(1))] }, true);
  const withoutPhotos = (request: DataSyncRequest): DataSyncRequest => {
    const { photos: _photos, ...kinds } = request.kinds;
    return { ...request, kinds };
  };

  it("gleicht mit einem Server, der eine Art nicht kennt, die übrigen ab – die eine wartet, bis er sie kennt", async () => {
    const { call, store, images } = await server();
    // Ein Server ohne „photos“ (wie vor 9.2 Teil 6, aber schon nachsichtig): kennt die Art nicht und antwortet ohne sie.
    const requests: DataSyncRequest[] = [];
    const older = async (request: DataSyncRequest) => {
      requests.push(request);
      return call("user:1")(withoutPhotos(request));
    };
    const d = device();
    const first = await syncData(d.state, "user:1", older);
    d.state = first.apply(d.state);
    assert.deepEqual(first.unknown, ["photos"]);
    assert.equal(requests.length, 1, "kein zweiter Versuch mit derselben Art");
    assert.equal(await store.count(USER_DATA.pantry, "user:1"), 1);
    assert.equal(await store.count(USER_DATA.favorites, "user:1"), 1);
    assert.equal(await store.count(USER_DATA.photos, "user:1"), 0);
    // Alles außer den Fotos gilt als abgeglichen – store.tsx fragt deshalb nicht ständig neu.
    assert.equal(d.state.dataSync.photos.mark, null);
    assert.equal(syncedWith(d.state.dataSync, "user:1"), false);
    assert.equal(syncedWith(d.state.dataSync, "user:1", first.unknown), true);
    assert.equal(lastSynced(d.state.dataSync), null);
    assert.equal(typeof lastSynced(d.state.dataSync, first.unknown), "string");

    // Ein neues Foto wartet; mit `skip` geht die Art gar nicht erst mit, das Übrige wie gewohnt.
    d.change({ myPhotos: [...d.state.myPhotos, shot("p_neu", jpeg(2))], pantry: [post("reis", 300)] });
    assert.equal(pendingChanges(d.state.dataSync), 2);
    assert.equal(pendingChanges(d.state.dataSync, ["photos"]), 1);
    const second = await syncData(d.state, "user:1", older, { skip: first.unknown });
    d.state = second.apply(d.state);
    assert.deepEqual(second.unknown, ["photos"]);
    assert.equal(requests.at(-1)?.kinds.photos, undefined);
    assert.deepEqual(d.pending(), ["p_neu"]);
    assert.equal(pendingChanges(d.state.dataSync, second.unknown), 0);

    // Server aktualisiert (nächste Sitzung, ohne `skip`): Jetzt gehen beide Fotos hoch, alles ist abgeglichen.
    const updated = await syncData(d.state, "user:1", call("user:1"));
    d.state = updated.apply(d.state);
    assert.deepEqual(updated.unknown, []);
    assert.equal(await store.count(USER_DATA.photos, "user:1"), 2);
    assert.equal(images.keys().length, 2);
    assert.deepEqual(d.pending(), []);
    assert.equal(syncedWith(d.state.dataSync, "user:1"), true);
  });

  it("kommt mit einem Server bis 03.12.2026 zurecht, der die ganze Anfrage ablehnt (400 mit unrecognized_keys)", async () => {
    const { call, store } = await server();
    // So prüfte der Server bis 03.12.2026 – hier ohne „photos“ – und so antwortete er (app.ts, onError).
    const strict = UserDataSyncBody.extend({ kinds: UserDataSyncBody.shape.kinds.omit({ photos: true }).strict() });
    const requests: DataSyncRequest[] = [];
    const older = async (request: DataSyncRequest) => {
      requests.push(request);
      const checked = strict.safeParse(JSON.parse(JSON.stringify(request)));
      if (!checked.success) throw new HttpError("invalid_request", { error: "invalid_request", details: JSON.parse(JSON.stringify(checked.error.issues)) });
      return call("user:1")(request);
    };
    const d = device();
    const outcome = await syncData(d.state, "user:1", older);
    d.state = outcome.apply(d.state);
    assert.deepEqual(outcome.unknown, ["photos"]);
    assert.equal(requests.length, 2, "abgelehnt, dann ohne die Fotos noch einmal");
    assert.ok(requests[0]?.kinds.photos && !requests[1]?.kinds.photos);
    // Beim zweiten Versuch gehen dieselben Einträge mit – nichts ist verloren.
    assert.deepEqual(requests[1]?.kinds.pantry, requests[0]?.kinds.pantry);
    assert.equal(await store.count(USER_DATA.pantry, "user:1"), 1);
    assert.equal(syncedWith(d.state.dataSync, "user:1", outcome.unknown), true);
    assert.deepEqual(d.pending(), []);

    // Mit `skip`: nur eine Anfrage.
    requests.length = 0;
    d.change({ pantry: [post("reis", 250)] });
    d.state = (await syncData(d.state, "user:1", older, { skip: outcome.unknown })).apply(d.state);
    assert.equal(requests.length, 1);
    assert.deepEqual(d.pending(), []);

    // Andere Fehler bleiben Fehler (wie ohne Verbindung, später noch einmal).
    const invalid = async () => Promise.reject(new HttpError("invalid_request", { error: "invalid_request", details: [{ code: "invalid_type", path: ["kinds", "pantry"] }] }));
    await assert.rejects(syncData(d.state, "user:1", invalid));
    await assert.rejects(syncData(d.state, "user:1", async () => ({}) as DataSyncResponse), /Unerwartete Antwort/);
  });

  it("liest unbekannte Arten nur aus der Ablehnung eines Servers", () => {
    const rejection = (issues: unknown) => new HttpError("invalid_request", { error: "invalid_request", details: issues });
    assert.deepEqual(unknownKindsIn(rejection([{ code: "unrecognized_keys", keys: ["photos", "orders"], path: ["kinds"], message: "Unrecognized keys" }])), ["photos", "orders"]);
    assert.deepEqual(unknownKindsIn(rejection([{ code: "unrecognized_keys", keys: ["neu"], path: [] }])), [], "unbekanntes Feld der Anfrage, keine Art");
    assert.deepEqual(unknownKindsIn(rejection([{ code: "unrecognized_keys", keys: ["x"], path: ["kinds", "pantry", "changes", 0] }])), []);
    assert.deepEqual(unknownKindsIn(rejection([{ code: "too_big", path: ["kinds"] }])), []);
    assert.deepEqual(unknownKindsIn(rejection("kaputt")), []);
    assert.deepEqual(unknownKindsIn(new HttpError("network")), []);
    assert.deepEqual(unknownKindsIn(new Error("network")), []);
    assert.deepEqual(unknownKindsIn(null), []);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Verlauf vergangener Plan-Tage (V4.1 Teil 3)
// --------------------------------------------------------------------------------------------------------------

const past = (mealType: MealType, recipeId: string, eaten = false): PastMeal => ({ mealType, recipeId, recipeName: recipeId, portions: 2, kcalPerPortion: 500, eaten });
/** Der 8.12. mit diesen Gerichten. */
const day8 =
  (...meals: PastMeal[]) =>
  (s: SyncedState) => ({ planHistory: { ...s.planHistory, "2026-12-08": meals } });

describe("Abgleich des Verlaufs vergangener Plan-Tage (V4.1 Teil 3)", () => {
  it("leitet je Tag einen Eintrag ab und merkt neue und geänderte Tage – ein fehlender Tag wird keine Löschmarke", () => {
    const d = new Device({ planHistory: { "2026-12-07": [past("lunch", "shakshuka", true)] } }, true);
    assert.deepEqual(Object.fromEntries(recordsOf("history", d.state)), { "2026-12-07": { meals: [past("lunch", "shakshuka", true)] } });
    assert.deepEqual({ ...d.state.dataSync.history.at }, { "2026-12-07": 0 });
    d.change(day8(past("dinner", "linsen_dal")), 1000);
    assert.deepEqual(d.pending(), ["2026-12-08"]);
    // Fehlt ein Tag auf dem Gerät (z. B. Speicher unlesbar), bleibt er im Konto: keine Löschmarke, nichts zum Hochladen.
    d.change({ planHistory: {} }, 2000);
    assert.deepEqual(d.pending(), ["2026-12-08"]);
    assert.equal(d.state.dataSync.history.at["2026-12-08"], 1000);
    const upload = uploadRecords("history", d.state);
    assert.deepEqual(upload.records, []);
    assert.deepEqual(upload.skipped.sort(), ["2026-12-07", "2026-12-08"]);
  });

  it("prüft Tage von anderen Geräten und übergeht Löschmarken – über den Abgleich verschwindet nichts", () => {
    const d = new Device({ planHistory: { "2026-12-07": [past("lunch", "shakshuka", true)] } }, true);
    const at = new Date(Date.UTC(2026, 11, 9)).toISOString();
    assert.equal(applyRemote(d.state, "history", [{ id: "2026-12-07", updatedAt: at, data: null }]), d.state, "Löschmarke");
    const bad = [{ meals: "x" }, { meals: [] }, { meals: [{ ...past("lunch", "x"), portions: -1 }] }, { meals: [{ ...past("lunch", "x"), mealType: "snack" }] }, { meals: [{ ...past("lunch", "x"), eaten: "ja" }] }, "x"];
    for (const data of bad) assert.equal(applyRemote(d.state, "history", [{ id: "2026-12-08", updatedAt: at, data }]), d.state, JSON.stringify(data));
    assert.equal(applyRemote(d.state, "history", [{ id: "2026-13-01", updatedAt: at, data: { meals: [past("lunch", "x")] } }]), d.state, "kein Datum");
    // Was eine neuere App mehr hat (eine weitere Mahlzeit, weitere Felder), fällt weg; der Rest kommt an.
    const next = applyRemote(d.state, "history", [{ id: "2026-12-08", updatedAt: at, data: { meals: [{ ...past("dinner", "linsen_dal"), guests: 4 }, { ...past("lunch", "x"), mealType: "snack" }] } }]);
    assert.deepEqual(next.planHistory, { "2026-12-07": [past("lunch", "shakshuka", true)], "2026-12-08": [past("dinner", "linsen_dal")] });
    assert.equal(next.dataSync.history.at["2026-12-08"], Date.parse(at));
    assert.deepEqual(next.dataSync.history.pending, []);
  });

  it("bringt den Verlauf auf ein neues Gerät; ändern zwei Geräte denselben Tag, bleiben die Mahlzeiten beider", async () => {
    const { run } = await server();
    const phone = new Device({ planHistory: { "2026-12-07": [past("lunch", "shakshuka", true)], "2026-12-08": [past("breakfast", "porridge", true)] } }, true);
    await run(phone);
    assert.deepEqual(phone.pending(), []);
    const browser = new Device();
    await run(browser);
    assert.deepEqual(browser.state.planHistory, phone.state.planHistory);
    assert.deepEqual(browser.pending(), []);

    // Im Browser kommt am 8. das Abendessen dazu, am Handy (etwas früher, noch ohne Verbindung) das Mittagessen.
    phone.change(day8(past("breakfast", "porridge", true), past("lunch", "shakshuka")), Date.UTC(2026, 11, 9, 7));
    browser.change(day8(past("breakfast", "porridge", true), past("dinner", "linsen_dal", true)), Date.UTC(2026, 11, 9, 8));
    await run(browser);
    await run(phone);
    const both = [past("breakfast", "porridge", true), past("lunch", "shakshuka"), past("dinner", "linsen_dal", true)];
    assert.deepEqual(phone.state.planHistory["2026-12-08"], both, "das Handy behält sein Mittagessen neben dem neueren Abendessen");
    assert.deepEqual(phone.pending(), ["2026-12-08"], "… und schickt den Tag zusammen wieder hoch");
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.planHistory, phone.state.planHistory);
    assert.deepEqual(phone.pending(), []);
    assert.deepEqual(browser.pending(), []);
  });

  it("schreibt Tage, die beim Übernehmen eines Plans von einem anderen Gerät in den Verlauf kommen, auch ins Konto", async () => {
    const { run, call } = await server();
    const phone = new Device({ settings: settings(), plan: monthPlan("2026-12-01"), eatenMeals: ["0:lunch"] }, true);
    await run(phone);
    const browser = new Device();
    await run(browser);
    // Am 9. plant der Browser neu; das Handy übernimmt den neuen Plan wie store.tsx (withPastDaysKept).
    browser.change({ plan: monthPlan("2026-12-09", "kaiserschmarrn"), eatenMeals: [] }, Date.UTC(2026, 11, 9, 8));
    await run(browser);
    const outcome = await syncData(phone.state, "user:1", call("user:1"));
    phone.state = withPastDaysKept(phone.state, outcome.apply(phone.state), "2026-12-09", Date.UTC(2026, 11, 9, 9));
    assert.equal(phone.state.plan?.startDate, "2026-12-09");
    assert.deepEqual(Object.keys(phone.state.planHistory).sort(), ["2026-12-01", "2026-12-02"]);
    assert.equal(phone.state.planHistory["2026-12-01"]?.[0]?.eaten, true);
    assert.deepEqual(phone.pending(), ["2026-12-01", "2026-12-02"]);
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.planHistory, phone.state.planHistory);
    assert.deepEqual(phone.pending(), []);
    // Ohne neuen Plan ändert sich nichts.
    const quiet = (await syncData(phone.state, "user:1", call("user:1"))).apply(phone.state);
    assert.equal(withPastDaysKept(phone.state, quiet, "2026-12-09"), quiet);
  });

  it("gleicht mit einem Server von vor dem Verlauf alles andere ab – der Verlauf wartet auf dem Gerät", async () => {
    const { call, store } = await server();
    const withoutHistory = (request: DataSyncRequest): DataSyncRequest => {
      const { history: _history, ...kinds } = request.kinds;
      return { ...request, kinds };
    };
    const d = new Device({ pantry: [post("reis", 500)], planHistory: { "2026-12-07": [past("lunch", "shakshuka", true)] } }, true);
    const older = await syncData(d.state, "user:1", async (request) => call("user:1")(withoutHistory(request)));
    d.state = older.apply(d.state);
    assert.deepEqual(older.unknown, ["history"]);
    assert.equal(await store.count(USER_DATA.pantry, "user:1"), 1);
    assert.equal(await store.count(USER_DATA.history, "user:1"), 0);
    assert.equal(d.state.dataSync.history.mark, null);
    // Server aktualisiert: Jetzt kommt der Verlauf ins Konto.
    d.state = (await syncData(d.state, "user:1", call("user:1"))).apply(d.state);
    assert.equal(await store.count(USER_DATA.history, "user:1"), 1);
    assert.equal(syncedWith(d.state.dataSync, "user:1"), true);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Zeilen „Zusätzlich“ der Einkaufsliste (V5.2 Teil 4b)
// --------------------------------------------------------------------------------------------------------------

const extraIngredients = new Map(
  [ingredient({ id: "feta", category: "milch_ei", packSize: 200, packPrice: 2.49 }), ingredient({ id: "spinat", packSize: 250, packPrice: 1.99 })].map((i) => [i.id, i]),
);
const ADDED = "2026-12-26T03:10:00.000Z";
/** „🛒 Fehlendes auf die Liste“ für ein Rezept (Zutat → fehlende Menge), wie in store.tsx. */
const addFor = (recipeId: string, items: Record<string, number>) => (s: SyncedState) => ({
  shoppingExtras: addMissing(
    s.shoppingExtras,
    recipeId,
    Object.entries(items).map(([ingredientId, amount]) => ({ ingredientId, amount })),
    extraIngredients,
    ADDED,
  ),
});
/** „Abgehaktes in den Vorrat“ für die Zeilen „Zusätzlich“, wie in store.tsx (ohne Plan), gebucht am 26.12. */
const bookAll = (s: SyncedState) => {
  const booked = bookExtras(s.shoppingExtras, extraIngredients);
  return { shoppingExtras: booked.extras, pantry: addToPantry(s.pantry, booked.items, "2026-12-26") };
};
const line = (ingredientId: string, needs: Record<string, number>, checked = false): ShoppingExtra => ({ ingredientId, needs, checked, addedAt: ADDED });

describe("Abgleich der Zeilen „Zusätzlich“ der Einkaufsliste (V5.2 Teil 4b)", () => {
  it("leitet je Zutat einen Eintrag ab und merkt Hinzufügen und Abhaken – Buchen und „✕“ werden Löschmarken", () => {
    const d = new Device({ shoppingExtras: [line("spinat", { vg_shakshuka: 150 }), line("feta", { vg_shakshuka: 100 })] }, true);
    assert.deepEqual(Object.fromEntries(recordsOf("extras", d.state)), {
      spinat: { needs: { vg_shakshuka: 150 }, checked: false, addedAt: ADDED },
      feta: { needs: { vg_shakshuka: 100 }, checked: false, addedAt: ADDED },
    });
    assert.deepEqual({ ...d.state.dataSync.extras.at }, { spinat: 0, feta: 0 });
    // Dasselbe Rezept noch einmal ändert nichts – nichts wartet.
    d.change(addFor("vg_shakshuka", { spinat: 150 }), 1000);
    assert.deepEqual(d.pending(), []);
    d.change(addFor("linsen_dal", { spinat: 40 }), 1000);
    d.change((s) => ({ shoppingExtras: toggleExtra(s.shoppingExtras, "feta") }), 1001);
    assert.deepEqual(d.pending(), ["feta", "spinat"]);
    assert.deepEqual(uploadRecords("extras", d.state, ["spinat"]).records, [
      { id: "spinat", updatedAt: new Date(1000).toISOString(), data: { needs: { vg_shakshuka: 150, linsen_dal: 40 }, checked: false, addedAt: ADDED } },
    ]);
    // Gebucht (Feta war abgehakt) bzw. mit „✕“ von der Liste: Löschmarken.
    d.change(bookAll, 2000);
    d.change((s) => ({ shoppingExtras: removeExtra(s.shoppingExtras, "spinat") }), 2001);
    assert.deepEqual(d.state.shoppingExtras, []);
    const upload = uploadRecords("extras", d.state, d.state.dataSync.extras.pending);
    assert.deepEqual(
      upload.records.sort((a, b) => a.id.localeCompare(b.id)),
      [
        { id: "feta", updatedAt: new Date(2000).toISOString(), data: null },
        { id: "spinat", updatedAt: new Date(2001).toISOString(), data: null },
      ],
    );
  });

  it("prüft Zeilen von anderen Geräten – eine Löschmarke nimmt die Zeile von der Liste", () => {
    const d = new Device({ shoppingExtras: [line("spinat", { vg_shakshuka: 150 })] }, true);
    const at = new Date(Date.UTC(2026, 11, 26, 4)).toISOString();
    const bad = [
      "x",
      { checked: false, addedAt: ADDED },
      { needs: {}, checked: false, addedAt: ADDED },
      { needs: { vg_shakshuka: 0 }, checked: false, addedAt: ADDED },
      { needs: { "vg shakshuka": 100 }, checked: false, addedAt: ADDED },
      { needs: { vg_shakshuka: 1_000_001 }, checked: false, addedAt: ADDED },
      { needs: { vg_shakshuka: 100 }, checked: "ja", addedAt: ADDED },
      { needs: { vg_shakshuka: 100 }, checked: false, addedAt: 5 },
    ];
    for (const data of bad) assert.equal(applyRemote(d.state, "extras", [{ id: "feta", updatedAt: at, data }]), d.state, JSON.stringify(data));
    assert.equal(applyRemote(d.state, "extras", [{ id: "Feta", updatedAt: at, data: { needs: { vg_shakshuka: 100 }, checked: false, addedAt: ADDED } }]), d.state, "keine Zutat");
    // Neue Zeile (Felder einer neueren App fallen weg), geänderte Zeile und Löschmarke.
    const added = applyRemote(d.state, "extras", [{ id: "feta", updatedAt: at, data: { needs: { vg_shakshuka: 100 }, checked: true, addedAt: ADDED, note: "Bio" } }]);
    assert.deepEqual(added.shoppingExtras, [line("spinat", { vg_shakshuka: 150 }), line("feta", { vg_shakshuka: 100 }, true)]);
    assert.equal(added.dataSync.extras.at.feta, Date.parse(at));
    const changed = applyRemote(added, "extras", [{ id: "spinat", updatedAt: at, data: { needs: { vg_shakshuka: 150, linsen_dal: 40 }, checked: true, addedAt: ADDED } }]);
    assert.deepEqual(changed.shoppingExtras, [line("spinat", { vg_shakshuka: 150, linsen_dal: 40 }, true), line("feta", { vg_shakshuka: 100 }, true)]);
    const gone = applyRemote(changed, "extras", [{ id: "spinat", updatedAt: at, data: null }]);
    assert.deepEqual(gone.shoppingExtras, [line("feta", { vg_shakshuka: 100 }, true)]);
    assert.deepEqual(gone.dataSync.extras.pending, []);
    // Eine Löschmarke für eine Zeile, die es hier nicht gibt, ändert nur den Zeitpunkt.
    assert.equal(applyRemote(gone, "extras", [{ id: "milch", updatedAt: at, data: null }]).shoppingExtras, gone.shoppingExtras);
  });

  it("bringt die Zeilen auf ein neues Gerät – Abhaken, „✕“ und Buchen gehen in beide Richtungen, nichts kommt zurück", async () => {
    const { run } = await server();
    const phone = new Device({ settings: settings() }, true);
    phone.change(addFor("vg_shakshuka", { spinat: 150, feta: 100 }));
    await run(phone);
    assert.deepEqual(phone.pending(), []);
    const browser = new Device();
    await run(browser);
    assert.deepEqual(browser.state.shoppingExtras, phone.state.shoppingExtras);
    assert.deepEqual(browser.pending(), []);

    // Im Browser: Spinat abgehakt, Feta mit „✕“ von der Liste. Das Handy bekommt beides.
    browser.change((s) => ({ shoppingExtras: removeExtra(toggleExtra(s.shoppingExtras, "spinat"), "feta") }));
    await run(browser);
    await run(phone);
    assert.deepEqual(phone.state.shoppingExtras, [line("spinat", { vg_shakshuka: 150 }, true)]);
    // Am Handy gebucht: 1 × 250 g Spinat in den Vorrat, die Zeile ist auf beiden Geräten weg – auch nach einem weiteren
    // Abgleich kommt sie nicht zurück, und der Browser bucht sie nicht noch einmal.
    phone.change(bookAll);
    await run(phone);
    await run(browser);
    assert.deepEqual(browser.state.shoppingExtras, []);
    assert.deepEqual(browser.state.pantry, [post("spinat", 250, "2026-12-26")]);
    await run(phone);
    assert.deepEqual(phone.state.shoppingExtras, []);
    assert.deepEqual(bookAll(browser.state).pantry, browser.state.pantry, "nichts mehr zu buchen");
    assert.deepEqual([...phone.pending(), ...browser.pending()], []);
  });

  it("schickt keine Zeile, die der Server ablehnen würde – sie bleibt auf dem Gerät", () => {
    const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`rezept_${i}`, 1]));
    const d = new Device({ shoppingExtras: [line("spinat", many), line("feta", { vg_shakshuka: 100 })] }, true);
    const upload = uploadRecords("extras", d.state);
    assert.deepEqual(
      upload.records.map((r) => r.id),
      ["feta"],
    );
    assert.deepEqual(upload.skipped, ["spinat"]);
  });

  it("gleicht mit einem Server von vor „Zusätzlich“ alles andere ab – die Zeilen warten auf dem Gerät", async () => {
    const { call, store } = await server();
    const withoutExtras = (request: DataSyncRequest): DataSyncRequest => {
      const { extras: _extras, ...kinds } = request.kinds;
      return { ...request, kinds };
    };
    const d = new Device({ pantry: [post("reis", 500)], shoppingExtras: [line("spinat", { vg_shakshuka: 150 })] }, true);
    const older = await syncData(d.state, "user:1", async (request) => call("user:1")(withoutExtras(request)));
    d.state = older.apply(d.state);
    assert.deepEqual(older.unknown, ["extras"]);
    assert.equal(await store.count(USER_DATA.pantry, "user:1"), 1);
    assert.equal(await store.count(USER_DATA.extras, "user:1"), 0);
    assert.equal(d.state.dataSync.extras.mark, null);
    // Server aktualisiert: Jetzt kommen die Zeilen ins Konto.
    d.state = (await syncData(d.state, "user:1", call("user:1"))).apply(d.state);
    assert.equal(await store.count(USER_DATA.extras, "user:1"), 1);
    assert.equal(syncedWith(d.state.dataSync, "user:1"), true);
  });
});

// Haushalt teilen, Teil 4a (Backlog V5.8): Für Mitglieder eines Haushalts liegen Plan mit Einkaufsliste, Vorrat und die
// Zeilen „Zusätzlich“ beim Haushalt („household:<ID>“), alles andere beim Konto – wem was gehört, bestimmt der Server
// (server/src/sync/userData.ts). Die App schickt mit, dass sie Haushalte kennt, und je Art den Besitzer aus ihrer Marke;
// wechselt er (angelegt, beigetreten, gegangen, entfernt), ersetzt sie ihren Stand dieser Art durch den, den der Server
// von vorn schickt – samt offener Änderungen.

/**
 * Server mit Konten und Haushalten: Den Haushalt sucht der Server bei jedem Abgleich selbst aus der Mitgliedschaft
 * heraus (wie POST /api/sync in server/src/app.ts); Anlegen, Beitreten und Gehen über den echten HouseholdStore samt
 * dem, was dabei mit Plan, Vorrat und „Zusätzlich“ geschieht (server/src/sync/household.ts).
 */
async function householdServer() {
  const db = openSqlite(":memory:");
  await migrate(db);
  const users = new UserStore(db);
  const store = new SyncStore(db);
  const households = new HouseholdStore(db, Date.now, sharedPlanning);
  const images = new MemoryImageStore();
  const requests: DataSyncRequest[] = [];
  const account = async (name: string) => (await users.login({ provider: "dev", sub: name.toLowerCase(), email: null, name })).user.id;
  const call =
    (userId: string) =>
    async (request: DataSyncRequest): Promise<DataSyncResponse> => {
      requests.push(request);
      const body = UserDataSyncBody.parse(JSON.parse(JSON.stringify(request)));
      const home = await households.idOf(userId);
      const answer = await syncUserData(store, `user:${userId}`, body, images, undefined, undefined, home ? householdOwner(home) : null);
      return JSON.parse(JSON.stringify(answer)) as DataSyncResponse;
    };
  const run = async (device: Device, userId: string) => {
    device.state = (await syncData(device.state, `user:${userId}`, call(userId))).apply(device.state);
  };
  const invite = async (ownerId: string) => (await households.invite(ownerId)).code;
  return { store, households, account, call, run, requests, invite };
}

/** Bei wem die Arten des Geräts laut seinen Marken liegen (undefined: beim Konto selbst). */
const holders = (d: Device) => Object.fromEntries(DATA_KINDS.map((kind) => [kind, d.state.dataSync[kind].mark?.holder]));

describe("Abgleich über den Haushalt (V5.8 Teil 4a)", () => {
  it("teilt Plan, Vorrat und „Zusätzlich“ mit dem Server – dieselben Arten, die er beim Haushalt ablegt", () => {
    assert.deepEqual([...SHARED_KINDS], [...SERVER_SHARED_KINDS]);
  });

  it("schickt mit, dass die App Haushalte kennt, und je Art den Besitzer aus der letzten Antwort – von vorn ohne", async () => {
    const { run, account, requests } = await householdServer();
    const anna = await account("Anna");
    const phone = new Device({ settings: settings(), pantry: [post("reis", 500)] }, true);
    await run(phone, anna);
    assert.equal(requests[0]?.households, true);
    assert.equal(requests[0]?.kinds.pantry?.owner, undefined, "von vorn: ohne Besitzer");
    phone.change({ pantry: [post("reis", 300)] });
    await run(phone, anna);
    assert.equal(requests.at(-1)?.households, true);
    assert.equal(requests.at(-1)?.kinds.pantry?.owner, `user:${anna}`);
    assert.equal(requests.at(-1)?.kinds.settings?.owner, `user:${anna}`);
    assert.deepEqual(holders(phone), Object.fromEntries(DATA_KINDS.map((kind) => [kind, undefined])));
  });

  it("holt nach dem Anlegen und Beitreten („Mitnehmen“) Plan, Vorrat und „Zusätzlich“ vom Haushalt – auf alle Geräte", async () => {
    const { run, account, households, invite, store } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const annasPhone = new Device({ settings: settings({ people: 2 }), plan: monthPlan("2027-01-04"), pantry: [post("reis", 500, "2027-01-02")] }, true);
    const bensPhone = new Device({ settings: settings({ people: 4 }), pantry: [post("milch", 1000, "2027-01-01")] }, true);
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    const bensLaptop = new Device();
    await run(bensLaptop, ben);

    const home = await households.create(anna);
    const shared = householdOwner(home.id);
    await households.join(ben, await invite(anna), "bring");
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    await run(bensLaptop, ben);
    await run(annasPhone, anna);

    for (const d of [annasPhone, bensPhone, bensLaptop]) {
      assert.equal(d.state.plan?.startDate, "2027-01-04", "Annas Plan für alle");
      assert.deepEqual(data(d).pantry, [post("milch", 1000, "2027-01-01"), post("reis", 500, "2027-01-02")], "Vorrat von beiden");
      assert.deepEqual(holders(d), { ...Object.fromEntries(DATA_KINDS.map((kind) => [kind, undefined])), plan: shared, pantry: shared, extras: shared });
      assert.deepEqual(d.pending(), []);
    }
    // Die Einstellungen bleiben persönlich.
    assert.equal(annasPhone.state.settings.people, 2);
    assert.equal(bensPhone.state.settings.people, 4);
    assert.equal(bensLaptop.state.settings.people, 4);

    // Ben hakt am Laptop Reis ab und kocht Milch weg – Anna sieht beides, auch der Server hat es beim Haushalt.
    bensLaptop.change((s) => ({ shoppingChecked: ["0:reis"], pantry: s.pantry.filter((p) => p.ingredientId !== "milch") }));
    await run(bensLaptop, ben);
    await run(annasPhone, anna);
    assert.deepEqual(annasPhone.state.shoppingChecked, ["0:reis"]);
    assert.deepEqual(data(annasPhone).pantry, [post("reis", 500, "2027-01-02")]);
    assert.equal(await store.count(USER_DATA.pantry, shared), 1);
    assert.equal(await store.count(USER_DATA.pantry, `user:${ben}`), 0, "beim Konto liegt nichts mehr");
  });

  it("ersetzt beim Beitreten mit „Ersetzen“ die Planungsdaten des Geräts – auch was noch nicht abgeglichen war", async () => {
    const { run, account, households, invite, store } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const annasPhone = new Device({ settings: settings(), plan: monthPlan("2027-01-04"), pantry: [post("reis", 500, "2027-01-02")] }, true);
    await run(annasPhone, anna);
    await households.create(anna);
    // Ben hat einen eigenen Plan seit dem 28.12. (zwei Tage gegessen) und Vorrat; Nudeln und eine Änderung der
    // Einstellungen kommen erst nach dem letzten Abgleich dazu.
    const bensPhone = new Device(
      { settings: settings({ people: 4 }), plan: monthPlan("2026-12-28", "kaiserschmarrn"), eatenMeals: ["0:lunch", "1:dinner"], pantry: [post("hafer", 300, "2027-01-01")] },
      true,
    );
    await run(bensPhone, ben);
    bensPhone.change((s) => ({ pantry: [...s.pantry, post("nudeln", 500, "2027-01-02")], settings: { ...s.settings, people: 3 } }));

    await households.join(ben, await invite(anna), "replace");
    const before = bensPhone.state;
    await run(bensPhone, ben);

    assert.equal(bensPhone.state.plan?.startDate, "2027-01-04", "Annas Plan");
    assert.deepEqual(bensPhone.state.eatenMeals, [], "Bens Häkchen gehörten zu seinem Plan");
    assert.deepEqual(data(bensPhone).pantry, [post("reis", 500, "2027-01-02")], "kein Hafer, keine Nudeln");
    assert.deepEqual(bensPhone.pending(), []);
    assert.equal(bensPhone.state.settings.people, 3, "die eigene Änderung der Einstellungen geht ins Konto");
    assert.equal(await store.count(USER_DATA.pantry, `user:${ben}`), 0);
    // Die vergangenen Tage von Bens Plan bleiben in seinem Verlauf (store.tsx ruft dafür withPastDaysKept).
    const kept = withPastDaysKept(before, bensPhone.state, "2027-01-02");
    assert.ok(kept.planHistory["2026-12-28"]?.some((m) => m.recipeId === "kaiserschmarrn" && m.eaten));
    assert.ok(kept.planHistory["2026-12-29"]?.some((m) => m.recipeId === "linsen_dal" && m.eaten));
  });

  it("holt nach dem Gehen die Kopie aus dem Konto – danach gleicht das Gerät wieder nur mit dem Konto ab", async () => {
    const { run, account, households, invite } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const annasPhone = new Device({ settings: settings(), plan: monthPlan("2027-01-04"), pantry: [post("reis", 500, "2027-01-02")] }, true);
    await run(annasPhone, anna);
    await households.create(anna);
    const bensPhone = new Device({ settings: settings(), pantry: [post("milch", 1000, "2027-01-01")] }, true);
    await run(bensPhone, ben);
    await households.join(ben, await invite(anna), "bring");
    await run(bensPhone, ben);
    await run(annasPhone, anna);

    await households.leave(ben, { copy: true });
    await run(bensPhone, ben);
    assert.deepEqual(holders(bensPhone), Object.fromEntries(DATA_KINDS.map((kind) => [kind, undefined])));
    assert.equal(bensPhone.state.plan?.startDate, "2027-01-04", "die Kopie bringt den gemeinsamen Plan mit");
    assert.deepEqual(data(bensPhone).pantry, [post("milch", 1000, "2027-01-01"), post("reis", 500, "2027-01-02")]);

    // Ab jetzt getrennt: Annas Hafer kommt nicht mehr zu Ben, Bens leer gekochter Reis nicht zu Anna.
    annasPhone.change((s) => ({ pantry: [...s.pantry, post("hafer", 300, "2027-01-02")] }));
    bensPhone.change((s) => ({ pantry: s.pantry.filter((p) => p.ingredientId !== "reis") }));
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    await run(annasPhone, anna);
    assert.deepEqual(data(bensPhone).pantry, [post("milch", 1000, "2027-01-01")]);
    assert.deepEqual(data(annasPhone).pantry, [post("hafer", 300, "2027-01-02"), post("milch", 1000, "2027-01-01"), post("reis", 500, "2027-01-02")]);
  });

  it("holt nach dem Entfernen ebenso die Kopie aus dem Konto", async () => {
    const { run, account, households, invite } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const annasPhone = new Device({ settings: settings(), plan: monthPlan("2027-01-04") }, true);
    await run(annasPhone, anna);
    await households.create(anna);
    const bensPhone = new Device({ settings: settings() }, true);
    await run(bensPhone, ben);
    await households.join(ben, await invite(anna), "replace");
    await run(bensPhone, ben);
    bensPhone.change({ shoppingChecked: ["0:milch"] });
    await run(bensPhone, ben);

    await households.remove(anna, ben);
    await run(bensPhone, ben);
    assert.equal(bensPhone.state.dataSync.plan.mark?.holder, undefined);
    assert.equal(bensPhone.state.plan?.startDate, "2027-01-04");
    assert.deepEqual(bensPhone.state.shoppingChecked, ["0:milch"]);
    assert.deepEqual(bensPhone.pending(), []);
  });

  it("gleicht eine andere Art von vorn ab, wenn der Server für sie einen anderen Besitzer nennt – ohne etwas zu verlieren", async () => {
    const { run, account, store } = await householdServer();
    const anna = await account("Anna");
    const phone = new Device({ settings: settings({ people: 2 }), favoriteIds: ["shakshuka"] }, true);
    await run(phone, anna);
    // Eine Marke, die es so nicht geben dürfte: Einstellungen „beim Haushalt“. Dazu eine Änderung, die noch wartet.
    phone.state = { ...phone.state, dataSync: { ...phone.state.dataSync, settings: { ...phone.state.dataSync.settings, mark: { ...phone.state.dataSync.settings.mark!, holder: "household:fremd" } } } };
    phone.change((s) => ({ settings: { ...s.settings, people: 5 } }));
    await run(phone, anna);
    assert.equal(phone.state.settings.people, 5);
    assert.equal(phone.state.dataSync.settings.mark?.holder, undefined);
    assert.deepEqual(phone.pending(), []);
    const saved = await store.records(USER_DATA.settings, `user:${anna}`);
    assert.equal((saved[0]?.data as { people?: number } | undefined)?.people, 5, "die Änderung ist im Konto");
  });

  it("merkt sich, bei wem eine Art liegt, und liest nur brauchbare Angaben", () => {
    const d = new Device({ settings: settings() }, true);
    const mark = { owner: "user:1", rev: 3, at: "2027-01-02T10:00:00.000Z", db: "db-1" };
    const saved = {
      plan: { at: {}, pending: [], mark: { ...mark, holder: "household:h1" } },
      pantry: { at: {}, pending: [], mark: { ...mark, holder: 42 } },
      extras: { at: {}, pending: [], mark: { ...mark, holder: "" } },
      settings: { at: {}, pending: [], mark },
    };
    const sync = readDataSync(saved, d.state);
    assert.equal(sync.plan.mark?.holder, "household:h1");
    assert.equal(sync.pantry.mark?.holder, undefined);
    assert.equal(sync.extras.mark?.holder, undefined);
    assert.equal(sync.settings.mark?.holder, undefined);
    assert.equal(sync.pantry.mark?.rev, 3, "die Marke selbst bleibt");
  });
});

// Eigene und importierte Rezepte im gemeinsamen Plan (V5.8 Teil 4b): Sie reisen im Eintrag „plan“ mit wie die
// KI-Rezepte – ohne Foto –, damit alle im Haushalt jedes Gericht des Plans öffnen, kochen und einkaufen können.

/** Plan, der die Rezepte der Reihe nach je Tag zum Abendessen einplant. */
const planUsing = (startDate: string, ...recipeIds: string[]): MonthPlan => {
  const base = monthPlan(startDate);
  return { ...base, weeks: [{ ...base.weeks[0]!, meals: recipeIds.map((recipeId, day) => meal({ recipeId, day, mealType: "dinner" })) }] };
};
/** Die Rezepte, die im Eintrag „plan“ mitfahren. */
const sentRecipes = (d: SyncedData) => (recordsOf("plan", d).get("plan") as { recipes: Recipe[] }).recipes;
const ki = (id: string) => recipe({ id, ingredients: [{ ingredientId: "reis", amount: 80 }], source: { kind: "ki" } });
const planAt = (n: number) => new Date(n).toISOString();

describe("Eigene Rezepte im gemeinsamen Plan (V5.8 Teil 4b)", () => {
  it("schickt eigene und importierte Rezepte, die der Plan nutzt, im Eintrag „plan“ mit – ohne Foto, jedes einmal", () => {
    assert.equal(MAX_PLAN_RECIPES, SERVER_MAX_PLAN_RECIPES, "dieselbe Grenze wie im Server");
    const curry = withPhoto("eigen_curry", jpeg(1), { name: "Curry" });
    const soup = own("eigen_suppe", { media: { image: { uri: jpeg(2), server: SERVER_PATH }, videos: [{ platform: "youtube", url: "https://www.youtube.com/watch?v=abc", title: "Suppe" }] } });
    const reel = own("import_reel", {
      source: { kind: "import", url: "https://www.instagram.com/reel/abc/", platform: "instagram" },
      media: { image: { uri: "https://example.com/vorschau.jpg" } },
    });
    const d = new Device({
      settings: settings(),
      plan: planUsing("2027-01-04", "eigen_curry", "shakshuka", "import_reel", "ki_bowl", "eigen_suppe", "eigen_curry"),
      planRecipes: [ki("ki_bowl")],
      myRecipes: [own("eigen_ungenutzt"), soup, reel, curry],
    }).state;
    const sent = sentRecipes(d);
    assert.deepEqual(
      sent.map((r) => r.id),
      ["ki_bowl", "eigen_curry", "import_reel", "eigen_suppe"],
      "die Rezepte des Plans wie bisher, dann die eigenen in der Reihenfolge im Plan – ungenutzte nicht",
    );
    const { media: _curryPhoto, ...curryWithoutPhoto } = curry;
    assert.deepEqual(sent[1], curryWithoutPhoto, "sonst das ganze Rezept");
    assert.equal(sent[2]?.media, undefined, "auch ohne Vorschaubild aus dem Netz");
    assert.deepEqual(sent[3]?.media, { videos: soup.media!.videos }, "ohne Foto, auch mit Pfad im Bildspeicher – Videos bleiben");
    assert.deepEqual(uploadRecords("plan", d).skipped, [], "der Server nimmt den Plan an");
  });

  it("nimmt das eigene Rezept statt einer Kopie desselben Rezepts unter denen des Plans", () => {
    const d = new Device({
      settings: settings(),
      plan: planUsing("2027-01-04", "eigen_curry"),
      planRecipes: [own("eigen_curry", { name: "Alte Kopie" })],
      myRecipes: [own("eigen_curry", { name: "Curry" })],
    }).state;
    assert.deepEqual(
      sentRecipes(d).map((r) => r.name),
      ["Curry"],
    );
  });

  it("bleibt unter den Grenzen des Servers – ein eigenes Rezept, das nicht mehr passt, fährt nicht mit", () => {
    // Zwölf Rezepte mit je rund 90 KB (eigene dürfen bis 100 KB haben) passen nicht alle in 1 MB.
    const big = (i: number) => own(`eigen_gross_${i}`, { steps: ["x".repeat(90_000)] });
    const bigOnes = Array.from({ length: 12 }, (_, i) => big(i));
    const d = new Device({
      settings: settings(),
      plan: planUsing("2027-01-04", ...bigOnes.map((r) => r.id), "eigen_klein"),
      myRecipes: [...bigOnes, own("eigen_klein")],
    }).state;
    const record = recordsOf("plan", d).get("plan");
    assert.ok(JSON.stringify(record).length <= MAX_JSON.plan);
    const ids = sentRecipes(d).map((r) => r.id);
    assert.ok(ids.length < 13 && ids.includes("eigen_gross_0"), "so viele, wie passen");
    assert.ok(ids.includes("eigen_klein"), "ein kleineres danach passt noch");
    assert.deepEqual(uploadRecords("plan", d).skipped, []);
    // Was der Server nicht als eigenes Rezept annähme (hier über 300 Zutaten), fährt auch im Plan nicht mit.
    const huge = own("eigen_riesig", { ingredients: Array.from({ length: 301 }, () => ({ ingredientId: "reis", amount: 1 })) });
    const withHuge = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_riesig", "eigen_klein"), myRecipes: [huge, own("eigen_klein")] }).state;
    assert.deepEqual(sentRecipes(withHuge).map((r) => r.id), ["eigen_klein"]);
    // Höchstens MAX_PLAN_RECIPES Rezepte: Die des Plans gehen vor.
    const many = new Device({
      settings: settings(),
      plan: planUsing("2027-01-04", "eigen_a", "eigen_b", "eigen_c"),
      planRecipes: Array.from({ length: MAX_PLAN_RECIPES - 2 }, (_, i) => ki(`ki_${i}`)),
      myRecipes: [own("eigen_a"), own("eigen_b"), own("eigen_c")],
    }).state;
    assert.equal(sentRecipes(many).length, MAX_PLAN_RECIPES);
    assert.deepEqual(sentRecipes(many).slice(-2).map((r) => r.id), ["eigen_a", "eigen_b"]);
  });

  it("merkt den Plan, wenn sich ein eigenes Rezept ändert, das er nutzt – ein anderes Rezept oder ein neues Foto nicht", () => {
    const d = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry"), myRecipes: [own("eigen_curry"), own("eigen_ungenutzt")] }, true);
    const edit = (id: string, patch: Partial<Recipe>) => (s: SyncedState) => ({ myRecipes: s.myRecipes.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
    d.change(edit("eigen_ungenutzt", { name: "Neu" }), 1000);
    assert.deepEqual(d.pending(), ["eigen_ungenutzt"]);
    d.change(edit("eigen_curry", { media: { image: { uri: jpeg(3) } } }), 2000);
    assert.deepEqual(d.pending(), ["eigen_curry", "eigen_ungenutzt"], "das Foto fährt nicht mit");
    d.change(edit("eigen_curry", { steps: ["Anders kochen"] }), 3000);
    assert.deepEqual(d.pending(), ["eigen_curry", "eigen_ungenutzt", "plan"]);
    assert.equal(d.state.dataSync.plan.at.plan, 3000);
    assert.deepEqual(sentRecipes(d.state)[0]?.steps, ["Anders kochen"]);
  });

  it("nimmt fremde Rezepte des Plans zu den Rezepten des Plans – eigene nicht, auch keine gelöschten", () => {
    const phone = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry"), myRecipes: [own("eigen_curry")] }, true);
    phone.change((s) => ({ myRecipes: [...s.myRecipes, own("eigen_weg")] }), 1000);
    phone.change((s) => ({ myRecipes: s.myRecipes.filter((r) => r.id !== "eigen_weg") }), 2000);
    const received = {
      plan: planUsing("2027-01-04", "eigen_curry", "eigen_von_ben", "ki_bowl", "eigen_weg"),
      recipes: [own("eigen_curry", { name: "Kopie" }), own("eigen_von_ben", { name: "Bens Salat" }), ki("ki_bowl"), own("eigen_weg")],
    };
    const next = applyRemote(phone.state, "plan", [{ id: "plan", updatedAt: planAt(5000), data: received }]);
    assert.deepEqual(
      next.planRecipes.map((r) => r.id),
      ["eigen_von_ben", "ki_bowl"],
    );
    assert.deepEqual(
      userRecipeList(next).map((r) => `${r.id}: ${r.name}`),
      ["eigen_curry: Rezept eigen_curry", "eigen_von_ben: Bens Salat", "ki_bowl: ki_bowl"],
      "das eigene Rezept gilt, nicht die Kopie",
    );
  });

  it("nimmt für jedes Rezept die eigene Fassung vor der gespeicherten vor der des Plans – jedes einmal", () => {
    const list = userRecipeList({
      myRecipes: [own("eigen_a", { name: "Meins" })],
      savedRecipes: [own(COMMUNITY, { name: "Gespeichert" })],
      planRecipes: [own("eigen_a", { name: "Kopie" }), own(COMMUNITY, { name: "Kopie" }), ki("ki_x")],
    });
    assert.deepEqual(
      list.map((r) => `${r.id}: ${r.name}`),
      ["eigen_a: Meins", `${COMMUNITY}: Gespeichert`, "ki_x: ki_x"],
    );
  });

  it("übernimmt Rezepte des Plans nur mit allem, was die Ansichten brauchen", () => {
    const base = new Device({ settings: settings(), plan: monthPlan("2027-01-04") }, true).state;
    const { source: _source, ...withoutSource } = own("eigen_ohne_quelle");
    const received = {
      plan: planUsing("2027-01-04", "eigen_ohne_quelle", "eigen_mit_pfad", "kaputt", "eigen_ohne_listen"),
      recipes: [
        withoutSource,
        own("eigen_mit_pfad", { media: { image: { uri: GALLERY_PATH, server: SERVER_PATH } } }),
        { id: "kaputt", name: "Kaputt" },
        { ...own("eigen_ohne_listen"), steps: undefined, tags: undefined },
      ],
    };
    const next = applyRemote(base, "plan", [{ id: "plan", updatedAt: planAt(5000), data: received }]);
    assert.deepEqual(
      next.planRecipes.map((r) => r.id),
      ["eigen_mit_pfad", "eigen_ohne_listen"],
    );
    assert.deepEqual(next.planRecipes[0]?.media?.image, { uri: GALLERY_PATH }, "den Pfad eines fremden Geräts gibt es hier nicht");
    assert.deepEqual(next.planRecipes[1]?.steps, []);
  });

  it("schickt den Plan noch einmal, wenn ihm ein eigenes Rezept fehlt – eine andere Fassung oder ein gelöschtes nicht", () => {
    const mine = own("eigen_curry", { name: "Curry" });
    const phone = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry"), myRecipes: [mine] }, true);
    const plan = planUsing("2027-01-04", "eigen_curry", "shakshuka");
    const receive = (recipes: unknown[]) => applyRemote(phone.state, "plan", [{ id: "plan", updatedAt: planAt(5000), data: { plan, recipes } }]);
    // Dieselbe Fassung mit anderer Reihenfolge der Felder: nichts zu tun.
    const same = receive([Object.fromEntries(Object.entries(mine).reverse())]);
    assert.deepEqual(same.dataSync.plan.pending, []);
    assert.equal(same.dataSync.plan.at.plan, 5000);
    // Ohne das Rezept (etwa von einer App vor Teil 4b hochgeladen): noch einmal hoch, eine Millisekunde neuer.
    const missing = receive([]);
    assert.deepEqual(missing.plan?.weeks[0]?.meals.map((m) => m.recipeId), ["eigen_curry", "shakshuka"], "der Plan vom Server gilt");
    assert.deepEqual(missing.dataSync.plan.pending, ["plan"]);
    assert.equal(missing.dataSync.plan.at.plan, 5001);
    assert.deepEqual(sentRecipes(missing).map((r) => r.name), ["Curry"]);
    // Eine andere Fassung oder ein gelöschtes eigenes Rezept nicht: Das könnte dasselbe Rezept in einem zweiten Konto
    // sein (Daten eines Geräts in ein anderes Konto übernommen) – dann lüden beide immer wieder hoch.
    assert.deepEqual(receive([{ ...mine, name: "Alt" }]).dataSync.plan.pending, []);
    phone.change((s) => ({ myRecipes: [...s.myRecipes, own("eigen_weg")] }), 1000);
    phone.change((s) => ({ myRecipes: s.myRecipes.filter((r) => r.id !== "eigen_weg") }), 2000);
    assert.deepEqual(receive([mine, own("eigen_weg")]).dataSync.plan.pending, []);
  });

  it("ersetzt die Kopie eines eigenen Rezepts unter denen des Plans, sobald das Rezept selbst ankommt (neues Gerät)", () => {
    const laptop = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry"), planRecipes: [own("eigen_curry", { name: "Kopie" }), ki("ki_bowl")] }, true);
    const next = applyRemote(laptop.state, "recipes", [{ id: "eigen_curry", updatedAt: planAt(5000), data: { recipe: own("eigen_curry", { name: "Curry" }) } }]);
    assert.deepEqual(
      next.planRecipes.map((r) => r.id),
      ["ki_bowl"],
    );
    assert.deepEqual(
      next.myRecipes.map((r) => r.name),
      ["Curry"],
    );
  });

  it("zeigt Annas eigenes Rezept im gemeinsamen Plan auch bei Ben – mit jeder Änderung, ohne Foto, auf Annas Geräten ohne Kopie", async () => {
    const { run, account, households, invite } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const curry = withPhoto("eigen_curry", jpeg(1), { name: "Annas Curry" });
    const annasPhone = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry", "shakshuka"), myRecipes: [curry] }, true);
    await run(annasPhone, anna);
    await households.create(anna);
    const bensPhone = new Device({ settings: settings() }, true);
    await run(bensPhone, ben);
    await households.join(ben, await invite(anna), "replace");
    await run(annasPhone, anna);
    await run(bensPhone, ben);

    // Bei Ben im Plan, im Rezept, beim Kochen und für die Einkaufsliste – über die Rezepte der App (store.tsx).
    const bens = () => userRecipeList(bensPhone.state).find((r) => r.id === "eigen_curry");
    assert.equal(bens()?.name, "Annas Curry");
    assert.deepEqual(bens()?.ingredients, curry.ingredients);
    assert.equal(bens()?.media, undefined, "ohne Annas Foto");
    assert.deepEqual(bensPhone.state.myRecipes, [], "es bleibt Annas Rezept");

    // Anna ändert das Rezept – Ben bekommt die neue Fassung.
    annasPhone.change((s) => ({ myRecipes: s.myRecipes.map((r) => ({ ...r, steps: ["Zwiebeln anbraten", "Köcheln lassen"] })) }));
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    assert.deepEqual(bens()?.steps, ["Zwiebeln anbraten", "Köcheln lassen"]);

    // Ben ändert den Plan – Annas Rezept fährt mit; bei Anna bleibt es ihr eigenes, und niemand lädt immer wieder hoch.
    bensPhone.change({ plan: planUsing("2027-01-04", "eigen_curry", "linsen_dal") });
    await run(bensPhone, ben);
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    assert.deepEqual(annasPhone.state.plan?.weeks[0]?.meals.map((m) => m.recipeId), ["eigen_curry", "linsen_dal"]);
    assert.deepEqual(annasPhone.state.planRecipes, []);
    assert.equal(photoUri(findOwn(annasPhone, "eigen_curry")), jpeg(1), "Annas Foto bleibt bei ihr");
    assert.deepEqual(annasPhone.pending(), []);
    assert.deepEqual(bensPhone.pending(), []);
    assert.deepEqual(bens()?.steps, ["Zwiebeln anbraten", "Köcheln lassen"]);

    // Annas Laptop kommt dazu: Das Rezept gehört zu ihren eigenen, nicht zu denen des Plans.
    const annasLaptop = new Device();
    await run(annasLaptop, anna);
    assert.deepEqual(annasLaptop.state.planRecipes, []);
    assert.equal(findOwn(annasLaptop, "eigen_curry")?.name, "Annas Curry");
    assert.deepEqual(annasLaptop.pending(), []);

    // Anna löscht das Rezept – dann fehlt es auch bei Ben.
    annasPhone.change({ myRecipes: [] });
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    assert.equal(bens(), undefined);
  });

  it("bringt ein eigenes Rezept in einen gemeinsamen Plan, den eine ältere App ohne das Rezept hochgeladen hat", async () => {
    const { run, call, account, households, invite } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    const annasPhone = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_curry"), myRecipes: [own("eigen_curry", { name: "Annas Curry" })] }, true);
    await run(annasPhone, anna);
    await households.create(anna);
    await run(annasPhone, anna);
    const bensPhone = new Device({ settings: settings() }, true);
    await run(bensPhone, ben);
    await households.join(ben, await invite(anna), "replace");
    await run(bensPhone, ben);

    // Eine App von vor Teil 4b (etwa Annas zweites Gerät) lädt den Plan ohne das Rezept hoch.
    const mark = annasPhone.state.dataSync.plan.mark!;
    await call(anna)({
      database: mark.db ?? undefined,
      households: true,
      kinds: { plan: { since: mark.rev, owner: mark.holder ?? mark.owner, changes: [{ id: "plan", updatedAt: new Date(Date.now() + 60_000).toISOString(), data: { plan: annasPhone.state.plan, recipes: [] } }] } },
    });
    await run(bensPhone, ben);
    assert.equal(userRecipeList(bensPhone.state).find((r) => r.id === "eigen_curry"), undefined, "so weit der alte Stand");

    await run(annasPhone, anna);
    assert.deepEqual(annasPhone.pending(), ["plan"], "Annas Handy merkt, dass ihr Rezept fehlt");
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    assert.equal(userRecipeList(bensPhone.state).find((r) => r.id === "eigen_curry")?.name, "Annas Curry");
    assert.deepEqual(annasPhone.pending(), []);
    await run(annasPhone, anna);
    assert.deepEqual(annasPhone.pending(), [], "danach ist Ruhe");
  });

  it("lädt auf dem zweiten Gerät nichts unnötig hoch, wenn das erste ein Rezept des Plans geändert oder gelöscht hat", async () => {
    const { run, account, households } = await householdServer();
    const anna = await account("Anna");
    const annasPhone = new Device(
      { settings: settings(), plan: planUsing("2027-01-04", "eigen_curry", "eigen_suppe"), myRecipes: [own("eigen_curry"), own("eigen_suppe")] },
      true,
    );
    await run(annasPhone, anna);
    await households.create(anna);
    await run(annasPhone, anna);
    const annasLaptop = new Device();
    await run(annasLaptop, anna);
    assert.deepEqual(annasLaptop.pending(), []);

    annasPhone.change((s) => ({ myRecipes: s.myRecipes.map((r) => (r.id === "eigen_curry" ? { ...r, steps: ["Neu"] } : r)).filter((r) => r.id !== "eigen_suppe") }));
    await run(annasPhone, anna);
    await run(annasLaptop, anna);
    assert.deepEqual(findOwn(annasLaptop, "eigen_curry")?.steps, ["Neu"]);
    assert.equal(findOwn(annasLaptop, "eigen_suppe"), undefined);
    assert.deepEqual(annasLaptop.state.planRecipes, []);
    assert.deepEqual(annasLaptop.pending(), [], "Plan und Rezepte kamen zusammen an – nichts hochzuladen");
  });

  it("lädt nicht immer wieder hoch, wenn zwei Konten im Haushalt dasselbe Rezept verschieden führen", async () => {
    const { run, account, households, invite } = await householdServer();
    const anna = await account("Anna");
    const ben = await account("Ben");
    // Dieselbe Rezept-ID in zwei Konten – etwa weil ein Gerät seine Daten beim Anmelden in ein anderes Konto mitnahm.
    const annasPhone = new Device({ settings: settings(), plan: planUsing("2027-01-04", "eigen_gleich"), myRecipes: [own("eigen_gleich", { name: "Annas Fassung" })] }, true);
    const bensPhone = new Device({ settings: settings(), myRecipes: [own("eigen_gleich", { name: "Bens Fassung" })] }, true);
    await run(annasPhone, anna);
    await run(bensPhone, ben);
    await households.create(anna);
    await households.join(ben, await invite(anna), "replace");
    for (let i = 0; i < 4; i++) {
      await run(annasPhone, anna);
      await run(bensPhone, ben);
    }
    bensPhone.change({ plan: planUsing("2027-01-04", "eigen_gleich", "linsen_dal") });
    for (let i = 0; i < 4; i++) {
      await run(bensPhone, ben);
      await run(annasPhone, anna);
    }
    assert.deepEqual(annasPhone.pending(), []);
    assert.deepEqual(bensPhone.pending(), []);
    assert.equal(userRecipeList(annasPhone.state).find((r) => r.id === "eigen_gleich")?.name, "Annas Fassung", "jede:r sieht die eigene");
    assert.equal(userRecipeList(bensPhone.state).find((r) => r.id === "eigen_gleich")?.name, "Bens Fassung");
  });
});
