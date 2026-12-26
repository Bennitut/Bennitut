import { newDb } from "pg-mem";
import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp } from "../src/app.js";
import { INGREDIENTS } from "../src/data/ingredients.js";
import { openSqlite, postgresFromPool, type Db, type PgPoolLike } from "../src/storage/db.js";
import { migrate } from "../src/storage/migrations.js";
import { MemoryImageStore, imageKeyOf, type StoredImage } from "../src/storage/images.js";
import { SyncFullError, SyncStore, type SyncRecord } from "../src/storage/sync.js";
import { MAX_IMAGE_URI, USER_DATA, UserDataSyncBody, exportUserData, removeSyncedData, syncUserData, type UserDataSyncResponse } from "../src/sync/userData.js";

// Abgleich von Einstellungen, Plan mit Häkchen und Vorrat (Vorrang 1, 9.2 Teil 4), eigenen Rezepten mit Fotos,
// Favoriten und Rezepttexten (Teil 5) zwischen den Geräten eines Kontos.

const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});
const db = openSqlite(":memory:");
const app = createApp({ db, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
const store = new SyncStore(db);

const headers = (token?: string) => ({ "Content-Type": "application/json", "X-Device-Id": "device-aaaaaaaa", ...(token ? { Authorization: `Bearer ${token}` } : {}) });
/**
 * Anmelden und dem Abgleich zustimmen: Ohne Einwilligung des Kontos nimmt der Server nichts an (V0.2 Teil 3c, geprüft
 * in consents.test.ts).
 */
const loginAndConsent = async (server: ReturnType<typeof createApp>, name: string) => {
  const login = (await (await server.request("/api/auth/dev", { method: "POST", body: JSON.stringify({ name }), headers: headers() })).json()) as { token: string; user: { id: string } };
  const consent = await server.request("/api/consents/sync", { method: "PUT", body: JSON.stringify({ version: 1 }), headers: headers(login.token) });
  expect(consent.status).toBe(200);
  return login;
};
const devLogin = (name: string) => loginAndConsent(app, name);
const call = (body: unknown, token?: string) => app.request("/api/sync", { method: "POST", body: JSON.stringify(body), headers: headers(token) });
const sync = async (body: unknown, token: string) => {
  const res = await call(body, token);
  expect(res.status).toBe(200);
  return (await res.json()) as UserDataSyncResponse;
};

/** Zeitpunkte am 27.11.2026 um 8:<n> Uhr (UTC). */
const T = (n: number) => new Date(Date.UTC(2026, 10, 27, 8, n)).toISOString();
const EPOCH = new Date(0).toISOString();
const planData = (startDate: string, recipeName = "Shakshuka") => ({
  plan: { startDate, weeks: [{ startDay: 0, days: 7, meals: [{ day: 0, mealType: "lunch", recipeId: "shakshuka", recipeName }], shoppingList: [] }] },
  recipes: [],
});
const ids = (records: SyncRecord[] | undefined) => (records ?? []).map((r) => r.id).sort();
const nothingSince = (rev: { settings?: number; plan?: number; pantry?: number } = {}) => ({
  kinds: { settings: { since: rev.settings ?? 0 }, plan: { since: rev.plan ?? 0 }, pantry: { since: rev.pantry ?? 0 } },
});

describe("Abgleich von Einstellungen, Plan und Vorrat (/api/sync)", () => {
  it("bringt alles auf ein zweites Gerät, Häkchen und Vorrat wandern in beide Richtungen", async () => {
    const { token, user } = await devLogin("Benjamin");
    const a = await sync(
      {
        kinds: {
          settings: { since: 0, changes: [{ id: "settings", updatedAt: T(1), data: { onboarded: true, diet: "vegan", allergens: ["nuesse"] } }] },
          plan: {
            since: 0,
            changes: [
              { id: "plan", updatedAt: T(1), data: planData("2026-11-27") },
              { id: "c:2026-11-27:0:reis", updatedAt: T(2), data: {} },
              { id: "e:2026-11-27:0:lunch", updatedAt: T(2), data: {} },
            ],
          },
          pantry: { since: 0, changes: [{ id: "reis@2026-11-27", updatedAt: T(2), data: { amount: 500 } }] },
        },
      },
      token,
    );
    expect(a.owner).toBe(`user:${user.id}`);
    expect(a.kinds.settings).toEqual({ rev: 1, changes: [], more: false });
    expect(a.kinds.plan?.rev).toBe(3);

    // Zweites Gerät (oder Browserdaten gelöscht): bekommt alles.
    const b = await sync(nothingSince(), token);
    expect(b.kinds.settings?.changes).toEqual([{ id: "settings", updatedAt: T(1), data: { onboarded: true, diet: "vegan", allergens: ["nuesse"] } }]);
    expect(ids(b.kinds.plan?.changes)).toEqual(["c:2026-11-27:0:reis", "e:2026-11-27:0:lunch", "plan"]);
    expect(b.kinds.pantry?.changes).toEqual([{ id: "reis@2026-11-27", updatedAt: T(2), data: { amount: 500 } }]);

    // Gerät B hakt den Reis wieder ab und kocht 200 g; Gerät A bekommt genau das.
    await sync(
      {
        kinds: {
          plan: { since: b.kinds.plan!.rev, changes: [{ id: "c:2026-11-27:0:reis", updatedAt: T(5), data: null }] },
          pantry: { since: b.kinds.pantry!.rev, changes: [{ id: "reis@2026-11-27", updatedAt: T(5), data: { amount: 300 } }] },
        },
      },
      token,
    );
    const a2 = await sync(nothingSince({ settings: a.kinds.settings!.rev, plan: a.kinds.plan!.rev, pantry: a.kinds.pantry!.rev }), token);
    expect(a2.kinds.settings?.changes).toEqual([]);
    expect(a2.kinds.plan?.changes).toEqual([{ id: "c:2026-11-27:0:reis", updatedAt: T(5), data: null }]);
    expect(a2.kinds.pantry?.changes).toEqual([{ id: "reis@2026-11-27", updatedAt: T(5), data: { amount: 300 } }]);

    // Eine ältere Fassung von Gerät A gewinnt nicht; A bekommt die neuere zurück.
    const stale = await sync({ kinds: { pantry: { since: a2.kinds.pantry!.rev, changes: [{ id: "reis@2026-11-27", updatedAt: T(3), data: { amount: 450 } }] } } }, token);
    expect(stale.kinds.pantry?.changes).toEqual([{ id: "reis@2026-11-27", updatedAt: T(5), data: { amount: 300 } }]);
  });

  it("räumt Häkchen eines abgelösten Plans weg, auch wenn ein Gerät sie später noch schickt", async () => {
    const { token } = await devLogin("Neuer Monat");
    await sync(
      {
        kinds: {
          plan: {
            since: 0,
            changes: [
              { id: "plan", updatedAt: T(1), data: planData("2026-11-01") },
              { id: "c:2026-11-01:3:milch", updatedAt: T(2), data: {} },
              { id: "b:2026-11-01:3:milch", updatedAt: T(2), data: {} },
            ],
          },
        },
      },
      token,
    );
    // Neuer Plan ab dem 27.11. mit einem Häkchen – die des alten Plans verschwinden.
    const next = await sync(
      { kinds: { plan: { since: 3, changes: [{ id: "c:2026-11-27:0:reis", updatedAt: T(11), data: {} }, { id: "plan", updatedAt: T(10), data: planData("2026-11-27") }] } } },
      token,
    );
    expect(next.kinds.plan?.changes).toEqual([]);
    expect(ids((await sync(nothingSince(), token)).kinds.plan?.changes)).toEqual(["c:2026-11-27:0:reis", "plan"]);
    // Ein Gerät, das noch den alten Plan hat, hakt dort etwas ab: Der Server behält es nicht und schickt den neuen Plan.
    const lagging = await sync({ kinds: { plan: { since: 3, changes: [{ id: "c:2026-11-01:3:eier", updatedAt: T(20), data: {} }] } } }, token);
    expect(ids(lagging.kinds.plan?.changes)).toEqual(["c:2026-11-27:0:reis", "plan"]);
    expect(ids((await sync(nothingSince(), token)).kinds.plan?.changes)).toEqual(["c:2026-11-27:0:reis", "plan"]);
  });

  it("nimmt bei gleichem Zeitpunkt die Fassung des Servers – so übernimmt jedes weitere Gerät den Stand des ersten", async () => {
    const { token } = await devLogin("Zwei Geräte");
    // Was die Geräte vor dem Abgleich hatten, trägt den Zeitpunkt 0.
    const first = await sync({ kinds: { settings: { since: 0, changes: [{ id: "settings", updatedAt: EPOCH, data: { onboarded: true, people: 2 } }] } } }, token);
    expect(first.kinds.settings?.changes).toEqual([]);
    const second = await sync({ kinds: { settings: { since: 0, changes: [{ id: "settings", updatedAt: EPOCH, data: { onboarded: true, people: 4 } }] } } }, token);
    expect(second.kinds.settings?.changes).toEqual([{ id: "settings", updatedAt: EPOCH, data: { onboarded: true, people: 2 } }]);
    // Derselbe Inhalt kommt nicht noch einmal zurück.
    const same = await sync({ kinds: { settings: { since: second.kinds.settings!.rev, changes: [{ id: "settings", updatedAt: EPOCH, data: { onboarded: true, people: 2 } }] } } }, token);
    expect(same.kinds.settings?.changes).toEqual([]);
  });

  it("nur mit Konto: ohne Anmeldung und mit abgelaufener Sitzung 401", async () => {
    const without = await call(nothingSince());
    expect(without.status).toBe(401);
    expect(await without.json()).toEqual({ error: "auth_unauthorized" });
    const expired = await call(nothingSince(), "abgelaufen");
    expect(expired.status).toBe(401);
    expect(await expired.json()).toEqual({ error: "auth_invalid_token" });
  });

  it("lehnt Ungültiges ab", async () => {
    const { token } = await devLogin("Prüfung");
    const bad = async (kinds: unknown) => (await call({ kinds }, token)).status;
    const one = (id: string, data: unknown, updatedAt = T(1)) => ({ since: 0, changes: [{ id, updatedAt, data }] });
    expect(await bad({ settings: one("profil", { onboarded: true }) })).toBe(400);
    expect(await bad({ settings: one("settings", [1, 2]) })).toBe(400);
    expect(await bad({ settings: one("settings", { notes: "x".repeat(20_001) }) })).toBe(400);
    expect(await bad({ settings: one("settings", { onboarded: true }, "irgendwann") })).toBe(400);
    expect(await bad({ settings: { since: 0, changes: [{ id: "settings", updatedAt: T(1) }] } })).toBe(400); // Inhalt fehlt
    expect(await bad({ plan: one("plan", { plan: { weeks: [] }, recipes: [] }) })).toBe(400);
    expect(await bad({ plan: one("e:2026-11-27:0:brunch", {}) })).toBe(400);
    expect(await bad({ plan: one("c:27.11.2026:0:reis", {}) })).toBe(400);
    expect(await bad({ pantry: one("reis", { amount: 1 }) })).toBe(400);
    expect(await bad({ pantry: one("Reis@2026-11-27", { amount: 1 }) })).toBe(400);
    expect(await bad({ pantry: one("reis@2026-11-27", { amount: -1 }) })).toBe(400);
    expect(await bad({ pantry: { since: 2 ** 31 } })).toBe(400);
    // Löschmarken brauchen keinen Inhalt; Felder, die eine neuere App mitschickt, bleiben erhalten.
    expect(await bad({ pantry: one("reis@2026-11-27", null), settings: one("settings", { onboarded: true, neuesFeld: 1 }) })).toBe(200);
  });

  it("übergeht Arten, die er nicht kennt (neuere App), und gleicht die übrigen ab", async () => {
    const { token, user } = await devLogin("Neuere App");
    // Eine App von morgen schickt zusätzlich „orders“ und „shoppingNotes“ – vorher lehnte der Server alles mit 400 ab.
    const first = await sync(
      {
        kinds: {
          pantry: { since: 0, changes: [{ id: "reis@2026-11-27", updatedAt: T(1), data: { amount: 500 } }] },
          orders: { since: 0, changes: [{ id: "bestellung-1", updatedAt: T(1), data: { items: 3 } }] },
          shoppingNotes: { since: 0 },
        },
      },
      token,
    );
    expect(Object.keys(first.kinds)).toEqual(["pantry"]);
    expect(first.kinds.pantry).toEqual({ rev: 1, changes: [], more: false });
    // Gespeichert ist nur der Vorrat; was zu den unbekannten Arten kam, landet nirgends.
    expect(ids((await sync(nothingSince(), token)).kinds.pantry?.changes)).toEqual(["reis@2026-11-27"]);
    expect(await db.all("SELECT DISTINCT kind FROM sync_records WHERE owner = ?", [`user:${user.id}`])).toEqual([{ kind: "pantry" }]);
    // Nur Unbekanntes: eine gültige Antwort ohne Arten.
    expect((await sync({ kinds: { orders: { since: 0 } } }, token)).kinds).toEqual({});
    // Bekannte Arten prüft er weiter genau.
    expect((await call({ kinds: { orders: { since: 0 }, pantry: { since: 0, changes: [{ id: "reis", updatedAt: T(2), data: { amount: 1 } }] } } }, token)).status).toBe(400);
  });

  it("nennt die Kennung der Datenbank; mit einer anderen übernimmt der Server nichts und sagt reset", async () => {
    const { token } = await devLogin("Umzug");
    const first = await sync({ kinds: { pantry: { since: 0, changes: [{ id: "reis@2026-11-27", updatedAt: T(1), data: { amount: 500 } }] } } }, token);
    expect(first.database).toBe(await store.databaseId());
    expect(first).not.toHaveProperty("reset");
    const pantry = { since: first.kinds.pantry!.rev, changes: [{ id: "milch@2026-11-27", updatedAt: T(2), data: { amount: 1000 } }] };
    const reset = await sync({ database: "11111111-2222-4333-8444-555555555555", kinds: { pantry } }, token);
    expect(reset).toEqual({ owner: first.owner, database: first.database, reset: true, kinds: {} });
    expect(ids((await sync(nothingSince(), token)).kinds.pantry?.changes)).toEqual(["reis@2026-11-27"]);
    // Mit der richtigen Kennung wie bisher.
    const same = await sync({ database: first.database, kinds: { pantry } }, token);
    expect(same.kinds.pantry).toEqual({ rev: 2, changes: [], more: false });
    expect((await call({ database: "x".repeat(101), kinds: {} }, token)).status).toBe(400);
  });

  it("gehört zu „Meine Daten exportieren“ und verschwindet mit dem Konto", async () => {
    const { token, user } = await devLogin("Export");
    await sync(
      {
        kinds: {
          settings: { since: 0, changes: [{ id: "settings", updatedAt: T(1), data: { onboarded: true, people: 3 } }] },
          plan: {
            since: 0,
            changes: [
              { id: "plan", updatedAt: T(1), data: planData("2026-11-27") },
              { id: "e:2026-11-27:0:lunch", updatedAt: T(2), data: {} },
              { id: "c:2026-11-27:1:reis", updatedAt: T(2), data: {} },
              { id: "b:2026-11-27:1:reis", updatedAt: T(2), data: {} },
              { id: "c:2026-11-27:1:milch", updatedAt: T(3), data: null },
            ],
          },
          pantry: { since: 0, changes: [{ id: "reis@2026-11-27", updatedAt: T(2), data: { amount: 1000 } }, { id: "milch@2026-11-20", updatedAt: T(3), data: null }] },
        },
      },
      token,
    );
    const exported = (await (await app.request("/api/auth/export", { headers: headers(token) })).json()) as Record<string, unknown>;
    expect(exported.settings).toEqual({ onboarded: true, people: 3 });
    expect(exported.plan).toMatchObject({ plan: { startDate: "2026-11-27" }, recipes: [], eaten: ["0:lunch"], checked: ["1:reis"], booked: ["1:reis"] });
    expect(exported.pantry).toEqual([{ ingredientId: "reis", addedAt: "2026-11-27", amount: 1000 }]);

    expect((await app.request("/api/auth/me", { method: "DELETE", body: "{}", headers: headers(token) })).status).toBe(204);
    for (const kind of [USER_DATA.settings, USER_DATA.plan, USER_DATA.pantry]) expect(await store.count(kind, `user:${user.id}`)).toBe(0);
  });

  it("hat eine Grenze pro Konto", async () => {
    const { token } = await devLogin("Großer Vorrat");
    const posts = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: `reis@${new Date(Date.UTC(2000, 0, 1 + from + i)).toISOString().slice(0, 10)}`, updatedAt: T(1), data: { amount: 1 } }));
    expect((await call({ kinds: { pantry: { since: 0, changes: posts(0, 5000) } } }, token)).status).toBe(200);
    const full = await call({ kinds: { pantry: { since: 0, changes: posts(5000, 1) } } }, token);
    expect(full.status).toBe(413);
    expect(await full.json()).toEqual({ error: "sync_full" });
  });
});

// --------------------------------------------------------------------------------------------------------------
// Verlauf vergangener Plan-Tage (V4.1 Teil 3)
// --------------------------------------------------------------------------------------------------------------

/** Ein vergangener Plan-Tag, wie ihn die App schickt (app/src/lib/planHistory.ts): je Mahlzeit, was geplant und gegessen war. */
const pastDay = (recipeName = "Shakshuka", eaten = true) => ({
  meals: [
    { mealType: "lunch", recipeId: "shakshuka", recipeName, portions: 2, kcalPerPortion: 540, eaten },
    { mealType: "dinner", recipeId: "linsen_dal", recipeName: "Linsen-Dal", portions: 2, kcalPerPortion: 610, eaten: false },
  ],
});

describe("Abgleich des Verlaufs vergangener Plan-Tage (/api/sync)", () => {
  it("bringt den Verlauf auf ein zweites Gerät, je Tag ein Eintrag, und die neuere Fassung eines Tages gewinnt", async () => {
    const { token } = await devLogin("Verlauf");
    const first = await sync(
      {
        kinds: {
          history: {
            since: 0,
            changes: [
              { id: "2026-12-07", updatedAt: T(1), data: pastDay() },
              { id: "2026-12-08", updatedAt: T(1), data: pastDay("Shakshuka", false) },
            ],
          },
        },
      },
      token,
    );
    expect(first.kinds.history).toEqual({ rev: 2, changes: [], more: false });
    // Zweites Gerät (oder Browserdaten gelöscht): bekommt beide Tage.
    const second = await sync({ kinds: { history: { since: 0 } } }, token);
    expect(ids(second.kinds.history?.changes)).toEqual(["2026-12-07", "2026-12-08"]);
    expect(second.kinds.history?.changes.find((r) => r.id === "2026-12-08")?.data).toEqual(pastDay("Shakshuka", false));
    // Dort ist das Mittagessen am 8. doch gegessen – das erste Gerät bekommt genau diesen Tag.
    await sync({ kinds: { history: { since: second.kinds.history!.rev, changes: [{ id: "2026-12-08", updatedAt: T(5), data: pastDay() }] } } }, token);
    const again = await sync({ kinds: { history: { since: first.kinds.history!.rev } } }, token);
    expect(again.kinds.history?.changes).toEqual([{ id: "2026-12-08", updatedAt: T(5), data: pastDay() }]);
  });

  it("hat Platz für mehr als 100 Jahre – ein Eintrag je Tag", () => {
    expect(USER_DATA.history.maxRecords).toBeGreaterThanOrEqual(366 * 100);
  });

  it("lehnt Ungültiges beim Verlauf ab und behält, was eine neuere App mitschickt", async () => {
    const { token } = await devLogin("Verlauf prüfen");
    const status = async (id: string, data: unknown) => (await call({ kinds: { history: { since: 0, changes: [{ id, updatedAt: T(1), data }] } } }, token)).status;
    const lunch = pastDay().meals[0]!;
    expect(await status("8.12.2026", pastDay())).toBe(400);
    expect(await status("2026-12-8", pastDay())).toBe(400);
    expect(await status("plan", pastDay())).toBe(400);
    expect(await status("2026-12-08", { meals: "Shakshuka" })).toBe(400);
    expect(await status("2026-12-08", { meals: [{ ...lunch, portions: -1 }] })).toBe(400);
    expect(await status("2026-12-08", { meals: [{ ...lunch, kcalPerPortion: "viel" }] })).toBe(400);
    expect(await status("2026-12-08", { meals: [{ ...lunch, eaten: "ja" }] })).toBe(400);
    expect(await status("2026-12-08", { meals: [{ ...lunch, recipeId: "" }] })).toBe(400);
    expect(await status("2026-12-08", { meals: [{ ...lunch, recipeName: "x".repeat(301) }] })).toBe(400);
    expect(await status("2026-12-08", { meals: Array.from({ length: 11 }, () => lunch) })).toBe(400);
    // Weitere Mahlzeiten oder Felder einer neueren App (z. B. Gäste) bleiben erhalten.
    expect(await status("2026-12-08", { meals: [{ ...lunch, mealType: "snack", guests: 4 }], water: 1500 })).toBe(200);
    const stored = await sync({ kinds: { history: { since: 0 } } }, token);
    expect(stored.kinds.history?.changes[0]?.data).toEqual({ meals: [{ ...lunch, mealType: "snack", guests: 4 }], water: 1500 });
  });

  it("gehört zu „Meine Daten exportieren“ (nach Datum) und verschwindet mit dem Konto", async () => {
    const { token, user } = await devLogin("Verlauf exportieren");
    await sync(
      {
        kinds: {
          history: {
            since: 0,
            changes: [
              { id: "2026-12-08", updatedAt: T(1), data: pastDay() },
              { id: "2026-11-30", updatedAt: T(2), data: pastDay("Kaiserschmarrn") },
              { id: "2026-12-01", updatedAt: T(3), data: null },
            ],
          },
        },
      },
      token,
    );
    const exported = (await (await app.request("/api/auth/export", { headers: headers(token) })).json()) as Record<string, unknown>;
    expect(exported.planHistory).toEqual([
      { date: "2026-11-30", ...pastDay("Kaiserschmarrn") },
      { date: "2026-12-08", ...pastDay() },
    ]);
    expect((await app.request("/api/auth/me", { method: "DELETE", body: "{}", headers: headers(token) })).status).toBe(204);
    expect(await db.all("SELECT id FROM sync_records WHERE owner = ? AND kind = ?", [`user:${user.id}`, "history"])).toEqual([]);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Zeilen „Zusätzlich“ der Einkaufsliste (V5.2 Teil 4b)
// --------------------------------------------------------------------------------------------------------------

/** Eine Zeile „Zusätzlich“, wie die App sie schickt (app/src/lib/shoppingExtras.ts): je Rezept die fehlende Menge. */
const extraLine = (needs: Record<string, number> = { vg_shakshuka: 150 }, checked = false) => ({ needs, checked, addedAt: "2026-12-26T03:10:00.000Z" });

describe("Abgleich der Zeilen „Zusätzlich“ der Einkaufsliste (/api/sync)", () => {
  it("bringt die Zeilen auf ein zweites Gerät, je Zutat ein Eintrag – Abhaken ändert ihn, Buchen und „✕“ sind Löschmarken", async () => {
    const { token } = await devLogin("Zusätzlich");
    const first = await sync(
      {
        kinds: {
          extras: {
            since: 0,
            changes: [
              { id: "spinat", updatedAt: T(1), data: extraLine({ vg_shakshuka: 150, linsen_dal: 40 }) },
              { id: "feta", updatedAt: T(1), data: extraLine({ vg_shakshuka: 100 }) },
            ],
          },
        },
      },
      token,
    );
    expect(first.kinds.extras).toEqual({ rev: 2, changes: [], more: false });
    // Zweites Gerät (oder Browserdaten gelöscht): bekommt beide Zeilen.
    const second = await sync({ kinds: { extras: { since: 0 } } }, token);
    expect(ids(second.kinds.extras?.changes)).toEqual(["feta", "spinat"]);
    expect(second.kinds.extras?.changes.find((r) => r.id === "spinat")?.data).toEqual(extraLine({ vg_shakshuka: 150, linsen_dal: 40 }));
    // Dort den Spinat abgehakt und den Feta mit „✕“ von der Liste genommen – das erste Gerät bekommt genau das.
    const changes = [
      { id: "spinat", updatedAt: T(5), data: extraLine({ vg_shakshuka: 150, linsen_dal: 40 }, true) },
      { id: "feta", updatedAt: T(5), data: null },
    ];
    await sync({ kinds: { extras: { since: second.kinds.extras!.rev, changes } } }, token);
    const again = await sync({ kinds: { extras: { since: first.kinds.extras!.rev } } }, token);
    expect([...(again.kinds.extras?.changes ?? [])].sort((a, b) => a.id.localeCompare(b.id))).toEqual([changes[1], changes[0]]);
    // Gebucht: auch der Spinat wird eine Löschmarke; eine ältere Fassung (ein Gerät ohne Verbindung) ändert daran nichts.
    await sync({ kinds: { extras: { since: 0, changes: [{ id: "spinat", updatedAt: T(7), data: null }] } } }, token);
    const late = await sync({ kinds: { extras: { since: 0, changes: [{ id: "spinat", updatedAt: T(6), data: extraLine() }] } } }, token);
    expect(late.kinds.extras?.changes.filter((r) => r.data !== null)).toEqual([]);
  });

  it("hat Platz für jede Zutat des Katalogs – je Zutat höchstens ein Eintrag", () => {
    expect(USER_DATA.extras.maxRecords).toBeGreaterThanOrEqual(INGREDIENTS.length);
  });

  it("lehnt Ungültiges bei „Zusätzlich“ ab und behält, was eine neuere App mitschickt", async () => {
    const { token } = await devLogin("Zusätzlich prüfen");
    const status = async (id: string, data: unknown) => (await call({ kinds: { extras: { since: 0, changes: [{ id, updatedAt: T(1), data }] } } }, token)).status;
    const line = extraLine();
    expect(await status("Spinat", line)).toBe(400);
    expect(await status("spinat@2026-12-26", line)).toBe(400);
    expect(await status("x".repeat(61), line)).toBe(400);
    expect(await status("spinat", { ...line, needs: "vg_shakshuka" })).toBe(400);
    expect(await status("spinat", { ...line, needs: {} })).toBe(400);
    expect(await status("spinat", { ...line, needs: { "vg shakshuka": 150 } })).toBe(400);
    expect(await status("spinat", { ...line, needs: { vg_shakshuka: 0 } })).toBe(400);
    expect(await status("spinat", { ...line, needs: { vg_shakshuka: -1 } })).toBe(400);
    expect(await status("spinat", { ...line, needs: { vg_shakshuka: 1_000_001 } })).toBe(400);
    expect(await status("spinat", { ...line, needs: { vg_shakshuka: "viel" } })).toBe(400);
    expect(await status("spinat", { ...line, needs: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`rezept_${i}`, 1])) })).toBe(400);
    expect(await status("spinat", { ...line, checked: "ja" })).toBe(400);
    expect(await status("spinat", { needs: line.needs, addedAt: line.addedAt })).toBe(400);
    expect(await status("spinat", { ...line, addedAt: "x".repeat(41) })).toBe(400);
    expect(await status("spinat", "spinat")).toBe(400);
    // Eine leere Angabe, wann die Zeile dazukam (Zeilen von vor dem Abgleich), und Felder einer neueren App gehen.
    expect(await status("spinat", { ...line, addedAt: "", note: "Bio" })).toBe(200);
    const stored = await sync({ kinds: { extras: { since: 0 } } }, token);
    expect(stored.kinds.extras?.changes[0]?.data).toEqual({ ...line, addedAt: "", note: "Bio" });
  });

  it("gehört zu „Meine Daten exportieren“ (in der Reihenfolge, in der sie dazukamen) und verschwindet mit dem Konto", async () => {
    const { token, user } = await devLogin("Zusätzlich exportieren");
    const at = (minute: number) => `2026-12-26T03:${String(minute).padStart(2, "0")}:00.000Z`;
    await sync(
      {
        kinds: {
          extras: {
            since: 0,
            changes: [
              { id: "spinat", updatedAt: T(1), data: { ...extraLine({ vg_shakshuka: 150 }, true), addedAt: at(20) } },
              { id: "feta", updatedAt: T(2), data: { ...extraLine({ vg_shakshuka: 100 }), addedAt: at(10) } },
              { id: "milch", updatedAt: T(3), data: null },
            ],
          },
        },
      },
      token,
    );
    const exported = (await (await app.request("/api/auth/export", { headers: headers(token) })).json()) as Record<string, unknown>;
    expect(exported.shoppingExtras).toEqual([
      { ingredientId: "feta", needs: { vg_shakshuka: 100 }, checked: false, addedAt: at(10) },
      { ingredientId: "spinat", needs: { vg_shakshuka: 150 }, checked: true, addedAt: at(20) },
    ]);
    expect((await app.request("/api/auth/me", { method: "DELETE", body: "{}", headers: headers(token) })).status).toBe(204);
    expect(await db.all("SELECT id FROM sync_records WHERE owner = ? AND kind = ?", [`user:${user.id}`, "extras"])).toEqual([]);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Eigene Rezepte mit Fotos, Favoriten und Rezepttexte (9.2 Teil 5)
// --------------------------------------------------------------------------------------------------------------

/** Kleines „JPEG“ (die ersten Bytes zählen – so erkennt der Server das Format) als data-URI; `n` macht es eindeutig. */
const jpegBytes = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 1, 2, 3, 4, 5]);
const jpeg = (n: number) => `data:image/jpeg;base64,${jpegBytes(n).toString("base64")}`;
const ownRecipe = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  language: "de",
  name: "Bärlauch-Spätzle",
  steps: ["Spätzle kochen", "Mit Bärlauch schwenken"],
  otherIngredients: ["1 Prise Salz"],
  mealTypes: ["dinner"],
  ingredients: [{ ingredientId: "kartoffeln", amount: 300 }],
  cookMinutes: 25,
  tags: [],
  source: { kind: "eigen" },
  ...patch,
});
type StoredRecipe = { recipe: { name: string; media?: { image?: { uri: string; credit?: string }; videos?: unknown[] } }; sharedAs?: string };
const recipeData = (r: SyncRecord | undefined) => r?.data as StoredRecipe | undefined;
const photoOf = (r: SyncRecord | undefined) => recipeData(r)?.recipe.media?.image?.uri;

describe("Abgleich eigener Rezepte, Favoriten und Rezepttexte (/api/sync)", () => {
  const images = new MemoryImageStore();
  const photoDb = openSqlite(":memory:");
  const photoApp = createApp({ db: photoDb, images, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
  const photoStore = new SyncStore(photoDb);
  const login = (name: string) => loginAndConsent(photoApp, name);
  const send = (body: unknown, token: string) => photoApp.request("/api/sync", { method: "POST", body: JSON.stringify(body), headers: headers(token) });
  const syncAs = async (body: unknown, token: string) => {
    const res = await send(body, token);
    expect(res.status).toBe(200);
    return (await res.json()) as UserDataSyncResponse;
  };
  const recipes = (since: number, changes: unknown[] = []) => ({ kinds: { recipes: { since, changes } } });
  const keyOf = (uri: string | undefined) => (uri ? imageKeyOf(uri) : null);

  it("legt das Foto eines eigenen Rezepts in den Bildspeicher und schickt die gespeicherte Fassung zurück", async () => {
    const { token, user } = await login("Fotos");
    const videos = [{ platform: "youtube", url: "https://www.youtube.com/watch?v=abc" }];
    const first = await syncAs(recipes(0, [{ id: "eigen_spaetzle", updatedAt: T(1), data: { recipe: ownRecipe("eigen_spaetzle", { media: { image: { uri: jpeg(1) }, videos } }), sharedAs: "c-1" } }]), token);
    // Die App bekommt die gespeicherte Fassung: Pfad im Bildspeicher statt data-URI, sonst alles wie geschickt.
    expect(first.kinds.recipes?.changes).toHaveLength(1);
    const stored = first.kinds.recipes!.changes[0]!;
    const uri = photoOf(stored)!;
    expect(uri).toMatch(/^\/api\/images\/[0-9a-f-]{36}\.jpg$/);
    expect(stored).toMatchObject({ id: "eigen_spaetzle", updatedAt: T(1), data: { sharedAs: "c-1", recipe: { name: "Bärlauch-Spätzle", media: { videos } } } });
    // In der Datenbank steht der Pfad, nicht das Foto.
    const rows = await photoStore.records(USER_DATA.recipes, `user:${user.id}`);
    expect(rows.map(photoOf)).toEqual([uri]);
    expect(JSON.stringify(rows)).not.toContain("base64");
    const image = await photoApp.request(uri);
    expect(image.status).toBe(200);
    expect(image.headers.get("Content-Type")).toBe("image/jpeg");
    // Nur Browser bzw. App speichern zwischen, kein Zwischenspeicher unterwegs.
    expect(image.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect(Buffer.from(await image.arrayBuffer())).toEqual(jpegBytes(1));

    // Ein zweites Gerät bekommt den Pfad.
    const other = await syncAs(recipes(0), token);
    expect(other.kinds.recipes?.changes).toEqual([stored]);

    // Neuer Name, dasselbe Foto (derselbe Pfad): keine neue Datei, nichts zurück.
    const before = images.keys();
    const renamed = await syncAs(recipes(other.kinds.recipes!.rev, [{ id: "eigen_spaetzle", updatedAt: T(2), data: { recipe: ownRecipe("eigen_spaetzle", { name: "Spätzle neu", media: { image: { uri } } }) } }]), token);
    expect(renamed.kinds.recipes?.changes).toEqual([]);
    expect(images.keys()).toEqual(before);

    // Neues Foto: eigene Datei, die alte ist weg. Gelöscht: auch die neue.
    const replaced = await syncAs(recipes(renamed.kinds.recipes!.rev, [{ id: "eigen_spaetzle", updatedAt: T(3), data: { recipe: ownRecipe("eigen_spaetzle", { media: { image: { uri: jpeg(2) } } }) } }]), token);
    const next = photoOf(replaced.kinds.recipes?.changes[0]);
    expect(keyOf(next)).not.toBeNull();
    expect(images.keys()).toContain(keyOf(next));
    expect(images.keys()).not.toContain(keyOf(uri));
    await syncAs(recipes(replaced.kinds.recipes!.rev, [{ id: "eigen_spaetzle", updatedAt: T(4), data: null }]), token);
    expect(images.keys()).not.toContain(keyOf(next));
    expect(images.keys()).toEqual(before.filter((k) => k !== keyOf(uri)));
  });

  it("gibt Kopien eine eigene Datei, lässt Fotos im Netz verlinkt und Unlesbares weg", async () => {
    const { token } = await login("Kopien");
    // Foto eines geteilten Rezepts im Bildspeicher (gehört dem Community-Rezept).
    const community = "11111111-2222-4333-8444-555555555555.jpg";
    const original: StoredImage = { type: "image/jpeg", bytes: new Uint8Array(jpegBytes(7)) };
    await images.put(community, original);
    const web = "https://upload.wikimedia.org/foto.jpg";
    const gif = `data:image/gif;base64,${Buffer.from("GIF89a....").toString("base64")}`;
    const result = await syncAs(
      recipes(0, [
        { id: "eigen_kopie", updatedAt: T(1), data: { recipe: ownRecipe("eigen_kopie", { media: { image: { uri: `/api/images/${community}`, credit: "Alte Fassung" } } }) } },
        { id: "eigen_katalog", updatedAt: T(1), data: { recipe: ownRecipe("eigen_katalog", { media: { image: { uri: web, credit: "Wikimedia" } } }) } },
        { id: "eigen_gif", updatedAt: T(1), data: { recipe: ownRecipe("eigen_gif", { media: { image: { uri: gif } } }) } },
        { id: "eigen_datei", updatedAt: T(1), data: { recipe: ownRecipe("eigen_datei", { media: { image: { uri: "file:///var/mobile/foto.jpg" }, videos: [] } }) } },
        { id: "eigen_weg", updatedAt: T(1), data: { recipe: ownRecipe("eigen_weg", { media: { image: { uri: "/api/images/99999999-2222-4333-8444-555555555555.jpg" } } }) } },
      ]),
      token,
    );
    const byId = new Map(result.kinds.recipes!.changes.map((r) => [r.id, r]));
    // Die Kopie hat eine eigene Datei mit demselben Bild (bleibt, auch wenn das Community-Rezept verschwindet).
    const copy = byId.get("eigen_kopie");
    expect(keyOf(photoOf(copy))).not.toBe(community);
    expect(recipeData(copy)?.recipe.media?.image?.credit).toBe("Alte Fassung");
    expect((await images.get(keyOf(photoOf(copy))!))?.bytes).toEqual(original.bytes);
    await images.delete(community);
    expect((await photoApp.request(photoOf(copy)!)).status).toBe(200);
    // Foto im Netz bleibt verlinkt (nichts zurück); GIF, Datei auf dem Gerät und verschwundenes Foto fallen weg.
    expect(byId.has("eigen_katalog")).toBe(false);
    for (const id of ["eigen_gif", "eigen_datei", "eigen_weg"]) expect(recipeData(byId.get(id))?.recipe.media?.image, id).toBeUndefined();
    expect(recipeData(byId.get("eigen_datei"))?.recipe.media?.videos).toEqual([]);
    expect(recipeData(byId.get("eigen_gif"))?.recipe.media).toBeUndefined();
    const all = await syncAs(recipes(0), token);
    expect(photoOf(all.kinds.recipes!.changes.find((r) => r.id === "eigen_katalog"))).toBe(web);
  });

  it("nimmt bei gleichem Zeitpunkt die Fassung mit dem Foto, wenn die gespeicherte keins hat (Umzug: zuerst ein Gerät nur mit Pfad)", async () => {
    const { token } = await login("Umzug mit Fotos");
    const at = T(9);
    const record = (image?: string) => ({ id: "eigen_umzug", updatedAt: at, data: { recipe: ownRecipe("eigen_umzug", image ? { media: { image: { uri: image } } } : {}) } });
    // Zuerst ein Gerät, das das Foto nur als Pfad zum alten Server kennt: Den Pfad gibt es hier nicht, das Foto fällt weg.
    const pathOnly = await syncAs(recipes(0, [record("/api/images/11111111-2222-4333-8444-555555555555.jpg")]), token);
    expect(pathOnly.kinds.recipes?.changes.map(photoOf)).toEqual([undefined]);
    const before = images.keys().length;
    // Dann das Gerät mit dem Foto selbst, dieselbe Fassung: Jetzt hat das Konto das Foto.
    const withPhoto = await syncAs(recipes(pathOnly.kinds.recipes!.rev, [record(jpeg(5))]), token);
    const uri = photoOf(withPhoto.kinds.recipes?.changes[0]);
    expect(uri).toMatch(/^\/api\/images\//);
    expect(images.keys().length).toBe(before + 1);
    // Umgekehrt nicht: Dieselbe Fassung ohne Foto ersetzt die mit Foto nicht, der Server schickt seine.
    const again = await syncAs(recipes(withPhoto.kinds.recipes!.rev, [record()]), token);
    expect(again.kinds.recipes?.changes.map(photoOf)).toEqual([uri]);
    expect(images.keys().length).toBe(before + 1);
  });

  it("legt bei gleichem Zeitpunkt (erster Abgleich eines weiteren Geräts) keine neue Datei an und schickt die eigene Fassung", async () => {
    const { token } = await login("Zweites Gerät");
    const first = await syncAs(recipes(0, [{ id: "eigen_alt", updatedAt: EPOCH, data: { recipe: ownRecipe("eigen_alt", { media: { image: { uri: jpeg(3) } } }) } }]), token);
    const uri = photoOf(first.kinds.recipes?.changes[0]);
    const before = images.keys();
    // Das Gerät hat dasselbe Rezept von vor dem Abgleich (Zeitpunkt 0) noch einmal mit seiner data-URI.
    const again = await syncAs(recipes(0, [{ id: "eigen_alt", updatedAt: EPOCH, data: { recipe: ownRecipe("eigen_alt", { media: { image: { uri: jpeg(3) } } }) } }]), token);
    expect(images.keys()).toEqual(before);
    expect(again.kinds.recipes?.changes.map(photoOf)).toEqual([uri]);
  });

  it("gleicht Favoriten (mit gespeicherten Community-Rezepten) und übersetzte bzw. verbesserte Texte ab", async () => {
    const { token } = await login("Favoriten");
    const saved = ownRecipe("community_3f9c2a10-1111-4222-8333-444455556666", { source: { kind: "community", communityId: "3f9c2a10-1111-4222-8333-444455556666", author: "Lena" } });
    await syncAs(
      {
        kinds: {
          favorites: {
            since: 0,
            changes: [
              { id: "linsen_dal", updatedAt: T(1), data: {} },
              { id: saved.id, updatedAt: T(1), data: { recipe: saved } },
            ],
          },
          texts: {
            since: 0,
            changes: [
              { id: "t:en:linsen_dal", updatedAt: T(1), data: { name: "Lentil dal", steps: ["Cook the lentils"] } },
              { id: "o:de:eigen_spaetzle", updatedAt: T(1), data: { name: "Spätzle wie bei Oma", steps: ["Teig rühren"], otherIngredients: [] } },
            ],
          },
        },
      },
      token,
    );
    const other = await syncAs({ kinds: { favorites: { since: 0 }, texts: { since: 0 } } }, token);
    expect(ids(other.kinds.favorites?.changes)).toEqual([saved.id, "linsen_dal"].sort());
    expect(other.kinds.favorites?.changes.find((r) => r.id === saved.id)?.data).toEqual({ recipe: saved });
    expect(ids(other.kinds.texts?.changes)).toEqual(["o:de:eigen_spaetzle", "t:en:linsen_dal"]);
    // Kein Favorit mehr, verbesserter Text zurückgesetzt: Löschmarken für die anderen Geräte.
    const removed = await syncAs(
      {
        kinds: {
          favorites: { since: other.kinds.favorites!.rev, changes: [{ id: "linsen_dal", updatedAt: T(2), data: null }] },
          texts: { since: other.kinds.texts!.rev, changes: [{ id: "o:de:eigen_spaetzle", updatedAt: T(2), data: null }] },
        },
      },
      token,
    );
    expect(removed.kinds.favorites?.changes).toEqual([]);
    const later = await syncAs({ kinds: { favorites: { since: other.kinds.favorites!.rev }, texts: { since: other.kinds.texts!.rev } } }, token);
    expect(later.kinds.favorites?.changes).toEqual([{ id: "linsen_dal", updatedAt: T(2), data: null }]);
    expect(later.kinds.texts?.changes).toEqual([{ id: "o:de:eigen_spaetzle", updatedAt: T(2), data: null }]);
  });

  it("lehnt Ungültiges bei Rezepten, Favoriten und Texten ab", async () => {
    const { token } = await login("Prüfung Rezepte");
    const status = async (kinds: unknown) => (await send({ kinds }, token)).status;
    const one = (id: string, data: unknown) => ({ since: 0, changes: [{ id, updatedAt: T(1), data }] });
    expect(await status({ recipes: one("eigen_a", { recipe: ownRecipe("eigen_b") }) })).toBe(400); // andere ID
    expect(await status({ recipes: one("eigen:a", { recipe: ownRecipe("eigen:a") }) })).toBe(400);
    expect(await status({ recipes: one("eigen_a", { recipe: { id: "eigen_a", name: "ohne Zutaten" } }) })).toBe(400);
    expect(await status({ recipes: one("eigen_a", ownRecipe("eigen_a")) })).toBe(400); // ohne Hülle { recipe }
    expect(await status({ recipes: one("eigen_a", { recipe: ownRecipe("eigen_a", { steps: ["x".repeat(100_001)] }) }) })).toBe(400);
    expect(await status({ recipes: one("eigen_a", { recipe: ownRecipe("eigen_a", { media: { image: { uri: `data:image/jpeg;base64,${"A".repeat(MAX_IMAGE_URI)}` } } }) }) })).toBe(400);
    expect(await status({ favorites: one("linsen_dal", { recipe: ownRecipe("anderes") }) })).toBe(400);
    expect(await status({ favorites: one("linsen dal", {}) })).toBe(400);
    expect(await status({ texts: one("x:en:linsen_dal", { name: "Dal" }) })).toBe(400);
    expect(await status({ texts: one("t:english:linsen_dal", { name: "Dal" }) })).toBe(400);
    expect(await status({ texts: one("t:en:linsen_dal", { steps: ["ohne Namen"] }) })).toBe(400);
    expect(await status({ texts: one("t:en:linsen_dal", { name: "Dal", steps: [1, 2] }) })).toBe(400);
    // Ein großes Foto (unter der Grenze) und Felder einer neueren App gehen durch.
    expect(await status({ recipes: one("eigen_a", { recipe: ownRecipe("eigen_a", { neu: true, media: { image: { uri: jpeg(9) } } }), neu: 1 }), texts: one("t:de-AT:linsen_dal", { name: "Linsen" }) })).toBe(200);
  });

  it("gehört zu „Meine Daten exportieren“ (Fotos als data-URI) und verschwindet mit dem Konto samt Fotos", async () => {
    const { token, user } = await login("Export Rezepte");
    const synced = await syncAs(
      {
        kinds: {
          recipes: { since: 0, changes: [{ id: "eigen_export", updatedAt: T(1), data: { recipe: ownRecipe("eigen_export", { media: { image: { uri: jpeg(5), credit: "ich" } } }), sharedAs: "c-9" } }] },
          favorites: { since: 0, changes: [{ id: "linsen_dal", updatedAt: T(1), data: {} }] },
          texts: { since: 0, changes: [{ id: "t:en:eigen_export", updatedAt: T(1), data: { name: "Wild garlic spaetzle" } }, { id: "o:de:linsen_dal", updatedAt: T(1), data: { name: "Linsen-Dal" } }] },
        },
      },
      token,
    );
    const key = keyOf(photoOf(synced.kinds.recipes?.changes[0]))!;
    expect(images.keys()).toContain(key);
    const exported = (await (await photoApp.request("/api/auth/export", { headers: headers(token) })).json()) as Record<string, unknown>;
    expect(exported.recipes).toEqual([{ ...ownRecipe("eigen_export", { media: { image: { uri: jpeg(5), credit: "ich" } } }), sharedAs: "c-9" }]);
    expect(exported.favorites).toEqual([{ recipeId: "linsen_dal" }]);
    expect(exported.texts).toEqual({ translated: { eigen_export: { en: { name: "Wild garlic spaetzle" } } }, improved: { linsen_dal: { de: { name: "Linsen-Dal" } } } });

    expect((await photoApp.request("/api/auth/me", { method: "DELETE", body: "{}", headers: headers(token) })).status).toBe(204);
    expect(images.keys()).not.toContain(key);
    for (const kind of [USER_DATA.recipes, USER_DATA.favorites, USER_DATA.texts]) expect(await photoStore.count(kind, `user:${user.id}`)).toBe(0);
  });
});

// --------------------------------------------------------------------------------------------------------------
// Eigene Fotos der Galerie (9.2 Teil 6)
// --------------------------------------------------------------------------------------------------------------

type StoredPhoto = { recipeId: string; createdAt: string; public: boolean; remoteId?: string | null; uri?: string };
const photoData = (r: SyncRecord | undefined) => r?.data as StoredPhoto | undefined;
const privatePhoto = (recipeId: string, uri: string | undefined, patch: Partial<StoredPhoto> = {}): StoredPhoto => ({
  recipeId,
  createdAt: T(0),
  public: false,
  ...(uri === undefined ? {} : { uri }),
  ...patch,
});

describe("Abgleich eigener Fotos der Galerie (/api/sync)", () => {
  const images = new MemoryImageStore();
  const galleryDb = openSqlite(":memory:");
  const galleryApp = createApp({ db: galleryDb, images, auth: { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: true }, ai: noAi });
  const galleryStore = new SyncStore(galleryDb);
  const login = (name: string) => loginAndConsent(galleryApp, name);
  const send = (body: unknown, token: string) => galleryApp.request("/api/sync", { method: "POST", body: JSON.stringify(body), headers: headers(token) });
  const syncAs = async (body: unknown, token: string) => {
    const res = await send(body, token);
    expect(res.status).toBe(200);
    return (await res.json()) as UserDataSyncResponse;
  };
  const photos = (since: number, changes: unknown[] = []) => ({ kinds: { photos: { since, changes } } });
  /** Öffentliches Foto in der Galerie, wie es die App mit „Öffentlich“ hochlädt (POST /api/recipes/:id/photos). */
  const publish = async (token: string, recipeId: string, n: number) => {
    const res = await galleryApp.request(`/api/recipes/${recipeId}/photos`, { method: "POST", body: JSON.stringify({ authorName: "", uri: jpeg(n) }), headers: headers(token) });
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; uri: string };
  };

  it("legt private Fotos in den Bildspeicher, bringt sie mit Pfad auf andere Geräte und löscht die Datei mit dem Foto", async () => {
    const { token, user } = await login("Galerie privat");
    const first = await syncAs(photos(0, [{ id: "foto1", updatedAt: T(1), data: privatePhoto("linsen_dal", jpeg(1)) }]), token);
    // Die App bekommt die gespeicherte Fassung: Pfad statt data-URI.
    const uri = photoData(first.kinds.photos?.changes[0])?.uri;
    expect(uri).toMatch(/^\/api\/images\/[0-9a-f-]{36}\.jpg$/);
    expect(first.kinds.photos?.changes[0]).toEqual({ id: "foto1", updatedAt: T(1), data: privatePhoto("linsen_dal", uri) });
    expect(images.keys()).toEqual([imageKeyOf(uri!)]);
    const rows = await galleryStore.records(USER_DATA.photos, `user:${user.id}`);
    expect(JSON.stringify(rows)).not.toContain("base64");
    expect(Buffer.from(await (await galleryApp.request(uri!)).arrayBuffer())).toEqual(jpegBytes(1));
    // Nicht in der öffentlichen Galerie des Rezepts.
    expect(await (await galleryApp.request("/api/recipes/linsen_dal/photos", { headers: headers(token) })).json()).toEqual([]);

    // Zweites Gerät: bekommt den Pfad; schickt es ihn zurück (gleiches Foto), entsteht keine neue Datei.
    const other = await syncAs(photos(0), token);
    expect(other.kinds.photos?.changes).toEqual(first.kinds.photos?.changes);
    const same = await syncAs(photos(other.kinds.photos!.rev, [{ id: "foto1", updatedAt: T(2), data: privatePhoto("linsen_dal", uri) }]), token);
    expect(same.kinds.photos?.changes).toEqual([]);
    expect(images.keys()).toEqual([imageKeyOf(uri!)]);

    // Am zweiten Gerät gelöscht: Die Datei ist weg, das erste Gerät bekommt die Löschmarke.
    await syncAs(photos(same.kinds.photos!.rev, [{ id: "foto1", updatedAt: T(3), data: null }]), token);
    expect(images.keys()).toEqual([]);
    expect((await syncAs(photos(first.kinds.photos!.rev), token)).kinds.photos?.changes).toEqual([{ id: "foto1", updatedAt: T(3), data: null }]);
  });

  it("trägt bei öffentlichen Fotos den Pfad aus der Galerie ein, ohne eigene Datei – auch nach „Öffentlich machen“", async () => {
    const { token } = await login("Galerie öffentlich");
    const shown = await publish(token, "shakshuka", 2);
    const galleryKey = imageKeyOf(shown.uri)!;
    expect(images.keys()).toContain(galleryKey);
    const before = images.keys();
    // Die App schickt nur die ID in der Galerie; der Server ergänzt den Pfad und schickt die Fassung zurück.
    const synced = await syncAs(photos(0, [{ id: "foto2", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: shown.id } }]), token);
    expect(synced.kinds.photos?.changes).toEqual([{ id: "foto2", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: shown.id, uri: shown.uri } }]);
    expect(images.keys()).toEqual(before);

    // Ein privates Foto wird öffentlich gemacht: Die eigene Datei ist danach weg, die der Galerie bleibt.
    const priv = await syncAs(photos(synced.kinds.photos!.rev, [{ id: "foto3", updatedAt: T(1), data: privatePhoto("shakshuka", jpeg(3)) }]), token);
    const privateKey = imageKeyOf(photoData(priv.kinds.photos?.changes[0])!.uri!);
    expect(images.keys()).toContain(privateKey);
    const later = await publish(token, "shakshuka", 3);
    const made = await syncAs(photos(priv.kinds.photos!.rev, [{ id: "foto3", updatedAt: T(2), data: { ...privatePhoto("shakshuka", photoData(priv.kinds.photos?.changes[0])!.uri), public: true, remoteId: later.id } }]), token);
    expect(photoData(made.kinds.photos?.changes[0])?.uri).toBe(later.uri);
    expect(images.keys()).not.toContain(privateKey);
    expect(images.keys()).toContain(imageKeyOf(later.uri));

    // Ein anderes Gerät löscht die öffentlichen Fotos (die App löscht sie zuvor in der Galerie): Die Löschmarken
    // lassen die Dateien der Galerie stehen – die gehören ihr.
    await syncAs(photos(made.kinds.photos!.rev, [{ id: "foto2", updatedAt: T(5), data: null }, { id: "foto3", updatedAt: T(5), data: null }]), token);
    expect(images.keys()).toContain(galleryKey);
    expect(images.keys()).toContain(imageKeyOf(later.uri));
  });

  it("lässt den Pfad weg, wenn es das öffentliche Foto nicht (mehr) zu diesem Rezept gibt, und nimmt nie die Datei der Galerie als eigene", async () => {
    const { token } = await login("Galerie fremd");
    const shown = await publish(token, "shakshuka", 4);
    const result = await syncAs(
      photos(0, [
        { id: "falsches_rezept", updatedAt: T(1), data: { recipeId: "linsen_dal", createdAt: T(0), public: true, remoteId: shown.id } },
        { id: "unbekannt", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: "gibt-es-nicht", uri: shown.uri } },
        // Ein privates Foto mit dem Pfad der Galerie bekommt eine eigene Datei (wie eine Kopie).
        { id: "kopie", updatedAt: T(1), data: privatePhoto("shakshuka", shown.uri) },
      ]),
      token,
    );
    const byId = new Map(result.kinds.photos!.changes.map((r) => [r.id, photoData(r)]));
    expect(byId.get("falsches_rezept")?.uri).toBeUndefined();
    expect(byId.get("unbekannt")?.uri).toBeUndefined();
    const copy = byId.get("kopie")?.uri;
    expect(imageKeyOf(copy!)).not.toBe(imageKeyOf(shown.uri));
    // Die Kopie gelöscht: nur ihre Datei verschwindet, das Foto der Galerie bleibt abrufbar.
    await syncAs(photos(result.kinds.photos!.rev, [{ id: "kopie", updatedAt: T(2), data: null }]), token);
    expect(images.keys()).not.toContain(imageKeyOf(copy!));
    expect((await galleryApp.request(shown.uri)).status).toBe(200);
  });

  it("nimmt bei gleichem Zeitpunkt das private Foto mit Bild, wenn die gespeicherte Fassung keins hat (Umzug)", async () => {
    const { token } = await login("Umzug Galerie");
    const at = T(11);
    const record = (uri: string) => ({ id: "foto_umzug", updatedAt: at, data: { recipeId: "shakshuka", createdAt: at, public: false, uri } });
    const uriOf = (r: SyncRecord | undefined) => (r?.data as { uri?: string } | undefined)?.uri;
    const pathOnly = await syncAs(photos(0, [record("/api/images/11111111-2222-4333-8444-555555555555.jpg")]), token);
    expect(pathOnly.kinds.photos?.changes.map(uriOf)).toEqual([undefined]);
    const withImage = await syncAs(photos(pathOnly.kinds.photos!.rev, [record(jpeg(6))]), token);
    expect(uriOf(withImage.kinds.photos?.changes[0])).toMatch(/^\/api\/images\//);
  });

  it("lehnt Ungültiges bei eigenen Fotos ab", async () => {
    const { token } = await login("Prüfung Fotos");
    const status = async (data: unknown, id = "foto") => (await send(photos(0, [{ id, updatedAt: T(1), data }]), token)).status;
    expect(await status({ recipeId: "shakshuka", createdAt: T(0), public: true })).toBe(400); // öffentlich ohne ID in der Galerie
    expect(await status(privatePhoto("linsen dal", jpeg(1)))).toBe(400);
    expect(await status(privatePhoto("shakshuka", jpeg(1)), "foto:1")).toBe(400);
    expect(await status({ recipeId: "shakshuka", public: false })).toBe(400); // ohne Zeitpunkt
    expect(await status(privatePhoto("shakshuka", `data:image/jpeg;base64,${"A".repeat(MAX_IMAGE_URI)}`))).toBe(400);
    expect(await status(privatePhoto("shakshuka", jpeg(1), { note: "x".repeat(2000) } as Partial<StoredPhoto>))).toBe(400);
    // Ohne Foto (z. B. eine Datei, die nur auf dem Gerät liegt) und mit Feldern einer neueren App geht es durch.
    expect(await status(privatePhoto("shakshuka", undefined, { neu: 1 } as Partial<StoredPhoto>))).toBe(200);
  });

  it("gehört zu „Meine Daten exportieren“ (private als data-URI) und verschwindet mit dem Konto samt Dateien", async () => {
    const { token, user } = await login("Export Fotos");
    const shown = await publish(token, "shakshuka", 6);
    await syncAs(
      photos(0, [
        { id: "privat", updatedAt: T(1), data: privatePhoto("linsen_dal", jpeg(5)) },
        { id: "oeffentlich", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: shown.id } },
      ]),
      token,
    );
    const exported = (await (await galleryApp.request("/api/auth/export", { headers: headers(token) })).json()) as Record<string, unknown>;
    expect(exported.myPhotos).toEqual([
      { id: "privat", ...privatePhoto("linsen_dal", jpeg(5)) },
      { id: "oeffentlich", recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: shown.id },
    ]);
    // Das öffentliche Foto selbst steht in der Galerie-Liste des Exports.
    expect((exported.photos as { id: string; uri: string }[]).map((p) => [p.id, p.uri])).toEqual([[shown.id, jpeg(6)]]);

    expect((await galleryApp.request("/api/auth/me", { method: "DELETE", body: "{}", headers: headers(token) })).status).toBe(204);
    expect(await galleryStore.count(USER_DATA.photos, `user:${user.id}`)).toBe(0);
    expect(images.keys().filter((k) => k === imageKeyOf(shown.uri))).toEqual([]);
    for (const key of images.keys()) expect((await images.get(key))?.bytes[4]).not.toBe(5);
  });
});

// Dieselben Regeln auf SQLite und Postgres (pg-mem, eine nachgebaute Postgres-Datenbank im Speicher).
function pgMem(): Db {
  const { Pool } = newDb().adapters.createPg();
  return postgresFromPool(new Pool() as unknown as PgPoolLike, "Postgres (pg-mem)");
}
const BACKENDS: [string, () => Db][] = [
  ["SQLite", () => openSqlite(":memory:")],
  ["Postgres", pgMem],
];

describe.each(BACKENDS)("Abgleich der Kontodaten mit %s", (_name, open) => {
  const images = new MemoryImageStore();
  const ready = async () => {
    const database = open();
    await migrate(database);
    return new SyncStore(database);
  };
  const request = (kinds: unknown) => UserDataSyncBody.parse({ kinds });

  it("entfernt Häkchen anderer Pläne und lässt die des aktuellen", async () => {
    const synced = await ready();
    await syncUserData(
      synced,
      "user:1",
      request({
        plan: {
          since: 0,
          changes: [
            { id: "plan", updatedAt: T(1), data: planData("2026-11-01") },
            { id: "e:2026-11-01:0:lunch", updatedAt: T(1), data: {} },
            { id: "c:2026-11-01:0:reis", updatedAt: T(1), data: null },
          ],
        },
      }),
      images,
    );
    expect(ids(await synced.records(USER_DATA.plan, "user:1"))).toEqual(["e:2026-11-01:0:lunch", "plan"]);
    await syncUserData(synced, "user:1", request({ plan: { since: 3, changes: [{ id: "plan", updatedAt: T(9), data: planData("2026-11-27") }, { id: "e:2026-11-27:1:dinner", updatedAt: T(9), data: {} }] } }), images);
    expect(ids(await synced.records(USER_DATA.plan, "user:1"))).toEqual(["e:2026-11-27:1:dinner", "plan"]);
    // Auch die Löschmarke des alten Plans ist weg (zählt nicht mehr gegen die Grenze).
    const all = await syncUserData(synced, "user:1", request({ plan: { since: 0 } }), images);
    expect(ids(all.kinds.plan?.changes)).toEqual(["e:2026-11-27:1:dinner", "plan"]);
    // Ohne Plan bleiben keine Häkchen.
    await syncUserData(synced, "user:1", request({ plan: { since: 5, changes: [{ id: "plan", updatedAt: T(30), data: null }] } }), images);
    expect(ids((await syncUserData(synced, "user:1", request({ plan: { since: 0 } }), images)).kinds.plan?.changes)).toEqual(["plan"]);
    // Andere Konten bleiben unberührt.
    await syncUserData(
      synced,
      "user:2",
      request({ plan: { since: 0, changes: [{ id: "plan", updatedAt: T(1), data: planData("2026-11-01") }, { id: "e:2026-11-01:0:lunch", updatedAt: T(1), data: {} }] } }),
      images,
    );
    await syncUserData(synced, "user:1", request({ plan: { since: 0, changes: [{ id: "plan", updatedAt: T(40), data: planData("2026-12-01") }] } }), images);
    expect(ids(await synced.records(USER_DATA.plan, "user:2"))).toEqual(["e:2026-11-01:0:lunch", "plan"]);
    // Häkchen ohne Plan räumt der Server gleich weg.
    await syncUserData(synced, "user:3", request({ plan: { since: 0, changes: [{ id: "e:2026-11-01:0:lunch", updatedAt: T(1), data: {} }] } }), images);
    expect(await synced.count(USER_DATA.plan, "user:3")).toBe(0);
  });

  it("schickt bei gleichem Zeitpunkt und anderem Inhalt die eigene Fassung zurück, Löschen gewinnt weiter", async () => {
    const synced = await ready();
    await syncUserData(synced, "user:1", request({ pantry: { since: 0, changes: [{ id: "reis@2026-11-27", updatedAt: EPOCH, data: { amount: 500 } }] } }), images);
    const tie = await syncUserData(synced, "user:1", request({ pantry: { since: 1, changes: [{ id: "reis@2026-11-27", updatedAt: EPOCH, data: { amount: 900 } }] } }), images);
    expect(tie.kinds.pantry?.changes).toEqual([{ id: "reis@2026-11-27", updatedAt: EPOCH, data: { amount: 500 } }]);
    const gone = await syncUserData(synced, "user:1", request({ pantry: { since: 1, changes: [{ id: "reis@2026-11-27", updatedAt: EPOCH, data: null }] } }), images);
    expect(gone.kinds.pantry?.changes).toEqual([]);
    expect(await synced.count(USER_DATA.pantry, "user:1")).toBe(0);
    expect(await exportUserData(synced, "user:1", images)).toEqual({ settings: null, plan: null, pantry: [], recipes: [], favorites: [], texts: { translated: {}, improved: {} }, myPhotos: [], planHistory: [], shoppingExtras: [] });
  });

  it("speichert Fotos eigener Rezepte als Dateien und räumt neue wieder weg, wenn das Speichern scheitert", async () => {
    const synced = await ready();
    const photos = new MemoryImageStore();
    const saved = await syncUserData(synced, "user:1", request({ recipes: { since: 0, changes: [{ id: "eigen_1", updatedAt: T(1), data: { recipe: ownRecipe("eigen_1", { media: { image: { uri: jpeg(1) } } }) } }] } }), photos);
    expect(photos.keys()).toHaveLength(1);
    expect(photoOf(saved.kinds.recipes?.changes[0])).toBe(`/api/images/${photos.keys()[0]}`);
    // Konto voll (Löschmarken zählen mit): Nichts wird gespeichert, auch keine neue Datei.
    const tombstones = Array.from({ length: USER_DATA.recipes.maxRecords - 1 }, (_, i) => ({ id: `eigen_weg_${i}`, updatedAt: T(2), data: null }));
    await synced.sync(USER_DATA.recipes, "user:1", 1, tombstones);
    await expect(
      syncUserData(synced, "user:1", request({ recipes: { since: 0, changes: [{ id: "eigen_2", updatedAt: T(3), data: { recipe: ownRecipe("eigen_2", { media: { image: { uri: jpeg(2) } } }) } }] } }), photos),
    ).rejects.toBeInstanceOf(SyncFullError);
    expect(photos.keys()).toHaveLength(1);
  });

  it("speichert private Fotos der Galerie als Dateien, öffentliche mit dem Pfad der Galerie, und räumt nur eigene Dateien weg", async () => {
    const synced = await ready();
    const photos = new MemoryImageStore();
    const galleryKey = "aaaaaaaa-1111-4222-8333-444455556666.jpg";
    await photos.put(galleryKey, { type: "image/jpeg", bytes: new Uint8Array(jpegBytes(8)) });
    const gallery = async (wanted: readonly string[]) => new Map(wanted.filter((id) => id === "g-1").map((id) => [id, { recipeId: "shakshuka", uri: `/api/images/${galleryKey}` }]));
    const first = await syncUserData(
      synced,
      "user:1",
      request({
        photos: {
          since: 0,
          changes: [
            { id: "p1", updatedAt: T(1), data: privatePhoto("shakshuka", jpeg(1)) },
            { id: "p2", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: "g-1" } },
          ],
        },
      }),
      photos,
      gallery,
    );
    const byId = new Map(first.kinds.photos!.changes.map((r) => [r.id, photoData(r)]));
    const own = byId.get("p1")?.uri;
    expect(photos.keys()).toEqual([galleryKey, imageKeyOf(own!)].sort());
    expect(byId.get("p2")?.uri).toBe(`/api/images/${galleryKey}`);
    // Beide gelöscht: Die eigene Datei ist weg, die der Galerie bleibt.
    await syncUserData(synced, "user:1", request({ photos: { since: 2, changes: [{ id: "p1", updatedAt: T(2), data: null }, { id: "p2", updatedAt: T(2), data: null }] } }), photos, gallery);
    expect(photos.keys()).toEqual([galleryKey]);
    // Ohne Nachschlagen in der Galerie bleibt ein öffentliches Foto ohne Pfad.
    const blind = await syncUserData(synced, "user:2", request({ photos: { since: 0, changes: [{ id: "p3", updatedAt: T(1), data: { recipeId: "shakshuka", createdAt: T(0), public: true, remoteId: "g-1" } }] } }), photos);
    expect(photoData(blind.kinds.photos?.changes[0])?.uri).toBeUndefined();
  });

  it("ändert bei vollem Konto nichts", async () => {
    const synced = await ready();
    const kind = { ...USER_DATA.settings, maxRecords: 1 };
    await synced.sync(kind, "user:1", 0, [{ id: "settings", updatedAt: T(1), data: { onboarded: true } }]);
    await expect(synced.sync(kind, "user:1", 1, [{ id: "settings-2", updatedAt: T(2), data: {} }])).rejects.toBeInstanceOf(SyncFullError);
    expect((await synced.records(kind, "user:1")).map((r) => r.id)).toEqual(["settings"]);
  });

  // V0.2 Teil 3a: Nach dem Widerruf löscht der Server das Abgeglichene (removeSyncedData). Ein Gerät, das vorher
  // abgeglichen hat, muss danach von vorn abgleichen – auch wenn ein anderes Gerät inzwischen mehr hochgeladen hat, als es
  // kannte; sonst ginge, was es schon hochgeladen hatte, nie wieder hoch, und vom anderen bekäme es nur einen Teil.
  const post = (ingredient: string, minute: number) => ({ id: `${ingredient}@2026-12-01`, updatedAt: T(minute), data: { amount: 100 + minute } });
  const withDatabase = (database: string, kinds: unknown) => UserDataSyncBody.parse({ database, kinds });

  it("sagt nach dem Löschen reset, auch wenn ein anderes Gerät inzwischen mehr hochgeladen hat", async () => {
    const synced = await ready();
    const database = await synced.databaseId();
    const laptop = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1), post("linsen", 2)] } }), images);
    expect(laptop.kinds.pantry?.rev).toBe(2);
    await removeSyncedData(synced, "user:1", images);
    expect(await synced.count(USER_DATA.pantry, "user:1")).toBe(0);
    // Nach dem erneuten Ja lädt das Handy von vorn hoch – drei Posten, mehr als der Laptop kannte.
    const phone = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1), post("hafer", 3), post("tofu", 4)] } }), images);
    expect(phone).not.toHaveProperty("reset");
    // Der Laptop mit seinem alten Stand: nichts übernommen, von vorn.
    const stale = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: laptop.kinds.pantry!.rev, changes: [post("nudeln", 5)] } }), images);
    expect(stale).toEqual({ owner: "user:1", database, reset: true, kinds: {} });
    expect(await synced.count(USER_DATA.pantry, "user:1")).toBe(3);
    // Von vorn: Er lädt alles hoch und bekommt alles, was der Server vorher hatte.
    const fresh = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1), post("linsen", 2), post("nudeln", 5)] } }), images);
    expect(fresh).not.toHaveProperty("reset");
    expect(ids(fresh.kinds.pantry?.changes)).toEqual(["hafer@2026-12-01", "reis@2026-12-01", "tofu@2026-12-01"]);
    expect(await synced.count(USER_DATA.pantry, "user:1")).toBe(5);
    // Danach gilt sein neuer Stand.
    const next = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: fresh.kinds.pantry!.rev } }), images);
    expect(next).not.toHaveProperty("reset");
    expect(next.kinds.pantry?.changes).toEqual([]);
  });

  it("gleicht nach dem Löschen nur einmal von vorn ab – auch ohne Daten", async () => {
    const synced = await ready();
    const database = await synced.databaseId();
    await syncUserData(synced, "user:1", withDatabase(database, { settings: { since: 0, changes: [{ id: "settings", updatedAt: T(1), data: { onboarded: true } }] } }), images);
    await removeSyncedData(synced, "user:1", images);
    const fresh = await syncUserData(synced, "user:1", withDatabase(database, { settings: { since: 0 }, pantry: { since: 0 } }), images);
    expect(fresh).not.toHaveProperty("reset");
    expect(fresh.kinds.settings?.changes).toEqual([]);
    const again = await syncUserData(synced, "user:1", withDatabase(database, { settings: { since: fresh.kinds.settings!.rev }, pantry: { since: fresh.kinds.pantry!.rev } }), images);
    expect(again).not.toHaveProperty("reset");
  });

  it("sagt reset, wenn die App eine Revision kennt, die der Server nicht hat – ältere Apps ohne Kennung wie bisher", async () => {
    const synced = await ready();
    const database = await synced.databaseId();
    const first = await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1), post("linsen", 2)] } }), images);
    // Etwa nach dem Zurückspielen einer älteren Sicherung der Datenbank.
    await synced.remove("user:1", USER_DATA.pantry);
    expect(await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: first.kinds.pantry!.rev } }), images)).toEqual({ owner: "user:1", database, reset: true, kinds: {} });
    // Ältere Apps ohne Kennung der Datenbank kennen reset nicht.
    await syncUserData(synced, "user:2", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1)] } }), images);
    await removeSyncedData(synced, "user:2", images);
    expect(await syncUserData(synced, "user:2", request({ pantry: { since: 1, changes: [post("hafer", 3)] } }), images)).not.toHaveProperty("reset");
    expect(await synced.count(USER_DATA.pantry, "user:2")).toBe(1);
  });

  it("löscht nur das Konto, das widerruft, und Arten, die es nie abgeglichen hat, bleiben bei 0", async () => {
    const synced = await ready();
    const database = await synced.databaseId();
    await syncUserData(synced, "user:1", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1)] } }), images);
    const other = await syncUserData(synced, "user:2", withDatabase(database, { pantry: { since: 0, changes: [post("reis", 1)] } }), images);
    await removeSyncedData(synced, "user:1", images);
    expect(await synced.count(USER_DATA.pantry, "user:2")).toBe(1);
    expect(await syncUserData(synced, "user:2", withDatabase(database, { pantry: { since: other.kinds.pantry!.rev } }), images)).not.toHaveProperty("reset");
    expect(await synced.revision(USER_DATA.settings, "user:1")).toBe(0);
  });
});
