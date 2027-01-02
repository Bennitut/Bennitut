// Domain-Typen des Backends; reine Typ-Importe, im Bundle entfällt der Import.
import type { Allergen, Cuisine, Diet, FoodRule, MealType, Nutrients, Recipe } from "../../../server/src/types";
import type { Region, UILanguage } from "../i18n";
import type { Shop } from "./shopOrder";
import type { ThemePreference } from "./theme";
import type { WeightUnit } from "./weight";

export type {
  Allergen,
  Cuisine,
  Diet,
  FoodRule,
  Ingredient,
  LockedMeal,
  MealPlan,
  MealType,
  MonthPlan,
  Nutrients,
  PantryItem,
  PlannedMeal,
  Recipe,
  RecipeMedia,
  RecipeText,
  RecipeVideo,
  ShoppingItem,
  WeekPlan,
} from "../../../server/src/types";

export const ALLERGENS: Allergen[] = ["gluten", "laktose", "ei", "nuesse", "erdnuss", "soja", "fisch", "krebstiere", "sellerie", "sesam"];
export const DIETS: Diet[] = ["alles", "pescetarisch", "vegetarisch", "vegan"];
export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner"];
/** Höchstens so viele Personen an einer Mahlzeit im Plan (Gäste, `MonthPlan.slotPeople`). */
export const MAX_MEAL_PEOPLE = 20;
export const FOOD_RULES: FoodRule[] = ["halal", "koscher"];
export const CUISINES: Cuisine[] = ["dach", "italienisch", "mediterran", "orientalisch", "indisch", "asiatisch", "mexikanisch", "international"];

export type Goal = "abnehmen" | "halten" | "zunehmen" | "muskelaufbau";
export const GOALS: Goal[] = ["abnehmen", "halten", "zunehmen", "muskelaufbau"];
export type Activity = "wenig" | "mittel" | "viel";
export const ACTIVITIES: Activity[] = ["wenig", "mittel", "viel"];
export type Sex = "w" | "m" | "d";
export const SEXES: Sex[] = ["w", "m", "d"];
export type Budget = "guenstig" | "normal" | "egal";
export const BUDGETS: Budget[] = ["guenstig", "normal", "egal"];
export type Variety = "hoch" | "normal";
export const VARIETIES: Variety[] = ["hoch", "normal"];

export interface Body {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
}

/**
 * Woher ein Eintrag im Tagebuch kommt: Foto, Plan, von Hand – oder ein Glas Wasser (Backlog V5.5, lib/water.ts) bzw. ein
 * Wiegen (Backlog V5.6, lib/weight.ts).
 */
export type DiarySource = "foto" | "plan" | "manuell" | "wasser" | "gewicht";
export const DIARY_SOURCES: readonly DiarySource[] = ["foto", "plan", "manuell", "wasser", "gewicht"];

export interface DiaryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  title: string;
  nutrients: Nutrients;
  source: DiarySource;
  /** Nur bei `source: "wasser"`: getrunkene Menge in ml (lib/water.ts). */
  water?: number;
  /** Nur bei `source: "gewicht"`: Körpergewicht in kg, höchstens zwei Nachkommastellen (lib/weight.ts). */
  weight?: number;
  /** Letzte Änderung (ISO) – für den Abgleich mit dem Server; fehlt bei Einträgen aus älteren Versionen. */
  updatedAt?: string;
}

/** Eine Mahlzeit im Tagebuch – alles außer Wasser und Gewicht. */
export type MealEntry = DiaryEntry & { source: Exclude<DiarySource, "wasser" | "gewicht"> };

export interface MealAnalysis {
  description: string;
  items: { name: string; estimatedGrams: number; nutrients: Nutrients }[];
  total: Nutrients;
  confidence: "hoch" | "mittel" | "niedrig";
  notes: string;
}

export interface ReceiptAnalysis {
  store: string | null;
  date: string | null;
  currency: string | null;
  items: {
    rawText: string;
    name: string;
    isFood: boolean;
    ingredientId: string | null;
    quantity: number;
    price: number | null;
  }[];
  total: number | null;
}

export interface DeliveryProviderInfo {
  id: string;
  name: string;
  description: string;
}

export interface Order {
  id: string;
  providerId: string;
  status: "warenkorb" | "bestellt" | "geliefert";
  lines: { ingredientId: string; packs: number; packSize: number; unit: string }[];
  checkoutUrl: string | null;
  createdAt: string;
  /** Nur in der App: Plan (Startdatum) und Woche (ab 0), für die bestellt wurde – damit nichts doppelt in den Vorrat kommt. */
  forWeek?: { planStart: string; week: number };
}

export interface CommunityRecipe {
  id: string;
  recipe: Recipe;
  authorName: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  mine: boolean;
}

/** Bewertung eines Rezepts durch alle Nutzer:innen. */
export interface RatingSummary {
  avg: number;
  count: number;
  mine: number | null;
}

/** Öffentliches Foto aus der Rezept-Galerie. */
export interface RecipePhoto {
  id: string;
  recipeId: string;
  uri: string;
  authorName: string;
  createdAt: string;
  avg: number;
  count: number;
  myRating: number | null;
  mine: boolean;
}

/**
 * Eigenes Foto aus der Galerie eines Rezepts; öffentliche landen zusätzlich in der Galerie (`remoteId`). Ohne Konto
 * bleiben alle auf dem Gerät, mit Konto gleicht lib/dataSync.ts sie zwischen den Geräten ab.
 */
export interface MyPhoto {
  id: string;
  recipeId: string;
  /**
   * Das Foto: auf dem Gerät, wo es aufgenommen wurde, eine data-URI; auf den anderen Geräten des Kontos der Pfad im
   * Bildspeicher des Servers („/api/images/…“, angezeigt über lib/serverImages.ts).
   */
  uri: string;
  public: boolean;
  remoteId: string | null;
  createdAt: string;
  /** Pfad des Fotos im Bildspeicher des Servers, sobald es dort liegt (nur neben einer data-URI, lib/dataSync.ts). */
  server?: string;
}

export const FLAG_REASONS = ["text", "amounts", "image", "other"] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

export interface ImprovedRecipe {
  name: string;
  steps: string[];
  otherIngredients: string[];
  changes: string[];
  remainingIssues: string[];
}

export type Role = "user" | "admin";

/** Angemeldetes Konto. */
export interface Account {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  provider: "apple" | "google" | "dev" | "password";
  createdAt: string;
}

/** Eintrag im Nutzerverzeichnis (ohne E-Mail). */
export interface DirectoryUser {
  id: string;
  name: string;
  role: Role;
  createdAt: string;
  photos: number;
  recipes: number;
}

/** Ansicht für Admins. */
export interface AdminUser extends Account {
  blocked: boolean;
  lastLoginAt: string;
  photos: number;
  recipes: number;
}

export interface FlagSummary {
  recipeId: string;
  count: number;
  reasons: Partial<Record<FlagReason, number>>;
  notes: string[];
  lastAt: string;
}

export type { RecipeOverride, RecipePatch } from "../../../server/src/admin/recipePatch";

export interface Settings {
  language: UILanguage;
  region: Region;
  displayName: string;
  kcalPerPersonPerDay: number;
  people: number;
  days: number;
  mealTypes: MealType[];
  diet: Diet;
  allergens: Allergen[];
  excludeIngredients: string[];
  maxCookMinutes: number;
  preferences: string;
  /** Fragebogen zu Essgewohnheiten beantwortet. */
  onboarded: boolean;
  rules: FoodRule[];
  goal: Goal;
  /** Körperdaten für den Kalorienbedarf; null = Kalorien selbst festgelegt. */
  body: Body | null;
  cuisines: Cuisine[];
  budget: Budget;
  variety: Variety;
  /** Darstellung unter 👤 Profil: hell, dunkel oder wie das Gerät (lib/theme.ts). */
  theme: ThemePreference;
  /**
   * Reste einplanen (Backlog V5.3 Teil 4, bei den Essgewohnheiten; Standard aus): Der Planer kocht passende Abendessen
   * doppelt für das Mittagessen am nächsten Tag (`PlanRequest.planLeftovers`).
   */
  planLeftovers: boolean;
  /**
   * Läden mit eigener Reihenfolge der Bereiche für die Einkaufsliste (Backlog V5.4, lib/shopOrder.ts); leer = die
   * Standardreihenfolge. Die erste Änderung der Reihenfolge legt den ersten Laden an.
   */
  shops: Shop[];
  /** Der gewählte Laden (Kennung aus `shops`); fehlt er, gilt der erste. */
  shopId: string;
  /** Wasser trinken (Backlog V5.5, lib/water.ts): so viele ml kommen mit einem Tipp dazu (Standard 250). */
  waterGlassMl: number;
  /** Tagesziel fürs Trinken in ml (Standard 2000), im Profil änderbar. */
  waterGoalMl: number;
  /** Einheit fürs Körpergewicht (Backlog V5.6, lib/weight.ts): kg oder lb; gespeichert wird immer in kg. */
  weightUnit: WeightUnit;
}
