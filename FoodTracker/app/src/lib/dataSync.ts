// Abgleich der Daten eines Kontos zwischen seinen Geräten (Vorrang 1, 9.2 Teil 4 bis 6; Gegenstück im Server:
// server/src/sync/userData.ts): Profil und Fragebogen, Plan mit Einkaufsliste, Vorrat, eigene und importierte Rezepte
// (mit Fotos), Favoriten (samt gespeicherten Community-Rezepten), von der KI übersetzte bzw. verbesserte Texte und eigene
// Fotos aus der Galerie der Rezepte. Ohne native Module, damit alles in test/ läuft.
//
// Grundsätze:
// - Nur mit Konto. Ohne Konto bleiben diese Daten auf dem Gerät (das Tagebuch sichert lib/diary.ts weiter pro Gerät).
// - Der Zustand der App bleibt, wie er ist (store.tsx); daraus ergeben sich Einträge mit IDs (`recordsOf`). Jede
//   Änderung vergleicht die Einträge vorher und nachher (`trackChanges`) und merkt sich je Eintrag den Zeitpunkt der
//   letzten Änderung; Geändertes und Gelöschtes wartet in `pending` auf den nächsten Abgleich.
// - Je Eintrag gewinnt die neuere Fassung, bei gleichem Zeitpunkt die des Servers. Was ein Gerät schon vor dem Abgleich
//   hatte, trägt den Zeitpunkt 0: Beim ersten Abgleich übernimmt das Konto Plan und Einstellungen des ersten Geräts, die
//   weiteren Geräte bekommen sie; Vorratsposten und Häkchen, die nur ein Gerät kennt, kommen dazu.
// - Häkchen (gegessen, abgehakt, in den Vorrat gebucht) gehören zu einem Plan – sein Startdatum steht in der ID. Kommt
//   ein Plan mit anderem Startdatum, gelten die Häkchen des alten nicht mehr, wie beim Neuplanen auf dem Gerät selbst.
// - Fotos eigener Rezepte gehören nicht in die Datenbank: Die App schickt ein eigenes Foto einmal als data-URI, der
//   Server legt es in den Bildspeicher des Kontos und schickt den Pfad zurück. Auf dem Gerät bleibt die data-URI (offline
//   sichtbar), daneben der Pfad (`server`) – den schickt die App künftig statt des Fotos. Andere Geräte zeigen das Foto
//   über den Pfad vom Server. Genauso private eigene Fotos der Galerie („Nur ich“); öffentliche liegen schon in der
//   Galerie – von ihnen geht nur die ID dort (`remoteId`) hoch, den Pfad trägt der Server ein.
// - Der Verlauf vergangener Plan-Tage (lib/planHistory.ts, V4.1 Teil 3) geht je Tag hoch und verliert über den Abgleich
//   nie etwas: keine Löschmarken, und kommt eine neuere Fassung eines Tages, bleiben die Mahlzeiten, die nur dieses
//   Gerät an dem Tag kennt – der Tag geht dann zusammen wieder hoch.
// - Die Zeilen „Zusätzlich“ der Einkaufsliste (lib/shoppingExtras.ts, V5.2 Teil 4b) gehen je Zutat hoch: was die Rezepte
//   brauchen, ob abgehakt, wann dazugekommen. In den Vorrat gebucht oder mit „✕“ entfernt, wird die Zeile eine
//   Löschmarke – so bucht ein anderes Gerät sie nicht noch einmal.
// - Der Plan nimmt die Rezepte mit, die nicht im Katalog stehen (V5.8 Teil 4b): KI-Rezepte und eigene bzw. importierte,
//   die er nutzt – ohne Foto –, damit jedes Gerät eines Haushalts jedes Gericht öffnen, kochen und einkaufen kann. Was
//   davon ein eigenes Rezept dieses Kontos ist, gilt auf seinen Geräten immer aus den eigenen Rezepten, nie als Kopie.
import { REGIONS, isUILanguage } from "../i18n";
import { SyncResetError } from "./diary";
import { leftoverFits } from "./leftovers";
import type { StockItem } from "./pantry";
import { readPhotoQuota, type PhotoQuotaReport } from "./photoSpace";
import { isPastDate, keepPastDays, readPastDay, withPastDay, type PlanHistory } from "./planHistory";
import { SERVER_IMAGE_PATH } from "./serverImages";
import { readShoppingExtra, type ShoppingExtra } from "./shoppingExtras";
import { readShops } from "./shopOrder";
import { isThemePreference } from "./theme";
import { MAX_MEAL_PEOPLE, MEAL_TYPES, type MealType, type MonthPlan, type MyPhoto, type Recipe, type RecipeText, type Settings } from "./types";
import { readWaterAmount, readWaterGoal } from "./water";
import { isWeightUnit } from "./weight";

export const DATA_KINDS = ["settings", "plan", "pantry", "recipes", "favorites", "texts", "photos", "history", "extras"] as const;
export type DataKind = (typeof DATA_KINDS)[number];

/**
 * Was Mitglieder eines Haushalts teilen (Backlog V5.8): Plan mit Einkaufsliste, Vorrat und die Zeilen „Zusätzlich“. Der
 * Server legt sie bei Mitgliedern beim Haushalt ab (server/src/sync/userData.ts, SHARED_KINDS – ein Test vergleicht beide),
 * alles andere bleibt beim Konto.
 */
export const SHARED_KINDS = ["plan", "pantry", "extras"] as const satisfies readonly DataKind[];
const isShared = (kind: DataKind) => (SHARED_KINDS as readonly DataKind[]).includes(kind);

/** Was abgeglichen wird – ein Ausschnitt des Zustands der App (store.tsx). */
export interface SyncedData {
  settings: Settings;
  plan: MonthPlan | null;
  /** Rezepte, die nur im Plan vorkommen (KI-Vorschläge). */
  planRecipes: Recipe[];
  eatenMeals: string[];
  shoppingChecked: string[];
  shoppingBooked: string[];
  pantry: StockItem[];
  /** Eigene und importierte Rezepte. */
  myRecipes: Recipe[];
  /** Eigene Rezepte, die in der Community geteilt sind: Rezept-ID → Community-ID. */
  shared: Record<string, string>;
  favoriteIds: string[];
  /** Kopien favorisierter Community-Rezepte. */
  savedRecipes: Recipe[];
  /** Von der KI übersetzte Rezepttexte: Rezept-ID → Sprache → Text. */
  translations: Record<string, Record<string, RecipeText>>;
  /** Mit der KI verbesserte Rezepttexte: Rezept-ID → Sprache → Text. */
  textOverrides: Record<string, Record<string, RecipeText>>;
  /** Eigene Fotos aus der Galerie der Rezepte (privat oder zusätzlich öffentlich). */
  myPhotos: MyPhoto[];
  /** Verlauf vergangener Plan-Tage: was geplant war und ob es gegessen wurde (lib/planHistory.ts). */
  planHistory: PlanHistory;
  /** Zeilen „Zusätzlich“ der Einkaufsliste: Fehlendes aus „Was kann ich kochen?“ (lib/shoppingExtras.ts). */
  shoppingExtras: ShoppingExtra[];
}

/** Letzter erfolgreicher Abgleich einer Art: für welches Konto, bis zu welcher Revision des Servers und wann. */
export interface SyncMark {
  owner: string;
  rev: number;
  at: string;
  /**
   * Kennung der Datenbank des Servers, zu der `rev` gehört (wie beim Tagebuch, lib/diary.ts); null = der Server nennt
   * keine. Fehlt sie (Marke aus der Zeit davor), gleicht die Art einmal von vorn ab.
   */
  db?: string | null;
  /**
   * Bei wem die Art auf dem Server liegt, wenn nicht beim Konto (`owner`): „household:<ID>“ – Plan, Vorrat und
   * „Zusätzlich“ eines Mitglieds (V5.8 Teil 4). Die App schickt ihn beim nächsten Abgleich mit; nennt der Server dann
   * einen anderen Besitzer, hat er von dieser Art nichts übernommen (siehe syncData).
   */
  holder?: string;
}

export interface KindSync {
  /** Zeitpunkt (ms) der neuesten Fassung, die dieses Gerät von einem Eintrag kennt – auch von gelöschten. */
  at: Record<string, number>;
  /** IDs mit Änderungen, die der Server noch nicht hat. */
  pending: string[];
  mark: SyncMark | null;
}
export type DataSync = Record<DataKind, KindSync>;

/** Zustand samt Abgleich-Stand, so wie er gespeichert wird. */
export type SyncedState = SyncedData & { dataSync: DataSync };

/** Ein Eintrag oder eine Löschmarke (`data: null`), so wie er zwischen App und Server wandert. */
export interface RemoteRecord {
  id: string;
  updatedAt: string;
  data: unknown;
}

export interface DataSyncRequest {
  /** Kennung der Datenbank, zu der die Revisionen gehören – bei einer anderen übernimmt der Server nichts (`reset`). */
  database?: string;
  /**
   * Die App kennt Haushalte (V5.8 Teil 4). Ohne gleicht der Server bei Mitgliedern Plan, Vorrat und „Zusätzlich“ gar
   * nicht ab; ältere Server übergehen die Angabe.
   */
  households?: boolean;
  /**
   * Je Art, ab welcher Revision die App alles kennt, was sie geändert hat und zu welchem Besitzer beides gehört (`owner`,
   * wie ihn die letzte Antwort nannte – fehlt, wenn die Art von vorn abgleicht).
   */
  kinds: Partial<Record<DataKind, { since: number; changes: RemoteRecord[]; owner?: string }>>;
}

export interface DataSyncResponse {
  /** „user:<Konto-ID>“ */
  owner: string;
  /**
   * Nur für Mitglieder eines Haushalts: die Arten, die beim Haushalt liegen, mit ihrem Besitzer („household:<ID>“); alle
   * übrigen gehören `owner`.
   */
  owners?: Partial<Record<DataKind, string>>;
  /** Kennung der Datenbank (ältere Server nennen keine). */
  database?: string;
  /** true: andere Datenbank als die geschickte – nichts übernommen, alle Arten von vorn abgleichen. */
  reset?: boolean;
  kinds: Partial<Record<DataKind, { rev: number; changes: RemoteRecord[]; more: boolean }>>;
  /**
   * Nur, wenn Fotos im Konto keinen Platz mehr hatten (server/src/storage/photoQuota.ts): wie viele, belegt und Grenze in
   * Bytes. Ihre Einträge stehen ohne sie im Konto, das Gerät behält das Foto (lib/photoSpace.ts liest die Angabe).
   */
  photoQuota?: unknown;
}

// --------------------------------------------------------------------------------------------------------------
// Einträge aus dem Zustand
// --------------------------------------------------------------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** IDs von Rezepten: Katalog („linsen_dal“), eigene („eigen_…“), importierte („import_…“), Community („community_<UUID>“). */
const RECIPE_ID = "[A-Za-z0-9_-]{1,100}";
const TEXT_ID = new RegExp(`^([to]):([a-z]{2,3}(?:-[A-Z]{2})?):(${RECIPE_ID})$`);
/** Eintrags-IDs, die der Server annimmt – genau wie in server/src/sync/userData.ts (ein Test vergleicht beide). */
export const SYNC_IDS: Record<DataKind, RegExp> = {
  settings: /^settings$/,
  plan: /^(?:plan|e:\d{4}-\d{2}-\d{2}:\d{1,2}:(?:breakfast|lunch|dinner)|[cb]:\d{4}-\d{2}-\d{2}:\d:[a-z0-9_]{1,60})$/,
  pantry: /^[a-z0-9_]{1,60}@\d{4}-\d{2}-\d{2}$/,
  recipes: new RegExp(`^${RECIPE_ID}$`),
  favorites: new RegExp(`^${RECIPE_ID}$`),
  texts: TEXT_ID,
  photos: new RegExp(`^${RECIPE_ID}$`),
  history: DATE,
  extras: /^[a-z0-9_]{1,60}$/,
};
/**
 * Höchstens so viele Zeichen JSON pro Eintrag (wie im Server; bei eigenen Rezepten und Fotos ohne das Foto); Größeres
 * bleibt auf dem Gerät.
 */
export const MAX_JSON: Record<DataKind, number> = {
  settings: 20_000,
  plan: 1_000_000,
  pantry: 500,
  recipes: 100_000,
  favorites: 100_000,
  texts: 100_000,
  photos: 2000,
  history: 10_000,
  extras: 20_000,
};
/** Höchstens so viele Rezepte je Zeile „Zusätzlich“ (wie im Server); eine Zeile mit mehr bleibt auf dem Gerät. */
export const MAX_EXTRA_RECIPES = 200;
/** Höchstens so viele Rezepte im Eintrag „plan“ (wie im Server). */
export const MAX_PLAN_RECIPES = 300;
/**
 * Foto eines eigenen Rezepts bzw. eigenes Foto der Galerie als data-URI höchstens so lang (wie im Server, rund 1,5 MB);
 * größere bleiben auf dem Gerät.
 */
export const MAX_IMAGE_URI = 2_000_000;
const MAX_AMOUNT = 1_000_000;

/** Häkchen im Zustand (Felder) und ihr Kürzel in der ID: gegessen, abgehakt, in den Vorrat gebucht. */
const MARKS = [
  ["e", "eatenMeals"],
  ["c", "shoppingChecked"],
  ["b", "shoppingBooked"],
] as const;
type MarkField = (typeof MARKS)[number][1];

/** „c:2026-11-27:0:reis“ → Feld, Startdatum des Plans und Schlüssel („0:reis“, wie im Zustand). */
export function parseMarkId(id: string): { field: MarkField; start: string; key: string } | null {
  const mark = MARKS.find(([prefix]) => id.startsWith(`${prefix}:`));
  if (!mark || id.length < 14 || id[12] !== ":") return null;
  const start = id.slice(2, 12);
  return DATE.test(start) ? { field: mark[1], start, key: id.slice(13) } : null;
}

const markId = (prefix: string, start: string, key: string) => `${prefix}:${start}:${key}`;

/** Vorratsposten: Zutat und Einkaufstag. */
export const postId = (item: Pick<StockItem, "ingredientId" | "addedAt">) => `${item.ingredientId}@${item.addedAt}`;

const round1 = (n: number) => Math.round(n * 10) / 10;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");

/** Fotos, die nur auf diesem Gerät liegen (andere Geräte könnten sie nicht öffnen; Fotos gehören nicht in die Datenbank). */
const LOCAL_IMAGE = /^(?:data|file|blob|content|ph|assets-library):/i;
/** Ein Foto als data-URI – das einzige vom Gerät, das der Server in den Bildspeicher legen kann. */
const DATA_IMAGE = /^data:image\//i;

type RecipeImage = NonNullable<NonNullable<Recipe["media"]>["image"]>;

/** Rezepte des Plans und gespeicherte Community-Rezepte ohne Fotos vom Gerät. */
function shareableRecipe(recipe: Recipe): Recipe {
  const uri = recipe.media?.image?.uri;
  if (!uri || !LOCAL_IMAGE.test(uri)) return recipe;
  const { image: _image, ...media } = recipe.media!;
  return { ...recipe, media };
}

/** Rezept mit anderem bzw. ohne Foto (ohne Foto fällt `media.image` weg, ein leeres `media` ganz). */
function withImage(recipe: Recipe, image: RecipeImage | undefined): Recipe {
  const { image: _old, ...media } = recipe.media ?? {};
  const next = image ? { ...media, image } : media;
  const { media: _media, ...rest } = recipe;
  return Object.keys(next).length > 0 ? { ...rest, media: next } : rest;
}

/**
 * Foto eines eigenen Rezepts, wie es zum Server geht: Kennt die App den Pfad im Bildspeicher des Kontos schon
 * (`server`), geht der Pfad – sonst die data-URI (der Server legt sie in den Bildspeicher). Fotos im Netz und im
 * Bildspeicher gehen, wie sie sind; andere Dateien auf dem Gerät (file:, blob: …) und zu große Fotos bleiben hier.
 * `fresh` (erster Abgleich mit diesem Konto): immer das Foto selbst – der Server kennt den Pfad vielleicht nicht.
 * Unverändert dasselbe Objekt.
 */
function uploadImage(image: RecipeImage, fresh: boolean): RecipeImage | undefined {
  const { server, ...plain } = image;
  if (server !== undefined && !fresh && LOCAL_IMAGE.test(image.uri)) return { ...plain, uri: server };
  const ok = DATA_IMAGE.test(image.uri) ? image.uri.length <= MAX_IMAGE_URI : !LOCAL_IMAGE.test(image.uri);
  if (!ok) return undefined;
  return server === undefined ? image : plain;
}

/** Der Eintrag eines eigenen Rezepts: das Rezept (Foto wie in uploadImage) und, falls geteilt, die Community-ID. */
function ownRecipeRecord(recipe: Recipe, sharedAs: string | undefined, fresh: boolean) {
  const image = recipe.media?.image;
  const sent = image ? uploadImage(image, fresh) : undefined;
  const r = sent === image ? recipe : withImage(recipe, sent);
  return sharedAs ? { recipe: r, sharedAs } : { recipe: r };
}

/**
 * Der Eintrag eines eigenen Fotos der Galerie: Rezept, Zeitpunkt der Aufnahme und ob es öffentlich ist. Öffentliche nur
 * mit der ID in der Galerie (das Foto liegt dort schon, den Pfad trägt der Server ein), private mit dem Foto wie in
 * uploadImage. Nur einfache Werte, damit trackChanges auch große Fotos nicht als JSON vergleichen muss.
 */
function photoRecord(photo: MyPhoto, fresh: boolean): Record<string, unknown> {
  const base = { recipeId: photo.recipeId, createdAt: photo.createdAt, public: photo.public };
  if (photo.public) return { ...base, remoteId: photo.remoteId };
  const image = uploadImage(photo.server === undefined ? { uri: photo.uri } : { uri: photo.uri, server: photo.server }, fresh);
  return image ? { ...base, uri: image.uri } : base;
}

/** Texte im Zustand und ihr Kürzel in der ID: übersetzt („t:en:linsen_dal“) und verbessert („o:de:eigen_…“). */
const TEXTS = [
  ["t", "translations"],
  ["o", "textOverrides"],
] as const;

/** „t:en:linsen_dal“ → Feld, Sprache und Rezept. */
export function parseTextId(id: string): { field: (typeof TEXTS)[number][1]; language: string; recipeId: string } | null {
  const match = TEXT_ID.exec(id);
  if (!match) return null;
  return { field: match[1] === "t" ? "translations" : "textOverrides", language: match[2]!, recipeId: match[3]! };
}

/**
 * Eigene und importierte Rezepte, die der Plan nutzt (V5.8 Teil 4b), in der Reihenfolge ihres ersten Gerichts – dieselben
 * Objekte wie im Zustand, damit trackChanges Unverändertes ohne JSON erkennt.
 */
function plannedOwnRecipes(data: SyncedData): Recipe[] {
  if (!data.plan || data.myRecipes.length === 0) return [];
  const mine = new Map(data.myRecipes.map((r) => [r.id, r]));
  const ids = new Set(data.plan.weeks.flatMap((w) => w.meals.map((m) => m.recipeId)));
  return [...ids].flatMap((id) => {
    const recipe = mine.get(id);
    return recipe ? [recipe] : [];
  });
}

/** Länge des Eintrags „plan“ ohne eigene Rezepte als JSON – je Plan und Rezepten des Plans gemerkt (rund 50 KB). */
const baseSizes = new WeakMap<MonthPlan, { recipes: readonly Recipe[]; size: number }>();
/** Länge eines eigenen Rezepts ohne Foto als JSON (meist 1–5 KB), je Rezept gemerkt. */
const ownSizes = new WeakMap<Recipe, number>();

/** Eigenes Rezept, wie es im Plan mitfährt: ohne Foto – den Pfad im Bildspeicher bekommt nur das eigene Konto. */
const withoutPhoto = (recipe: Recipe) => (recipe.media?.image ? withImage(recipe, undefined) : recipe);

/**
 * Der Eintrag „plan“: Monatsplan und die Rezepte darin, die nicht im Katalog stehen – die des Plans (KI-Vorschläge,
 * Rezepte anderer im Haushalt) ohne Fotos vom Gerät, dazu die eigenen und importierten, die er nutzt, ganz ohne Foto
 * (V5.8 Teil 4b). Ein eigenes Rezept ersetzt eine Kopie desselben Rezepts. Eigene fahren nur mit, wenn der Server sie
 * auch als eigenes Rezept annähme und andere Geräte sie lesen können, und nur, solange der Eintrag unter den Grenzen des
 * Servers bleibt (MAX_JSON.plan, MAX_PLAN_RECIPES) – sonst bliebe der ganze Plan auf dem Gerät.
 */
function planRecord(data: SyncedData) {
  const recipes = data.planRecipes.map(shareableRecipe);
  const own = plannedOwnRecipes(data);
  if (own.length === 0) return { plan: data.plan, recipes };
  const plan = data.plan!;
  let base = baseSizes.get(plan);
  if (base?.recipes !== data.planRecipes) {
    base = { recipes: data.planRecipes, size: JSON.stringify({ plan, recipes }).length };
    baseSizes.set(plan, base);
  }
  let room = MAX_JSON.plan - base.size;
  let count = recipes.length;
  const carried = new Map<string, Recipe>();
  for (const recipe of own) {
    const sent = withoutPhoto(recipe);
    let size = ownSizes.get(recipe);
    if (size === undefined) {
      size = recipeAcceptable(sent, recipe.id) && readRecipe(sent) ? JSON.stringify(sent).length + 1 : Infinity;
      ownSizes.set(recipe, size);
    }
    if (size > room || count >= MAX_PLAN_RECIPES) continue;
    room -= size;
    count++;
    carried.set(recipe.id, sent);
  }
  return { plan, recipes: [...recipes.filter((r) => !carried.has(r.id)), ...carried.values()] };
}

/**
 * Eigene, gespeicherte und Rezepte des Plans für die Ansichten und den Planer (store.tsx) – jedes Rezept einmal: die
 * eigene Fassung vor der gespeicherten Kopie eines Community-Rezepts vor einer Kopie im Plan (V5.8 Teil 4b).
 */
export function userRecipeList(data: Pick<SyncedData, "myRecipes" | "savedRecipes" | "planRecipes">): Recipe[] {
  const byId = new Map<string, Recipe>();
  for (const recipe of [...data.myRecipes, ...data.savedRecipes, ...data.planRecipes]) if (!byId.has(recipe.id)) byId.set(recipe.id, recipe);
  return [...byId.values()];
}

/**
 * Alle Einträge einer Art, wie sie sich aus dem Zustand ergeben (ID → Inhalt). `fresh`: für den ersten Abgleich mit
 * einem Konto (eigene Fotos als data-URI statt als Pfad, siehe uploadImage).
 */
export function recordsOf(kind: DataKind, data: SyncedData, fresh = false): Map<string, unknown> {
  const records = new Map<string, unknown>();
  if (kind === "settings") {
    // Unveränderte Voreinstellungen eines neuen Geräts sollen nie die eines Kontos ersetzen: erst nach dem Fragebogen.
    if (data.settings.onboarded) records.set("settings", data.settings);
  } else if (kind === "plan") {
    if (!data.plan) return records;
    records.set("plan", planRecord(data));
    for (const id of markIds(data)) records.set(id, {});
  } else if (kind === "pantry") {
    const totals = new Map<string, number>();
    for (const item of data.pantry) totals.set(postId(item), (totals.get(postId(item)) ?? 0) + item.amount);
    for (const [id, amount] of totals) if (round1(amount) > 0) records.set(id, { amount: round1(amount) });
  } else if (kind === "recipes") {
    for (const recipe of data.myRecipes) records.set(recipe.id, ownRecipeRecord(recipe, data.shared[recipe.id], fresh));
  } else if (kind === "favorites") {
    const saved = new Map(data.savedRecipes.map((r) => [r.id, r]));
    for (const id of data.favoriteIds) {
      const copy = saved.get(id);
      records.set(id, copy ? { recipe: shareableRecipe(copy) } : {});
    }
  } else if (kind === "photos") {
    for (const photo of data.myPhotos) records.set(photo.id, photoRecord(photo, fresh));
  } else if (kind === "history") {
    // Dieselbe Liste wie im Verlauf: Unveränderte Tage vergleicht trackChanges ohne JSON.
    for (const [date, meals] of Object.entries(data.planHistory)) records.set(date, { meals });
  } else if (kind === "extras") {
    // Dieselben Teile wie in der Zeile: Unveränderte Zeilen vergleicht trackChanges ohne JSON.
    for (const { ingredientId, needs, checked, addedAt } of data.shoppingExtras) records.set(ingredientId, { needs, checked, addedAt });
  } else {
    for (const [prefix, field] of TEXTS) {
      for (const [recipeId, byLanguage] of Object.entries(data[field])) {
        for (const [language, text] of Object.entries(byLanguage ?? {})) records.set(`${prefix}:${language}:${recipeId}`, text);
      }
    }
  }
  return records;
}

function markIds(data: SyncedData): string[] {
  if (!data.plan) return [];
  const start = data.plan.startDate;
  return MARKS.flatMap(([prefix, field]) => data[field].map((key) => markId(prefix, start, key)));
}

/** Ob sich eine Art geändert haben kann (nur andere Objekte – der Zustand wird nie verändert, nur ersetzt). */
function touches(kind: DataKind, a: SyncedData, b: SyncedData): boolean {
  if (kind === "settings") return a.settings !== b.settings;
  if (kind === "pantry") return a.pantry !== b.pantry;
  if (kind === "recipes") return a.myRecipes !== b.myRecipes || a.shared !== b.shared;
  if (kind === "favorites") return a.favoriteIds !== b.favoriteIds || a.savedRecipes !== b.savedRecipes;
  if (kind === "texts") return a.translations !== b.translations || a.textOverrides !== b.textOverrides;
  if (kind === "photos") return a.myPhotos !== b.myPhotos;
  if (kind === "history") return a.planHistory !== b.planHistory;
  if (kind === "extras") return a.shoppingExtras !== b.shoppingExtras;
  return (
    a.plan !== b.plan ||
    a.planRecipes !== b.planRecipes ||
    a.myRecipes !== b.myRecipes ||
    a.eatenMeals !== b.eatenMeals ||
    a.shoppingChecked !== b.shoppingChecked ||
    a.shoppingBooked !== b.shoppingBooked
  );
}

/**
 * Gleicher Inhalt – zuerst ohne JSON (eigene Rezepte mit Foto als data-URI sind groß): dieselben Objekte bzw. ein
 * Eintrag aus denselben Teilen (unverändertes Rezept, gleiche Community-ID).
 */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    if (keys.length === Object.keys(b).length && keys.every((key) => key in b && a[key] === b[key])) return true;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Nach einer Änderung auf diesem Gerät: Was sich zwischen `before` und `after` geändert hat, bekommt den Zeitpunkt `now`
 * (mindestens eine Millisekunde nach der Fassung, die das Gerät kannte – auch wenn die Uhr eines anderen Geräts vorgeht)
 * und wartet auf den Abgleich. Unverändertes Ergebnis: dasselbe Objekt.
 */
export function trackChanges(sync: DataSync, before: SyncedData, after: SyncedData, now = Date.now()): DataSync {
  let next = sync;
  for (const kind of DATA_KINDS) {
    if (!touches(kind, before, after)) continue;
    const old = recordsOf(kind, before);
    const fresh = recordsOf(kind, after);
    // Der Plan selbst ist groß (rund 50 KB): nur vergleichen, wenn er bzw. seine Rezepte ersetzt wurden – auch eigene,
    // die er nutzt (V5.8 Teil 4b).
    const planUnchanged =
      kind === "plan" && before.plan === after.plan && before.planRecipes === after.planRecipes && sameObjects(plannedOwnRecipes(before), plannedOwnRecipes(after));
    const changed: string[] = [];
    for (const [id, data] of fresh) {
      if (!old.has(id)) changed.push(id);
      else if (!(planUnchanged && id === "plan") && !same(old.get(id), data)) changed.push(id);
    }
    // Ein Tag, der im Verlauf fehlt (z. B. weil der Speicher unlesbar war), bleibt im Konto – keine Löschmarke, und der
    // Zeitpunkt bleibt, damit der Tag vom Server zurückkommen kann.
    if (kind !== "history") for (const id of old.keys()) if (!fresh.has(id)) changed.push(id);
    const syncable = changed.filter((id) => SYNC_IDS[kind].test(id));
    if (syncable.length === 0) continue;
    const k = next[kind];
    const at = { ...k.at };
    for (const id of syncable) at[id] = Math.max(now, (at[id] ?? 0) + 1);
    next = { ...next, [kind]: { ...k, at, pending: [...new Set([...k.pending, ...syncable])] } };
  }
  return next;
}

const sameObjects = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Abgleich-Stand ohne Einträge (neues Gerät). */
export const emptyDataSync = (): DataSync => Object.fromEntries(DATA_KINDS.map((kind) => [kind, { at: {}, pending: [], mark: null }])) as unknown as DataSync;

/**
 * Abgleich-Stand aus dem Speicher; fehlt er (Daten aus der Zeit vor dem Abgleich) oder ist er unlesbar, tragen alle
 * Einträge den Zeitpunkt 0 – beim ersten Abgleich gilt dann bei Plan und Einstellungen, was das Konto schon hat.
 */
export function readDataSync(raw: unknown, data: SyncedData): DataSync {
  const saved = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<DataKind, Partial<KindSync>>>;
  const result = emptyDataSync();
  for (const kind of DATA_KINDS) {
    const k = saved[kind];
    const at: Record<string, number> = {};
    if (k?.at && typeof k.at === "object") {
      for (const [id, time] of Object.entries(k.at)) if (typeof time === "number" && Number.isFinite(time) && time >= 0) at[id] = time;
    }
    for (const id of recordsOf(kind, data).keys()) at[id] ??= 0;
    const pending = Array.isArray(k?.pending) ? k.pending.filter((id): id is string => typeof id === "string" && id in at) : [];
    const m = k?.mark;
    const mark: SyncMark | null =
      m && typeof m.owner === "string" && Number.isInteger(m.rev) && m.rev >= 0 && typeof m.at === "string" ? { owner: m.owner, rev: m.rev, at: m.at } : null;
    // Kennung der Datenbank nur als Text oder null; sonst (ältere Marke) einmal von vorn.
    if (mark && (typeof m?.db === "string" || m?.db === null)) mark.db = m.db;
    // Besitzer beim Server, wenn nicht das Konto (V5.8 Teil 4) – nur als Text wie im Server (1 bis 120 Zeichen).
    const holder: unknown = m?.holder;
    if (mark && typeof holder === "string" && holder.length > 0 && holder.length <= 120) mark.holder = holder;
    result[kind] = { at, pending: [...new Set(pending)], mark };
  }
  return result;
}

// --------------------------------------------------------------------------------------------------------------
// Einträge vom Server übernehmen
// --------------------------------------------------------------------------------------------------------------

/** Einstellungen mit eigener Prüfung; alle anderen brauchen den Typ des eigenen Werts (Listen: nur Texte). */
const SETTINGS_CHECKS: Partial<Record<keyof Settings, (value: unknown) => boolean>> = {
  language: (value) => typeof value === "string" && isUILanguage(value),
  region: (value) => REGIONS.includes(value as Settings["region"]),
  theme: isThemePreference,
  body: (value) =>
    value === null ||
    (isObject(value) && isNumber(value.age) && isNumber(value.heightCm) && isNumber(value.weightKg) && typeof value.sex === "string" && typeof value.activity === "string"),
  // Kennung eines Ladens wie in lib/shopOrder.ts; leer = der erste (V5.4).
  shopId: (value) => typeof value === "string" && /^[a-z0-9]{0,20}$/.test(value),
  // Wasser trinken (V5.5, lib/water.ts): ganze ml je Glas bzw. als Tagesziel.
  waterGlassMl: (value) => readWaterAmount(value) !== null,
  waterGoalMl: (value) => readWaterGoal(value) !== null,
  // Einheit fürs Gewicht (V5.6, lib/weight.ts): nur kg oder lb.
  weightUnit: isWeightUnit,
};

/** Einstellungen, die geprüft und dabei ergänzt werden (undefined: unbrauchbar). */
const SETTINGS_READERS: Partial<Record<keyof Settings, (value: unknown) => unknown>> = {
  // Läden mit vollständiger Reihenfolge der Bereiche (V5.4); Unbrauchbares fällt einzeln weg.
  shops: (value) => readShops(value) ?? undefined,
};

/**
 * Einstellungen von einem anderen Gerät, Feld für Feld geprüft: Unbrauchbares behält den Wert dieses Geräts, unbekannte
 * Felder (aus einer neueren App) fallen weg.
 */
export function readSettings(raw: unknown, current: Settings): Settings {
  if (!isObject(raw)) return current;
  const next: Record<string, unknown> = { ...current };
  for (const key of Object.keys(current) as (keyof Settings)[]) {
    if (!(key in raw)) continue;
    const value = raw[key];
    const reader = SETTINGS_READERS[key];
    if (reader) {
      const read = reader(value);
      if (read !== undefined) next[key] = read;
      continue;
    }
    const check = SETTINGS_CHECKS[key];
    const ok = check
      ? check(value)
      : Array.isArray(current[key])
        ? strings(value)
        : typeof value === typeof current[key] && (typeof value !== "number" || Number.isFinite(value));
    if (ok) next[key] = value;
  }
  return next as unknown as Settings;
}

/** `fromStock` eines Gerichts von einem anderen Gerät: nur gültige Einträge, ohne welche fällt die Angabe weg. */
function readStock(meal: Record<string, unknown>): Record<string, unknown> {
  if (!("fromStock" in meal)) return meal;
  const { fromStock, ...rest } = meal;
  const valid = (Array.isArray(fromStock) ? fromStock : []).flatMap((s: unknown) =>
    isObject(s) && typeof s.ingredientId === "string" && s.ingredientId.length > 0 && s.ingredientId.length <= 100 && isNumber(s.amount) && s.amount > 0
      ? [{ ingredientId: s.ingredientId, amount: s.amount }]
      : [],
  );
  return valid.length > 0 ? { ...rest, fromStock: valid } : rest;
}

/** Ein Platz im Plan („Tag:Mahlzeit“) von einem anderen Gerät, sonst null. */
function readSlot(raw: unknown): { day: number; mealType: MealType } | null {
  if (!isObject(raw) || !Number.isInteger(raw.day) || (raw.day as number) < 0 || !MEAL_TYPES.includes(raw.mealType as MealType)) return null;
  return { day: raw.day as number, mealType: raw.mealType as MealType };
}

/**
 * Doppelt gekochte Gerichte und ihre Reste (`PlannedMeal.leftovers` bzw. `leftoverOf`, V5.3) von einem anderen Gerät:
 * nur als gültiges Paar – beide im Plan, sie zeigen aufeinander, dasselbe Rezept, die Reste passen (lib/leftovers.ts) und
 * kommen mit einer Menge über 0. Sonst fallen beide Angaben weg: Dann ist jedes ein eigenes Gericht wie in älteren
 * Plänen, statt dass Reste nichts einkaufen, für die kein Gericht kocht. Reste, deren Gericht vor dem Plan liegt (V5.3
 * Teil 5: Tag < 0, schon gekocht), nur mit Portionen über 0 und wenn sie dorthin passen.
 */
function readLeftovers<W extends { meals: Record<string, unknown>[] }>(weeks: W[]): W[] {
  const meals = weeks.flatMap((w) => w.meals);
  const key = (slot: Record<string, unknown>) => `${String(slot.day)}:${String(slot.mealType)}`;
  const bySlot = new Map<string, Record<string, unknown>>();
  for (const m of meals) if (!bySlot.has(key(m))) bySlot.set(key(m), m);
  const links = new Map<Record<string, unknown>, Record<string, unknown>>();
  for (const source of meals) {
    const own = readSlot(source);
    const target = readSlot(source.leftovers);
    const portions = isObject(source.leftovers) ? source.leftovers.portions : undefined;
    if (!own || !target || !isNumber(portions) || portions <= 0 || portions > 1000 || "leftoverOf" in source) continue;
    const rest = bySlot.get(key(target));
    const back = rest ? readSlot(rest.leftoverOf) : null;
    if (!rest || !back || "leftovers" in rest || key(back) !== key(own) || rest.recipeId !== source.recipeId || !leftoverFits(own, target)) continue;
    links.set(source, { leftovers: { ...target, portions } });
    links.set(rest, { leftoverOf: back });
  }
  for (const rest of meals) {
    const own = readSlot(rest);
    const raw = rest.leftoverOf;
    const back = isObject(raw) && Number.isInteger(raw.day) && (raw.day as number) < 0 && MEAL_TYPES.includes(raw.mealType as MealType) ? { day: raw.day as number, mealType: raw.mealType as MealType } : null;
    if (!own || !back || links.has(rest) || "leftovers" in rest || !isNumber(rest.portions) || rest.portions <= 0 || !leftoverFits(back, own)) continue;
    links.set(rest, { leftoverOf: back });
  }
  return weeks.map((w) => ({
    ...w,
    meals: w.meals.map((m) => {
      const { leftovers: _l, leftoverOf: _o, ...rest } = m;
      return links.has(m) ? { ...rest, ...links.get(m) } : "leftovers" in m || "leftoverOf" in m ? rest : m;
    }),
  }));
}

/** Plan von einem anderen Gerät: nur, was die Ansichten brauchen, sonst null (dann bleibt der eigene). */
function readPlanRecord(raw: unknown): { plan: MonthPlan; recipes: Recipe[] } | null {
  if (!isObject(raw) || !isObject(raw.plan)) return null;
  const plan = raw.plan;
  if (typeof plan.startDate !== "string" || !DATE.test(plan.startDate) || !Array.isArray(plan.weeks) || plan.weeks.length === 0) return null;
  const weeksOk = plan.weeks.every(
    (w) =>
      isObject(w) &&
      isNumber(w.startDay) &&
      isNumber(w.days) &&
      Array.isArray(w.dailyKcalPerPerson) &&
      Array.isArray(w.shoppingList) &&
      w.shoppingList.every((s) => isObject(s) && typeof s.ingredientId === "string" && isNumber(s.packs) && isNumber(s.packSize)) &&
      Array.isArray(w.meals) &&
      w.meals.every(
        (m) =>
          isObject(m) &&
          isNumber(m.day) &&
          typeof m.mealType === "string" &&
          typeof m.recipeId === "string" &&
          typeof m.recipeName === "string" &&
          isNumber(m.portions) &&
          isObject(m.nutrientsPerPortion) &&
          Array.isArray(m.extras),
      ),
  );
  if (!weeksOk) return null;
  // Rezepte des Plans – seit V5.8 Teil 4b auch die anderer im Haushalt: nur mit allem, was die Ansichten brauchen.
  const recipes = (Array.isArray(raw.recipes) ? raw.recipes : []).flatMap((r) => {
    const recipe = readRecipe(r);
    return recipe ? [recipe] : [];
  });
  // Entfernte Mahlzeiten (lib/dayEdit.ts): nur Plätze („Tag:Mahlzeit“) innerhalb des Plans.
  const { skipped, mealTypes, slotPeople, ...rest } = plan;
  const days = (plan.weeks as { days: number }[]).reduce((sum, w) => sum + w.days, 0);
  const inPlan = (key: unknown): key is string => {
    const match = typeof key === "string" ? /^(\d{1,2}):(breakfast|lunch|dinner)$/.exec(key) : null;
    return match !== null && Number(match[1]) < days;
  };
  const slots = (Array.isArray(skipped) ? skipped : []).filter(inPlan);
  // Mahlzeiten, mit denen der Plan geplant wurde (lib/replan.ts erkennt daran Hinzugefügtes): nur ganz oder gar nicht.
  const planned =
    Array.isArray(mealTypes) && mealTypes.length > 0 && mealTypes.every((t) => MEAL_TYPES.includes(t as MealType)) ? (mealTypes as MealType[]) : null;
  // Personen je Platz (Gäste, lib/dayEdit.ts): ganze Zahlen von 1 bis MAX_MEAL_PEOPLE an Plätzen innerhalb des Plans.
  const validPeople = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAX_MEAL_PEOPLE;
  const people = Object.entries(isObject(slotPeople) ? slotPeople : {}).filter(([key, n]) => inPlan(key) && validPeople(n));
  // Personen je Woche (V4.3 Teil 3a): ebenso; sonst gilt dort wie bei älteren Plänen die Zahl aus dem Fragebogen.
  // Vorrat, den der Plan nicht kennt (`PlannedMeal.fromStock`, V5.2 Teil 3b): nur Zutaten mit einer Menge über 0; ohne
  // gültige Angabe kauft die Einkaufsliste für das Gericht alles ein, wie bei älteren Plänen. Reste nur als Paar (V5.3).
  const weeks = readLeftovers(
    (plan.weeks as Record<string, unknown>[]).map((w) => {
      const { people, ...rest } = w;
      const week = !("people" in w) || validPeople(people) ? w : rest;
      return { ...week, meals: (w.meals as Record<string, unknown>[]).map(readStock) };
    }),
  );
  return {
    plan: {
      ...rest,
      weeks,
      ...(slots.length > 0 ? { skipped: slots } : {}),
      ...(planned ? { mealTypes: planned } : {}),
      ...(people.length > 0 ? { slotPeople: Object.fromEntries(people) } : {}),
    } as unknown as MonthPlan,
    recipes,
  };
}

/** Häkchen und ihre Abgleich-Daten vergessen, die nicht zum Plan mit Startdatum `start` gehören (null: alle). */
function forgetMarks(k: { at: Record<string, number>; pending: Set<string> }, start: string | null) {
  for (const id of Object.keys(k.at)) {
    const mark = parseMarkId(id);
    if (mark && mark.start !== start) {
      delete k.at[id];
      k.pending.delete(id);
    }
  }
}

/**
 * Übernimmt Einträge einer Art vom Server: je Eintrag die neuere Fassung, bei gleichem Zeitpunkt die des Servers. Eine
 * eigene, neuere Fassung bleibt und wartet weiter auf den Abgleich. Unbrauchbares wird übergangen.
 */
export function applyRemote<S extends SyncedState>(state: S, kind: DataKind, records: readonly RemoteRecord[]): S {
  if (records.length === 0) return state;
  const k = { at: { ...state.dataSync[kind].at }, pending: new Set(state.dataSync[kind].pending) };
  // Eigene Rezepte dieses Kontos, auch gelöschte: Im Plan gelten sie nie als Kopie (V5.8 Teil 4b).
  const ownIds: ReadonlySet<string> = kind === "plan" ? new Set([...state.myRecipes.map((r) => r.id), ...Object.keys(state.dataSync.recipes.at)]) : new Set();
  let data: SyncedData = state;
  // Zuerst der Plan, damit die Häkchen danach zum richtigen Plan passen.
  const sorted = [...records].sort((a, b) => Number(b.id === "plan") - Number(a.id === "plan"));
  let changed = false;
  for (const record of sorted) {
    const time = typeof record.updatedAt === "string" ? Date.parse(record.updatedAt) : NaN;
    // Ohne Inhalt (undefined) ist es weder Eintrag noch Löschmarke.
    if (typeof record.id !== "string" || !Number.isFinite(time) || record.data === undefined) continue;
    const local = k.at[record.id];
    if (local !== undefined && time < local) continue;
    // Gleicher Zeitpunkt: dieselbe Fassung wie auf dem Gerät, z. B. die vom Server beim Speichern angepasste.
    const next = applyRecord(kind, data, record, k, local === time, ownIds);
    if (!next) continue;
    data = next;
    k.at[record.id] = time;
    k.pending.delete(record.id);
    // Verlauf: Sind an dem Tag Mahlzeiten geblieben, die nur dieses Gerät kennt, muss der Tag zusammen wieder hoch –
    // eine Millisekunde neuer als die Fassung vom Server.
    if (kind === "history" && (next.planHistory[record.id]?.length ?? 0) > (readPastDay(record.data, record.id)?.length ?? 0)) {
      k.at[record.id] = time + 1;
      k.pending.add(record.id);
    }
    // Plan: Fehlt ihm ein eigenes Rezept, das er nutzt, geht er ebenso wieder hoch.
    if (kind === "plan" && record.id === "plan" && ownRecipeMissing(next, record.data, ownIds)) {
      k.at.plan = time + 1;
      k.pending.add("plan");
    }
    changed = true;
  }
  if (!changed) return state;
  const { settings, plan, planRecipes, eatenMeals, shoppingChecked, shoppingBooked, pantry, myRecipes, shared, favoriteIds, savedRecipes, translations, textOverrides, myPhotos, planHistory, shoppingExtras } =
    data;
  return {
    ...state,
    settings,
    plan,
    planRecipes,
    eatenMeals,
    shoppingChecked,
    shoppingBooked,
    pantry,
    myRecipes,
    shared,
    favoriteIds,
    savedRecipes,
    translations,
    textOverrides,
    myPhotos,
    planHistory,
    shoppingExtras,
    dataSync: { ...state.dataSync, [kind]: { ...state.dataSync[kind], at: k.at, pending: [...k.pending] } },
  };
}

/**
 * Rezept von einem anderen Gerät: nur mit allem, was die Ansichten brauchen (sonst null – dann bleibt das eigene).
 * Fehlende Listen gelten als leer; der Pfad `server` eines fremden Geräts gilt hier nicht.
 */
export function readRecipe(raw: unknown): Recipe | null {
  if (!isObject(raw)) return null;
  const { id, language, name, mealTypes, ingredients, source, media } = raw;
  if (typeof id !== "string" || typeof name !== "string" || typeof language !== "string" || !strings(mealTypes)) return null;
  if (!Array.isArray(ingredients) || !ingredients.every((i) => isObject(i) && typeof i.ingredientId === "string" && isNumber(i.amount))) return null;
  if (!isObject(source) || typeof source.kind !== "string") return null;
  const list = (v: unknown) => (v === undefined ? [] : strings(v) ? v : null);
  const steps = list(raw.steps);
  const otherIngredients = list(raw.otherIngredients);
  const tags = list(raw.tags);
  if (!steps || !otherIngredients || !tags) return null;
  if (media !== undefined && !isObject(media)) return null;
  const image = isObject(media) ? media.image : undefined;
  if (image !== undefined && !(isObject(image) && typeof image.uri === "string")) return null;
  const recipe = { ...raw, steps, otherIngredients, tags, cookMinutes: isNumber(raw.cookMinutes) ? raw.cookMinutes : 0 } as unknown as Recipe;
  if (!isObject(image) || !("server" in image)) return recipe;
  const { server: _foreign, ...plain } = image as RecipeImage;
  return withImage(recipe, plain);
}

/**
 * Foto vom Gerät behalten, wenn es dasselbe ist wie auf dem Server: dieselbe Fassung (der Server hat das Foto in den
 * Bildspeicher gelegt und schickt den Pfad zurück) oder derselbe Pfad, den das Gerät schon kennt (ein anderes Gerät hat
 * nur etwas anderes am Rezept geändert). So bleibt ein eigenes Foto offline sichtbar; die App merkt sich den Pfad
 * (`server`) und schickt künftig diesen. Hat ein anderes Gerät das Foto ersetzt oder entfernt, gilt dessen Fassung.
 */
function mergeImage(received: Recipe, local: Recipe | undefined, sameVersion: boolean): Recipe {
  const mine = local?.media?.image;
  if (!mine || !LOCAL_IMAGE.test(mine.uri)) return received;
  const theirs = received.media?.image?.uri;
  const path = theirs?.startsWith(SERVER_IMAGE_PATH) ? theirs : undefined;
  if (!sameVersion && (path === undefined || path !== mine.server)) return received;
  const { server: _old, ...plain } = mine;
  return withImage(received, path ? { ...plain, server: path } : plain);
}

/** Eigenes Rezept vom Server: neu, geändert (Foto wie in mergeImage) oder gelöscht; dazu, ob es geteilt ist. */
function applyOwnRecipe(data: SyncedData, record: RemoteRecord, sameVersion: boolean): SyncedData | null {
  const local = data.myRecipes.find((r) => r.id === record.id);
  const { [record.id]: wasShared, ...unshared } = data.shared;
  // Ein eigenes Rezept gilt nie als Kopie unter denen des Plans (V5.8 Teil 4b) – ein neues Gerät bekommt den Plan vor
  // den eigenen Rezepten.
  const planRecipes = data.planRecipes.some((r) => r.id === record.id) ? data.planRecipes.filter((r) => r.id !== record.id) : data.planRecipes;
  if (record.data === null) {
    return local || wasShared !== undefined || planRecipes !== data.planRecipes
      ? { ...data, myRecipes: data.myRecipes.filter((r) => r.id !== record.id), shared: unshared, planRecipes }
      : data;
  }
  if (!isObject(record.data)) return null;
  const received = readRecipe(record.data.recipe);
  if (!received || received.id !== record.id) return null;
  const recipe = mergeImage(received, local, sameVersion);
  const sharedAs = record.data.sharedAs;
  const shared = typeof sharedAs === "string" && sharedAs ? { ...unshared, [record.id]: sharedAs } : unshared;
  const myRecipes = local ? data.myRecipes.map((r) => (r.id === record.id ? recipe : r)) : [recipe, ...data.myRecipes];
  return { ...data, myRecipes, shared, planRecipes };
}

/** Favorit vom Server, bei Community-Rezepten mit der gespeicherten Kopie; Löschmarke: kein Favorit mehr. */
function applyFavorite(data: SyncedData, record: RemoteRecord, sameVersion: boolean): SyncedData | null {
  const id = record.id;
  if (record.data === null) {
    if (!data.favoriteIds.includes(id) && !data.savedRecipes.some((r) => r.id === id)) return data;
    return { ...data, favoriteIds: data.favoriteIds.filter((f) => f !== id), savedRecipes: data.savedRecipes.filter((r) => r.id !== id) };
  }
  if (!isObject(record.data)) return null;
  let savedRecipes = data.savedRecipes;
  if (record.data.recipe !== undefined) {
    const received = readRecipe(record.data.recipe);
    if (!received || received.id !== id) return null;
    const local = data.savedRecipes.find((r) => r.id === id);
    const recipe = mergeImage(received, local, sameVersion);
    savedRecipes = local ? data.savedRecipes.map((r) => (r.id === id ? recipe : r)) : [recipe, ...data.savedRecipes];
  }
  const favoriteIds = data.favoriteIds.includes(id) ? data.favoriteIds : [...data.favoriteIds, id];
  return { ...data, favoriteIds, savedRecipes };
}

/**
 * Eigenes Foto der Galerie von einem anderen Gerät, Feld für Feld geprüft (null, wenn es nicht passt); `uri` fehlt, wenn
 * der Server das Foto nicht hat (z. B. ein öffentliches, das es in der Galerie nicht mehr gibt). Felder einer neueren
 * App fallen weg.
 */
export function readPhoto(id: string, raw: unknown): (Omit<MyPhoto, "uri"> & { uri?: string }) | null {
  if (!isObject(raw)) return null;
  const { recipeId, createdAt, uri, remoteId } = raw;
  if (typeof recipeId !== "string" || !SYNC_IDS.recipes.test(recipeId) || typeof createdAt !== "string" || typeof raw.public !== "boolean") return null;
  if ((uri !== undefined && typeof uri !== "string") || (remoteId !== undefined && remoteId !== null && typeof remoteId !== "string")) return null;
  if (raw.public && typeof remoteId !== "string") return null;
  return { id, recipeId, createdAt, public: raw.public, remoteId: typeof remoteId === "string" ? remoteId : null, ...(typeof uri === "string" ? { uri } : {}) };
}

/**
 * Wie mergeImage bei eigenen Rezepten: Das Foto des Geräts bleibt bei derselben Fassung (der Server hat es in den
 * Bildspeicher gelegt bzw. den Pfad der Galerie eingetragen) oder demselben Pfad, den das Gerät schon kennt; daneben
 * merkt sich die App den Pfad. Sonst gilt das Foto vom Server – fehlt es dort, bleibt das bisherige des Geräts. Ganz ohne
 * Foto: null (nichts zu zeigen).
 */
function mergePhoto(received: NonNullable<ReturnType<typeof readPhoto>>, local: MyPhoto | undefined, sameVersion: boolean): MyPhoto | null {
  const path = received.uri?.startsWith(SERVER_IMAGE_PATH) ? received.uri : undefined;
  if (local && LOCAL_IMAGE.test(local.uri) && (sameVersion || (path !== undefined && path === local.server))) {
    return { ...received, uri: local.uri, ...(path ? { server: path } : {}) };
  }
  const uri = received.uri ?? local?.uri;
  return uri === undefined ? null : { ...received, uri };
}

/** Eigenes Foto der Galerie vom Server: neu, geändert (z. B. öffentlich gemacht) oder gelöscht. */
function applyPhoto(data: SyncedData, record: RemoteRecord, sameVersion: boolean): SyncedData | null {
  const local = data.myPhotos.find((p) => p.id === record.id);
  if (record.data === null) return local ? { ...data, myPhotos: data.myPhotos.filter((p) => p.id !== record.id) } : data;
  const received = readPhoto(record.id, record.data);
  const photo = received ? mergePhoto(received, local, sameVersion) : null;
  if (!photo) return null;
  return { ...data, myPhotos: local ? data.myPhotos.map((p) => (p.id === record.id ? photo : p)) : [photo, ...data.myPhotos] };
}

/** Text vom Server (übersetzt oder verbessert), Feld für Feld geprüft; null, wenn er nicht passt. */
function readText(raw: unknown): RecipeText | null {
  if (!isObject(raw) || typeof raw.name !== "string") return null;
  const { steps, otherIngredients } = raw;
  if ((steps !== undefined && !strings(steps)) || (otherIngredients !== undefined && !strings(otherIngredients))) return null;
  return { name: raw.name, ...(steps ? { steps } : {}), ...(otherIngredients ? { otherIngredients } : {}) };
}

function applyText(data: SyncedData, record: RemoteRecord): SyncedData | null {
  const target = parseTextId(record.id);
  if (!target) return null;
  const { field, language, recipeId } = target;
  const texts = data[field];
  const { [language]: old, ...others } = texts[recipeId] ?? {};
  let forRecipe: Record<string, RecipeText>;
  if (record.data === null) {
    if (old === undefined) return data;
    forRecipe = others;
  } else {
    const text = readText(record.data);
    if (!text) return null;
    forRecipe = { ...others, [language]: text };
  }
  const next = { ...texts, [recipeId]: forRecipe };
  return field === "translations" ? { ...data, translations: next } : { ...data, textOverrides: next };
}

/**
 * Ein Tag des Verlaufs vom Server, zusammen mit dem, was dieses Gerät an dem Tag kennt (lib/planHistory.ts). Löschmarken
 * und Unbrauchbares: null (der Verlauf verliert über den Abgleich nichts).
 */
function applyPastDay(data: SyncedData, record: RemoteRecord): SyncedData | null {
  const meals = isPastDate(record.id) ? readPastDay(record.data, record.id) : null;
  if (!meals) return null;
  const planHistory = withPastDay(data.planHistory, record.id, meals);
  return planHistory === data.planHistory ? data : { ...data, planHistory };
}

/**
 * Eine Zeile „Zusätzlich“ vom Server: neu, geändert (z. B. abgehakt) oder – als Löschmarke – gebucht bzw. mit „✕“
 * entfernt. Unbrauchbares: null.
 */
function applyExtra(data: SyncedData, record: RemoteRecord): SyncedData | null {
  const index = data.shoppingExtras.findIndex((e) => e.ingredientId === record.id);
  if (record.data === null) return index < 0 ? data : { ...data, shoppingExtras: data.shoppingExtras.filter((_, i) => i !== index) };
  const received = readShoppingExtra(record.id, record.data);
  if (!received) return null;
  const shoppingExtras = index < 0 ? [...data.shoppingExtras, received] : data.shoppingExtras.map((e, i) => (i === index ? received : e));
  return { ...data, shoppingExtras };
}

/**
 * Nach dem Übernehmen eines Plans vom Server (V5.8 Teil 4b): Fehlt ihm ein eigenes Rezept, das dieses Gerät mitschicken
 * würde – etwa weil eine App von vor Teil 4b ihn hochgeladen hat –, muss der Plan noch einmal hoch, sonst sähen die
 * anderen im Haushalt das Rezept nicht. Nur Fehlendes, nicht eine andere Fassung: Das kann auch dasselbe Rezept in einem
 * zweiten Konto sein (ein Gerät hat seine Daten beim Anmelden in ein anderes Konto mitgenommen) – dann lüden beide Konten
 * immer wieder ihre Fassung hoch. Eine ältere Kopie bleibt deshalb, bis sich Rezept oder Plan wieder ändern.
 */
function ownRecipeMissing(data: SyncedData, raw: unknown, ownIds: ReadonlySet<string>): boolean {
  if (ownIds.size === 0 || !data.plan) return false;
  const mine = planRecord(data).recipes.filter((r) => ownIds.has(r.id));
  if (mine.length === 0) return false;
  const list = isObject(raw) && Array.isArray(raw.recipes) ? raw.recipes : [];
  const theirs = new Set(list.flatMap((r) => (isObject(r) && typeof r.id === "string" ? [r.id] : [])));
  return mine.some((r) => !theirs.has(r.id));
}

/**
 * Ein Eintrag vom Server im Zustand; null, wenn er nicht passt (dann bleibt alles, wie es ist). `sameVersion`: Das
 * Gerät kennt diese Fassung schon (gleicher Zeitpunkt), z. B. weil der Server beim Speichern ein Foto in den
 * Bildspeicher gelegt hat.
 */
function applyRecord(
  kind: DataKind,
  data: SyncedData,
  record: RemoteRecord,
  k: { at: Record<string, number>; pending: Set<string> },
  sameVersion: boolean,
  ownIds: ReadonlySet<string>,
): SyncedData | null {
  if (kind === "recipes") return applyOwnRecipe(data, record, sameVersion);
  if (kind === "favorites") return applyFavorite(data, record, sameVersion);
  if (kind === "texts") return applyText(data, record);
  if (kind === "photos") return applyPhoto(data, record, sameVersion);
  if (kind === "history") return applyPastDay(data, record);
  if (kind === "extras") return applyExtra(data, record);
  if (kind === "settings") {
    // Einstellungen werden nie gelöscht – eine Löschmarke ändert nichts.
    return record.id === "settings" && isObject(record.data) ? { ...data, settings: readSettings(record.data, data.settings) } : null;
  }
  if (kind === "pantry") {
    const match = /^([a-z0-9_]{1,60})@(\d{4}-\d{2}-\d{2})$/.exec(record.id);
    if (!match) return null;
    const [, ingredientId, addedAt] = match as unknown as [string, string, string];
    const rest = data.pantry.filter((s) => postId(s) !== record.id);
    if (record.data === null) return { ...data, pantry: rest };
    const amount = isObject(record.data) ? record.data.amount : undefined;
    if (!isNumber(amount) || amount < 0 || amount > MAX_AMOUNT) return null;
    return { ...data, pantry: amount > 0 ? [...rest, { ingredientId, addedAt, amount: round1(amount) }] : rest };
  }
  if (record.id === "plan") {
    if (record.data === null) {
      forgetMarks(k, null);
      return { ...data, plan: null, planRecipes: [], eatenMeals: [], shoppingChecked: [], shoppingBooked: [] };
    }
    const received = readPlanRecord(record.data);
    if (!received) return null;
    // Eigene Rezepte gelten aus den eigenen, nicht als Kopie im Plan (V5.8 Teil 4b).
    const planRecipes = received.recipes.filter((r) => !ownIds.has(r.id));
    if (received.plan.startDate === data.plan?.startDate) return { ...data, plan: received.plan, planRecipes };
    // Ein anderer Monat: Die Häkchen des bisherigen Plans gelten nicht mehr (der Server hat sie schon entfernt).
    forgetMarks(k, received.plan.startDate);
    return { ...data, plan: received.plan, planRecipes, eatenMeals: [], shoppingChecked: [], shoppingBooked: [] };
  }
  const mark = parseMarkId(record.id);
  // Häkchen eines anderen Plans: übergehen (es gehört zu einem abgelösten Plan).
  if (!mark || !data.plan || mark.start !== data.plan.startDate) return null;
  const list = data[mark.field];
  if (record.data === null) return list.includes(mark.key) ? { ...data, [mark.field]: list.filter((key) => key !== mark.key) } : data;
  return list.includes(mark.key) ? data : { ...data, [mark.field]: [...list, mark.key] };
}

// --------------------------------------------------------------------------------------------------------------
// Abgleich mit dem Server
// --------------------------------------------------------------------------------------------------------------

/** Ob der Server ein Rezept annimmt: dieselben Pflichtfelder und Grenzen wie in server/src/sync/userData.ts. */
function recipeAcceptable(raw: unknown, id: string): boolean {
  if (!isObject(raw) || raw.id !== id || typeof raw.name !== "string" || raw.name.length > 500) return false;
  if (!Array.isArray(raw.ingredients) || raw.ingredients.length > 300 || !Array.isArray(raw.mealTypes) || raw.mealTypes.length > 10) return false;
  if (raw.media !== undefined && !isObject(raw.media)) return false;
  const image = isObject(raw.media) ? raw.media.image : undefined;
  if (image !== undefined && !(isObject(image) && typeof image.uri === "string" && image.uri.length <= MAX_IMAGE_URI)) return false;
  return JSON.stringify(withImage(raw as unknown as Recipe, undefined)).length <= MAX_JSON.recipes;
}

/** Ob der Server einen Text annimmt (wie in server/src/sync/userData.ts). */
function textAcceptable(raw: unknown): boolean {
  if (!isObject(raw) || typeof raw.name !== "string" || raw.name.length > 500) return false;
  const list = (v: unknown, n: number, len: number) => v === undefined || (strings(v) && v.length <= n && v.every((x) => x.length <= len));
  return list(raw.steps, 200, 5000) && list(raw.otherIngredients, 300, 500);
}

/** Ob der Server ein eigenes Foto der Galerie annimmt (wie in server/src/sync/userData.ts). */
function photoAcceptable(raw: unknown): boolean {
  if (!isObject(raw) || typeof raw.recipeId !== "string" || !SYNC_IDS.recipes.test(raw.recipeId) || typeof raw.public !== "boolean") return false;
  if (typeof raw.createdAt !== "string" || raw.createdAt.length > 40) return false;
  if (raw.public && !(typeof raw.remoteId === "string" && raw.remoteId.length >= 1 && raw.remoteId.length <= 100)) return false;
  if (raw.uri !== undefined && !(typeof raw.uri === "string" && raw.uri.length <= MAX_IMAGE_URI)) return false;
  const { uri: _uri, ...rest } = raw;
  return JSON.stringify(rest).length <= MAX_JSON.photos;
}

/** Ob der Server einen Tag des Verlaufs annimmt (wie in server/src/sync/userData.ts). */
function pastDayAcceptable(raw: unknown): boolean {
  if (!isObject(raw) || !Array.isArray(raw.meals) || raw.meals.length > 10) return false;
  const within = (v: unknown, max: number) => isNumber(v) && v >= 0 && v <= max;
  const text = (v: unknown, min: number, max: number) => typeof v === "string" && v.length >= min && v.length <= max;
  return raw.meals.every(
    (m) => isObject(m) && text(m.mealType, 1, 30) && text(m.recipeId, 1, 200) && text(m.recipeName, 0, 300) && within(m.portions, 1000) && within(m.kcalPerPortion, 100_000) && typeof m.eaten === "boolean",
  );
}

/** Ob der Server eine Zeile „Zusätzlich“ annimmt (wie in server/src/sync/userData.ts). */
function extraAcceptable(raw: unknown): boolean {
  if (!isObject(raw) || !isObject(raw.needs) || typeof raw.checked !== "boolean" || typeof raw.addedAt !== "string" || raw.addedAt.length > 40) return false;
  const needs = Object.entries(raw.needs);
  return (
    needs.length >= 1 &&
    needs.length <= MAX_EXTRA_RECIPES &&
    needs.every(([recipeId, amount]) => SYNC_IDS.recipes.test(recipeId) && isNumber(amount) && amount > 0 && amount <= MAX_AMOUNT)
  );
}

/**
 * Ob der Server einen Eintrag annimmt (ID, Form, Größe) – sonst bleibt er auf dem Gerät, statt den Abgleich scheitern zu
 * lassen. Löschmarken für den Verlauf gehen nie hoch (er verliert über den Abgleich nichts).
 */
function acceptable(kind: DataKind, id: string, data: unknown): boolean {
  if (!SYNC_IDS[kind].test(id)) return false;
  if (data === null) return kind !== "history";
  if (kind === "history" && !pastDayAcceptable(data)) return false;
  if (kind === "photos") return photoAcceptable(data);
  if (kind === "pantry" && (!isObject(data) || !isNumber(data.amount) || data.amount > MAX_AMOUNT)) return false;
  if (kind === "recipes") return isObject(data) && recipeAcceptable(data.recipe, id) && (data.sharedAs === undefined || (typeof data.sharedAs === "string" && data.sharedAs.length >= 1 && data.sharedAs.length <= 100));
  if (kind === "favorites" && (!isObject(data) || (data.recipe !== undefined && !recipeAcceptable(data.recipe, id)))) return false;
  if (kind === "texts" && !textAcceptable(data)) return false;
  if (kind === "extras" && !extraAcceptable(data)) return false;
  return JSON.stringify(data).length <= MAX_JSON[kind];
}

/**
 * Einträge zum Hochladen: alle bekannten (ohne `ids`, für ein neues Konto – auch Löschmarken) oder nur die genannten;
 * der Plan zuerst, damit der Server die Häkchen dem richtigen Plan zuordnet. `skipped`: was der Server nicht annähme
 * (z. B. viel zu lange Wünsche) – bleibt auf dem Gerät.
 */
export function uploadRecords(kind: DataKind, state: SyncedState, ids?: Iterable<string>): { records: RemoteRecord[]; skipped: string[] } {
  // Ohne `ids` (neues Konto): eigene Fotos als data-URI, siehe uploadImage.
  const derived = recordsOf(kind, state, ids === undefined);
  const at = state.dataSync[kind].at;
  const wanted = ids ? [...new Set(ids)] : [...new Set([...Object.keys(at), ...derived.keys()])];
  const records: RemoteRecord[] = [];
  const skipped: string[] = [];
  for (const id of wanted) {
    const data = derived.get(id) ?? null;
    if (acceptable(kind, id, data)) records.push({ id, updatedAt: new Date(at[id] ?? 0).toISOString(), data });
    else skipped.push(id);
  }
  records.sort((a, b) => Number(b.id === "plan") - Number(a.id === "plan"));
  return { records, skipped };
}

/** Wie viele Einträge einer Art höchstens in einer Anfrage hochgehen (der Server nimmt bis zu 5000). */
export const UPLOAD_CHUNK = 1000;
/**
 * Höchstens so viele Zeichen JSON je Art in einer Anfrage (der Server nimmt bis zu 30 MB pro Anfrage) – eigene Rezepte
 * mit Foto haben rund 150 KB. Ein einzelner größerer Eintrag geht trotzdem, allein.
 */
export const UPLOAD_CHARS = 4_000_000;
const MAX_ROUNDS = 50;

/** Nimmt die nächsten Einträge aus der Warteschlange: höchstens UPLOAD_CHUNK Stück und UPLOAD_CHARS Zeichen. */
function takeChunk(queue: RemoteRecord[]): RemoteRecord[] {
  let chars = 0;
  let n = 0;
  while (n < queue.length && n < UPLOAD_CHUNK) {
    const size = JSON.stringify(queue[n]).length;
    if (n > 0 && chars + size > UPLOAD_CHARS) break;
    chars += size;
    n++;
  }
  return queue.splice(0, n);
}

/** Häkchen anderer Pläne, die nicht mehr warten, aus dem Abgleich-Stand entfernen (sonst wüchse er jeden Monat). */
function compact(kind: DataKind, state: SyncedState, k: KindSync): KindSync {
  if (kind !== "plan") return k;
  const start = state.plan?.startDate ?? null;
  const pending = new Set(k.pending);
  const stale = Object.keys(k.at).filter((id) => {
    const mark = parseMarkId(id);
    return mark !== null && mark.start !== start && !pending.has(id);
  });
  if (stale.length === 0) return k;
  const at = { ...k.at };
  for (const id of stale) delete at[id];
  return { ...k, at };
}

/**
 * Arten, die ein Server nicht kennt und deshalb die ganze Anfrage ablehnt – so machten es Server bis 03.12.2026 (400
 * „invalid_request“, in den Einzelheiten `unrecognized_keys` bei „kinds“; lib/api.ts legt die Antwort als `details` in den
 * Fehler). Neuere Server übergehen unbekannte Arten und antworten nur zu den übrigen. Sonst eine leere Liste.
 */
export function unknownKindsIn(error: unknown): string[] {
  if (!error || typeof error !== "object" || (error as { code?: unknown }).code !== "invalid_request") return [];
  const body = (error as { details?: unknown }).details;
  const issues = isObject(body) ? body.details : undefined;
  if (!Array.isArray(issues)) return [];
  return issues.flatMap((issue) =>
    isObject(issue) && issue.code === "unrecognized_keys" && Array.isArray(issue.path) && issue.path.length === 1 && issue.path[0] === "kinds" && strings(issue.keys) ? issue.keys : [],
  );
}

/** Ergebnis von syncData. */
export interface DataSyncOutcome<S> {
  /** Arbeitet das Ergebnis in den dann aktuellen Zustand ein (in der Zwischenzeit Geändertes bleibt erhalten). */
  apply: (current: S) => S;
  /**
   * Arten, die der Server nicht kennt (er ist älter als die App), samt den übergangenen (`skip`): Nichts davon ist
   * abgeglichen, Änderungen warten weiter – store.tsx merkt sie sich für die Sitzung und fragt erst wieder, wenn sie neu
   * abgleicht (Profil, zurück in der App, anderer Server).
   */
  unknown: DataKind[];
  /**
   * Fotos, die im Konto keinen Platz mehr hatten (über alle Anfragen dieses Abgleichs zusammengezählt, belegt und Grenze
   * aus der letzten Angabe); null, wenn alle Platz hatten oder keine mitgingen.
   */
  photoQuota: PhotoQuotaReport | null;
  /** Wie viele Einträge ein neues Foto (data-URI) mitbrachten – mit `photoQuota` null hatten sie alle Platz. */
  imagesSent: number;
}

/** Bringt der Eintrag ein neues Foto mit (data-URI), für das der Server Platz im Konto braucht? */
function carriesImage(kind: DataKind, record: RemoteRecord): boolean {
  const data = isObject(record.data) ? record.data : null;
  const recipe = kind === "recipes" && isObject(data?.recipe) ? data.recipe : null;
  const media = isObject(recipe?.media) ? recipe.media : null;
  const image = isObject(media?.image) ? media.image : null;
  const uri = kind === "recipes" ? image?.uri : kind === "photos" && data?.public !== true ? data?.uri : undefined;
  return typeof uri === "string" && DATA_IMAGE.test(uri);
}

/**
 * Eine geteilte Art ohne Einträge und ohne offene Änderungen (V5.8 Teil 4): Ihr Besitzer beim Server hat gewechselt, der
 * Stand, den der Server von vorn schickt, ersetzt den des Geräts. Die Marke bleibt bis zum Ende des Abgleichs.
 */
function withoutKind<S extends SyncedState>(state: S, kind: DataKind): S {
  const dataSync = { ...state.dataSync, [kind]: { at: {}, pending: [], mark: state.dataSync[kind].mark } };
  if (kind === "plan") return { ...state, plan: null, planRecipes: [], eatenMeals: [], shoppingChecked: [], shoppingBooked: [], dataSync };
  if (kind === "pantry") return { ...state, pantry: [], dataSync };
  if (kind === "extras") return { ...state, shoppingExtras: [], dataSync };
  return state;
}

/**
 * Gleicht alle Arten mit dem Konto auf dem Server ab: lädt Geändertes und Gelöschtes hoch und holt,
 * was das Gerät noch nicht kennt. Ist das Konto neu für dieses Gerät (erste Anmeldung, anderes Konto), geht alles hoch
 * und alles kommt zurück – ebenso, wenn der Server eine andere Datenbank hat als beim letzten Abgleich (umgezogen,
 * andere Adresse; er sagt dann `reset`, ohne etwas zu übernehmen) oder eine Marke noch keine Kennung der Datenbank hat.
 * Kennt der Server eine Art nicht (älter als die App), bleibt sie, wie sie ist, und die übrigen gleichen sich trotzdem
 * ab; `skip`: Arten, von denen das schon bekannt ist (gehen gar nicht erst mit).
 *
 * Haushalte (V5.8 Teil 4): Je Art geht der Besitzer aus der Marke mit (`owner`). Nennt der Server einen anderen – das
 * Konto ist einem Haushalt beigetreten, hat einen angelegt, ist gegangen oder wurde entfernt –, hat er von dieser Art
 * nichts übernommen und schickt den Stand des neuen Besitzers von vorn. Bei Plan, Vorrat und „Zusätzlich“ ersetzt der
 * den Stand des Geräts samt offener Änderungen (vor dem Beitreten und Gehen gleicht die App deshalb einmal ab). Eine
 * andere Art zieht nie um; nennt der Server trotzdem einen anderen Besitzer, gleicht sie von vorn ab wie bei einem
 * anderen Konto – dabei geht nichts verloren.
 */
export async function syncData<S extends SyncedState>(
  state: S,
  owner: string,
  call: (request: DataSyncRequest) => Promise<DataSyncResponse>,
  options: { skip?: readonly DataKind[]; now?: () => Date } = {},
): Promise<DataSyncOutcome<S>> {
  const unknown = new Set<DataKind>(options.skip ?? []);
  const kinds = DATA_KINDS.filter((kind) => !unknown.has(kind));
  const begin = (kind: DataKind, fresh: boolean) => {
    const k = state.dataSync[kind];
    const { records, skipped } = fresh ? uploadRecords(kind, state) : uploadRecords(kind, state, k.pending);
    return {
      kind,
      fresh,
      since: fresh ? 0 : k.mark!.rev,
      /** Besitzer beim Server, zu dem `since` und die Änderungen gehören; von vorn noch keiner. */
      holder: fresh ? undefined : (k.mark!.holder ?? k.mark!.owner),
      /** Der Besitzer hat gewechselt: Der Stand des Servers ersetzt den des Geräts (nur geteilte Arten). */
      replace: false,
      queue: records,
      skipped,
      sent: [] as RemoteRecord[],
      received: [] as RemoteRecord[],
      more: true,
    };
  };
  const known = (mark: SyncMark | null): mark is SyncMark & { db: string | null } => mark?.owner === owner && mark.db !== undefined;
  // Alle Arten gehen in einer Anfrage, also gehören ihre Revisionen zu derselben Datenbank. Eine Art, die zuletzt mit
  // einer anderen abgeglichen hat (oder noch ohne Kennung), fängt von vorn an.
  const marks = kinds.map((kind) => state.dataSync[kind].mark);
  const first = marks.find(known);
  /** Datenbank, zu der die Revisionen gehören (null: unbekannt bzw. ein Server ohne Kennung) – der Server prüft sie. */
  let database = first ? first.db : null;
  let runs = kinds.map((kind, i) => {
    const mark = marks[i] ?? null;
    return begin(kind, !(first && known(mark) && mark.db === first.db));
  });
  /** Arten, die der Server nicht kennt: Sie fallen aus dem Abgleich, nichts davon gilt als abgeglichen. */
  const drop = (lacking: Iterable<DataKind>) => {
    for (const kind of lacking) unknown.add(kind);
    runs = runs.filter((r) => !unknown.has(r.kind));
  };
  let serverOwner = owner;
  let reset = false;
  /** Letzte Angabe des Servers zu Fotos ohne Platz; `refused` zählt sie über alle Anfragen zusammen. */
  let lastQuota: PhotoQuotaReport | null = null;
  let refused = 0;
  let imagesSent = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const active = runs.filter((r) => r.queue.length > 0 || r.more);
    if (active.length === 0) break;
    const request: DataSyncRequest = { ...(database ? { database } : {}), households: true, kinds: {} };
    const chunks = new Map<DataKind, RemoteRecord[]>();
    for (const run of active) {
      const chunk = takeChunk(run.queue);
      chunks.set(run.kind, chunk);
      request.kinds[run.kind] = { since: run.since, changes: chunk, ...(run.holder ? { owner: run.holder } : {}) };
    }
    let response: DataSyncResponse;
    try {
      response = await call(request);
    } catch (e) {
      // Ein älterer Server lehnt die ganze Anfrage ab, wenn er eine Art nicht kennt: ohne diese Arten noch einmal.
      const named = new Set(unknownKindsIn(e));
      const lacking = active.filter((run) => named.has(run.kind));
      if (lacking.length === 0) throw e;
      for (const run of active) run.queue.unshift(...chunks.get(run.kind)!);
      drop(lacking.map((run) => run.kind));
      continue;
    }
    // Keine Antwort des Abgleichs (z. B. eine Seite eines Proxys): wie ohne Verbindung, nicht als „Art unbekannt“.
    if (!isObject(response)) throw new Error("Unerwartete Antwort beim Abgleich");
    if (response.reset === true) {
      // Andere Datenbank: Der Server hat nichts übernommen – alle Arten von vorn (Fotos als Bild, nur einmal).
      if (reset || typeof response.database !== "string" || !response.database) throw new SyncResetError();
      reset = true;
      database = response.database;
      runs = kinds.filter((kind) => !unknown.has(kind)).map((kind) => begin(kind, true));
      continue;
    }
    const results = response.kinds;
    if (!isObject(results)) throw new Error("Unerwartete Antwort beim Abgleich");
    database = typeof response.database === "string" && response.database ? response.database : null;
    if (typeof response.owner === "string" && response.owner) serverOwner = response.owner;
    // Ein Server, der eine Art nicht kennt (älter als die App), antwortet zu ihr nicht.
    drop(active.filter((run) => !isObject(results[run.kind])).map((run) => run.kind));
    // Fotos ohne Platz im Konto: über alle Anfragen zusammenzählen, belegt und Grenze wie zuletzt gemeldet.
    const quota = readPhotoQuota(response.photoQuota);
    if (quota) {
      lastQuota = quota;
      refused += quota.refused;
    }
    const owners = isObject(response.owners) ? response.owners : {};
    for (const run of active) {
      const result = results[run.kind];
      if (!isObject(result)) continue;
      const named = owners[run.kind];
      const holder = typeof named === "string" && named ? named : serverOwner;
      const chunk = chunks.get(run.kind)!;
      // Anderer Besitzer als geschickt: Der Server hat nichts davon übernommen und schickt dessen Stand von vorn.
      const moved = run.holder !== undefined && holder !== run.holder;
      if (moved && !isShared(run.kind)) {
        // Zieht nie um – von vorn wie bei einem anderen Konto: alles noch einmal hoch, nichts geht verloren.
        Object.assign(run, begin(run.kind, true));
        continue;
      }
      if (moved) {
        // Plan, Vorrat bzw. „Zusätzlich“ des neuen Besitzers ersetzen den Stand des Geräts samt offener Änderungen.
        Object.assign(run, { replace: true, queue: [], skipped: [], sent: [], received: [] });
      } else {
        imagesSent += chunk.filter((record) => carriesImage(run.kind, record)).length;
        run.sent.push(...chunk);
      }
      run.holder = holder;
      if (Array.isArray(result.changes)) run.received.push(...result.changes);
      if (Number.isInteger(result.rev) && result.rev >= 0) run.since = result.rev;
      run.more = result.more === true;
    }
  }
  const at = (options.now?.() ?? new Date()).toISOString();
  const apply = (current: S) => {
    let next = current;
    // Eigene Rezepte vor dem Plan: So prüft der Plan gegen die neuesten eigenen, ob ihm eines fehlt (V5.8 Teil 4b).
    for (const run of [...runs].sort((a, b) => Number(b.kind === "recipes") - Number(a.kind === "recipes"))) {
      // Neuer Besitzer: auch was während des Abgleichs dazukam, weicht seinem Stand.
      if (run.replace) next = withoutKind(next, run.kind);
      next = applyRemote(next, run.kind, run.received);
      const k = next.dataSync[run.kind];
      // Hochgeladenes ist erledigt, sofern es seitdem nicht noch einmal geändert wurde; Unannehmbares bleibt nur hier.
      const done = new Set(run.skipped);
      for (const sent of run.sent) if (k.at[sent.id] !== undefined && new Date(k.at[sent.id]!).toISOString() === sent.updatedAt) done.add(sent.id);
      const complete = run.queue.length === 0 && !run.more;
      const holder = run.holder !== undefined && run.holder !== serverOwner ? { holder: run.holder } : {};
      const updated: KindSync = {
        ...k,
        pending: k.pending.filter((id) => !done.has(id)),
        // Nicht alles geschafft (sehr viele Einträge): beim nächsten Mal mit dem Rest weitermachen.
        mark: complete || !run.fresh ? { owner: serverOwner, rev: run.since, at, db: database, ...holder } : k.mark,
      };
      next = { ...next, dataSync: { ...next.dataSync, [run.kind]: compact(run.kind, next, updated) } };
    }
    return next;
  };
  const photoQuota = lastQuota ? { ...lastQuota, refused } : null;
  return { apply, unknown: DATA_KINDS.filter((kind) => unknown.has(kind)), photoQuota, imagesSent };
}

/**
 * Nach dem Übernehmen vom Server (store.tsx): Ersetzt es Plan oder Gegessenes, kommen die vergangenen Tage des bisherigen
 * Stands in den Verlauf (lib/planHistory.ts) – und was dabei neu in den Verlauf kommt, muss auch ins Konto. Sonst
 * unverändert `applied`.
 */
export function withPastDaysKept<S extends SyncedState>(before: S, applied: S, today: string, now = Date.now()): S {
  const next = keepPastDays(before, applied, today);
  return next === applied ? applied : { ...next, dataSync: trackChanges(next.dataSync, applied, next, now) };
}

// Die folgenden Auswertungen lassen Arten aus, die der Server nicht kennt (`except`, siehe DataSyncOutcome.unknown) –
// auf die wartet die App, ohne es immer wieder zu versuchen.
const kindsExcept = (except: readonly DataKind[]) => DATA_KINDS.filter((kind) => !except.includes(kind));

/** Wie viele Änderungen auf den Abgleich warten. */
export const pendingChanges = (sync: DataSync, except: readonly DataKind[] = []) => kindsExcept(except).reduce((n, kind) => n + sync[kind].pending.length, 0);

/** Ob alle Arten zuletzt mit diesem Konto abgeglichen wurden. */
export const syncedWith = (sync: DataSync, owner: string, except: readonly DataKind[] = []) => kindsExcept(except).every((kind) => sync[kind].mark?.owner === owner);

/** Ältester der letzten Abgleiche (ISO) – so lange ist sicher alles auf dem Stand. */
export function lastSynced(sync: DataSync, except: readonly DataKind[] = []): string | null {
  const times = kindsExcept(except).map((kind) => sync[kind].mark?.at ?? null);
  if (times.some((t) => t === null)) return null;
  return (times as string[]).sort()[0] ?? null;
}

/** Gleiche Arten in derselben Reihenfolge (z. B. zweimal dieselbe Liste unbekannter Arten). */
export const sameKinds = (a: readonly DataKind[], b: readonly DataKind[]) => a.length === b.length && a.every((kind, i) => kind === b[i]);
