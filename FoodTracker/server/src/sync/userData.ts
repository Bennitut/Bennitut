import { z } from "zod";
import { batches, placeholders, type Queryable } from "../storage/db.js";
import { decodeDataUri, imageKeyOf, imageUri, newImageKey, toDataUri, type ImageStore } from "../storage/images.js";
import type { PhotoQuota, PhotoSpace } from "../storage/photoQuota.js";
import { SyncStore, type SyncKind, type SyncRecord, type SyncResult } from "../storage/sync.js";

// Abgleich der Daten eines Kontos zwischen seinen Geräten (Vorrang 1, 9.2 Teil 4 bis 6; Gegenstück in der App:
// app/src/lib/dataSync.ts). Gespeichert in der allgemeinen Tabelle sync_records wie das Tagebuch – aber nur mit Konto.
// Ohne Konto bleiben diese Daten auf dem Gerät: Eine Sicherung unter der Geräte-ID brächte nichts zurück (mit den Daten
// des Geräts ist auch seine Geräte-ID weg), und Allergien und Körperdaten sind Gesundheitsangaben, die der Server dann
// ohne Nutzen hätte.
//
// Arten und ihre Einträge – je Eintrag gewinnt die neuere Fassung, bei gleichem Zeitpunkt die des Servers:
//  - „settings“: ein Eintrag „settings“ mit Profil, Fragebogen, Sprache und Region (Einstellungen der App).
//  - „plan“: „plan“ mit dem Monatsplan und den Rezepten darin, die nicht im Katalog stehen – KI-Rezepte und (seit V5.8
//    Teil 4b) eigene bzw. importierte ohne Foto, damit jedes Gerät des Haushalts jedes Gericht öffnen kann; dazu je
//    Häkchen ein kleiner Eintrag, dessen ID den Plan (Startdatum) nennt: „e:<Start>:<Tag>:<Mahlzeit>“ gegessen,
//    „c:<Start>:<Woche>:<Zutat>“ abgehakt und „b:<Start>:<Woche>:<Zutat>“ in den Vorrat gebucht. So geht kein Häkchen
//    verloren, wenn zwei Geräte gleichzeitig abhaken. Häkchen eines anderen Plans als des aktuellen löscht der Server
//    (sie gehören zu einem abgelösten Plan).
//  - „pantry“: je Vorratsposten (Zutat und Einkaufstag, „<Zutat>@<JJJJ-MM-TT>“) die Menge.
//  - „recipes“: je eigenem bzw. importiertem Rezept (ID des Rezepts) `{ recipe, sharedAs? }` – `sharedAs` ist die
//    Community-ID, wenn es geteilt ist. Das Foto gehört nicht in die Datenbank: Eine data-URI legt der Server beim
//    Speichern in den Bildspeicher (dem Rezept zugeordnet) und speichert den Pfad; die App bekommt diese Fassung zurück.
//  - „favorites“: je Favorit (ID des Rezepts) `{}` bzw. bei Community-Rezepten `{ recipe }` mit der gespeicherten Kopie.
//  - „texts“: je Rezept und Sprache ein Text – „t:<Sprache>:<Rezept>“ von der KI übersetzt, „o:<Sprache>:<Rezept>“ mit
//    der KI verbessert (ersetzt das Original).
//  - „photos“: je eigenem Foto aus der Galerie eines Rezepts (ID des Fotos in der App) `{ recipeId, createdAt, public,
//    remoteId?, uri? }`. Private („Nur ich“) wie die Fotos eigener Rezepte: Eine data-URI legt der Server in den
//    Bildspeicher (eigene Datei je Eintrag) und speichert den Pfad. Öffentliche liegen schon in der Galerie
//    (recipe_photos, `remoteId`): Der Server trägt deren Pfad ein, legt keine eigene Datei an und löscht die der Galerie
//    nie – so sehen auch die anderen Geräte das Foto und können es löschen.
//  - „history“: Verlauf vergangener Plan-Tage (V4.1 Teil 3, in der App lib/planHistory.ts) – je Tag ein Eintrag mit dem
//    Datum als ID („2026-12-08“) und `{ meals }`: je Mahlzeit Rezept (ID und Name), Portionen, kcal pro Portion und ob
//    gegessen. Für immer: Die App schickt keine Löschmarken, nur „Konto löschen“ entfernt den Verlauf.
//  - „extras“: Zeilen „Zusätzlich“ der Einkaufsliste (V5.2 Teil 4b, in der App lib/shoppingExtras.ts) – Fehlendes aus
//    „Was kann ich kochen?“, unabhängig vom Plan. Je Zutat ein Eintrag (ID der Zutat, „spinat“) mit `{ needs, checked,
//    addedAt }`: je Rezept die fehlende Menge, ob abgehakt und wann die Zeile dazukam. In den Vorrat gebucht bzw. mit „✕“
//    von der Liste genommen: Löschmarke.
// Der Server prüft nur die Form (IDs, Größe, ein paar Pflichtfelder), nicht den ganzen Inhalt: Die Daten sieht nur das
// Konto selbst (bzw. sein Haushalt), und eine neuere App mit zusätzlichen Feldern soll mit einem älteren Server weiter
// abgleichen können.
//
// Haushalt teilen (Backlog V5.8 Teil 2): Für Mitglieder eines Haushalts liegen „plan“ (mit den Häkchen der
// Einkaufsliste), „pantry“ und „extras“ beim Haushalt („household:<ID>“, SHARED_KINDS), alle übrigen Arten beim Konto –
// auch der Verlauf vergangener Plan-Tage, den jedes Gerät wie bisher selbst einträgt. Wem eine Art gehört, bestimmt
// allein der Server (die Mitgliedschaft in household/store.ts); die Antwort nennt es (`owners`), damit die App einen
// Wechsel merkt. Was beim Anlegen, Beitreten und Gehen mit den Daten geschieht: sync/household.ts.

/** Zeitpunkt in einheitlicher ISO-Form (mit Millisekunden und „Z“), damit Server und App gleich vergleichen. */
export const IsoTime = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), "Kein Zeitpunkt")
  .transform((s) => new Date(s).toISOString());

/** Höchstens die größte Revision, die Postgres speichern kann (INTEGER, storage/sync.ts). */
const Rev = z.number().int().min(0).max(2_147_483_647).default(0);

export const USER_DATA_KINDS = ["settings", "plan", "pantry", "recipes", "favorites", "texts", "photos", "history", "extras"] as const;

/** Ein Foto als data-URI (vom Gerät, noch nicht im Bildspeicher). */
const isDataImage = (uri: unknown) => typeof uri === "string" && /^data:image\//i.test(uri);
/** Foto eines gespeicherten bzw. geschickten Rezept-Eintrags (`{ recipe, sharedAs? }`). */
const recipeUri = (data: unknown): unknown => (data as { recipe?: { media?: { image?: { uri?: unknown } } } } | null)?.recipe?.media?.image?.uri;
const isPublic = (data: unknown) => (data as { public?: unknown } | null)?.public === true;
/** Bild eines privaten eigenen Fotos der Galerie (öffentliche zeigen auf die Galerie). */
const privatePhotoUri = (data: unknown): unknown => (isPublic(data) ? undefined : (data as { uri?: unknown } | null)?.uri);
export type UserDataKindName = (typeof USER_DATA_KINDS)[number];

/** Was Mitglieder eines Haushalts teilen: Plan mit Einkaufsliste, Vorrat und die Zeilen „Zusätzlich“ (V5.8 Teil 2). */
export const SHARED_KINDS = ["plan", "pantry", "extras"] as const satisfies readonly UserDataKindName[];
export type SharedKindName = (typeof SHARED_KINDS)[number];
const isShared = (name: UserDataKindName): name is SharedKindName => (SHARED_KINDS as readonly string[]).includes(name);

/** Besitzer der geteilten Arten eines Haushalts in sync_records. */
export const householdOwner = (householdId: string) => `household:${householdId}`;

interface UserDataKind extends SyncKind {
  /** Ist das eine zulässige Eintrags-ID dieser Art? */
  validId: (id: string) => boolean;
  /** Schema für den Inhalt eines Eintrags (Löschmarken haben keinen). */
  schema: (id: string) => z.ZodType;
  /** Höchstens so viele Zeichen JSON pro Eintrag (so wie geschickt, bei Rezepten mit dem Foto als data-URI). */
  maxJson: number;
}

const DATE = "\\d{4}-\\d{2}-\\d{2}";
const INGREDIENT = "[a-z0-9_]{1,60}";
const MARK = new RegExp(`^(?:e:${DATE}:\\d{1,2}:(?:breakfast|lunch|dinner)|[cb]:${DATE}:\\d:${INGREDIENT})$`);
const POST = new RegExp(`^${INGREDIENT}@${DATE}$`);
/** Eine Zeile „Zusätzlich“ der Einkaufsliste: die ID der Zutat. */
const EXTRA = new RegExp(`^${INGREDIENT}$`);
/** Ein Tag im Verlauf vergangener Plan-Tage. */
const DAY = new RegExp(`^${DATE}$`);
/** IDs von Rezepten: Katalog („linsen_dal“), eigene („eigen_…“), importierte („import_…“), Community („community_<UUID>“). */
const RECIPE_ID = "[A-Za-z0-9_-]{1,100}";
const RECIPE = new RegExp(`^${RECIPE_ID}$`);
/** „t:en:linsen_dal“ (übersetzt) bzw. „o:de:eigen_…“ (verbessert). */
const TEXT = new RegExp(`^[to]:[a-z]{2,3}(?:-[A-Z]{2})?:${RECIPE_ID}$`);
/** Startdatum des Plans, zu dem ein Häkchen gehört („c:2026-11-27:0:reis“ → „2026-11-27“). */
export const markStart = (id: string) => id.slice(2, 12);

/** Rezept ohne Foto höchstens so groß (Zeichen JSON); ein Rezept hat meist 1–5 KB. */
export const MAX_RECIPE_JSON = 100_000;
/**
 * Foto eines eigenen Rezepts als data-URI höchstens so lang (rund 1,5 MB Bild). Die App verkleinert Fotos beim Aufnehmen
 * auf 800 px (rund 100 KB), Vorschaubilder importierter Rezepte haben höchstens rund 450 KB.
 */
export const MAX_IMAGE_URI = 2_000_000;

/** Höchstens so viele Rezepte im Eintrag „plan“ (in der App lib/dataSync.ts, ein Test vergleicht beide). */
export const MAX_PLAN_RECIPES = 300;

const Settings = z.record(z.string(), z.unknown());
const Plan = z
  .object({
    plan: z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), weeks: z.array(z.object({}).passthrough()).min(1).max(8) }).passthrough(),
    /** Rezepte des Plans, die nicht im Katalog stehen: KI-Vorschläge, eigene und importierte (V5.8 Teil 4b, ohne Foto). */
    recipes: z.array(z.object({ id: z.string().min(1).max(100) }).passthrough()).max(MAX_PLAN_RECIPES),
  })
  .passthrough();
const Mark = z.object({}).passthrough();
const Post = z.object({ amount: z.number().min(0).max(1_000_000) }).passthrough();

/** Ein Rezept, so weit es der Server prüft: ID, Name, Zutaten, Mahlzeiten und – falls vorhanden – das Foto. */
const RecipeShape = z
  .object({
    id: z.string().regex(RECIPE),
    name: z.string().max(500),
    ingredients: z.array(z.unknown()).max(300),
    mealTypes: z.array(z.unknown()).max(10),
    media: z.object({ image: z.object({ uri: z.string().max(MAX_IMAGE_URI) }).passthrough().optional() }).passthrough().optional(),
  })
  .passthrough();
type RecipeData = z.infer<typeof RecipeShape>;
type RecipeImage = NonNullable<NonNullable<RecipeData["media"]>["image"]>;

/** Rezept mit anderem (bzw. ohne) Foto; ohne Foto fällt `media.image` ganz weg. */
function withImage<R extends { media?: { image?: unknown } }>(recipe: R, image: RecipeImage | undefined): R {
  const { image: _old, ...media } = recipe.media ?? {};
  const next = image ? { ...media, image } : media;
  const { media: _media, ...rest } = recipe;
  return (Object.keys(next).length > 0 ? { ...rest, media: next } : rest) as R;
}

const recipeFits = (recipe: RecipeData) => JSON.stringify(withImage(recipe, undefined)).length <= MAX_RECIPE_JSON;

const OwnRecipe = (id: string) =>
  z
    .object({ recipe: RecipeShape, sharedAs: z.string().min(1).max(100).optional() })
    .passthrough()
    .refine((d) => d.recipe.id === id, "ID des Rezepts passt nicht zum Eintrag")
    .refine((d) => recipeFits(d.recipe), "Rezept zu groß");
type OwnRecipeData = z.infer<ReturnType<typeof OwnRecipe>>;

const Favorite = (id: string) =>
  z
    .object({ recipe: RecipeShape.optional() })
    .passthrough()
    .refine((d) => !d.recipe || d.recipe.id === id, "ID des Rezepts passt nicht zum Eintrag");

const Text = z
  .object({
    name: z.string().max(500),
    steps: z.array(z.string().max(5000)).max(200).optional(),
    otherIngredients: z.array(z.string().max(500)).max(300).optional(),
  })
  .passthrough();

/** Eigenes Foto der Galerie ohne das Foto selbst höchstens so groß (Zeichen JSON); meist rund 150. */
export const MAX_PHOTO_JSON = 2000;

/** Eigenes Foto aus der Galerie eines Rezepts; öffentliche mit der ID in der Galerie (`remoteId`). */
const OwnPhoto = z
  .object({
    recipeId: z.string().regex(RECIPE),
    createdAt: z.string().max(40),
    public: z.boolean(),
    remoteId: z.string().min(1).max(100).nullable().optional(),
    uri: z.string().max(MAX_IMAGE_URI).optional(),
  })
  .passthrough()
  .refine((d) => !d.public || typeof d.remoteId === "string", "Öffentliches Foto ohne ID in der Galerie")
  .refine((d) => {
    const { uri: _uri, ...rest } = d;
    return JSON.stringify(rest).length <= MAX_PHOTO_JSON;
  }, "Eintrag zu groß");
type OwnPhotoData = z.infer<typeof OwnPhoto>;

/**
 * Ein Gericht an einem vergangenen Plan-Tag, mit denselben Grenzen wie in der App (lib/planHistory.ts). Die Mahlzeit nur
 * als Text: Eine neuere App mit weiteren Mahlzeiten soll weiter abgleichen können.
 */
const PastMeal = z
  .object({
    mealType: z.string().min(1).max(30),
    recipeId: z.string().min(1).max(200),
    recipeName: z.string().max(300),
    portions: z.number().min(0).max(1000),
    kcalPerPortion: z.number().min(0).max(100_000),
    eaten: z.boolean(),
  })
  .passthrough();
const PastDay = z.object({ meals: z.array(PastMeal).max(10) }).passthrough();

/** Höchstens so viele Rezepte je Zeile „Zusätzlich“ (meist eins oder zwei). */
export const MAX_EXTRA_RECIPES = 200;
/**
 * Eine Zeile „Zusätzlich“ der Einkaufsliste, mit denselben Grenzen wie in der App (lib/shoppingExtras.ts): je Rezept eine
 * Menge über 0 (wie eine Menge im Vorrat höchstens 1.000.000), abgehakt oder nicht, und wann sie dazukam (bei Zeilen von
 * vor dem Abgleich auch leer).
 */
const Extra = z
  .object({
    needs: z
      .record(z.string().regex(RECIPE), z.number().positive().max(1_000_000))
      .refine((needs) => Object.keys(needs).length >= 1 && Object.keys(needs).length <= MAX_EXTRA_RECIPES, "Ohne Rezept bzw. zu viele Rezepte"),
    checked: z.boolean(),
    addedAt: z.string().max(40),
  })
  .passthrough();
type ExtraData = z.infer<typeof Extra>;

/**
 * Nach Änderungen am Plan: Häkchen, die nicht zum aktuellen Plan des Kontos gehören, entfernen – ohne Löschmarke, die
 * Geräte verwerfen sie ohnehin, sobald sie den neuen Plan haben. So wächst die Tabelle nicht mit jedem Monat.
 */
async function pruneMarks(tx: Queryable, owner: string): Promise<string[]> {
  const row = await tx.get<{ data: string | null }>("SELECT data FROM sync_records WHERE owner = ? AND kind = ? AND id = ?", [owner, "plan", "plan"]);
  let start: unknown = null;
  if (row?.data) start = (JSON.parse(row.data) as { plan?: { startDate?: unknown } }).plan?.startDate ?? null;
  const marks = await tx.all<{ id: string }>("SELECT id FROM sync_records WHERE owner = ? AND kind = ? AND id <> ?", [owner, "plan", "plan"]);
  const stale = marks.map((m) => m.id).filter((id) => markStart(id) !== start);
  for (const batch of batches(stale)) {
    await tx.run(`DELETE FROM sync_records WHERE owner = ? AND kind = ? AND id IN (${placeholders(batch)})`, [owner, "plan", ...batch]);
  }
  return stale;
}

/**
 * Die Arten mit ihren Grenzen. Bei allen gewinnt bei gleichem Zeitpunkt der Server (`serverWinsTies`): Was ein Gerät
 * schon vor dem Abgleich hatte, trägt den Zeitpunkt 0 – so übernimmt ein Konto beim ersten Abgleich, was das erste
 * Gerät mitbringt, und die weiteren Geräte bekommen dessen Fassung, statt dass jedes seine behält.
 */
export const USER_DATA: Record<UserDataKindName, UserDataKind> = {
  settings: { name: "settings", pageSize: 10, maxRecords: 10, serverWinsTies: true, maxJson: 20_000, validId: (id) => id === "settings", schema: () => Settings },
  plan: {
    name: "plan",
    pageSize: 2000,
    // Ein Monatsplan hat rund 400 Häkchen (90 Mahlzeiten, je Woche bis zu 40 Zeilen abgehakt und gebucht).
    maxRecords: 5000,
    serverWinsTies: true,
    // Ein Monatsplan für vier Personen hat rund 50 KB.
    maxJson: 1_000_000,
    validId: (id) => id === "plan" || MARK.test(id),
    schema: (id) => (id === "plan" ? Plan : Mark),
    afterChanges: pruneMarks,
  },
  pantry: { name: "pantry", pageSize: 2000, maxRecords: 5000, serverWinsTies: true, maxJson: 500, validId: (id) => POST.test(id), schema: () => Post },
  // Gespeichert ohne Foto (höchstens 100 KB, meist 1–5 KB); 200 pro Antwort sind schlimmstenfalls 20 MB.
  recipes: {
    name: "recipes",
    pageSize: 200,
    maxRecords: 3000,
    serverWinsTies: true,
    // Dieselbe Fassung mit dem Foto selbst, die gespeicherte hat keins (Umzug, siehe SyncKind.incomingWinsTie).
    incomingWinsTie: (incoming, current) => isDataImage(recipeUri(incoming.data)) && recipeUri(current.data) === undefined,
    maxJson: MAX_RECIPE_JSON + MAX_IMAGE_URI + 1000,
    validId: (id) => RECIPE.test(id),
    schema: OwnRecipe,
  },
  favorites: { name: "favorites", pageSize: 500, maxRecords: 5000, serverWinsTies: true, maxJson: MAX_RECIPE_JSON, validId: (id) => RECIPE.test(id), schema: Favorite },
  // Fünf Sprachen, übersetzt und verbessert, für alle Katalogrezepte und viele eigene.
  texts: { name: "texts", pageSize: 1000, maxRecords: 20_000, serverWinsTies: true, maxJson: 100_000, validId: (id) => TEXT.test(id), schema: () => Text },
  // Gespeichert ohne Foto (Pfad statt data-URI, rund 150 Zeichen); die Galerie erlaubt 5 öffentliche je Rezept.
  photos: {
    name: "photos",
    pageSize: 1000,
    maxRecords: 2000,
    serverWinsTies: true,
    // Ein privates Foto mit dem Bild selbst, die gespeicherte Fassung hat keins (Umzug, wie bei Rezepten).
    incomingWinsTie: (incoming, current) => isDataImage(privatePhotoUri(incoming.data)) && privatePhotoUri(current.data) === undefined && !isPublic(current.data),
    maxJson: MAX_PHOTO_JSON + MAX_IMAGE_URI,
    validId: (id) => RECIPE.test(id),
    schema: () => OwnPhoto,
  },
  // Ein Eintrag je Tag, meist drei Gerichte mit rund 150 Zeichen; 40.000 Tage sind rund 109 Jahre („für immer“).
  history: { name: "history", pageSize: 1000, maxRecords: 40_000, serverWinsTies: true, maxJson: 10_000, validId: (id) => DAY.test(id), schema: () => PastDay },
  // Je Zutat höchstens ein Eintrag (auch als Löschmarke) – der Katalog hat einige hundert; meist rund 100 Zeichen.
  extras: { name: "extras", pageSize: 1000, maxRecords: 2000, serverWinsTies: true, maxJson: 20_000, validId: (id) => EXTRA.test(id), schema: () => Extra },
};

const changeFor = (kind: UserDataKind) =>
  z.object({ id: z.string().min(1).max(120), updatedAt: IsoTime, data: z.unknown() }).transform((c, ctx): SyncRecord => {
    if (!kind.validId(c.id)) {
      ctx.addIssue({ code: "custom", message: `Unbekannte ID für ${kind.name}`, path: ["id"] });
      return z.NEVER;
    }
    if (c.data === null) return { id: c.id, updatedAt: c.updatedAt, data: null };
    const parsed = kind.schema(c.id).safeParse(c.data);
    if (!parsed.success) {
      ctx.addIssue({ code: "custom", message: `Ungültiger Inhalt für ${kind.name}`, path: ["data"] });
      return z.NEVER;
    }
    if (JSON.stringify(parsed.data).length > kind.maxJson) {
      ctx.addIssue({ code: "custom", message: `Eintrag zu groß für ${kind.name}`, path: ["data"] });
      return z.NEVER;
    }
    return { id: c.id, updatedAt: c.updatedAt, data: parsed.data };
  });

/**
 * Je Art: ab welcher Revision die App alles kennt, was sie geändert hat und – ab V5.8 Teil 4 – zu welchem Besitzer beides
 * gehört (`owner`, wie ihn die letzte Antwort nannte; fehlt, wenn die App die Art von vorn abgleicht).
 */
const kindBody = (kind: UserDataKind) =>
  z.object({ since: Rev, changes: z.array(changeFor(kind)).max(5000).default([]), owner: z.string().min(1).max(120).optional() });

/**
 * Kennung der Datenbank, mit der die App zuletzt abgeglichen hat (storage/identity.ts) – beim Tagebuch und hier. Ältere
 * Apps schicken keine.
 */
export const DatabaseIdField = z.string().min(1).max(100).optional();

/**
 * Anfrage an POST /api/sync: je Art, ab welcher Revision die App alles kennt, und was sie geändert hat. Arten, die dieser
 * Server nicht kennt (eine neuere App), übergeht er – sie fehlen in der Antwort, und die App wartet bei ihnen, bis der
 * Server sie kennt (app/src/lib/dataSync.ts, „Neuere App, älterer Server“). Server bis 03.12.2026 lehnten so eine Anfrage
 * ganz ab (400 mit `unrecognized_keys`) – damit kommt die App ebenfalls zurecht.
 */
export const UserDataSyncBody = z.object({
  database: DatabaseIdField,
  /**
   * Die App kennt Haushalte (ab V5.8 Teil 4): Sie merkt sich je Art den Besitzer und schickt ihn mit. Ohne gleicht der
   * Server bei Mitgliedern „plan“, „pantry“ und „extras“ nicht ab (sie fehlen in der Antwort und warten auf dem Gerät) –
   * eine ältere App brächte sonst die Revisionen von Konto und Haushalt durcheinander.
   */
  households: z.boolean().optional(),
  // Ohne `.strict()`: Unbekannte Schlüssel fallen beim Prüfen weg.
  kinds: z.object({
    settings: kindBody(USER_DATA.settings).optional(),
    plan: kindBody(USER_DATA.plan).optional(),
    pantry: kindBody(USER_DATA.pantry).optional(),
    recipes: kindBody(USER_DATA.recipes).optional(),
    favorites: kindBody(USER_DATA.favorites).optional(),
    texts: kindBody(USER_DATA.texts).optional(),
    photos: kindBody(USER_DATA.photos).optional(),
    history: kindBody(USER_DATA.history).optional(),
    extras: kindBody(USER_DATA.extras).optional(),
  }),
});
export type UserDataSyncRequest = z.infer<typeof UserDataSyncBody>;

export interface UserDataSyncResponse {
  /** „user:<Konto-ID>“ */
  owner: string;
  /**
   * Nur für Mitglieder eines Haushalts: die Arten in `kinds`, die beim Haushalt liegen, mit ihrem Besitzer
   * („household:<ID>“); alle übrigen gehören `owner`. Nannte die App für eine Art einen anderen Besitzer, hat der Server
   * davon nichts übernommen und schickt den Stand des jetzigen Besitzers von vorn (ab Revision 0) – die App ersetzt dann
   * ihren Stand dieser Art (V5.8 Teil 4).
   */
  owners?: Partial<Record<UserDataKindName, string>>;
  /** Kennung der Datenbank – die App merkt sie sich mit den Revisionen. */
  database: string;
  /**
   * true: Die App kannte eine andere Datenbank (neuer Server, neue Adresse) – nichts wurde übernommen, `kinds` ist leer;
   * die App gleicht alle Arten von vorn ab.
   */
  reset?: true;
  kinds: Partial<Record<UserDataKindName, SyncResult>>;
  /**
   * Nur, wenn in diesem Abgleich Fotos keinen Platz mehr hatten (Speicherplatz je Konto, storage/photoQuota.ts): Ihre
   * Einträge sind ohne sie gespeichert – die App bekommt diese Fassung und behält das Foto auf dem Gerät.
   */
  photoQuota?: { refused: number; usedBytes: number; limitBytes: number };
}

// --------------------------------------------------------------------------------------------------------------
// Fotos eigener Rezepte im Bildspeicher
// --------------------------------------------------------------------------------------------------------------

/** Schlüssel des Fotos eines gespeicherten Rezept-Eintrags im Bildspeicher; null ohne Foto bzw. bei einem Foto im Netz. */
export function recipeImageKey(data: unknown): string | null {
  const uri = (data as Partial<OwnRecipeData> | null | undefined)?.recipe?.media?.image?.uri;
  return typeof uri === "string" ? imageKeyOf(uri) : null;
}

/**
 * Ein eigenes Foto zum Speichern: Jeder Eintrag hat seine eigene Datei im Bildspeicher. Bleibt es beim Foto, das der
 * Eintrag schon hat (derselbe Pfad, `currentKey`), ändert sich nichts. Eine data-URI vom Gerät und ein Foto, das einem
 * anderen Eintrag, einem Community-Rezept oder der Galerie gehört (z. B. Kopie eines geteilten Rezepts), bekommen eine
 * eigene Datei – so bleibt das Foto, auch wenn das Original verschwindet. Fotos im Netz (https, z. B. Katalog) bleiben
 * verlinkt. Liefert die Adresse, die gespeichert wird (unverändert dieselbe), bzw. null, wenn das Foto wegfällt (eine
 * Datei auf dem Gerät, die der Server nicht lesen kann, ein unbekanntes Format – oder mit `space` ein Foto, das keinen
 * Platz mehr hat). `created` sammelt die neuen Dateien (zum Aufräumen, falls die Transaktion scheitert).
 */
async function storeImage(images: ImageStore, uri: string, currentKey: string | null, created: string[], space?: PhotoSpace): Promise<string | null> {
  const key = imageKeyOf(uri);
  if (key !== null && key === currentKey) return uri;
  if (/^https:\/\//i.test(uri)) return uri;
  const stored = key !== null ? await images.get(key) : decodeDataUri(uri);
  if (!stored) return null;
  const fresh = newImageKey(stored.type);
  if (space) {
    // Das bisherige Foto des Eintrags fällt so oder so weg (ersetzt oder, ohne Platz, entfernt) – sein Platz zählt mit.
    space.release(currentKey);
    if (!space.take(fresh, stored.bytes.length)) return null;
  }
  await images.put(fresh, stored);
  created.push(fresh);
  return imageUri(fresh);
}

/** Foto eines eigenen Rezepts zum Speichern (wie storeImage); ohne Änderung dasselbe Objekt. */
async function storeOwnImage(images: ImageStore, change: SyncRecord, currentKey: string | null, created: string[], space?: PhotoSpace): Promise<SyncRecord> {
  const data = change.data as OwnRecipeData;
  const image = data.recipe.media?.image;
  if (!image) return change;
  const uri = await storeImage(images, image.uri, currentKey, created, space);
  if (uri === image.uri) return change;
  const next: RecipeImage | undefined = uri === null ? undefined : { ...image, uri };
  return { ...change, data: { ...data, recipe: withImage(data.recipe, next) } };
}

/** Bilder erst nach der Transaktion löschen: Scheitert sie, bleibt alles, wie es war. */
async function deleteImages(images: ImageStore, keys: readonly string[]) {
  for (const key of keys) await images.delete(key).catch(() => undefined);
}

/**
 * Abgleich einer Art mit Fotos im Bildspeicher (`kind.prepare` legt sie ab): Scheitert das Speichern, kommen die neuen
 * Dateien (`created`) wieder weg; sonst merkt sich der Server ihre Größe (`space`), und die ersetzten und gelöschten
 * (`obsolete`) kommen weg.
 */
async function syncWithImages(
  store: SyncStore,
  images: ImageStore,
  kind: SyncKind,
  owner: string,
  since: number,
  changes: readonly SyncRecord[],
  created: string[],
  obsolete: string[],
  space: PhotoSpace | undefined,
) {
  let result: SyncResult;
  try {
    result = await store.sync(kind, owner, since, changes);
  } catch (e) {
    await deleteImages(images, created);
    throw e;
  }
  await space?.remember(created);
  await deleteImages(images, obsolete);
  return result;
}

/** Ein Foto des Eintrags fällt weg (ersetzt, entfernt, gelöscht): nach der Transaktion löschen, sein Platz ist frei. */
function dropOld(old: string | null, kept: string | null, obsolete: string[], space: PhotoSpace | undefined) {
  if (old === null || old === kept) return;
  obsolete.push(old);
  space?.release(old);
}

/** Abgleich eigener Rezepte mit ihren Fotos: neue Fotos in den Bildspeicher, ersetzte und gelöschte danach weg. */
async function syncRecipes(store: SyncStore, images: ImageStore, owner: string, since: number, changes: readonly SyncRecord[], space?: PhotoSpace) {
  const created: string[] = [];
  const obsolete: string[] = [];
  const kind: SyncKind = {
    ...USER_DATA.recipes,
    prepare: async (change, current) => {
      const old = current?.data ? recipeImageKey(current.data) : null;
      const next = change.data === null ? change : await storeOwnImage(images, change, old, created, space);
      dropOld(old, recipeImageKey(next.data), obsolete, space);
      return next;
    },
  };
  return syncWithImages(store, images, kind, owner, since, changes, created, obsolete, space);
}

// --------------------------------------------------------------------------------------------------------------
// Eigene Fotos der Galerie (9.2 Teil 6)
// --------------------------------------------------------------------------------------------------------------

/** Fotos der Galerie (recipe_photos) nach ID: zu welchem Rezept und unter welchem Pfad (community/feedback.ts). */
export type GalleryLookup = (ids: readonly string[]) => Promise<Map<string, { recipeId: string; uri: string }>>;

/**
 * Schlüssel der Datei, die einem gespeicherten Foto-Eintrag gehört – nur bei privaten Fotos. Öffentliche zeigen auf die
 * Datei der Galerie: Die gehört der Galerie und verschwindet mit dem Foto dort (DELETE /api/photos/:id, Admin).
 */
export function photoImageKey(data: unknown): string | null {
  const photo = data as Partial<OwnPhotoData> | null | undefined;
  if (!photo || photo.public === true || typeof photo.uri !== "string") return null;
  return imageKeyOf(photo.uri);
}

/** Eintrag mit anderem (bzw. ohne, null) Foto; ohne Änderung dasselbe Objekt. */
function withPhotoUri(change: SyncRecord, uri: string | null): SyncRecord {
  const data = change.data as OwnPhotoData;
  if ((uri ?? undefined) === data.uri) return change;
  const { uri: _old, ...rest } = data;
  return { ...change, data: uri === null ? rest : { ...rest, uri } };
}

/**
 * Abgleich eigener Fotos der Galerie. Private wie Fotos eigener Rezepte: eine eigene Datei im Bildspeicher, ersetzte und
 * gelöschte kommen danach weg. Bei öffentlichen trägt der Server den Pfad aus der Galerie ein, wenn es das Foto dort
 * (noch) zum selben Rezept gibt, sonst steht der Eintrag ohne Foto da; die Datei der Galerie fasst er nicht an. Ohne
 * `gallery` (z. B. in Tests) kennt er keine öffentlichen Fotos.
 */
async function syncPhotos(
  store: SyncStore,
  images: ImageStore,
  gallery: GalleryLookup | undefined,
  owner: string,
  since: number,
  changes: readonly SyncRecord[],
  space?: PhotoSpace,
) {
  const remoteIds = changes.flatMap((c) => {
    const data = c.data as OwnPhotoData | null;
    return data?.public && data.remoteId ? [data.remoteId] : [];
  });
  // Vor der Transaktion nachsehen – darin nur deren `tx` benutzen (storage/db.ts).
  const published = remoteIds.length > 0 && gallery ? await gallery(remoteIds) : new Map<string, { recipeId: string; uri: string }>();
  const created: string[] = [];
  const obsolete: string[] = [];
  const kind: SyncKind = {
    ...USER_DATA.photos,
    prepare: async (change, current) => {
      const old = current?.data ? photoImageKey(current.data) : null;
      const data = change.data as OwnPhotoData | null;
      let next = change;
      if (data?.public) {
        const photo = data.remoteId ? published.get(data.remoteId) : undefined;
        next = withPhotoUri(change, photo?.recipeId === data.recipeId ? photo.uri : null);
      } else if (data?.uri !== undefined) {
        next = withPhotoUri(change, await storeImage(images, data.uri, old, created, space));
      }
      dropOld(old, photoImageKey(next.data), obsolete, space);
      return next;
    },
  };
  return syncWithImages(store, images, kind, owner, since, changes, created, obsolete, space);
}

/** Ob ein Abgleich neue Dateien in den Bildspeicher legen könnte: Fotos als data-URI oder Pfad (Fotos im Netz nicht). */
function bringsImages(request: UserDataSyncRequest): boolean {
  const local = (uri: unknown) => typeof uri === "string" && !/^https:\/\//i.test(uri);
  const recipes = request.kinds.recipes?.changes ?? [];
  const photos = request.kinds.photos?.changes ?? [];
  return recipes.some((c) => local(recipeUri(c.data))) || photos.some((c) => local(privatePhotoUri(c.data)));
}

/**
 * Gleicht jede genannte Art ab (je Art eine Transaktion, siehe SyncStore.sync). Wirft SyncFullError, wenn der Besitzer
 * bei einer Art zu viele Einträge hätte – die Arten davor sind dann schon gespeichert; die App schickt beim nächsten Mal
 * alles noch einmal, das schadet nicht. `images`: Bildspeicher für die Fotos eigener Rezepte und eigene Fotos der
 * Galerie; `gallery`: findet öffentliche Fotos in der Galerie (FeedbackStore.galleryPhotos); `quota`: Speicherplatz für
 * Fotos je Konto – was nicht mehr passt, steht ohne Foto im Konto (`photoQuota` in der Antwort). Nennt die App eine
 * andere Kennung der Datenbank (`request.database`), übernimmt der Server nichts und antwortet mit `reset` – sonst
 * landeten etwa Pfade zu Fotos, die diese Datenbank nicht kennt, ohne Foto im Konto, bevor die App von vorn abgleicht.
 * `household`: der Haushalt des Kontos („household:<ID>“, householdOwner) – dort liegen dann die SHARED_KINDS. Ihn
 * bestimmt der Aufrufer aus der Mitgliedschaft, nie aus der Anfrage.
 */
export async function syncUserData(
  store: SyncStore,
  owner: string,
  request: UserDataSyncRequest,
  images: ImageStore,
  gallery?: GalleryLookup,
  quota?: PhotoQuota,
  household: string | null = null,
): Promise<UserDataSyncResponse> {
  const database = await store.databaseId();
  const reset: UserDataSyncResponse = { owner, database, reset: true, kinds: {} };
  if (request.database !== undefined && request.database !== database) return reset;
  // Je Art, bei wem sie liegt (`target`) und ob die App vom selben Besitzer ausgeht.
  const plans = USER_DATA_KINDS.flatMap((name) => {
    const body = request.kinds[name];
    if (!body) return [];
    const shared = household !== null && isShared(name);
    // Eine ältere App kennt keine Haushalte: diese Arten nicht abgleichen, sie warten auf dem Gerät.
    if (shared && request.households !== true) return [];
    const target = shared ? household : owner;
    // Gehören `since` und Änderungen zu einem anderen Besitzer (gerade beigetreten, gegangen, entfernt, ein anderes
    // Konto auf dem Gerät): nichts davon übernehmen und den Stand von `target` von vorn schicken. Eine Revision ohne
    // Besitzer stammt von vor den Haushalten und gehört zum Konto.
    const declared = body.owner ?? (body.since > 0 ? owner : undefined);
    const moved = declared !== undefined && declared !== target;
    return [{ name, target, moved, since: moved ? 0 : body.since, changes: moved ? [] : body.changes }];
  });
  // Kennt die App bei einer Art eine Revision von vor dem Löschen (Widerruf, removeSyncedData, Kopie beim Gehen) oder eine,
  // die der Server nicht hat: ebenfalls nichts übernehmen, alle Arten von vorn (storage/sync.ts, stale) – je Besitzer
  // geprüft. Ältere Apps ohne Kennung der Datenbank kennen reset nicht – für sie wie bisher.
  if (request.database !== undefined) {
    for (const target of new Set(plans.map((p) => p.target))) {
      const since = Object.fromEntries(plans.filter((p) => p.target === target && !p.moved).map((p) => [p.name, p.since]));
      if (await store.stale(target, since)) return reset;
    }
  }
  // Platz für Fotos vor den Transaktionen rechnen (darin fragt der Server die Datenbank nur über deren `tx`).
  const space = quota && bringsImages(request) ? await quota.space(owner) : undefined;
  const kinds: UserDataSyncResponse["kinds"] = {};
  const owners: NonNullable<UserDataSyncResponse["owners"]> = {};
  for (const { name, target, since, changes } of plans) {
    if (name === "recipes") kinds[name] = await syncRecipes(store, images, target, since, changes, space);
    else if (name === "photos") kinds[name] = await syncPhotos(store, images, gallery, target, since, changes, space);
    else kinds[name] = await store.sync(USER_DATA[name], target, since, changes);
    if (target !== owner) owners[name] = target;
  }
  const response: UserDataSyncResponse = { owner, ...(Object.keys(owners).length > 0 ? { owners } : {}), database, kinds };
  if (space && space.refused > 0) {
    return { ...response, photoQuota: { refused: space.refused, usedBytes: space.usedBytes, limitBytes: space.limitBytes } };
  }
  return response;
}

/** Beim Löschen des Kontos: alle abgeglichenen Daten (auch das Tagebuch) samt den eigenen Dateien im Bildspeicher. */
export async function removeUserData(store: SyncStore, owner: string, images: ImageStore): Promise<void> {
  const keys = await syncedImageKeys(store, owner);
  await store.remove(owner);
  await deleteImages(images, keys);
}

/**
 * Widerruf der Einwilligung in den Abgleich (Datenschutzerklärung B6, consent/store.ts): alle Arten aus USER_DATA samt
 * Fotos im Bildspeicher löschen – nicht die Sicherung des Tagebuchs (eigene Einwilligung, B5) und nicht das Konto. Die
 * Zähler bleiben als Grenze (SyncStore.clear): Geräte, die vorher abgeglichen haben, gleichen danach von vorn ab.
 */
export async function removeSyncedData(store: SyncStore, owner: string, images: ImageStore): Promise<void> {
  const keys = await syncedImageKeys(store, owner);
  for (const name of USER_DATA_KINDS) await store.clear(owner, USER_DATA[name]);
  await deleteImages(images, keys);
}

/** Bilder im Bildspeicher, die zu abgeglichenen Rezepten und privaten Fotos eines Besitzers gehören. */
async function syncedImageKeys(store: SyncStore, owner: string): Promise<string[]> {
  return [
    ...(await store.records(USER_DATA.recipes, owner)).map((r) => recipeImageKey(r.data)),
    ...(await store.records(USER_DATA.photos, owner)).map((r) => photoImageKey(r.data)),
  ].filter((k): k is string => k !== null);
}

/** Plan mit Häkchen für den Datenexport – die Häkchen so, wie die App sie speichert; null ohne Plan. */
function exportPlan(records: readonly SyncRecord[]) {
  const current = records.find((r) => r.id === "plan")?.data as Record<string, unknown> | undefined;
  // „c:2026-11-27:0:reis“ → „0:reis“ (Woche und Zutat).
  const marks = (type: string) => records.filter((r) => r.id.startsWith(`${type}:`)).map((r) => r.id.slice(13));
  return current ? { ...current, eaten: marks("e"), checked: marks("c"), booked: marks("b") } : null;
}

const exportPantry = (records: readonly SyncRecord[]) =>
  records.map((r) => {
    const [ingredientId, addedAt] = r.id.split("@");
    return { ingredientId, addedAt, amount: (r.data as { amount: number }).amount };
  });

/** Zeilen „Zusätzlich“ in der Reihenfolge, in der sie dazukamen. */
const exportExtras = (records: readonly SyncRecord[]) =>
  records
    .map((r) => ({ ingredientId: r.id, ...(r.data as ExtraData) }))
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.ingredientId.localeCompare(b.ingredientId));

/**
 * Für „Meine Daten exportieren“: Einstellungen, Plan mit Häkchen, Vorrat, eigene Rezepte (Fotos als data-URI, damit
 * die Datei auch ohne Server vollständig ist), Favoriten, Rezepttexte, eigene Fotos der Galerie (private als
 * data-URI; öffentliche stehen mit dem Foto unter „photos“, `remoteId` ist dort die ID), den Verlauf vergangener
 * Plan-Tage (nach Datum) und die Zeilen „Zusätzlich“ der Einkaufsliste (in der Reihenfolge, in der sie dazukamen), wie
 * der Server sie zum Konto hat. Was ein Haushalt teilt, steht in exportSharedData.
 */
export async function exportUserData(store: SyncStore, owner: string, images: ImageStore) {
  const [settings, plan, pantry, recipes, favorites, texts, photos, history, extras] = await Promise.all(USER_DATA_KINDS.map((name) => store.records(USER_DATA[name], owner)));
  const ownRecipes = [];
  for (const record of recipes!) {
    const data = record.data as OwnRecipeData;
    const key = recipeImageKey(data);
    const image = key ? await images.get(key) : undefined;
    const recipe = key ? withImage(data.recipe, image ? { ...data.recipe.media!.image!, uri: toDataUri(image) } : undefined) : data.recipe;
    ownRecipes.push({ ...recipe, ...(data.sharedAs ? { sharedAs: data.sharedAs } : {}) });
  }
  const myPhotos = [];
  for (const record of photos!) {
    const { uri: _uri, ...data } = record.data as OwnPhotoData;
    const key = photoImageKey(record.data);
    const image = key ? await images.get(key) : undefined;
    myPhotos.push({ id: record.id, ...data, ...(image ? { uri: toDataUri(image) } : {}) });
  }
  const textsOf = (type: "t" | "o") => {
    const result: Record<string, Record<string, unknown>> = {};
    for (const r of texts!) {
      const [prefix, language, ...rest] = r.id.split(":");
      if (prefix !== type || !language) continue;
      (result[rest.join(":")] ??= {})[language] = r.data;
    }
    return result;
  };
  return {
    settings: settings!.find((r) => r.id === "settings")?.data ?? null,
    plan: exportPlan(plan!),
    pantry: exportPantry(pantry!),
    recipes: ownRecipes,
    favorites: favorites!.map((r) => {
      const saved = (r.data as { recipe?: unknown }).recipe;
      return saved ? { recipeId: r.id, recipe: saved } : { recipeId: r.id };
    }),
    texts: { translated: textsOf("t"), improved: textsOf("o") },
    myPhotos,
    planHistory: history!
      .map((r) => ({ date: r.id, ...(r.data as Record<string, unknown>) }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    shoppingExtras: exportExtras(extras!),
  };
}

/**
 * Für „Meine Daten exportieren“ eines Mitglieds (V5.8 Teil 2): was der Haushalt teilt – Plan mit Häkchen, Vorrat und
 * die Zeilen „Zusätzlich“ –, im selben Format wie exportUserData.
 */
export async function exportSharedData(store: SyncStore, owner: string) {
  const [plan, pantry, extras] = await Promise.all(SHARED_KINDS.map((name) => store.records(USER_DATA[name], owner)));
  return { plan: exportPlan(plan!), pantry: exportPantry(pantry!), shoppingExtras: exportExtras(extras!) };
}
