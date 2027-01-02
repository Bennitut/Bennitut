import { tmpdir } from "node:os";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { AiBudget, AiBudgetError, DEFAULT_AI_BUDGET, type AiBudgetSettings } from "./ai/budget.js";
import { AI_CONSENT_HEADER, VIDEO_IMPORT_CONSENT_VERSION, requireAiConsent } from "./ai/consent.js";
import { Ai, aiSettingsFromEnv, type AiClient } from "./ai/provider.js";
import { analyzeMealPhoto, analyzeReceipt, generateRecipes, improveRecipe, importRecipe, translateRecipe } from "./ai/tasks.js";
import { AI_ERROR_STATUS, AiError, AnalysisError } from "./ai/types.js";
import { OverrideStore } from "./admin/overrides.js";
import { adminRecipeImage } from "./admin/recipeImage.js";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordProblem, type ScryptCost } from "./auth/password.js";
import { AuthError, LinkRequiredError, RESET_MINUTES, ROLES, UserStore, normalizeEmail, verifyAppleToken, verifyGoogleToken, type User } from "./auth/users.js";
import { FLAG_REASONS, FeedbackStore } from "./community/feedback.js";
import {
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGE_MIN_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_PLATFORMS,
  CONTACT_TOPICS,
  ContactStore,
  contactMail,
  type ContactMessage,
} from "./contact/messages.js";
import { CommunityStore } from "./community/store.js";
import { ACCOUNT_ONLY_CONSENTS, CONSENT_KINDS, ConsentStore, type ConsentKind } from "./consent/store.js";
import { DIARY_SOURCES, DiaryFullError, DiaryStore, WATER_MAX_ML, WATER_MIN_ML, WEIGHT_MAX_KG, WEIGHT_MIN_KG, diarySourcesFor } from "./diary/store.js";
import { INGREDIENTS, RECIPES, ingredientById } from "./data/catalog.js";
import { HOUSEHOLD_MAX_MEMBERS, HouseholdError, HouseholdStore, INVITE_DAYS, JOIN_MODES, type Household, type HouseholdErrorCode } from "./household/store.js";
import { linesFromShoppingList, pantryFromOrder, type DeliveryProvider } from "./delivery/providers.js";
import { LEFTOVER_MAX_DAYS, leftoverFits, leftoverPairs, slotKey } from "./planner/leftovers.js";
import { MAX_MEAL_PEOPLE, MONTH_DAYS, planMonth } from "./planner/monthPlanner.js";
import { PlanError, matchesPreferences, recipeDiet } from "./planner/zeroWastePlanner.js";
import { corsMiddleware } from "./http/cors.js";
import { LIVE_PATH } from "./http/health.js";
import { ClientAddresses, viaProxy, type TrustProxy } from "./http/proxy.js";
import { RateLimiter, TooManyRequestsError, defaultRequestLimits, type RequestLimits } from "./http/rateLimit.js";
import { bodyLimits, httpsOnly, securityHeaders } from "./http/security.js";
import { logError } from "./log.js";
import { resetMail, type Mailer } from "./mail/mailer.js";
import { IMPORT_PLATFORMS, SocialFetchError, detectPlatform, fetchSocialPost, socialOptionsFromEnv, type SocialFetchOptions } from "./social/fetchPost.js";
import { openSqlite, type Db } from "./storage/db.js";
import { MemoryImageStore, isImageKey, type ImageStore } from "./storage/images.js";
import { migrate } from "./storage/migrations.js";
import { DEFAULT_PHOTO_QUOTA_MB, PhotoQuota, PhotoQuotaError } from "./storage/photoQuota.js";
import { DeviceActivity } from "./storage/retention.js";
import { SyncFullError, SyncStore } from "./storage/sync.js";
import { sharedPlanning } from "./sync/household.js";
import { DatabaseIdField, IsoTime, UserDataSyncBody, exportSharedData, exportUserData, householdOwner, removeSyncedData, removeUserData, syncUserData } from "./sync/userData.js";
import { ALLERGENS, CUISINES, FOOD_RULES, type Recipe } from "./types.js";
import { VideoJobs } from "./video/jobs.js";
import { recipeFromVideo, videoJobFailure, type VideoImportInput, type VideoImportResult, type VideoImportSettings } from "./video/pipeline.js";

const MediaType = z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const ImagePayload = z.object({ data: z.string().min(1), mediaType: MediaType });
const Language = z.string().min(2).max(10).default("de");
const MealType = z.enum(["breakfast", "lunch", "dinner"]);

const ImageBody = z.object({ imageBase64: z.string().min(1), mediaType: MediaType, language: Language });

const RecipeTextBody = z.object({
  name: z.string().min(1).max(200),
  steps: z.array(z.string().max(2000)).max(50).optional(),
  otherIngredients: z.array(z.string().max(200)).max(50).optional(),
});

export const RecipeBody = z.object({
  id: z.string().min(1).max(100),
  language: z.string().min(2).max(10),
  name: z.string().min(1).max(200),
  steps: z.array(z.string().max(2000)).max(50),
  otherIngredients: z.array(z.string().max(200)).max(50),
  translations: z.record(z.string(), RecipeTextBody).optional(),
  mealTypes: z.array(MealType).min(1),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().refine((id) => ingredientById.has(id), "Unbekannte Zutat"),
        amount: z.number().positive().max(5000),
      }),
    )
    .min(1)
    .max(40),
  cookMinutes: z.number().min(0).max(1440),
  tags: z.array(z.string().max(40)).max(20),
  source: z.object({ kind: z.enum(["katalog", "eigen", "ki", "import", "community"]) }).passthrough(),
  media: z
    .object({
      // Eigene Fotos kommen als data-URI und dürfen deshalb etwas größer sein.
      image: z.object({ uri: z.string().max(700_000), credit: z.string().max(200).optional(), source: z.string().url().max(2000).optional() }).optional(),
      videos: z
        .array(
          z.object({
            platform: z.enum(["youtube", "tiktok", "instagram", "web"]),
            url: z.string().url().max(2000),
            title: z.string().max(300).optional(),
            author: z.string().max(200).optional(),
            // Sprache der Katalogvideos (z. B. in Kopien), damit die App sie nur in dieser Sprache zeigt.
            language: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/).optional(),
          }),
        )
        .max(10)
        .optional(),
    })
    .optional(),
});
const asRecipe = (r: z.infer<typeof RecipeBody>) => r as unknown as Recipe;

const Preferences = z.object({
  diet: z.enum(["alles", "pescetarisch", "vegetarisch", "vegan"]).default("alles"),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  excludeIngredients: z.array(z.string()).default([]),
  maxCookMinutes: z.number().int().min(0).default(0),
  rules: z.array(z.enum(FOOD_RULES)).default([]),
});

/** Tag im Monatsplan (ab Monatsbeginn). */
const PlanDay = z.number().int().min(0).max(MONTH_DAYS - 1);

/** Platz im Monatsplan („Tag:Mahlzeit“, Tag ab Monatsbeginn) wie in `MonthPlan.skipped`. */
const PlanSlot = z
  .string()
  .regex(/^\d{1,2}:(breakfast|lunch|dinner)$/)
  .refine((key) => Number(key.split(":")[0]) < MONTH_DAYS);

const PlanBody = Preferences.extend({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredTags: z.array(z.enum(CUISINES)).default([]),
  priceFocus: z.number().min(0).max(5).default(1),
  proteinFocus: z.boolean().default(false),
  /** Reste einplanen (Backlog V5.3 Teil 4): Abendessen kochen doppelt für das Mittagessen am nächsten Tag. */
  planLeftovers: z.boolean().default(false),
  people: z.number().int().min(1).max(10),
  kcalPerPersonPerDay: z.number().min(1000).max(5000),
  mealTypes: z.array(MealType).min(1),
  pantry: z.array(z.object({ ingredientId: z.string(), amount: z.number().positive() })).default([]),
  favoriteRecipeIds: z.array(z.string()).default([]),
  /** Durchschnittliche Sterne je Rezept; gut bewertete werden öfter eingeplant. */
  recipeRatings: z.record(z.string().max(200), z.number().min(1).max(5)).default({}),
  /**
   * Fixierte Gerichte. Ein doppelt gekochtes (`leftovers`) nur zusammen mit seinen fixierten Resten (`leftoverOf`), die
   * zurückzeigen, mit demselben Rezept und höchstens drei Tage danach (Backlog V5.3, planner/leftovers.ts). Reste eines
   * Gerichts von vor dem Monat (Tag < 0, V5.3 Teil 5) nur mit den Portionen, die es für sie gekocht hat, und wenn sie
   * dorthin passen; Portionen bei Resten eines Gerichts im Monat nicht – die kocht das Gericht.
   */
  locked: z
    .array(
      z.object({
        day: PlanDay,
        mealType: MealType,
        recipeId: z.string(),
        leftovers: z.object({ day: PlanDay, mealType: MealType }).optional(),
        leftoverOf: z
          .object({ day: z.number().int().min(-LEFTOVER_MAX_DAYS).max(MONTH_DAYS - 1), mealType: MealType, portions: z.number().positive().max(1000).optional() })
          .optional(),
      }),
    )
    .default([])
    .refine((locked) => {
      const pairs = leftoverPairs(locked);
      const rest = (l: (typeof locked)[number], of: NonNullable<(typeof locked)[number]["leftoverOf"]>) =>
        of.day < 0 ? of.portions !== undefined && !l.leftovers && leftoverFits(of, l) : of.portions === undefined && pairs.get(slotKey(of)) === slotKey(l);
      return locked.every((l) => (!l.leftovers || pairs.get(slotKey(l)) === slotKey(l.leftovers)) && (!l.leftoverOf || rest(l, l.leftoverOf)));
    }, "Reste ohne passendes Gericht"),
  /** Im Tagesdialog entfernte Plätze („Tag:Mahlzeit“, Tag ab Monatsbeginn): dort plant der Server nichts. */
  skipped: z.array(PlanSlot).max(MONTH_DAYS * 3).default([]),
  /** Gäste: Personen je Platz („Tag:Mahlzeit“ wie bei `skipped`), dort plant der Server für so viele (Backlog V4.3). */
  slotPeople: z.record(PlanSlot, z.number().int().min(1).max(MAX_MEAL_PEOPLE)).default({}),
  maxRepeats: z.number().int().min(1).default(3),
  /** Eigene, importierte und favorisierte Community-Rezepte des Nutzers. */
  recipes: z.array(RecipeBody).max(500).default([]),
  /** Freitext-Wünsche; wenn gesetzt, schlägt Claude zusätzliche Rezepte vor. */
  preferences: z.string().max(1000).optional(),
  language: Language,
  seed: z.number().int().optional(),
});

const ShoppingItemBody = z.object({
  ingredientId: z.string().refine((id) => ingredientById.has(id)),
  unit: z.enum(["g", "ml", "stk"]),
  needed: z.number(),
  fromPantry: z.number(),
  packs: z.number().int().min(0),
  packSize: z.number(),
  price: z.number(),
  leftover: z.number(),
  durable: z.boolean(),
});

const OrderBody = z.object({ providerId: z.string(), items: z.array(ShoppingItemBody).min(1) });

const ImportBody = z
  .object({
    url: z.string().url().max(2000).optional(),
    caption: z.string().max(5000).optional(),
    frames: z.array(ImagePayload).max(10).default([]),
    language: Language,
  })
  .refine((b) => b.url || b.caption || b.frames.length > 0, "URL, Text oder Videobilder angeben");

/** Auftrag für den Import aus einem hochgeladenen Video (9.4 Teil 3); das Video selbst kommt danach per PUT. */
const VideoImportBody = z.object({
  language: Language,
  caption: z.string().max(5000).optional(),
  url: z.string().url().max(2000).optional(),
  /** Größe der Datei in Bytes, falls bekannt – zu große lehnt der Server ab, bevor sie hochgeladen werden. */
  size: z.number().int().min(0).optional(),
  /** Dauer in Millisekunden, falls bekannt – zu lange ebenso. */
  durationMs: z.number().min(0).optional(),
});
/** Zufällige ID eines Auftrags (UUID). */
const JobId = z.string().regex(/^[0-9a-f-]{36}$/);

/**
 * Zufällige Kennung des Geräts (in der App aus Buchstaben und Ziffern). Nur diese Zeichen: Sonst könnte sich jemand
 * mit „user:<Konto-ID>“ als fremdes Konto ausgeben – Konten handeln intern unter genau diesem Namen (actorId).
 */
const DeviceId = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);
const Stars = z.object({ stars: z.number().int().min(1).max(5) });
const RecipeIdParam = z.string().min(1).max(200);
/**
 * Eigene Fotos kommen verkleinert als data-URI aus der App. `authorName` schickt die App noch mit (ältere Server nahmen
 * ihn ohne Konto); seit V0.3 Teil 2b gibt es öffentliche Fotos nur mit Konto, der Name kommt dann vom Konto.
 */
const PhotoBody = z.object({
  authorName: z.string().trim().max(40).default(""),
  uri: z.string().max(700_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
});

const Amount = z.number().min(0).max(100_000);
/**
 * Ein Eintrag im Tagebuch. Ein Glas Wasser (`source: "wasser"`, Backlog V5.5) braucht seine Menge in ganzen ml, ein
 * Wiegen (`source: "gewicht"`, V5.6) sein Gewicht in kg mit höchstens zwei Nachkommastellen; eine Mahlzeit hat beides
 * nicht – so steht in der Sicherung nichts Halbes. Ob der Besitzer das Gewicht schicken darf, prüft /api/diary/sync.
 */
const DiaryEntryBody = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    title: z.string().max(300),
    nutrients: z.object({ kcal: Amount, protein: Amount, carbs: Amount, fat: Amount }),
    source: z.enum(DIARY_SOURCES),
    water: z.number().int().min(WATER_MIN_ML).max(WATER_MAX_ML).optional(),
    weight: z
      .number()
      .min(WEIGHT_MIN_KG)
      .max(WEIGHT_MAX_KG)
      .refine((kg) => Math.round(kg * 100) / 100 === kg, { message: "höchstens zwei Nachkommastellen" })
      .optional(),
  })
  .refine((e) => (e.source === "wasser") === (e.water !== undefined), { message: "Menge nur und immer bei Wasser", path: ["water"] })
  .refine((e) => (e.source === "gewicht") === (e.weight !== undefined), { message: "Gewicht nur und immer beim Wiegen", path: ["weight"] });
const DiarySyncBody = z.object({
  /** Kennung der Datenbank, mit der die App zuletzt abgeglichen hat (storage/identity.ts). */
  database: DatabaseIdField,
  // Höchstens die größte Revision, die Postgres speichern kann (INTEGER, storage/sync.ts).
  since: z.number().int().min(0).max(2_147_483_647).default(0),
  changes: z
    .array(z.object({ id: z.string().min(1).max(100), updatedAt: IsoTime, entry: DiaryEntryBody.nullable() }))
    .max(5000)
    .default([]),
});

/** Art einer Einwilligung (consent/store.ts) in /api/consents/:kind. */
const ConsentKindParam = z.enum(CONSENT_KINDS);
/** Fassung des Texts, dem zugestimmt wurde (wie im Header X-AI-Consent eine ganze Zahl ab 1). */
const ConsentBody = z.object({ version: z.number().int().min(1).max(999_999) });

/** Nachricht aus dem Kontaktformular (contact/messages.ts); Länge der Nachricht nach dem Entfernen von Leerraum. */
const ContactBody = z.object({
  topic: z.enum(CONTACT_TOPICS).default("other"),
  name: z.string().trim().max(CONTACT_NAME_MAX_LENGTH).default(""),
  /** Adresse für die Antwort – freiwillig; "" heißt keine. */
  email: z
    .string()
    .trim()
    .max(254)
    .default("")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Keine gültige E-Mail-Adresse"),
  message: z.string().trim().min(CONTACT_MESSAGE_MIN_LENGTH).max(CONTACT_MESSAGE_MAX_LENGTH),
  language: Language,
  platform: z.enum(CONTACT_PLATFORMS).optional(),
});

function deviceId(c: Context): string {
  return DeviceId.parse(c.req.header("X-Device-Id"));
}

/** Kein gültiges JSON im Inhalt der Anfrage (400 wie andere ungültige Eingaben). */
/** Adresse der Web-Version für GET / (Standard: GitHub Pages). */
export const DEFAULT_WEB_APP_URL = "https://bennitut.github.io/Bennitut/";
function webAppUrl(): string {
  const url = process.env.WEB_APP_URL?.trim();
  return url && /^https:\/\/[^\s]+$/.test(url) ? url : DEFAULT_WEB_APP_URL;
}

class InvalidJsonError extends Error {}

/** Geht nur mit Konto (öffentliche Fotos, geteilte Rezepte – Backlog V0.3 Teil 2b): 401 account_required. */
class AccountRequiredError extends Error {}

/** Antworten zu Fehlern beim Haushalt (household/store.ts): `household_<code>` mit diesem Status. */
const HOUSEHOLD_ERROR_STATUS = {
  exists: 409,
  not_found: 404,
  invalid_code: 400,
  full: 409,
  invites_full: 409,
  forbidden: 403,
  member_not_found: 404,
} as const satisfies Record<HouseholdErrorCode, number>;

/** IDs von Mitgliedern (Konten) und Einladungen in Pfaden: UUIDs, großzügig begrenzt. */
const HouseholdIdParam = z.string().min(1).max(100);

/**
 * Inhalt der Anfrage als JSON. Kaputtes JSON wird zu InvalidJsonError: Die Meldung von JSON.parse enthält den Anfang
 * des Textes – etwa ein Passwort –, und sie soll weder als „internal“ ins Protokoll noch an die App gehen.
 */
async function readJson(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch (e) {
    if (e instanceof SyntaxError) throw new InvalidJsonError();
    throw e;
  }
}

export interface AuthConfig {
  /** Bundle-IDs für „Mit Apple anmelden“ (in Expo Go: host.exp.Exponent). */
  appleAudiences: string[];
  /** OAuth-Client-IDs für „Mit Google anmelden“ (iOS, Android, Web). */
  googleAudiences: string[];
  /**
   * Client-ID vom Typ „Webanwendung“ für „Mit Google anmelden“ in der Web-Version: zählt zu googleAudiences, und die
   * App bekommt sie über /api/auth/config (Client-IDs sind nicht geheim – Google zeigt sie jeder Website).
   */
  googleWebClientId?: string;
  /** Schlüssel zum Prüfen der Google-ID-Tokens; ohne Angabe die öffentlichen Schlüssel von Google. */
  googleKeys?: JWTVerifyGetKey;
  /** Diese E-Mail-Adressen werden bei der Anmeldung automatisch Admin. */
  adminEmails: string[];
  /** Anmeldung nur mit Namen, zum Testen ohne Apple/Google – nie in Produktion. */
  allowDevLogin: boolean;
}

const NO_AUTH: AuthConfig = { appleAudiences: [], googleAudiences: [], adminEmails: [], allowDevLogin: false };

/** Grenzen gegen das Durchprobieren von Passwörtern und gegen Massen-Registrierungen (pro Server, im Speicher). */
export interface AuthLimits {
  /** Anmeldeversuche (auch mit Code) pro IP-Adresse. */
  login: RateLimiter;
  /** Fehlversuche pro E-Mail-Adresse bzw. Konto – zählen auch für Adressen ohne Konto. */
  failures: RateLimiter;
  /** Registrierungen pro IP-Adresse. */
  register: RateLimiter;
  /** Mails mit Code pro IP-Adresse und pro Adresse. */
  forgot: RateLimiter;
}

export const defaultAuthLimits = (): AuthLimits => ({
  login: new RateLimiter(30, 15 * 60_000),
  failures: new RateLimiter(10, 15 * 60_000),
  register: new RateLimiter(10, 60 * 60_000),
  forgot: new RateLimiter(5, 60 * 60_000),
});

/** Passwortfeld: die Länge prüft passwordProblem (eigene Fehlermeldung statt „invalid_request“). */
const PasswordField = z.string().max(4 * PASSWORD_MAX_LENGTH);
const EmailField = z.string().trim().max(254);

export function createApp({
  db = openSqlite(":memory:"),
  images = new MemoryImageStore(),
  auth = NO_AUTH,
  ai = new Ai(aiSettingsFromEnv()),
  aiBudget = DEFAULT_AI_BUDGET,
  corsOrigins = [],
  mailer = null,
  contactEmail = null,
  passwordCost,
  authLimits = defaultAuthLimits(),
  limits: limitOverrides = {},
  trustProxy = false,
  social = socialOptionsFromEnv(),
  video = null,
  delivery = [],
  photoQuotaBytes = DEFAULT_PHOTO_QUOTA_MB * 1024 * 1024,
  warn = console.warn,
}: {
  /**
   * Datenbank für alles, was der Server speichert: Konten, Sitzungen, Sicherung der Ernährungshistorie, Community-Rezepte,
   * Favoriten, Fotos (ohne die Bilder selbst), Sterne, Meldungen und Admin-Änderungen (storage/db.ts: SQLite-Datei oder
   * Postgres); fehlende Migrationen führt der Server vor der ersten Anfrage aus. Ohne Angabe nur im Speicher (Tests).
   */
  db?: Db;
  /** Bildspeicher für Fotos (storage/images.ts, Ordner data/photos/); ohne Angabe nur im Speicher (Tests). */
  images?: ImageStore;
  auth?: AuthConfig;
  /** Claude oder Ollama (siehe ai/provider.ts); ohne Angabe aus der Umgebung bzw. server/.env. */
  ai?: Ai;
  /**
   * Monatsdeckel für die Kosten bei Claude (ai/budget.ts: AI_BUDGET_USD_PER_MONTH, AI_BUDGET_USD_PER_ACCOUNT), gezählt in
   * `db`; ohne Angabe DEFAULT_AI_BUDGET.
   */
  aiBudget?: AiBudgetSettings;
  /** Weitere Websites, die den Server aus dem Browser nutzen dürfen (CORS_ORIGINS). */
  corsOrigins?: string[];
  /** E-Mail-Versand für „Passwort vergessen?“ (SMTP_*); null = gibt es nicht, die App blendet den Knopf aus. */
  mailer?: Mailer | null;
  /**
   * An diese Adresse leitet der Server Nachrichten aus dem Kontaktformular weiter (CONTACT_EMAIL, braucht `mailer`) und
   * löscht sie danach; null = keine Weiterleitung, die Nachrichten liegen im Admin-Bereich der App.
   */
  contactEmail?: string | null;
  /** Rechenaufwand für Passwörter; Standard siehe auth/password.ts, Tests nehmen weniger. */
  passwordCost?: ScryptCost;
  authLimits?: AuthLimits;
  /** Grenzen für alle Anfragen, KI, Uploads und die Tagebuch-Sicherung ohne Konto (http/rateLimit.ts); Tests nehmen kleinere. */
  limits?: Partial<RequestLimits>;
  /**
   * Hinter einem Proxy (Cloudflare Tunnel, Render …): welchem Header die Adresse für die Rate-Limits entnommen wird
   * (TRUST_PROXY, siehe http/proxy.ts); `true` heißt wie TRUST_PROXY=1 der letzte Eintrag in X-Forwarded-For.
   */
  trustProxy?: TrustProxy | boolean;
  /**
   * Rezept-Import aus Links (social/fetchPost.ts): Schlüssel für Instagram-oEmbed und die YouTube Data API
   * (META_OEMBED_TOKEN, YOUTUBE_API_KEY); Tests geben ein nachgebautes fetch mit.
   */
  social?: SocialFetchOptions;
  /**
   * Rezept-Import aus hochgeladenen Videos (video/pipeline.ts): ffmpeg, Spracherkennung und Grenzen. null = gibt es
   * nicht (ffmpeg fehlt oder VIDEO_MAX_MB=0) – index.ts prüft beim Start, ob ffmpeg läuft.
   */
  video?: VideoImportSettings | null;
  /**
   * Lieferdienste für „Liefern lassen“ (delivery/providers.ts); ohne Angabe keiner – index.ts nimmt den Demo-Anbieter nur
   * mit DELIVERY_DEMO=1.
   */
  delivery?: DeliveryProvider[];
  /**
   * Speicherplatz für Fotos je Konto in Bytes (storage/photoQuota.ts, PHOTO_QUOTA_MB); 0 = keine Grenze. Ohne Angabe
   * 50 MB (Benjamins Antwort vom 11.12.2026).
   */
  photoQuotaBytes?: number;
  /** Hinweise fürs Fenster bzw. Protokoll, z. B. wenn TRUST_PROXY nicht zum Weg der Anfragen passt. */
  warn?: (message: string) => void;
} = {}) {
  const limits: RequestLimits = { ...defaultRequestLimits(), ...limitOverrides };
  const clients = new ClientAddresses(trustProxy === true ? 1 : trustProxy, warn);
  /** Speicherplatz für Fotos je Konto: Abgleich, Galerie und geteilte Rezepte zusammen (storage/photoQuota.ts). */
  const photoQuota = new PhotoQuota(db, images, photoQuotaBytes);
  const community = new CommunityStore(db, images, photoQuota);
  const feedback = new FeedbackStore(db, images, photoQuota);
  const users = new UserStore(db, auth.adminEmails.map((e) => e.toLowerCase()), passwordCost);
  // Die Client-ID der Web-Version zählt immer mit – eine Zeile GOOGLE_WEB_CLIENT_ID in server/.env reicht zum Testen.
  const googleAudiences = [...new Set([...auth.googleAudiences, ...(auth.googleWebClientId ? [auth.googleWebClientId] : [])])];
  const overrides = new OverrideStore(db);
  const diary = new DiaryStore(db);
  /** Nachrichten aus dem Kontaktformular (contact/messages.ts). */
  const contacts = new ContactStore(db);
  /** Alles, was App und Server abgleichen (Tagebuch, Einstellungen, Plan und Vorrat), in der Tabelle sync_records. */
  const synced = new SyncStore(db);
  /** Geschätzte Kosten der Anfragen an Claude je Monat, für alle und je Konto (Monatsdeckel, ai/budget.ts). */
  const spending = new AiBudget(aiBudget, db);
  /** Tag der letzten Anfrage je Gerät mit Sicherung des Tagebuchs bzw. Einwilligung – für die Speicherfrist (storage/retention.ts). */
  const activity = new DeviceActivity(db);
  /** Nachweis der Einwilligungen je Konto bzw. Gerät: Fassung, Zeitpunkt, Widerruf (consent/store.ts). */
  const consents = new ConsentStore(db);
  /** Haushalte: Mitglieder, Einladungen und was sie teilen (household/store.ts, sync/household.ts, Backlog V5.8). */
  const households = new HouseholdStore(db, Date.now, sharedPlanning);
  /** Katalog inklusive Änderungen der Admins. */
  const catalogRecipes = () => overrides.apply(RECIPES);
  const findProvider = (id: string) => delivery.find((p) => p.id === id);
  /** Hintergrundaufträge für den Import aus hochgeladenen Videos (video/jobs.ts), nacheinander ausgewertet. */
  const videoJobs = video
    ? new VideoJobs<VideoImportInput, VideoImportResult>({
        tmpDir: video.tmpDir ?? tmpdir(),
        maxBytes: video.maxBytes,
        run: (ctx) => recipeFromVideo(video, { ai: ai.billedTo({ budget: spending, account: ctx.input.account ?? null }), social }, ctx),
        failure: videoJobFailure,
      })
    : null;

  const bearer = (c: Context) => c.req.header("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const currentUser = async (c: Context): Promise<User | undefined> => {
    const token = bearer(c);
    return token ? users.userForToken(token) : undefined;
  };
  /** Wer handelt: angemeldetes Konto, sonst die anonyme Geräte-ID. */
  const actorId = async (c: Context) => {
    const user = await currentUser(c);
    return user ? `user:${user.id}` : deviceId(c);
  };
  const requireUser = async (c: Context): Promise<User> => {
    const user = await currentUser(c);
    if (!user) throw new AuthError("unauthorized");
    return user;
  };
  const requireAdmin = async (c: Context): Promise<User> => {
    const user = await requireUser(c);
    if (user.role !== "admin") throw new AuthError("forbidden");
    return user;
  };
  /**
   * Was andere sehen, nur mit Konto (öffentliche Fotos und geteilte Rezepte – Backlog V0.3 Teil 2, Datenschutzerklärung
   * B4): Löschen von jedem Gerät, Moderation und der Platz für Fotos hängen dann an einem Konto statt an einer frei
   * erfindbaren Geräte-Kennung. Ohne Anmeldung 401 account_required. Eine abgelaufene Sitzung meldet sich wie beim
   * Tagebuch als auth_invalid_token (die App meldet dann ab), statt still unter der Geräte-Kennung zu speichern.
   */
  const requireAccount = async (c: Context): Promise<User> => {
    const user = await currentUser(c);
    if (user) return user;
    if (bearer(c)) throw new AuthError("invalid_token");
    throw new AccountRequiredError();
  };
  const me = (user: User) => ({ id: user.id, name: user.name, email: user.email, role: user.role, provider: user.provider, createdAt: user.createdAt });
  /**
   * Vor jeder KI-Anfrage: Die App nennt im Header die Fassung der Einwilligung, der zugestimmt wurde (ai/consent.ts).
   * Erst nach dem Prüfen der Eingaben, damit Fehler in der Anfrage wie bisher als 400 bzw. 422 ankommen.
   */
  const requireConsent = (c: Context) => requireAiConsent(c.req.header(AI_CONSENT_HEADER));
  /**
   * Vor jeder Anfrage an die KI (und vor jedem Plan, der Planer rechnet lange): höchstens AI_REQUESTS_PER_HOUR je
   * Adresse und – angemeldet – je Konto. KI kostet Geld (Claude) bzw. blockiert die Grafikkarte (Ollama).
   */
  const aiQuota = async (c: Context) => {
    const limiter = limits.ai;
    if (!limiter) return;
    const user = await currentUser(c);
    const keys = [`ai:${clients.key(c)}`, ...(user ? [`ai:user:${user.id}`] : [])];
    const wait = Math.max(...keys.map((key) => limiter.wait(key)));
    if (wait > 0) throw new TooManyRequestsError("ai_rate_limited", wait);
    for (const key of keys) limiter.hit(key);
  };
  /**
   * Die KI für diese Anfrage: Kosten bei Claude gehen auf das angemeldete Konto, ohne Konto auf alle ohne Konto
   * zusammen (Monatsdeckel, ai/budget.ts).
   */
  const aiFor = async (c: Context): Promise<AiClient> => ai.billedTo({ budget: spending, account: (await currentUser(c))?.id ?? null });
  /**
   * Neues, das der Server speichert und andere sehen (Fotos, geteilte Rezepte, Meldungen) – je Adresse, auch mit Konto;
   * Meldungen gehen auch ohne Konto.
   */
  const uploadQuota = (c: Context) => {
    const wait = limits.uploads.hit(`upload:${clients.key(c)}`);
    if (wait > 0) throw new TooManyRequestsError("rate_limited", wait);
  };
  const app = new Hono();
  // Vor der ersten Anfrage den Aufbau der Datenbank auf den Stand bringen (index.ts macht das schon beim Start).
  const ready = migrate(db);
  ready.catch(() => undefined);
  app.use("*", async (_c, next) => {
    await ready;
    await next();
  });

  // Zuerst CORS, damit auch Vorab-Anfragen (OPTIONS) und Fehlerantworten im Browser ankommen.
  app.use("/api/*", corsMiddleware(corsOrigins));
  // Header gegen Einbetten und Umdeuten für jede Antwort, nur über https aus dem Internet (http/security.ts).
  app.use("*", securityHeaders());
  app.use("/api/*", httpsOnly());
  // Alle Anfragen je Adresse – außer dem Lebenszeichen, das Docker und der Hoster alle paar Sekunden abfragen.
  app.use("/api/*", async (c, next) => {
    if (c.req.path === LIVE_PATH) return next();
    const wait = limits.requests.take(`all:${clients.key(c)}`);
    if (wait > 0) throw new TooManyRequestsError("rate_limited", wait);
    return next();
  });
  // Größengrenze je Schnittstelle (vorher 30 MB für alles).
  app.use("/api/*", bodyLimits());
  // Speicherfrist der Tagebuch-Sicherung ohne Konto (storage/retention.ts, Datenschutzerklärung B5): Jede Anfrage mit
  // Geräte-Kennung setzt bei Geräten mit Sicherung den Tag der letzten Anfrage, je Gerät höchstens einmal am Tag. Ein
  // Fehler dabei hält die Anfrage nicht auf.
  app.use("/api/*", async (c, next) => {
    const device = DeviceId.safeParse(c.req.header("X-Device-Id"));
    if (device.success) await activity.seen(device.data).catch(() => undefined);
    return next();
  });

  app.onError((err, c) => {
    if (err instanceof TooManyRequestsError) {
      c.header("Retry-After", String(err.retryAfter));
      return c.json({ error: err.code, retryAfter: err.retryAfter }, 429);
    }
    // Monatsdeckel erreicht: für wen (scope) und ab wann es wieder geht (resetAt, retryAfter in Sekunden).
    if (err instanceof AiBudgetError) {
      c.header("Retry-After", String(err.retryAfter));
      return c.json({ error: "ai_budget_exceeded", scope: err.scope, resetAt: err.resetAt, retryAfter: err.retryAfter }, 429);
    }
    // Kein Platz mehr für Fotos im Konto (storage/photoQuota.ts): wie viel belegt ist und wie viel geht.
    if (err instanceof PhotoQuotaError) return c.json({ error: "storage_full", usedBytes: err.usedBytes, limitBytes: err.limitBytes }, 413);
    // Zu viele Einträge einer Art beim Besitzer (storage/sync.ts) – z. B. beim Beitreten mit „mitnehmen“ (V5.8).
    if (err instanceof SyncFullError) return c.json({ error: "sync_full" }, 413);
    if (err instanceof InvalidJsonError) return c.json({ error: "invalid_request" }, 400);
    if (err instanceof AccountRequiredError) return c.json({ error: "account_required" }, 401);
    if (err instanceof z.ZodError) return c.json({ error: "invalid_request", details: err.issues }, 400);
    if (err instanceof AnalysisError) return c.json({ error: `analysis_${err.code}` }, 422);
    if (err instanceof AiError) return c.json({ error: `ai_${err.code}` }, AI_ERROR_STATUS[err.code]);
    if (err instanceof PlanError) return c.json({ error: `plan_${err.code}`, detail: err.detail }, 422);
    if (err instanceof SocialFetchError) return c.json({ ...err.details, error: `social_${err.code}` }, 422);
    // Die Adresse ist die aus dem eigenen Google-Token – die Antwort verrät nichts, was die Anfragende nicht schon weiß.
    if (err instanceof LinkRequiredError) return c.json({ error: "auth_link_required", email: err.email }, 409);
    if (err instanceof HouseholdError) return c.json({ error: `household_${err.code}` }, HOUSEHOLD_ERROR_STATUS[err.code]);
    if (err instanceof AuthError) {
      const status = (
        {
          unauthorized: 401,
          invalid_token: 401,
          invalid_credentials: 401,
          forbidden: 403,
          blocked: 403,
          weak_password: 400,
          no_password: 400,
          invalid_code: 400,
          not_configured: 501,
          link_required: 409,
        } as const
      )[err.code];
      if (err.code === "weak_password") return c.json({ error: "auth_weak_password", minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH }, status);
      return c.json({ error: `auth_${err.code}` }, status);
    }
    if (err instanceof HTTPException) return err.getResponse();
    // Ins Protokoll ohne Passwörter, Tokens und E-Mail-Adressen (log.ts) und nur mit dem Muster der Route – im Pfad
    // bzw. in der Suche könnten Namen stehen.
    logError(`Fehler bei ${c.req.method} ${c.req.routePath}`, err);
    return c.json({ error: "internal" }, 500);
  });

  /**
   * Lebenszeichen, welche KI gerade nutzbar ist (Profilzeile in der App), aus welchen Plattformen der Rezept-Import
   * Links liest (die App schickt nur diese; ältere Server ohne Angabe lesen Instagram und TikTok) und ob er hochgeladene
   * Videos auswertet (`video`: Grenzen und ob das Gesprochene erkannt wird; ohne Angabe schickt die App Einzelbilder).
   */
  app.get("/api/health", async (c) =>
    c.json({
      ok: true,
      // Mit Ollama dazu, ob das Modell geladen ist und wie viel im Grafikspeicher liegt (`memory`, Backlog V3.1).
      ai: await ai.status({ memory: true }),
      // Kontaktformular (POST /api/contact); ältere Server ohne Angabe kennen es nicht – dann bietet die App die E-Mail an.
      contact: true,
      // „Sicherung auf dem Server löschen“ ohne Konto (DELETE /api/diary/device); ältere Server ohne Angabe kennen es
      // nicht – dann zeigt die App den Knopf nicht.
      diary: { deleteDevice: true },
      // „Bewertung zurücknehmen“ für Rezepte und Fotos (DELETE …/rating); ältere Server ohne Angabe kennen es nicht –
      // dann zeigt die App den Knopf nicht.
      ratings: { remove: true },
      // Arten von Einwilligungen, die der Server zum Nachweis speichert (/api/consents, consent/store.ts); ältere Server
      // ohne Angabe kennen sie nicht – dann bleibt die Einwilligung nur auf dem Gerät.
      consents: CONSENT_KINDS,
      // Haushalt teilen (/api/household, Backlog V5.8) mit seinen Grenzen; ältere Server ohne Angabe kennen ihn nicht –
      // dann zeigt die App ihn nicht an.
      household: { maxMembers: HOUSEHOLD_MAX_MEMBERS, inviteDays: INVITE_DAYS },
      import: {
        platforms: IMPORT_PLATFORMS,
        ...(video ? { video: { maxBytes: video.maxBytes, maxSeconds: video.maxSeconds, transcription: video.whisper !== null } } : {}),
      },
    }),
  );
  /**
   * Nur das Lebenszeichen – für den Health-Check von Docker (http/health.ts) und den des Hosters. Fragt weder KI noch
   * Datenbank: Ollama hinter einem Tunnel bekäme sonst alle paar Sekunden eine Anfrage, und eine kostenlose Datenbank
   * wie Neon soll schlafen dürfen, solange niemand die App nutzt. Antwortet erst, wenn die Migrationen durch sind.
   */
  app.get(LIVE_PATH, (c) => c.json({ ok: true }));

  /**
   * Wer die Adresse des Servers im Browser öffnet (z. B. https://foodtracker-….onrender.com), landet bei der
   * Web-Version statt bei „404 Not Found“ – der Server selbst hat keine Seiten, nur /api/…. Andere Adresse mit
   * WEB_APP_URL (nur https).
   */
  app.get("/", (c) => c.redirect(webAppUrl(), 302));

  app.get("/api/catalog", async (c) =>
    c.json({
      ingredients: INGREDIENTS,
      recipes: (await catalogRecipes()).map((r) => ({ ...r, diet: recipeDiet(r, ingredientById) })),
    }),
  );

  /**
   * Fotos aus dem Bildspeicher (Galerie der Rezepte, Fotos geteilter Rezepte, Fotos eigener Rezepte eines Kontos) – wer
   * den Pfad kennt, bekommt das Bild; der Schlüssel ist eine zufällige UUID, Pfade zu Fotos eigener Rezepte bekommt nur
   * das Konto selbst. Unter einem Schlüssel liegt immer dasselbe Bild, deshalb darf der Browser es lange
   * zwischenspeichern – „private“: nur der Browser bzw. die App, kein Zwischenspeicher unterwegs (z. B. Cloudflare).
   */
  app.get("/api/images/:key", async (c) => {
    const key = c.req.param("key");
    const image = isImageKey(key) ? await images.get(key) : undefined;
    if (!image) return c.json({ error: "not_found" }, 404);
    return c.body(image.bytes, 200, {
      "Content-Type": image.type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
  });

  /**
   * KI bereit machen (Backlog V3.1): Mit Ollama lädt der Server das Modell, falls es nicht im Speicher ist – mit eigenem
   * Zeitlimit, damit die KI-Anfrage danach nur noch auf die Antwort wartet. Die App ruft das vor jeder KI-Funktion auf
   * und zeigt „Die KI wird gestartet …“, solange es dauert. An die KI geht dabei nichts über Nutzer:innen – deshalb ohne
   * Einwilligung und ohne Zählen zur Grenze für KI-Anfragen; Fehler wie bei den KI-Funktionen (z. B. 503 ohne KI).
   */
  app.post("/api/ai/warmup", async (c) => {
    await (await aiFor(c)).warmUp();
    return c.json({ ok: true });
  });

  app.post("/api/analyze/meal", async (c) => {
    const body = ImageBody.parse(await readJson(c));
    requireConsent(c);
    await aiQuota(c);
    return c.json(await analyzeMealPhoto(await aiFor(c), { data: body.imageBase64, mediaType: body.mediaType }, body.language));
  });

  app.post("/api/analyze/receipt", async (c) => {
    const body = ImageBody.parse(await readJson(c));
    requireConsent(c);
    await aiQuota(c);
    const receipt = await analyzeReceipt(await aiFor(c), { data: body.imageBase64, mediaType: body.mediaType }, body.language);
    const pantry = receipt.items.flatMap((i) =>
      i.isFood && i.ingredientId ? [{ ingredientId: i.ingredientId, amount: i.quantity }] : [],
    );
    return c.json({ receipt, pantry });
  });

  app.post("/api/plan", async (c) => {
    const { preferences, language, recipes, startDate, ...request } = PlanBody.parse(await readJson(c));
    // Nur Wünsche gehen an die KI; ohne Wünsche plant der Server wie die App selbst. Beides zählt zur Grenze für die
    // KI – der Planer rechnet auch ohne KI ein paar Sekunden.
    if (preferences) requireConsent(c);
    await aiQuota(c);
    const extraRecipes = preferences ? await generateRecipes(await aiFor(c), preferences, 8, language) : [];
    const plan = planMonth({
      request,
      recipes: [...(await catalogRecipes()), ...recipes.map(asRecipe), ...extraRecipes],
      ingredients: ingredientById,
      startDate,
    });
    return c.json({ plan, extraRecipes });
  });

  /** Rezepte, die zu den Präferenzen passen – z. B. als Alternativen beim Tauschen eines Gerichts. */
  app.post("/api/recipes/matching", async (c) => {
    const body = Preferences.extend({ mealType: MealType.optional(), recipes: z.array(RecipeBody).max(500).default([]) }).parse(
      await readJson(c),
    );
    const ids = [...(await catalogRecipes()), ...body.recipes.map(asRecipe)]
      .filter((r) => (!body.mealType || r.mealTypes.includes(body.mealType)) && matchesPreferences(r, body, ingredientById))
      .map((r) => r.id);
    return c.json({ recipeIds: [...new Set(ids)] });
  });

  app.post("/api/recipes/import", async (c) => {
    const body = ImportBody.parse(await readJson(c));
    if (body.url && !detectPlatform(body.url)) throw new SocialFetchError("unsupported_url");
    // Ohne Einwilligung, ohne KI bzw. mit erreichtem Monatsdeckel gleich abbrechen, bevor der Beitrag geladen wird.
    requireConsent(c);
    const billed = await aiFor(c);
    await billed.require();
    await aiQuota(c);
    const post = body.url ? await fetchSocialPost(body.url, social) : null;
    // Ohne Beschreibung, eigenen Text und Bilder aus dem Video ließe sich das Rezept nur raten (aus Titel bzw.
    // Vorschaubild) – dann bittet die App darum, die Beschreibung einzufügen oder das Video zu wählen.
    if (post && !post.caption && !body.caption?.trim() && body.frames.length === 0) {
      if (!post.title && !post.thumbnail) throw new SocialFetchError("fetch_failed");
      throw new SocialFetchError("caption_missing", { platform: post.platform, ...(post.title ? { title: post.title.slice(0, 200) } : {}) });
    }
    const recipe = await importRecipe(billed, { post, caption: body.caption ?? null, frames: body.frames, language: body.language });
    return c.json({ recipe, author: post?.author ?? null });
  });

  // Rezept-Import aus einem hochgeladenen Video (9.4 Teil 3) als Hintergrundauftrag (video/jobs.ts): anlegen, Video
  // hochladen, Status abfragen bzw. abbrechen. Gehört dem Konto bzw. Gerät, das ihn angelegt hat.
  const videoUnavailable = (c: Context) => c.json({ error: "video_import_unavailable" }, 503);
  const jobIdOf = (c: Context) => {
    const id = JobId.safeParse(c.req.param("id"));
    return id.success ? id.data : null;
  };

  app.post("/api/recipes/import/video", async (c) => {
    const body = VideoImportBody.parse(await readJson(c));
    if (!video || !videoJobs) return videoUnavailable(c);
    if (body.url && !detectPlatform(body.url)) throw new SocialFetchError("unsupported_url");
    if (body.size !== undefined && body.size > video.maxBytes) return c.json({ error: "payload_too_large", maxBytes: video.maxBytes }, 413);
    if (body.durationMs !== undefined && body.durationMs > video.maxSeconds * 1000) return c.json({ error: "video_too_long", maxSeconds: video.maxSeconds }, 422);
    // Ton und Standbilder gehen an Spracherkennung und KI: erst mit der Einwilligung in Fassung 3 (ai/consent.ts).
    requireAiConsent(c.req.header(AI_CONSENT_HEADER), VIDEO_IMPORT_CONSENT_VERSION);
    // Mit erreichtem Monatsdeckel gar nicht erst hochladen lassen.
    const account = (await currentUser(c))?.id ?? null;
    await ai.require({ budget: spending, account });
    const owner = await actorId(c);
    const busy = (reason: "busy" | "full") => {
      c.header("Retry-After", "60");
      return c.json({ error: reason === "busy" ? "video_import_busy" : "video_import_full", retryAfter: 60 }, 429);
    };
    const blocked = videoJobs.blocked(owner);
    if (blocked) return busy(blocked);
    await aiQuota(c);
    const created = videoJobs.create(owner, { language: body.language, caption: body.caption?.trim() || null, url: body.url ?? null, account });
    if (!created.ok) return busy(created.reason);
    return c.json({ ...created.job, maxBytes: video.maxBytes }, 201);
  });

  /** Das Video selbst als Inhalt der Anfrage (video/*), Stück für Stück in eine Datei – nie ganz im Arbeitsspeicher. */
  app.put("/api/recipes/import/video/:id", async (c) => {
    if (!video || !videoJobs) return videoUnavailable(c);
    const owner = await actorId(c);
    const id = jobIdOf(c);
    if (!id) return c.json({ error: "not_found" }, 404);
    const type = c.req.header("Content-Type")?.toLowerCase() ?? "";
    if (type && !type.startsWith("video/") && !type.startsWith("application/octet-stream")) return c.json({ error: "video_unsupported" }, 415);
    const length = c.req.header("Content-Length");
    const declared = length && /^\d+$/.test(length) ? Number(length) : null;
    const uploaded = await videoJobs.upload(owner, id, c.req.raw.body, declared);
    if (uploaded.ok) return c.json(uploaded.job, 202);
    switch (uploaded.reason) {
      case "not_found":
        return c.json({ error: "not_found" }, 404);
      case "conflict":
        return c.json({ error: "video_upload_conflict" }, 409);
      case "too_large":
        return c.json({ error: "payload_too_large", maxBytes: video.maxBytes }, 413);
      case "unsupported":
        return c.json({ error: "video_unsupported" }, 415);
      default:
        return c.json({ error: "invalid_request" }, 400);
    }
  });

  /** Stand des Auftrags; fertig mit `recipe`, `author`, `transcript` und `frames`, gescheitert mit `error`. */
  app.get("/api/recipes/import/video/:id", async (c) => {
    const id = jobIdOf(c);
    const view = videoJobs && id ? videoJobs.view(await actorId(c), id) : undefined;
    if (!view) return c.json({ error: "not_found" }, 404);
    const { result, details, ...rest } = view;
    c.header("Cache-Control", "no-store");
    return c.json({ ...rest, ...details, ...result });
  });

  app.delete("/api/recipes/import/video/:id", async (c) => {
    const id = jobIdOf(c);
    return videoJobs && id && (await videoJobs.cancel(await actorId(c), id)) ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });

  app.post("/api/recipes/translate", async (c) => {
    const body = z.object({ text: RecipeTextBody, targetLanguage: z.string().min(2).max(10) }).parse(await readJson(c));
    requireConsent(c);
    await aiQuota(c);
    return c.json(await translateRecipe(await aiFor(c), body.text, body.targetLanguage));
  });

  /**
   * Leitet eine Nachricht im Hintergrund per E-Mail weiter und löscht sie danach auf dem Server. Scheitert das, bleibt
   * sie im Admin-Bereich; ins Protokoll kommt nur der Fehlercode – SMTP-Meldungen enthalten oft Adressen.
   */
  const forwardContact = async (message: ContactMessage, account: { name: string; email: string | null } | null) => {
    if (!mailer || !contactEmail) return;
    try {
      await mailer.send({ to: contactEmail, ...(message.email ? { replyTo: message.email } : {}), ...contactMail(message, { account }) });
    } catch (e) {
      const { code, responseCode } = e as { code?: unknown; responseCode?: unknown };
      const reason = [code, responseCode].filter((v) => typeof v === "string" || typeof v === "number").join(" ") || "?";
      console.error(`Nachricht aus dem Kontaktformular nicht per E-Mail weitergeleitet (${reason}) – sie liegt im Admin-Bereich der App.`);
      return;
    }
    await contacts.remove(message.id).catch(() => undefined);
  };

  /**
   * Kontaktformular – mit und ohne Konto. Eine abgelaufene Anmeldung hält nichts auf (die Nachricht kommt dann ohne
   * Konto an). Ungültige Eingaben zählen nicht zur Grenze; die App prüft sie schon vor dem Absenden.
   */
  app.post("/api/contact", async (c) => {
    const body = ContactBody.parse(await readJson(c));
    const sender = `contact:${clients.key(c)}`;
    const wait = Math.max(limits.contact.wait(sender), limits.contactTotal.wait("contact:all"));
    if (wait > 0) throw new TooManyRequestsError("contact_rate_limited", wait);
    const user = await currentUser(c);
    const saved = await contacts.add({
      topic: body.topic,
      name: body.name,
      email: body.email || null,
      message: body.message,
      language: body.language,
      platform: body.platform ?? null,
      accountId: user?.id ?? null,
    });
    if (saved === "full") return c.json({ error: "contact_full" }, 503);
    limits.contact.hit(sender);
    limits.contactTotal.hit("contact:all");
    void forwardContact(saved, user ? { name: user.name, email: user.email } : null);
    return c.json({ id: saved.id, createdAt: saved.createdAt }, 201);
  });

  // Bewertungen, Fotos und Meldungen zu Rezepten (Katalog, eigene und Community).
  app.get("/api/recipes/ratings", async (c) => c.json(await feedback.recipeRatings(await actorId(c))));

  app.get("/api/recipes/top-photos", async (c) => c.json(await feedback.topPhotos(await actorId(c))));

  app.get("/api/recipes/flags", async (c) => {
    await requireAdmin(c);
    return c.json(await feedback.flagSummary());
  });

  app.get("/api/recipes/overrides", async (c) => c.json(await overrides.all()));

  app.post("/api/recipes/improve", async (c) => {
    const body = z
      .object({
        text: RecipeTextBody,
        ingredients: z.array(z.object({ name: z.string().max(100), amount: z.string().max(40) })).min(1).max(40),
        cookMinutes: z.number().min(0).max(1440),
        problem: z.string().max(500).default(""),
        language: Language,
      })
      .parse(await readJson(c));
    requireConsent(c);
    await aiQuota(c);
    return c.json(await improveRecipe(await aiFor(c), body));
  });

  app.post("/api/recipes/:id/rating", async (c) => {
    const { stars } = Stars.parse(await readJson(c));
    return c.json(await feedback.rateRecipe(await actorId(c), RecipeIdParam.parse(c.req.param("id")), stars));
  });

  // „Bewertung zurücknehmen“ (Backlog V0.1 Teil 2b): nur die eigenen Sterne; ohne eigene ändert sich nichts.
  app.delete("/api/recipes/:id/rating", async (c) =>
    c.json(await feedback.unrateRecipe(await actorId(c), RecipeIdParam.parse(c.req.param("id")))),
  );

  app.get("/api/recipes/:id/photos", async (c) => c.json(await feedback.photos(RecipeIdParam.parse(c.req.param("id")), await actorId(c))));

  // Öffentliche Fotos nur mit Konto (requireAccount). Löschen geht weiter mit der Geräte-Kennung – für Fotos, die ein
  // Gerät vor V0.3 Teil 2 ohne Konto hochgeladen hat; beim Anmelden kommen sie ins Konto (/api/auth/claim-device).
  app.post("/api/recipes/:id/photos", async (c) => {
    const user = await requireAccount(c);
    const body = PhotoBody.parse(await readJson(c));
    uploadQuota(c);
    const photo = await feedback.addPhoto(`user:${user.id}`, RecipeIdParam.parse(c.req.param("id")), user.name, body.uri);
    if (photo === "limit") return c.json({ error: "photo_limit" }, 429);
    // Kein JPEG, PNG oder WebP (die ersten Bytes zählen, nicht die Angabe in der data-URI).
    if (photo === "invalid") return c.json({ error: "invalid_image" }, 400);
    return c.json(photo, 201);
  });

  app.post("/api/photos/:id/rating", async (c) => {
    const { stars } = Stars.parse(await readJson(c));
    const photo = await feedback.ratePhoto(await actorId(c), c.req.param("id"), stars);
    return photo ? c.json(photo) : c.json({ error: "not_found" }, 404);
  });

  app.delete("/api/photos/:id/rating", async (c) => {
    const photo = await feedback.unratePhoto(await actorId(c), c.req.param("id"));
    return photo ? c.json(photo) : c.json({ error: "not_found" }, 404);
  });

  app.delete("/api/photos/:id", async (c) =>
    (await feedback.removePhoto(await actorId(c), c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404),
  );

  app.post("/api/recipes/:id/flags", async (c) => {
    const body = z.object({ reason: z.enum(FLAG_REASONS), note: z.string().trim().max(500).default("") }).parse(await readJson(c));
    uploadQuota(c);
    await feedback.flag(await actorId(c), RecipeIdParam.parse(c.req.param("id")), body.reason, body.note);
    return c.body(null, 204);
  });

  /**
   * Die Sicherung des Tagebuchs eines Besitzers löschen – bei einem Gerät samt Zähler und Tag der letzten Anfrage. Bei
   * einem Konto bleibt der Zähler als Grenze (DiaryStore.clear): Seine anderen Geräte gleichen nach einem erneuten Ja
   * von vorn ab, statt nur einen Teil zu bekommen.
   */
  const removeDiaryBackup = async (owner: string): Promise<void> => {
    if (!owner.startsWith("device:")) return diary.clear(owner);
    await diary.remove(owner);
    await activity.forget(owner.slice("device:".length));
  };

  // Sicherung der Ernährungshistorie: Die App schickt Neues, Geändertes und Gelöschtes und bekommt, was sie noch nicht
  // kennt (siehe app/src/lib/diary.ts). Mit Konto gehört die Historie dem Konto, sonst der Geräte-ID.
  app.post("/api/diary/sync", async (c) => {
    const user = await currentUser(c);
    // Abgelaufene Sitzung: nicht still unter der Geräte-ID speichern, sondern melden – die App meldet dann ab.
    if (bearer(c) && !user) throw new AuthError("invalid_token");
    const owner = user ? `user:${user.id}` : `device:${deviceId(c)}`;
    try {
      // Nur mit Einwilligung (Datenschutzerklärung B5, Backlog V0.2 Teil 2b) – mit Konto die des Kontos. Ohne bzw.
      // nach einem Widerruf, auch einem, der mitten in diesen Abgleich fällt: 403 mit dem letzten Ereignis; die App
      // fragt dann neu bzw. bleibt aus (app/src/lib/diaryBackup.ts).
      /** Quellen, die der Server für diesen Besitzer annimmt (das Gewicht nur mit Konto und Fassung 2, V5.6). */
      let sources: string[] = diarySourcesFor(owner, 0);
      const outcome = await consents.whileConsented(
        owner,
        "diary",
        async (consent) => {
          sources = diarySourcesFor(owner, consent.version);
          const accepted = new Set(sources);
          const body = DiarySyncBody.refine((b) => b.changes.every((r) => !r.entry || accepted.has(r.entry.source)), {
            message: "Quelle für diesen Besitzer nicht angenommen",
            path: ["changes"],
          }).parse(await readJson(c));
          // Ohne Konto: Geräte-IDs kann sich jede:r ausdenken – deshalb höchstens so viele Einträge je Adresse und
          // Stunde, wie ein Gerät mit jahrelanger Historie beim ersten Abgleich schickt (Konten haben ihre Obergrenze
          // im Speicher).
          if (!user) {
            const wait = limits.diary.take(`diary:${clients.key(c)}`, body.changes.length);
            if (wait > 0) throw new TooManyRequestsError("rate_limited", wait);
          }
          const changes = body.changes.map((r) => ({ id: r.id, updatedAt: r.updatedAt, entry: r.entry ? { ...r.entry, id: r.id, updatedAt: r.updatedAt } : null }));
          return diary.sync(owner, body.since, changes, body.database);
        },
        () => removeDiaryBackup(owner),
      );
      if (!outcome.allowed) return c.json({ error: "consent_required", kind: "diary", consent: outcome.consent }, 403);
      // Welche Quellen der Server für diesen Besitzer annimmt (Wasser seit V5.5, das Gewicht seit V5.6 nur mit Konto und
      // Fassung 2): Ältere Server nennen keine – die App schickt dann nur Mahlzeiten, der Rest wartet auf dem Gerät
      // (app/src/lib/diary.ts). Bei `reset` gilt die nächste Antwort.
      return c.json({ owner, ...outcome.value, ...(outcome.value.reset ? {} : { sources }) });
    } catch (e) {
      if (e instanceof DiaryFullError) return c.json({ error: "diary_full" }, 413);
      throw e;
    }
  });

  // „Sicherung auf dem Server löschen“ ohne Konto (Datenschutzerklärung B5): löscht die Sicherung unter der
  // Geräte-Kennung samt dem Tag der letzten Anfrage – nie die eines Kontos, auch nicht angemeldet (die geht mit dem
  // Konto). Gleicht die App danach mit ihrer alten Revision ab, sagt der Server reset (diary/store.ts).
  app.delete("/api/diary/device", async (c) => {
    const device = deviceId(c);
    await consents.withdraw(`device:${device}`, "diary");
    await removeDiaryBackup(`device:${device}`);
    return c.body(null, 204);
  });

  /**
   * Einwilligungen nachweisen (Art. 7 Abs. 1 DSGVO, consent/store.ts): je Konto, ohne Konto je Gerät. Mit abgelaufener
   * Sitzung nicht still beim Gerät speichern, sondern melden (wie beim Tagebuch) – die App meldet dann ab. Den Abgleich
   * mit dem Konto (`sync`) und das Nutzerverzeichnis (`directory`) gibt es nur mit Konto.
   */
  const consentOwner = async (c: Context, kind?: ConsentKind): Promise<string> => {
    const user = await currentUser(c);
    if (bearer(c) && !user) throw new AuthError("invalid_token");
    if (!user && kind && ACCOUNT_ONLY_CONSENTS.includes(kind)) throw new AuthError("unauthorized");
    return user ? `user:${user.id}` : `device:${deviceId(c)}`;
  };

  /** Was je Art gilt (das neueste Zustimmen bzw. der neueste Widerruf), z. B. nach der Anmeldung auf einem neuen Gerät. */
  app.get("/api/consents", async (c) => {
    const owner = await consentOwner(c);
    return c.json({ owner, consents: await consents.current(owner) });
  });

  /** Zustimmung zur Fassung `version` des Texts in der App; dieselbe oder eine ältere Fassung noch einmal ändert nichts. */
  app.put("/api/consents/:kind", async (c) => {
    const kind = ConsentKindParam.parse(c.req.param("kind"));
    const owner = await consentOwner(c, kind);
    const { version } = ConsentBody.parse(await readJson(c));
    return c.json(await consents.give(owner, kind, version));
  });

  /**
   * Widerruf – mit Wirkung für die Zukunft, und was darauf beruht, löscht der Server gleich mit (Art. 17 Abs. 1 lit. b
   * DSGVO): beim Tagebuch die Sicherung (B5), beim Abgleich alles Abgeglichene samt Fotos (B6; Tagebuch und Konto
   * bleiben). Das auch ohne gespeicherte Einwilligung – Sicherungen von vor dem Nachweis (bis V0.2) haben keine. Auf den
   * Geräten bleibt alles. Bei der KI speichert der Server nichts, was darauf beruht.
   */
  app.delete("/api/consents/:kind", async (c) => {
    const kind = ConsentKindParam.parse(c.req.param("kind"));
    const owner = await consentOwner(c, kind);
    const result = await consents.withdraw(owner, kind);
    if (kind === "diary") await removeDiaryBackup(owner);
    if (kind === "sync") {
      // Ein Haushalt teilt über den Abgleich (Backlog V5.8): ohne Einwilligung kein Haushalt mehr – ohne Kopie des Stands
      // und vor dem Löschen, damit auch eine Kopie vom gleichzeitigen Entfernen durch die Verwaltung mit weg ist.
      if (owner.startsWith("user:")) await households.leave(owner.slice("user:".length));
      await removeSyncedData(synced, owner, images);
    }
    return c.json(result);
  });

  // Belegter Platz für Fotos im Konto und die Grenze (storage/photoQuota.ts; limitBytes 0 = keine Grenze) – für die
  // Zeile im Profil. Nur mit Konto; ältere Server kennen die Schnittstelle nicht (404), dann zeigt die App nichts.
  app.get("/api/storage", async (c) => {
    const user = await requireUser(c);
    return c.json({ photos: await photoQuota.usage(`user:${user.id}`) });
  });

  // Abgleich von Einstellungen (Profil und Fragebogen), Plan mit Einkaufsliste, Vorrat, eigenen Rezepten (Fotos in den
  // Bildspeicher), Favoriten, Rezepttexten, eigenen Fotos der Galerie, dem Verlauf vergangener Plan-Tage und den Zeilen
  // „Zusätzlich“ der Einkaufsliste zwischen den Geräten eines Kontos (sync/userData.ts, in der App lib/dataSync.ts) – nur
  // mit Konto, ohne bleiben diese Daten auf dem Gerät. In einem Haushalt liegen Plan, Vorrat und „Zusätzlich“ bei ihm
  // (V5.8 Teil 2); welcher das ist, liest der Server bei jeder Anfrage neu: Gehen und Entfernen wirken sofort.
  app.post("/api/sync", async (c) => {
    const user = await currentUser(c);
    if (!user) throw new AuthError(bearer(c) ? "invalid_token" : "unauthorized");
    const owner = `user:${user.id}`;
    try {
      // Nur mit Einwilligung des Kontos (Datenschutzerklärung B6, Backlog V0.2 Teil 3c). Ohne bzw. nach einem Widerruf,
      // auch einem, der mitten in diesen Abgleich fällt: 403 mit dem letzten Ereignis, und was der Abgleich danach noch
      // geschrieben hat, ist wieder weg; die App fragt dann neu bzw. bleibt aus (app/src/lib/syncConsent.ts).
      const outcome = await consents.whileConsented(
        owner,
        "sync",
        async () => {
          const body = UserDataSyncBody.parse(await readJson(c));
          const home = await households.idOf(user.id);
          return syncUserData(synced, owner, body, images, (ids) => feedback.galleryPhotos(ids), photoQuota, home ? householdOwner(home) : null);
        },
        () => removeSyncedData(synced, owner, images),
      );
      if (!outcome.allowed) return c.json({ error: "consent_required", kind: "sync", consent: outcome.consent }, 403);
      return c.json(outcome.value);
    } catch (e) {
      if (e instanceof SyncFullError) return c.json({ error: "sync_full" }, 413);
      throw e;
    }
  });

  // Anmeldung mit Apple oder Google; das Ergebnis ist ein eigenes Sitzungstoken für die App.
  app.post("/api/auth/apple", async (c) => {
    const body = z.object({ identityToken: z.string().min(10).max(5000), fullName: z.string().trim().max(80).optional() }).parse(await readJson(c));
    const identity = await verifyAppleToken(body.identityToken, auth.appleAudiences);
    const { token, user } = await users.login({ provider: "apple", sub: identity.sub, email: identity.email, name: body.fullName ?? null });
    return c.json({ token, user: me(user) });
  });

  // Mit Google (UserStore.loginGoogle): Hat die von Google bestätigte Adresse schon ein Konto mit Passwort, antwortet der
  // Server mit 409 auth_link_required. Die App schickt dann das Passwort mit (verknüpfen) oder `separate` (eigenes Konto).
  app.post("/api/auth/google", async (c) => {
    const body = z
      .object({ idToken: z.string().min(10).max(5000), password: PasswordField.optional(), separate: z.boolean().optional() })
      .refine((b) => b.password === undefined || b.separate !== true, { message: "password_or_separate" })
      .parse(await readJson(c));
    const identity = await verifyGoogleToken(body.idToken, googleAudiences, auth.googleKeys);
    if (body.password === undefined) {
      const { token, user } = await users.loginGoogle(identity, { separate: body.separate === true });
      return c.json({ token, user: me(user) });
    }
    // Mit Passwort dieselben Grenzen wie bei der Anmeldung mit Passwort – die Fehlversuche zählen für die Adresse.
    const key = identity.email ? normalizeEmail(identity.email) : `google:${identity.sub}`;
    const wait = authLimits.login.hit(clients.key(c)) || authLimits.failures.wait(key);
    if (wait) return tooMany(c, wait);
    const { token, user } = await countingFailures(key, () => users.loginGoogle(identity, { password: body.password }));
    return c.json({ token, user: me(user) });
  });

  // Dev-Login nur zum Testen im eigenen Netz: nie über einen Tunnel oder Proxy (viaProxy), im Betrieb gar nicht (runtime.ts).
  const devLoginFor = (c: Context) => auth.allowDevLogin && !viaProxy(c);

  app.post("/api/auth/dev", async (c) => {
    if (!devLoginFor(c)) return c.json({ error: "not_found" }, 404);
    const body = z.object({ name: z.string().trim().min(1).max(40), email: z.string().email().optional() }).parse(await readJson(c));
    const { token, user } = await users.login({ provider: "dev", sub: (body.email ?? body.name).toLowerCase(), email: body.email ?? null, name: body.name });
    return c.json({ token, user: me(user) });
  });

  // Konten mit E-Mail und Passwort. Keine Antwort verrät, ob es eine Adresse schon gibt: Unbekannte Adressen und falsche
  // Passwörter ergeben denselben Fehler in derselben Zeit, „Passwort vergessen?“ antwortet immer gleich. Grenze ohne
  // Bestätigungs-Mail: Wer sich mit einer vergebenen Adresse und einem fremden Passwort registriert, bekommt den Fehler
  // statt eines neuen Kontos – das Rate-Limit pro IP-Adresse macht systematisches Ausprobieren langsam.
  const tooMany = (c: Context, wait: number) => {
    c.header("Retry-After", String(wait));
    return c.json({ error: "auth_rate_limited", retryAfter: wait }, 429);
  };
  const requireStrong = (password: string) => {
    if (passwordProblem(password)) throw new AuthError("weak_password");
  };
  /** Führt `run` aus und zählt einen Fehlversuch für `key`, wenn Passwort oder Code falsch waren. */
  const countingFailures = async <T>(key: string, run: () => Promise<T>): Promise<T> => {
    try {
      const result = await run();
      authLimits.failures.reset(key);
      return result;
    } catch (e) {
      if (e instanceof AuthError && (e.code === "invalid_credentials" || e.code === "invalid_code")) authLimits.failures.hit(key);
      throw e;
    }
  };

  app.post("/api/auth/register", async (c) => {
    const body = z
      .object({
        email: EmailField.pipe(z.email()),
        password: PasswordField,
        name: z.string().trim().max(40).optional(),
        // „Im Nutzerverzeichnis zeigen“ angehakt: Fassung des Texts, dem zugestimmt wurde (Einwilligung `directory`, B2).
        directory: ConsentBody.shape.version.optional(),
      })
      .parse(await readJson(c));
    const email = normalizeEmail(body.email);
    const wait = authLimits.register.hit(clients.key(c)) || authLimits.failures.wait(email);
    if (wait) return tooMany(c, wait);
    requireStrong(body.password);
    const { token, user, created } = await countingFailures(email, () => users.register({ email, password: body.password, name: body.name ?? null }));
    if (body.directory !== undefined) await consents.give(`user:${user.id}`, "directory", body.directory);
    return c.json({ token, user: me(user), created }, created ? 201 : 200);
  });

  app.post("/api/auth/login", async (c) => {
    const body = z.object({ email: EmailField, password: PasswordField }).parse(await readJson(c));
    const email = normalizeEmail(body.email);
    const wait = authLimits.login.hit(clients.key(c)) || authLimits.failures.wait(email);
    if (wait) return tooMany(c, wait);
    const { token, user } = await countingFailures(email, () => users.loginWithPassword(email, body.password));
    return c.json({ token, user: me(user) });
  });

  /** Neues Passwort; andere Geräte werden abgemeldet, dieses bleibt angemeldet. */
  app.post("/api/auth/password", async (c) => {
    const user = await requireUser(c);
    const body = z.object({ currentPassword: PasswordField, newPassword: PasswordField }).parse(await readJson(c));
    const key = `user:${user.id}`;
    const wait = authLimits.failures.wait(key);
    if (wait) return tooMany(c, wait);
    requireStrong(body.newPassword);
    await countingFailures(key, () => users.changePassword(user.id, body.currentPassword, body.newPassword, bearer(c)));
    return c.body(null, 204);
  });

  /** Code zum Zurücksetzen per E-Mail – nur mit Mail-Dienst; die Antwort ist immer dieselbe. */
  app.post("/api/auth/password/forgot", async (c) => {
    if (!mailer) return c.json({ error: "auth_reset_unavailable" }, 501);
    const body = z.object({ email: EmailField, language: Language }).parse(await readJson(c));
    const email = normalizeEmail(body.email);
    const wait = authLimits.forgot.hit(clients.key(c)) || authLimits.forgot.hit(`email:${email}`);
    if (wait) return tooMany(c, wait);
    const reset = await users.createResetCode(email);
    if (reset) {
      // Im Hintergrund senden, damit die Antwort nicht länger dauert, wenn es das Konto gibt. Im Protokoll nur der
      // Fehlercode – SMTP-Meldungen enthalten oft die Adresse.
      mailer.send({ to: reset.email, ...resetMail(body.language, reset.code, RESET_MINUTES) }).catch((e: { code?: string; responseCode?: number }) => {
        console.error(`Mail mit dem Code zum Zurücksetzen nicht gesendet (${e.code ?? "?"} ${e.responseCode ?? ""}).`);
      });
    }
    return c.body(null, 204);
  });

  app.post("/api/auth/password/reset", async (c) => {
    if (!mailer) return c.json({ error: "auth_reset_unavailable" }, 501);
    const body = z.object({ email: EmailField, code: z.string().trim().max(20), newPassword: PasswordField }).parse(await readJson(c));
    const email = normalizeEmail(body.email);
    const key = `reset:${email}`;
    const wait = authLimits.login.hit(clients.key(c)) || authLimits.failures.wait(key);
    if (wait) return tooMany(c, wait);
    requireStrong(body.newPassword);
    const { token, user } = await countingFailures(key, () => users.resetPassword(email, body.code, body.newPassword));
    return c.json({ token, user: me(user) });
  });

  /**
   * Nach dem Anmelden: Was dieses Gerät ohne Konto auf dem Server hat – Sicherung des Tagebuchs, geteilte Rezepte,
   * Favoriten, Fotos, Sterne und Meldungen –, gehört danach dem Konto, ohne Doppeltes (Regeln bei den Speichern). Die
   * Sicherung unter der Geräte-ID ist danach weg. Die App ruft das nach jeder Anmeldung einmal auf; ein zweiter Aufruf
   * findet nichts mehr. Wer die Geräte-ID kennt, könnte die Daten des Geräts auch sonst schon verwalten.
   */
  app.post("/api/auth/claim-device", async (c) => {
    const user = await requireUser(c);
    const device = deviceId(c);
    const actor = `user:${user.id}`;
    // Zuerst das Tagebuch: Nur dort kann es scheitern (Konto voll), dann bleibt alles beim Gerät. Die Sicherung des
    // Geräts kommt nur mit, wenn danach im Konto eine Einwilligung gilt (Backlog V0.2 Teil 2b; je Art das neueste
    // Ereignis aus Gerät und Konto) – sonst löscht der Server sie, das Gerät hat ja alles.
    let diaryEntries = 0;
    if ((await consents.merged(`device:${device}`, actor)).diary?.action === "given") {
      try {
        diaryEntries = await diary.transfer(`device:${device}`, actor);
      } catch (e) {
        if (e instanceof DiaryFullError) return c.json({ error: "diary_full" }, 413);
        throw e;
      }
    } else {
      await removeDiaryBackup(`device:${device}`);
    }
    // Die Einwilligungen des Geräts kommen ins Konto (Nachweis); je Art gilt das neueste Ereignis (consent/store.ts).
    await consents.transfer(`device:${device}`, actor);
    return c.json({ ...(await community.transferActor(device, actor)), ...(await feedback.transferActor(device, actor)), diary: diaryEntries });
  });

  /**
   * Konto löschen (Art. 17 DSGVO) – mit allen Daten auf dem Server: Sicherung des Tagebuchs, Einstellungen, Plan,
   * Vorrat, eigene Rezepte mit Fotos, Favoriten, Rezepttexte, geteilte Rezepte, Fotos, Sterne, Meldungen, die
   * gezählten KI-Kosten und die Einwilligungen. Konten mit Passwort bestätigen mit dem Passwort.
   */
  app.delete("/api/auth/me", async (c) => {
    const user = await requireUser(c);
    const body = z.object({ password: PasswordField.optional() }).parse(await readJson(c).catch(() => ({})));
    if (user.passwordHash) {
      const key = `user:${user.id}`;
      const wait = authLimits.failures.wait(key);
      if (wait) return tooMany(c, wait);
      await countingFailures(key, () => users.checkPassword(user.id, body.password ?? ""));
    }
    const actor = `user:${user.id}`;
    await community.removeActor(actor);
    await feedback.removeActor(actor);
    await consents.remove(actor);
    // Aus dem Haushalt erst nach den Einwilligungen: Ohne Einwilligung in den Abgleich kommt das Konto in keinen Haushalt
    // mehr (auch kein gleichzeitiges Beitreten). Die Verwaltung geht an das Mitglied, das am längsten dabei ist. Ohne
    // Kopie des Stands und vor dem Löschen der Daten, damit auch eine Kopie vom gleichzeitigen Entfernen mit weg ist.
    await households.leave(user.id);
    await removeUserData(synced, actor, images);
    await spending.removeAccount(user.id);
    if (user.role === "admin") await overrides.anonymize(user.name);
    await users.delete(user.id);
    return c.body(null, 204);
  });

  /** „Meine Daten exportieren“ (Art. 15 und 20 DSGVO): alles, was der Server zum Konto speichert, als JSON. */
  app.get("/api/auth/export", async (c) => {
    const user = await requireUser(c);
    const actor = `user:${user.id}`;
    const exportedAt = new Date().toISOString();
    c.header("Content-Disposition", `attachment; filename="foodtracker-konto-${exportedAt.slice(0, 10)}.json"`);
    c.header("Cache-Control", "no-store");
    return c.json({
      format: "foodtracker-account-export",
      version: 1,
      exportedAt,
      account: {
        ...me(user),
        lastLoginAt: user.lastLoginAt,
        ...(user.provider === "password" ? { emailVerified: user.emailVerified === true } : {}),
        // Mit dem Konto verknüpfte Anmeldungen (Google), mit der Kennung bei Google und dem Zeitpunkt des Verknüpfens.
        linkedLogins: await users.linkedLogins(user.id),
      },
      diary: await diary.entries(actor),
      ...(await exportUserData(synced, actor, images)),
      community: await community.exportFor(actor),
      ...(await feedback.exportFor(actor)),
      contact: await contacts.forAccount(user.id),
      // Gezählte Kosten der Anfragen an Claude je Monat (Monatsdeckel, ai/budget.ts).
      aiSpend: await spending.exportFor(user.id),
      // Einwilligungen mit Fassung, Zeitpunkt und Widerruf (consent/store.ts), älteste zuerst.
      consents: await consents.history(actor),
      // Mitgliedschaft in einem Haushalt (household/store.ts) ohne die anderen Konten, dazu der gemeinsame Stand von Plan,
      // Vorrat und „Zusätzlich“ (V5.8 Teil 2); null ohne Haushalt.
      household: await (async () => {
        const membership = await households.exportFor(user.id);
        return membership && { ...membership, shared: await exportSharedData(synced, householdOwner(membership.id)) };
      })(),
    });
  });

  app.get("/api/auth/config", (c) =>
    c.json({
      apple: auth.appleAudiences.length > 0,
      google: googleAudiences.length > 0,
      ...(auth.googleWebClientId ? { googleWebClientId: auth.googleWebClientId } : {}),
      dev: devLoginFor(c),
      password: true,
      passwordReset: mailer !== null,
      passwordMinLength: PASSWORD_MIN_LENGTH,
    }),
  );

  app.get("/api/auth/me", async (c) => c.json(me(await requireUser(c))));

  app.patch("/api/auth/me", async (c) => {
    const user = await requireUser(c);
    const { name } = z.object({ name: z.string().trim().min(1).max(40) }).parse(await readJson(c));
    return c.json(me((await users.rename(user.id, name))!));
  });

  app.post("/api/auth/logout", async (c) => {
    const token = bearer(c);
    if (token) await users.logout(token);
    return c.body(null, 204);
  });

  // Haushalt teilen (Backlog V5.8, household/store.ts): anlegen, einladen, beitreten, Mitglieder entfernen, Verwaltung
  // übergeben, gehen – nur mit Konto. Plan, Einkaufsliste und Vorrat teilt der Haushalt über den Abgleich (/api/sync,
  // Teil 2); was beim Anlegen, Beitreten und Gehen damit geschieht: sync/household.ts.

  /** Der Haushalt, wie ihn das Konto sieht: das eigene Mitglied mit `you`. */
  const householdView = (household: Household | null, userId: string) =>
    household && { ...household, members: household.members.map((m) => (m.id === userId ? { ...m, you: true } : m)) };

  /**
   * Anlegen und Beitreten nur mit Einwilligung in den Abgleich (Datenschutzerklärung B6): Die geteilten Daten liegen auf
   * dem Server. Ohne: 403 wie bei /api/sync, die App fragt dann zuerst. Fällt ein Widerruf (etwa auf einem anderen
   * Gerät) mitten hinein, geht das Konto gleich wieder aus dem Haushalt – wie beim Widerruf selbst (whileConsented).
   */
  const withSyncConsent = async (c: Context, user: User, run: () => Promise<Household>, status: 200 | 201) => {
    const outcome = await consents.whileConsented(`user:${user.id}`, "sync", run, async () => void (await households.leave(user.id)));
    if (!outcome.allowed) return c.json({ error: "consent_required", kind: "sync", consent: outcome.consent }, 403);
    return c.json({ household: householdView(outcome.value, user.id) }, status);
  };

  app.get("/api/household", async (c) => {
    const user = await requireUser(c);
    return c.json({ household: householdView(await households.of(user.id), user.id) });
  });

  app.post("/api/household", async (c) => {
    const user = await requireUser(c);
    return withSyncConsent(c, user, () => households.create(user.id), 201);
  });

  /** Neue Einladung (nur die Verwaltung): Den Code gibt es nur in dieser Antwort. */
  app.post("/api/household/invites", async (c) => {
    const user = await requireUser(c);
    return c.json(await households.invite(user.id), 201);
  });

  app.delete("/api/household/invites/:id", async (c) => {
    const user = await requireUser(c);
    await households.revokeInvite(user.id, HouseholdIdParam.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  /**
   * Beitreten mit Code. `mode`: eigene Planungsdaten mitnehmen („bring“: der neuere Plan gilt, Vorrat und „Zusätzlich“
   * kommen dazu, sync/household.ts; passt es nicht mehr hinein: 413 sync_full) oder durch die des Haushalts ersetzen
   * („replace“). Falsche Codes zählen je Konto wie
   * falsche Passwörter (10 in 15 Minuten), dazu die Versuche je Adresse: Bei rund 50 Bit Zufall je Code und höchstens 5
   * offenen je Haushalt ist Raten aussichtslos.
   */
  app.post("/api/household/join", async (c) => {
    const user = await requireUser(c);
    const body = z.object({ code: z.string().max(40), mode: z.enum(JOIN_MODES) }).parse(await readJson(c));
    const key = `household:user:${user.id}`;
    const wait = authLimits.login.hit(clients.key(c)) || authLimits.failures.wait(key);
    if (wait) return tooMany(c, wait);
    const join = async () => {
      try {
        const household = await households.join(user.id, body.code, body.mode);
        authLimits.failures.reset(key);
        return household;
      } catch (e) {
        if (e instanceof HouseholdError && e.code === "invalid_code") authLimits.failures.hit(key);
        throw e;
      }
    };
    return withSyncConsent(c, user, join, 200);
  });

  /** Ein anderes Mitglied entfernen (nur die Verwaltung); es bekommt eine Kopie des Stands ins Konto. */
  app.delete("/api/household/members/:id", async (c) => {
    const user = await requireUser(c);
    await households.remove(user.id, HouseholdIdParam.parse(c.req.param("id")));
    return c.body(null, 204);
  });

  /** Die Verwaltung an ein anderes Mitglied übergeben (nur die Verwaltung); andere Rollen gibt es nicht zu setzen. */
  app.patch("/api/household/members/:id", async (c) => {
    const user = await requireUser(c);
    const memberId = HouseholdIdParam.parse(c.req.param("id"));
    z.object({ role: z.literal("owner") }).parse(await readJson(c));
    await households.handOver(user.id, memberId);
    return c.body(null, 204);
  });

  /** Gehen: Das Konto bekommt eine Kopie von Plan, Vorrat und „Zusätzlich“ (beim Widerruf und beim Löschen nicht). */
  app.post("/api/household/leave", async (c) => {
    const user = await requireUser(c);
    if (!(await households.leave(user.id, { copy: true }))) throw new HouseholdError("not_found");
    return c.body(null, 204);
  });

  /** Wie viele Fotos und Rezepte jedes Konto geteilt hat (für Nutzerverzeichnis und Admin-Bereich). */
  const sharedCounts = async () => {
    const [photos, recipes] = await Promise.all([feedback.photoCountsByAuthor(), community.countsByAuthor()]);
    return (u: User) => ({ photos: photos.get(`user:${u.id}`) ?? 0, recipes: recipes.get(`user:${u.id}`) ?? 0 });
  };

  /**
   * Nutzerverzeichnis für angemeldete Nutzer:innen – nur Konten, die zugestimmt haben (Einwilligung `directory`, B2),
   * ohne E-Mail-Adressen. Gesucht wird deshalb auch nur im Namen: Sonst ließe sich prüfen, wem eine Adresse gehört.
   */
  app.get("/api/users", async (c) => {
    await requireUser(c);
    const [counts, listed] = await Promise.all([sharedCounts(), consents.consenting("directory")]);
    return c.json(
      (await users.list(c.req.query("q") ?? "", { byEmail: false }))
        .filter((u) => !u.blocked && listed.has(`user:${u.id}`))
        .map((u) => ({ ...UserStore.toPublic(u), ...counts(u) })),
    );
  });

  // Admin-Bereich: Nutzer, Meldungen, Fotos, Community und Katalogrezepte verwalten.
  app.get("/api/admin/users", async (c) => {
    await requireAdmin(c);
    const counts = await sharedCounts();
    return c.json(
      (await users.list(c.req.query("q") ?? "")).map((u) => ({ ...me(u), blocked: u.blocked, lastLoginAt: u.lastLoginAt, ...counts(u) })),
    );
  });

  app.patch("/api/admin/users/:id", async (c) => {
    const admin = await requireAdmin(c);
    const patch = z.object({ role: z.enum(ROLES).optional(), blocked: z.boolean().optional() }).parse(await readJson(c));
    if (c.req.param("id") === admin.id && patch.blocked) return c.json({ error: "cannot_block_self" }, 400);
    const result = await users.update(c.req.param("id"), patch);
    if (result === "last_admin") return c.json({ error: "last_admin" }, 400);
    return result ? c.json(me(result)) : c.json({ error: "not_found" }, 404);
  });

  app.delete("/api/admin/flags/:recipeId", async (c) => {
    await requireAdmin(c);
    return c.json({ resolved: await feedback.resolveFlags(c.req.param("recipeId")) });
  });

  app.get("/api/admin/photos", async (c) => {
    await requireAdmin(c);
    return c.json(await feedback.recentPhotos(await actorId(c)));
  });

  app.delete("/api/admin/photos/:id", async (c) => {
    await requireAdmin(c);
    return (await feedback.removePhotoAsAdmin(c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });

  /** Nachrichten aus dem Kontaktformular, die nicht per E-Mail weitergeleitet wurden – die neueste zuerst. */
  app.get("/api/admin/contact", async (c) => {
    await requireAdmin(c);
    c.header("Cache-Control", "no-store");
    return c.json(await contacts.list());
  });

  /** Erledigt: Die Nachricht ist danach weg. */
  app.delete("/api/admin/contact/:id", async (c) => {
    await requireAdmin(c);
    return (await contacts.remove(c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });

  app.delete("/api/admin/community/:id", async (c) => {
    await requireAdmin(c);
    return (await community.removeAsAdmin(c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });

  app.put("/api/admin/recipes/:id", async (c) => {
    const admin = await requireAdmin(c);
    const id = c.req.param("id");
    if (!RECIPES.some((r) => r.id === id)) return c.json({ error: "not_found" }, 404);
    const patch = RecipeBody.pick({ name: true, steps: true, otherIngredients: true, translations: true, mealTypes: true, cookMinutes: true, ingredients: true, media: true })
      .partial()
      .extend({ hidden: z.boolean().optional() })
      .parse(await readJson(c));
    // Fotos nur aus dem eigenen Projekt oder ein eigenes Foto (admin/recipeImage.ts); sonst bleibt alles, wie es war.
    if (patch.media?.image) {
      const image = adminRecipeImage(patch.media.image);
      if (image === "foreign") return c.json({ error: "foreign_image" }, 400);
      if (image === "invalid") return c.json({ error: "invalid_image" }, 400);
      patch.media = { ...patch.media, image };
    }
    return c.json(await overrides.set(id, patch as Parameters<typeof overrides.set>[1], admin.name));
  });

  app.delete("/api/admin/recipes/:id", async (c) => {
    await requireAdmin(c);
    return (await overrides.remove(c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });

  app.get("/api/community/recipes", async (c) => {
    const sort = c.req.query("sort") === "new" ? "new" : "popular";
    return c.json(await community.list(await actorId(c), { sort, query: c.req.query("q") ?? "" }));
  });

  /**
   * Rezept teilen, nur mit Konto (requireAccount); ein eigenes Foto des Rezepts (data-URI) kommt in den Bildspeicher, im
   * Rezept steht danach sein Pfad. „Aus der Community entfernen“ geht weiter mit der Geräte-Kennung – für Rezepte, die ein
   * Gerät vor V0.3 Teil 2 ohne Konto geteilt hat.
   */
  app.post("/api/community/recipes", async (c) => {
    const user = await requireAccount(c);
    const body = z.object({ authorName: z.string().trim().min(1).max(40), recipe: RecipeBody }).parse(await readJson(c));
    uploadQuota(c);
    return c.json(await community.publish(`user:${user.id}`, user.name, asRecipe(body.recipe)), 201);
  });

  app.post("/api/community/recipes/:id/like", async (c) => {
    const view = await community.toggleLike(await actorId(c), c.req.param("id"));
    return view ? c.json(view) : c.json({ error: "not_found" }, 404);
  });

  app.delete("/api/community/recipes/:id", async (c) =>
    (await community.remove(await actorId(c), c.req.param("id"))) ? c.body(null, 204) : c.json({ error: "not_found" }, 404),
  );

  // Ohne Anbieter eine leere Liste – die App blendet „Liefern lassen“ dann aus (delivery/providers.ts).
  app.get("/api/delivery/providers", (c) =>
    c.json(delivery.map(({ id, name, description }) => ({ id, name, description }))),
  );

  app.post("/api/delivery/orders", async (c) => {
    const body = OrderBody.parse(await readJson(c));
    const provider = findProvider(body.providerId);
    if (!provider) return c.json({ error: "not_found" }, 404);
    return c.json(await provider.createCart(linesFromShoppingList(body.items)), 201);
  });

  app.get("/api/delivery/:providerId/orders/:orderId", async (c) => {
    const provider = findProvider(c.req.param("providerId"));
    const order = await provider?.getOrder(c.req.param("orderId"));
    if (!order) return c.json({ error: "not_found" }, 404);
    return c.json({ order, pantry: order.status === "geliefert" ? pantryFromOrder(order) : [] });
  });

  return app;
}
