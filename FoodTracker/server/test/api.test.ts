import { describe, expect, it } from "vitest";
import { Ai } from "../src/ai/provider.js";
import { createApp, DEFAULT_WEB_APP_URL } from "../src/app.js";
import { deliveryProvidersFromEnv } from "../src/delivery/providers.js";

/** Ohne KI, egal ob auf dem Rechner ein Claude-Schlüssel gesetzt ist oder Ollama läuft (KI-Tests: ai.test.ts). */
const noAi = new Ai({ hasAnthropicKey: false, ollama: { url: "http://ollama.test", model: "gemma4:e4b", numCtx: 1024, timeoutMs: 1000 } }, async () => {
  throw new TypeError("offline");
});
const app = createApp({
  auth: { appleAudiences: ["host.exp.Exponent"], googleAudiences: [], adminEmails: ["chefin@example.com"], allowDevLogin: true },
  ai: noAi,
});
const DEVICE_A = "device-aaaaaaaa";
const DEVICE_B = "device-bbbbbbbb";

const request = (method: string, path: string, body?: unknown, device = DEVICE_A) =>
  app.request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Device-Id": device },
  });
const post = (path: string, body: unknown, device?: string) => request("POST", path, body, device);
/** Anfrage mit Sitzungstoken eines angemeldeten Kontos. */
const authed = (token: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json", "X-Device-Id": DEVICE_A, Authorization: `Bearer ${token}` },
  });
const devLogin = async (name: string, email?: string) => (await (await post("/api/auth/dev", { name, email })).json()) as { token: string; user: { id: string; role: string } };

const ownRecipe = {
  id: "eigen_1",
  language: "de",
  name: "Omas Kartoffelsalat",
  steps: ["Kartoffeln kochen", "Mit Gurke mischen"],
  otherIngredients: ["Essig"],
  mealTypes: ["lunch"],
  ingredients: [{ ingredientId: "kartoffeln", amount: 300 }, { ingredientId: "gurke", amount: 0.5 }],
  cookMinutes: 30,
  tags: [],
  source: { kind: "eigen" },
};

const basePlan = { startDate: "2026-11-01", people: 2, kcalPerPersonPerDay: 2000, mealTypes: ["lunch", "dinner"] };

describe("Planung", () => {
  it("erstellt einen Monatsplan ohne KI-Wünsche", async () => {
    const res = await post("/api/plan", basePlan);
    expect(res.status).toBe(200);
    const { plan } = await res.json();
    expect(plan.startDate).toBe("2026-11-01");
    expect(plan.weeks).toHaveLength(4);
    expect(plan.weeks.flatMap((w: { meals: unknown[] }) => w.meals)).toHaveLength(60);
  });

  it("plant eigene Rezepte und fixierte Gerichte ein", async () => {
    const res = await post("/api/plan", {
      ...basePlan,
      recipes: [ownRecipe],
      locked: [{ day: 15, mealType: "lunch", recipeId: "eigen_1" }],
    });
    const { plan } = await res.json();
    const meals = plan.weeks.flatMap((w: { meals: { day: number; mealType: string; recipeId: string }[] }) => w.meals);
    expect(meals.find((m: { day: number; mealType: string }) => m.day === 15 && m.mealType === "lunch").recipeId).toBe("eigen_1");
  });

  it("plant im Tagesdialog entfernte Mahlzeiten nicht und hinzugefügte mit (V4.2)", async () => {
    const res = await post("/api/plan", {
      ...basePlan,
      skipped: ["2:lunch"],
      locked: [{ day: 4, mealType: "breakfast", recipeId: "porridge_beeren" }],
    });
    expect(res.status).toBe(200);
    const { plan } = await res.json();
    const keys = plan.weeks.flatMap((w: { meals: { day: number; mealType: string }[] }) => w.meals).map((m: { day: number; mealType: string }) => `${m.day}:${m.mealType}`);
    expect(keys).not.toContain("2:lunch");
    expect(keys).toContain("4:breakfast");
    expect(keys).toHaveLength(60);
    expect(plan.skipped).toEqual(["2:lunch"]);
    expect(plan.mealTypes).toEqual(["lunch", "dinner"]);
  });

  it("lehnt entfernte Plätze außerhalb des Monats oder mit unbekannter Mahlzeit ab", async () => {
    expect((await post("/api/plan", { ...basePlan, skipped: ["30:lunch"] })).status).toBe(400);
    expect((await post("/api/plan", { ...basePlan, skipped: ["2:brunch"] })).status).toBe(400);
    expect((await post("/api/plan", { ...basePlan, skipped: [2] })).status).toBe(400);
  });

  it("plant Gäste an einzelnen Plätzen für so viele Personen wie angegeben (V4.3)", async () => {
    const res = await post("/api/plan", { ...basePlan, slotPeople: { "2:lunch": 6, "9:dinner": 20 } });
    expect(res.status).toBe(200);
    const { plan } = await res.json();
    const meals: { day: number; mealType: string; portions: number }[] = plan.weeks.flatMap((w: { meals: unknown[] }) => w.meals);
    const portions = (day: number, mealType: string) => meals.find((m) => m.day === day && m.mealType === mealType)!.portions;
    // Dieselbe Portion je Person wie beim anderen Gericht des Tages.
    expect(portions(2, "lunch") / 6).toBeCloseTo(portions(2, "dinner") / 2, 9);
    expect(portions(9, "dinner") / 20).toBeCloseTo(portions(9, "lunch") / 2, 9);
    expect(plan.slotPeople).toEqual({ "2:lunch": 6, "9:dinner": 20 });
  });

  it("lehnt Gäste außerhalb des Monats, mit unbekannter Mahlzeit oder ungültiger Personenzahl ab", async () => {
    for (const slotPeople of [{ "30:lunch": 4 }, { "2:brunch": 4 }, { "x:lunch": 4 }, { "2:lunch": 0 }, { "2:lunch": 21 }, { "2:lunch": 2.5 }, { "2:lunch": "6" }, [["2:lunch", 6]]]) {
      expect((await post("/api/plan", { ...basePlan, slotPeople })).status, JSON.stringify(slotPeople)).toBe(400);
    }
  });

  // V5.3 Teil 2: ein doppelt gekochtes Gericht (Sonntagabend) mit seinen Resten (Montagmittag, nächste Woche).
  const sunday = { day: 6, mealType: "dinner" };
  const monday = { day: 7, mealType: "lunch" };
  const doubled = [
    { ...sunday, recipeId: "ofengemuese_feta", leftovers: monday },
    { ...monday, recipeId: "ofengemuese_feta", leftoverOf: sunday },
  ];

  it("plant doppelt gekochte Gerichte mit ihren Resten (V5.3)", async () => {
    const res = await post("/api/plan", { ...basePlan, locked: doubled });
    expect(res.status).toBe(200);
    const { plan } = await res.json();
    const meals: { day: number; mealType: string; portions: number; leftovers?: unknown; leftoverOf?: unknown }[] = plan.weeks.flatMap((w: { meals: unknown[] }) => w.meals);
    const rest = meals.find((m) => m.day === 7 && m.mealType === "lunch")!;
    expect(meals.find((m) => m.day === 6 && m.mealType === "dinner")!.leftovers).toEqual({ ...monday, portions: rest.portions });
    expect(rest.leftoverOf).toEqual(sunday);
  });

  it("plant mit „Reste einplanen“ die Abendessen doppelt für das Mittagessen am nächsten Tag (V5.3 Teil 4)", async () => {
    type Meal = { day: number; mealType: string; recipeId: string; leftovers?: { day: number; mealType: string }; leftoverOf?: unknown };
    const mealsOf = async (body: unknown) => {
      const res = await post("/api/plan", body);
      expect(res.status).toBe(200);
      const { plan } = await res.json();
      return plan.weeks.flatMap((w: { meals: Meal[] }) => w.meals) as Meal[];
    };
    const meals = await mealsOf({ ...basePlan, planLeftovers: true });
    const dinners = meals.filter((m) => m.leftovers);
    expect(dinners.length).toBeGreaterThanOrEqual(20);
    for (const dinner of dinners) {
      const rest = meals.find((m) => m.day === dinner.day + 1 && m.mealType === "lunch")!;
      expect(dinner.leftovers).toMatchObject({ day: dinner.day + 1, mealType: "lunch" });
      expect(rest).toMatchObject({ recipeId: dinner.recipeId, leftoverOf: { day: dinner.day, mealType: "dinner" } });
    }
    // Ohne die Angabe wie bisher; etwas anderes als Ja oder Nein nimmt der Server nicht an.
    expect((await mealsOf(basePlan)).some((m) => m.leftovers || m.leftoverOf)).toBe(false);
    expect((await post("/api/plan", { ...basePlan, planLeftovers: "ja" })).status).toBe(400);
  }, 30_000);

  it("lehnt Reste ab, die kein gültiges Paar mit ihrem Gericht ergeben", async () => {
    const [dish, rest] = doubled as unknown as [Record<string, unknown>, Record<string, unknown>];
    for (const locked of [
      [dish],
      [rest],
      [dish, { ...rest, recipeId: "kaesespaetzle" }],
      [dish, { ...rest, leftoverOf: { day: 5, mealType: "dinner" } }],
      [{ ...dish, leftovers: { day: 10, mealType: "lunch" } }, { ...rest, day: 10 }],
      [{ ...dish, leftovers: { day: 30, mealType: "lunch" } }, rest],
      [{ ...dish, leftovers: { day: 7, mealType: "brunch" } }, rest],
      [{ ...dish, leftovers: "7:lunch" }, rest],
    ]) {
      expect((await post("/api/plan", { ...basePlan, locked })).status, JSON.stringify(locked)).toBe(400);
    }
  });

  // V5.3 Teil 5: „Neu planen“ ab heute, gestern Abend doppelt gekocht – die Reste stehen heute Mittag.
  const leftoversFromYesterday = { day: 0, mealType: "lunch", recipeId: "ofengemuese_feta", leftoverOf: { day: -1, mealType: "dinner", portions: 2.4 } };

  it("plant Reste eines Gerichts von vor dem Plan mit den Portionen, die es für sie gekocht hat (V5.3 Teil 5)", async () => {
    const res = await post("/api/plan", { ...basePlan, locked: [leftoversFromYesterday] });
    expect(res.status).toBe(200);
    const { plan } = await res.json();
    const meals: { day: number; mealType: string; portions: number; leftoverOf?: unknown }[] = plan.weeks.flatMap((w: { meals: unknown[] }) => w.meals);
    const rest = meals.find((m) => m.day === 0 && m.mealType === "lunch")!;
    expect(rest).toMatchObject({ portions: 2.4, leftoverOf: { day: -1, mealType: "dinner" } });
  });

  it("lehnt Reste von vor dem Plan ohne Portionen, zu weit zurück oder neben Portionen im Plan ab", async () => {
    const [dish, rest] = doubled as unknown as [Record<string, unknown>, Record<string, unknown>];
    const before = leftoversFromYesterday;
    for (const locked of [
      [{ ...before, leftoverOf: { day: -1, mealType: "dinner" } }],
      [{ ...before, leftoverOf: { day: -1, mealType: "dinner", portions: 0 } }],
      [{ ...before, leftoverOf: { day: -1, mealType: "dinner", portions: "2" } }],
      [{ ...before, leftoverOf: { day: -4, mealType: "dinner", portions: 2 } }],
      [{ ...before, day: 3 }],
      [{ ...before, leftovers: { day: 1, mealType: "lunch" } }],
      [dish, { ...rest, leftoverOf: { day: 6, mealType: "dinner", portions: 2 } }],
    ]) {
      expect((await post("/api/plan", { ...basePlan, locked })).status, JSON.stringify(locked)).toBe(400);
    }
  });

  it("akzeptiert eigene Rezepte mit Foto und Videolink", async () => {
    const withMedia = {
      ...ownRecipe,
      media: { image: { uri: "data:image/jpeg;base64,AAAA" }, videos: [{ platform: "tiktok", url: "https://www.tiktok.com/@koch/video/1" }] },
    };
    expect((await post("/api/plan", { ...basePlan, recipes: [withMedia] })).status).toBe(200);
  });

  it("lehnt ungültige Pläne und Rezepte mit unbekannten Zutaten ab", async () => {
    expect((await post("/api/plan", { ...basePlan, startDate: "morgen" })).status).toBe(400);
    const bad = { ...ownRecipe, ingredients: [{ ingredientId: "einhorn", amount: 1 }] };
    expect((await post("/api/plan", { ...basePlan, recipes: [bad] })).status).toBe(400);
  });

  it("meldet nicht erfüllbare Präferenzen mit einem Fehlercode", async () => {
    const res = await post("/api/plan", { ...basePlan, mealTypes: ["breakfast"], diet: "vegan", maxCookMinutes: 1 });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("plan_no_recipe_for_meal");
  });

  it("liefert passende Alternativen für eine Mahlzeit", async () => {
    const res = await post("/api/recipes/matching", { diet: "vegan", mealType: "dinner", recipes: [ownRecipe] });
    const { recipeIds } = await res.json();
    expect(recipeIds).toContain("chili_sin_carne");
    expect(recipeIds).not.toContain("chili_con_carne");
    expect(recipeIds).not.toContain("eigen_1"); // nur Mittagessen
  });
});

describe("Rezept-Import", () => {
  it("akzeptiert nur Instagram- und TikTok-Links", async () => {
    const res = await post("/api/recipes/import", { url: "https://example.com/rezept" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("social_unsupported_url");
  });

  it("verlangt einen Link, Text oder Videobilder", async () => {
    expect((await post("/api/recipes/import", {})).status).toBe(400);
  });
});

describe("Community", () => {
  // Teilen nur mit Konto (Backlog V0.3 Teil 2b, Einzelheiten in sharing.test.ts); Favoriten auch ohne.
  it("teilt Rezepte, zählt Favoriten und lässt nur die Autorin löschen", async () => {
    const lena = await devLogin("Lena");
    const created = await authed(lena.token, "POST", "/api/community/recipes", { authorName: "Lena", recipe: ownRecipe });
    expect(created.status).toBe(201);
    const shared = await created.json();
    expect(shared.recipe.source).toEqual({ kind: "community", communityId: shared.id, author: "Lena" });

    const liked = await (await post(`/api/community/recipes/${shared.id}/like`, {}, DEVICE_B)).json();
    expect(liked).toMatchObject({ likes: 1, likedByMe: true, mine: false });

    const list = await (await request("GET", "/api/community/recipes?sort=popular", undefined, DEVICE_B)).json();
    expect(list[0].id).toBe(shared.id);
    expect(JSON.stringify(list)).not.toContain(lena.user.id);

    expect((await request("DELETE", `/api/community/recipes/${shared.id}`, undefined, DEVICE_B)).status).toBe(404);
    expect((await authed(lena.token, "DELETE", `/api/community/recipes/${shared.id}`)).status).toBe(204);
  });

  it("verlangt eine Geräte-ID", async () => {
    const res = await app.request("/api/community/recipes");
    expect(res.status).toBe(400);
  });
});

describe("Bewertungen, Fotos und Meldungen", () => {
  const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

  it("bewertet Rezepte und liefert den Schnitt", async () => {
    await post("/api/recipes/kaiserschmarrn/rating", { stars: 5 });
    const res = await post("/api/recipes/kaiserschmarrn/rating", { stars: 3 }, DEVICE_B);
    expect(await res.json()).toEqual({ avg: 4, count: 2, mine: 3 });
    const all = await (await request("GET", "/api/recipes/ratings")).json();
    expect(all.kaiserschmarrn).toEqual({ avg: 4, count: 2, mine: 5 });
    expect((await post("/api/recipes/kaiserschmarrn/rating", { stars: 6 })).status).toBe(400);
  });

  // Öffentliche Fotos nur mit Konto (Backlog V0.3 Teil 2b, Einzelheiten in sharing.test.ts); Sterne auch ohne.
  it("sammelt öffentliche Fotos, sortiert nach Bewertung und lässt nur die Urheberin löschen", async () => {
    const lena = await devLogin("Lena");
    const tom = await devLogin("Tom");
    const a = await (await authed(lena.token, "POST", "/api/recipes/shakshuka/photos", { authorName: "Lena", uri: photo })).json();
    const b = await (await authed(tom.token, "POST", "/api/recipes/shakshuka/photos", { authorName: "Tom", uri: photo })).json();
    expect(a.mine).toBe(true);
    // Eigene Fotos zählen nicht als Bewertung.
    expect((await (await authed(lena.token, "POST", `/api/photos/${a.id}/rating`, { stars: 5 })).json()).count).toBe(0);
    await post(`/api/photos/${b.id}/rating`, { stars: 5 });
    const list = await (await request("GET", "/api/recipes/shakshuka/photos", undefined, DEVICE_B)).json();
    expect(list.map((p: { id: string }) => p.id)).toEqual([b.id, a.id]);
    expect(JSON.stringify(list)).not.toContain(lena.user.id);
    const top = await (await request("GET", "/api/recipes/top-photos")).json();
    expect(top.shakshuka.id).toBe(b.id);

    expect((await authed(tom.token, "DELETE", `/api/photos/${a.id}`)).status).toBe(404);
    expect((await authed(lena.token, "DELETE", `/api/photos/${a.id}`)).status).toBe(204);
  });

  it("nimmt eigene Sterne zurück – für Rezepte und Fotos (DELETE …/rating)", async () => {
    await post("/api/recipes/shakshuka/rating", { stars: 4 });
    await post("/api/recipes/shakshuka/rating", { stars: 2 }, DEVICE_B);
    const back = await request("DELETE", "/api/recipes/shakshuka/rating");
    expect(back.status).toBe(200);
    expect(await back.json()).toEqual({ avg: 2, count: 1, mine: null });
    expect((await (await request("GET", "/api/recipes/ratings")).json()).shakshuka).toEqual({ avg: 2, count: 1, mine: null });
    expect((await (await request("GET", "/api/recipes/ratings", undefined, DEVICE_B)).json()).shakshuka).toEqual({ avg: 2, count: 1, mine: 2 });
    expect((await request("DELETE", `/api/recipes/${"x".repeat(201)}/rating`)).status).toBe(400);

    const tom = await devLogin("Tom");
    const theirs = await (await authed(tom.token, "POST", "/api/recipes/linsen_dal/photos", { authorName: "Tom", uri: photo })).json();
    await post(`/api/photos/${theirs.id}/rating`, { stars: 5 });
    const unrated = await request("DELETE", `/api/photos/${theirs.id}/rating`);
    expect(unrated.status).toBe(200);
    expect(await unrated.json()).toMatchObject({ id: theirs.id, count: 0, myRating: null });
    expect((await request("DELETE", "/api/photos/gibt-es-nicht/rating")).status).toBe(404);
  });

  it("nennt „Bewertung zurücknehmen“ in /api/health – nur dann zeigt die App den Knopf (ältere Server kennen es nicht)", async () => {
    expect(await (await request("GET", "/api/health")).json()).toMatchObject({ ratings: { remove: true } });
  });

  it("nimmt nur Bilder als data-URI an", async () => {
    const { token } = await devLogin("Lena");
    expect((await authed(token, "POST", "/api/recipes/shakshuka/photos", { uri: "https://example.com/x.jpg" })).status).toBe(400);
  });

  it("sammelt Meldungen zu Rezepten", async () => {
    expect((await post("/api/recipes/linsen_dal/flags", { reason: "image", note: "Foto zeigt ein Restaurant" })).status).toBe(204);
    await post("/api/recipes/linsen_dal/flags", { reason: "text" }, DEVICE_B);
    expect((await post("/api/recipes/linsen_dal/flags", { reason: "egal" })).status).toBe(400);
    // Meldungen sehen nur Admins.
    expect((await request("GET", "/api/recipes/flags")).status).toBe(401);
    const { token } = await devLogin("Chefin", "chefin@example.com");
    const flags = await (await authed(token, "GET", "/api/recipes/flags")).json();
    expect(flags[0]).toMatchObject({ recipeId: "linsen_dal", count: 2, reasons: { image: 1, text: 1 }, notes: ["Foto zeigt ein Restaurant"] });
  });
});

describe("Konten, Rollen und Admin-Bereich", () => {
  it("meldet an, liefert das eigene Konto und meldet ab", async () => {
    const { token, user } = await devLogin("Mia", "mia@example.com");
    expect(user.role).toBe("user");
    const me = await (await authed(token, "GET", "/api/auth/me")).json();
    expect(me).toMatchObject({ name: "Mia", email: "mia@example.com", role: "user", provider: "dev" });
    expect((await authed(token, "PATCH", "/api/auth/me", { name: "Mia K." })).status).toBe(200);
    expect((await authed(token, "POST", "/api/auth/logout")).status).toBe(204);
    expect((await authed(token, "GET", "/api/auth/me")).status).toBe(401);
  });

  it("lehnt ungültige Apple-Tokens ab und meldet fehlende Google-Konfiguration", async () => {
    expect((await post("/api/auth/apple", { identityToken: "kein.gueltiges.token" })).status).toBe(401);
    expect((await post("/api/auth/google", { idToken: "kein.gueltiges.token" })).status).toBe(501);
  });

  it("zeigt im Nutzerverzeichnis keine E-Mail-Adressen", async () => {
    const { token } = await devLogin("Paul", "paul@example.com");
    expect((await request("GET", "/api/users")).status).toBe(401);
    // Ins Verzeichnis kommt nur, wer zustimmt (Backlog V0.2 Teil 5; Einzelheiten in consents.test.ts).
    expect((await authed(token, "PUT", "/api/consents/directory", { version: 1 })).status).toBe(200);
    const list = await (await authed(token, "GET", "/api/users")).json();
    expect(list.some((u: { name: string }) => u.name === "Paul")).toBe(true);
    expect(JSON.stringify(list)).not.toContain("@example.com");
  });

  it("lässt nur Admins Rollen vergeben, sperren und den letzten Admin nicht entmachten", async () => {
    const admin = await devLogin("Chefin", "chefin@example.com");
    expect(admin.user.role).toBe("admin");
    const normal = await devLogin("Nora", "nora@example.com");
    expect((await authed(normal.token, "GET", "/api/admin/users")).status).toBe(403);

    const all = await (await authed(admin.token, "GET", "/api/admin/users")).json();
    expect(all.find((u: { id: string }) => u.id === normal.user.id).email).toBe("nora@example.com");

    expect((await authed(admin.token, "PATCH", `/api/admin/users/${admin.user.id}`, { role: "user" })).status).toBe(400);
    const promoted = await (await authed(admin.token, "PATCH", `/api/admin/users/${normal.user.id}`, { role: "admin" })).json();
    expect(promoted.role).toBe("admin");
    await authed(admin.token, "PATCH", `/api/admin/users/${normal.user.id}`, { role: "user", blocked: true });
    // Gesperrte Konten verlieren ihre Sitzung und können sich nicht mehr anmelden.
    expect((await authed(normal.token, "GET", "/api/auth/me")).status).toBe(401);
    expect((await post("/api/auth/dev", { name: "Nora", email: "nora@example.com" })).status).toBe(403);
  });

  it("lässt Admins Katalogrezepte ändern und ausblenden", async () => {
    const admin = await devLogin("Chefin", "chefin@example.com");
    const normal = await devLogin("Ben", "ben@example.com");
    expect((await authed(normal.token, "PUT", "/api/admin/recipes/shakshuka", { name: "X" })).status).toBe(403);
    expect((await authed(admin.token, "PUT", "/api/admin/recipes/shakshuka", { name: "Shakshuka (neu)", cookMinutes: 20 })).status).toBe(200);
    expect((await authed(admin.token, "PUT", "/api/admin/recipes/linsen_dal", { hidden: true })).status).toBe(200);
    expect((await authed(admin.token, "PUT", "/api/admin/recipes/gibt_es_nicht", { name: "X" })).status).toBe(404);

    const overrides = await (await request("GET", "/api/recipes/overrides")).json();
    expect(overrides.shakshuka.patch).toEqual({ name: "Shakshuka (neu)", cookMinutes: 20 });
    const catalog = await (await request("GET", "/api/catalog")).json();
    expect(catalog.recipes.find((r: { id: string }) => r.id === "shakshuka").name).toBe("Shakshuka (neu)");
    expect(catalog.recipes.some((r: { id: string }) => r.id === "linsen_dal")).toBe(false);

    expect((await authed(admin.token, "DELETE", "/api/admin/recipes/linsen_dal")).status).toBe(204);
    const restored = await (await request("GET", "/api/catalog")).json();
    expect(restored.recipes.some((r: { id: string }) => r.id === "linsen_dal")).toBe(true);
  });

  it("lässt Admins fremde Fotos und Community-Rezepte entfernen", async () => {
    const admin = await devLogin("Chefin", "chefin@example.com");
    const tom = await devLogin("Tom", "tom@example.com");
    const photo = await (await authed(tom.token, "POST", "/api/recipes/minestrone/photos", { uri: "data:image/jpeg;base64,/9j/4AAQ" })).json();
    const shared = await (await authed(tom.token, "POST", "/api/community/recipes", { authorName: "Tom", recipe: ownRecipe })).json();
    expect((await post("/api/admin/photos", {})).status).toBe(404);
    expect((await authed(admin.token, "DELETE", `/api/admin/photos/${photo.id}`)).status).toBe(204);
    expect((await authed(admin.token, "DELETE", `/api/admin/community/${shared.id}`)).status).toBe(204);
  });
});

describe("Lieferdienst", () => {
  // Benjamins Antwort 5 vom 10.12.2026 (Backlog V0.1 Teil 3): „Liefern lassen“ nur mit einem echten Anbieter. Den gibt es
  // noch nicht; den Demo-Anbieter, der Bestellung und Lieferung nur simuliert, nennt der Server nur mit DELIVERY_DEMO=1.
  const reis = { ingredientId: "reis", unit: "g", needed: 1, fromPantry: 0, packs: 1, packSize: 500, price: 1, leftover: 0, durable: true };
  const demoApp = createApp({ ai: noAi, delivery: deliveryProvidersFromEnv({ DELIVERY_DEMO: "1" }) });
  const atDemo = (method: string, path: string, body?: unknown) =>
    demoApp.request(path, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Device-Id": DEVICE_A },
    });

  it("nennt ohne Einstellung keinen Lieferdienst und nimmt auch beim Demo-Anbieter nichts an", async () => {
    const list = await request("GET", "/api/delivery/providers");
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual([]);
    expect((await post("/api/delivery/orders", { providerId: "demo", items: [reis] })).status).toBe(404);
    const ordered = await (await atDemo("POST", "/api/delivery/orders", { providerId: "demo", items: [reis] })).json();
    // Auch eine Bestellung, die ein Server mit Demo angenommen hat, kennt ein Server ohne Demo nicht.
    expect((await request("GET", `/api/delivery/demo/orders/${ordered.id}`)).status).toBe(404);
  });

  it("nimmt den Demo-Anbieter nur mit DELIVERY_DEMO=1", () => {
    expect(deliveryProvidersFromEnv({ DELIVERY_DEMO: "1" }).map((p) => p.id)).toEqual(["demo"]);
    expect(deliveryProvidersFromEnv({ DELIVERY_DEMO: " 1 " }).map((p) => p.id)).toEqual(["demo"]);
    for (const value of [undefined, "", "0", "true", "ja"]) expect(deliveryProvidersFromEnv({ DELIVERY_DEMO: value })).toEqual([]);
  });

  it("bestellt mit DELIVERY_DEMO=1 beim Demo-Lieferdienst und bucht die Lieferung in den Vorrat", async () => {
    expect(await (await atDemo("GET", "/api/delivery/providers")).json()).toEqual([
      { id: "demo", name: "Demo-Lieferdienst", description: "Simuliert Bestellung und Lieferung – zum Ausprobieren ohne echten Anbieter." },
    ]);
    const { plan } = await (await atDemo("POST", "/api/plan", { ...basePlan, people: 1, mealTypes: ["dinner"] })).json();
    const week = plan.weeks[0];
    const orderRes = await atDemo("POST", "/api/delivery/orders", { providerId: "demo", items: week.shoppingList });
    expect(orderRes.status).toBe(201);
    const order = await orderRes.json();

    const { order: delivered, pantry } = await (await atDemo("GET", `/api/delivery/demo/orders/${order.id}`)).json();
    expect(delivered.status).toBe("geliefert");
    expect(pantry).toHaveLength(week.shoppingList.filter((i: { packs: number }) => i.packs > 0).length);
  });

  it("meldet unbekannte Lieferdienste", async () => {
    expect((await atDemo("POST", "/api/delivery/orders", { providerId: "gibtsnicht", items: [reis] })).status).toBe(404);
  });
});

describe("GET /", () => {
  it("leitet zur Web-Version weiter statt 404", async () => {
    const res = await app.request("/");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(DEFAULT_WEB_APP_URL);
  });
});
