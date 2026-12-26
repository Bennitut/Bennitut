/** Nährwerte, jeweils bezogen auf die angegebene Menge. */
export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export type Unit = "g" | "ml" | "stk";

/** Sprachen mit fertiger Übersetzung. Weitere Sprachen fallen auf Englisch zurück. */
export const LANGUAGES = ["de", "en", "fr", "it", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * Text in mehreren Sprachen. `de` ist Pflicht; "de-AT" und "de-CH" enthalten
 * regionale Begriffe (z. B. Erdäpfel, Rüebli), wo sie sich vom Bundesdeutschen unterscheiden.
 */
export type LocalizedText = { de: string } & Partial<Record<Language | "de-AT" | "de-CH", string>>;

export type IngredientCategory =
  | "obst"
  | "gemuese"
  | "getreide"
  | "huelsenfruechte"
  | "milch_ei"
  | "fleisch"
  | "fisch"
  | "pflanzlich"
  | "nuesse_samen"
  | "vorrat";

/** Herkunft einer Zutat: bestimmt, für welche Ernährungsform sie geeignet ist. */
export type IngredientDiet = "vegan" | "vegetarisch" | "fisch" | "fleisch";
export type Diet = "alles" | "pescetarisch" | "vegetarisch" | "vegan";

/** Die wichtigsten der 14 EU-Hauptallergene. */
export const ALLERGENS = ["gluten", "laktose", "ei", "nuesse", "erdnuss", "soja", "fisch", "krebstiere", "sellerie", "sesam"] as const;
export type Allergen = (typeof ALLERGENS)[number];

export interface Ingredient {
  id: string;
  name: LocalizedText;
  category: IngredientCategory;
  unit: Unit;
  /** Nährwerte pro 100 g / 100 ml bzw. pro Stück. */
  nutrients: Nutrients;
  /** Kleinste kaufbare Packungsgröße in `unit`. */
  packSize: number;
  /** Richtpreis pro Packung in Euro (Deutschland). */
  packPrice: number;
  /** Haltbarkeit nach dem Einkauf in Tagen. */
  shelfLifeDays: number;
  /** Haltbarkeit nach dem Öffnen, falls kürzer (Dosen, Kokosmilch …). */
  openedShelfLifeDays?: number;
  diet: IngredientDiet;
  allergens: Allergen[];
  /** Schweinefleisch oder daraus hergestellt (für halal/koscher). */
  pork?: boolean;
}

export interface RecipeIngredient {
  ingredientId: string;
  /** Menge pro Portion in der Einheit der Zutat. */
  amount: number;
}

export type MealType = "breakfast" | "lunch" | "dinner";

export interface RecipeText {
  name: string;
  steps?: string[];
  /** Zutaten außerhalb des Katalogs, z. B. Gewürze („1 TL Kreuzkümmel“). */
  otherIngredients?: string[];
}

/** Küchenrichtung eines Rezepts; steht in `tags` und dient für Vorlieben im Plan. */
export const CUISINES = ["dach", "italienisch", "mediterran", "orientalisch", "indisch", "asiatisch", "mexikanisch", "international"] as const;
export type Cuisine = (typeof CUISINES)[number];

/** Religiöse Speiseregeln, die der Planer berücksichtigt. */
export const FOOD_RULES = ["halal", "koscher"] as const;
export type FoodRule = (typeof FOOD_RULES)[number];

export interface RecipeVideo {
  platform: "youtube" | "tiktok" | "instagram" | "web";
  url: string;
  title?: string;
  author?: string;
  /**
   * Sprache des Videos ("de", "en", "fr", "it", "es"); haben die Katalogvideos (recipeVideos.ts). Die App zeigt sie nur
   * in dieser Sprache. Ohne Angabe (Originalbeitrag eines Imports, selbst eingetragene Links) erscheint das Video immer.
   */
  language?: string;
}

export interface RecipeMedia {
  /** Foto des Gerichts: URL, Pfad im Bildspeicher des Servers („/api/images/…“) oder data-URI (eigenes Foto). */
  image?: {
    uri: string;
    credit?: string;
    /** Seite mit Urheber und Lizenz. */
    source?: string;
    /**
     * Nur in der App, bei einem eigenen Foto (data-URI): Pfad, unter dem dasselbe Foto im Bildspeicher des Kontos liegt
     * (app/src/lib/dataSync.ts). Die App schickt beim Abgleich den Pfad statt des Fotos und zeigt weiter ihre data-URI –
     * auch ohne Verbindung. Geht nie an andere (beim Teilen entfernt).
     */
    server?: string;
  };
  videos?: RecipeVideo[];
}

export type RecipeSource =
  | { kind: "katalog" }
  | { kind: "eigen" }
  | { kind: "ki" }
  | { kind: "import"; url?: string; platform?: "instagram" | "tiktok" | "youtube" | "video" }
  | { kind: "community"; communityId: string; author: string };

export interface Recipe {
  id: string;
  /** Sprache von `name`, `steps` und `otherIngredients`. */
  language: string;
  name: string;
  steps: string[];
  otherIngredients: string[];
  /** Übersetzungen, z. B. von Claude erzeugt. */
  translations?: Partial<Record<string, RecipeText>>;
  mealTypes: MealType[];
  ingredients: RecipeIngredient[];
  cookMinutes: number;
  tags: string[];
  source: RecipeSource;
  media?: RecipeMedia;
}

export interface PantryItem {
  ingredientId: string;
  amount: number;
}

export interface LockedMeal {
  day: number;
  mealType: MealType;
  recipeId: string;
  /**
   * Was das Gericht aus Vorrat nimmt, den der Plan nicht kennt (`PlannedMeal.fromStock`): Der Planer kauft dafür nichts
   * ein. Nur, wenn er mit dem Vorrat des Plans rechnet – mit dem Vorrat von heute kennt er ihn schon.
   */
  fromStock?: PantryItem[];
  /**
   * Doppelt gekocht (Backlog V5.3, `PlannedMeal.leftovers`): Das Gericht kocht für Reste an diesem späteren Platz mit
   * (Tag wie `day`). Gilt nur als Paar mit fixierten Resten dort, die mit `leftoverOf` zurückzeigen (planner/leftovers.ts
   * `leftoverPairs`); sonst plant der Planer beide wie eigene Gerichte.
   */
  leftovers?: { day: number; mealType: MealType };
  /**
   * Reste (Backlog V5.3, `PlannedMeal.leftoverOf`) des fixierten Gerichts an diesem Platz (Tag wie `day`): kaufen nichts ein.
   * Liegt der Tag vor dem Plan (< 0, V5.3 Teil 5 – etwa gestern doppelt gekocht, und „Neu planen“ beginnt heute), steht
   * das Gericht nicht im Plan: `portions` sagt dann, wie viele Portionen es für die Reste gekocht hat; ohne die Angabe,
   * bzw. wenn die Reste nicht dorthin passen, sind sie ein eigenes Gericht.
   */
  leftoverOf?: { day: number; mealType: MealType; portions?: number };
}

export interface PlanRequest {
  days: number;
  people: number;
  kcalPerPersonPerDay: number;
  mealTypes: MealType[];
  /** Vorräte, die zuerst aufgebraucht werden sollen. */
  pantry: PantryItem[];
  diet: Diet;
  /** Allergene, die kein Rezept enthalten darf. */
  allergens: Allergen[];
  /** Zutaten, die man nicht mag. */
  excludeIngredients: string[];
  /** Nur Rezepte mit höchstens so viel Zubereitungszeit (0 = egal). */
  maxCookMinutes: number;
  /** Lieblingsrezepte, die bevorzugt eingeplant werden. */
  favoriteRecipeIds: string[];
  /**
   * Vom Nutzer festgelegte Gerichte; der Planer plant den Rest drumherum. Auch Mahlzeiten, die `mealTypes` nicht nennt
   * (im Tagesdialog hinzugefügt): Sie kommen an ihrem Tag dazu und zählen nicht zum Kalorienziel des Tages.
   */
  locked: LockedMeal[];
  /**
   * Plätze, die jemand im Tagesdialog entfernt hat („Tag:Mahlzeit“, Tag wie bei `locked`): Dort plant der Planer nichts,
   * und die übrigen Gerichte des Tages bekommen dafür keine größeren Portionen.
   */
  skipped?: string[];
  /**
   * Personen je Platz („Tag:Mahlzeit“, Tag wie bei `locked`), wo sie von `people` abweichen – Gäste (Backlog V4.3): Das
   * Gericht dort ist für so viele Personen, jede bekommt dieselbe Portion wie bei den übrigen Gerichten des Tages.
   */
  slotPeople?: Record<string, number>;
  /** Gleiches Rezept höchstens so oft im Plan. */
  maxRepeats: number;
  /** Religiöse Speiseregeln (z. B. kein Schweinefleisch). */
  rules?: FoodRule[];
  /** Bevorzugte Küchen (Rezept-Tags), werden öfter eingeplant. */
  preferredTags?: string[];
  /** Wie stark der Preis zählt: 0 = egal, 1 = normal, 3 = sparsam. */
  priceFocus?: number;
  /** Eiweißreiche Gerichte bevorzugen (z. B. Muskelaufbau). */
  proteinFocus?: boolean;
  /**
   * Reste einplanen (Backlog V5.3 Teil 4): Freie Abendessen kochen doppelt für das freie Mittagessen am nächsten Tag
   * derselben Woche, wenn ihr Rezept auch zum Mittagessen passt – dort stehen dann seine Reste wie bei einem fixierten
   * Paar (`PlannedMeal.leftovers` bzw. `leftoverOf`, beide ohne 🔒). Fixierte und entfernte Plätze bleiben, wie sie sind.
   */
  planLeftovers?: boolean;
  /** Rezepte, die kürzlich dran waren und seltener vorkommen sollen. */
  recentRecipeIds?: string[];
  /** Durchschnittliche Bewertung (1–5 Sterne) je Rezept; gut bewertete werden öfter eingeplant. */
  recipeRatings?: Record<string, number>;
  /** Rechenaufwand der Suche (1 = Standard); kleiner ist schneller, z. B. auf dem Handy. */
  effort?: number;
  seed?: number;
}

export interface PlannedMeal {
  day: number;
  mealType: MealType;
  recipeId: string;
  recipeName: string;
  portions: number;
  nutrientsPerPortion: Nutrients;
  locked: boolean;
  /** Resteverwertung: zusätzliche Mengen, damit angebrochene Packungen leer werden. */
  extras: { ingredientId: string; unit: Unit; amount: number }[];
  /**
   * Vorrat, den der Plan nicht kennt (Backlog V5.2 Teil 3b): Was erst nach dem Planen in den Vorrat kam (von Hand, über
   * den Kassenbon, Reste eines früheren Plans) und das Gericht beim Einplanen daraus nimmt – je Zutat höchstens, was es
   * braucht. Die Einkaufsliste kauft dafür nichts ein, auch nach späteren Änderungen und beim Neuplanen um das Gericht
   * herum (es ist fixiert). Fehlt bei allen anderen Gerichten.
   */
  fromStock?: PantryItem[];
  /**
   * Doppelt gekocht (Backlog V5.3): Das Gericht wird zugleich für einen späteren Platz gekocht, an dem es als Reste steht
   * (`leftoverOf`) – Tag wie `day`, `portions` die Portionen dort. Eingekauft, gekocht und aus dem Vorrat genommen wird
   * beides hier (in der App lib/leftovers.ts `cookedPortions`). Fehlt bei allen anderen Gerichten.
   */
  leftovers?: { day: number; mealType: MealType; portions: number };
  /**
   * Reste (Backlog V5.3): Das Gericht ist der Rest des Gerichts an diesem Platz (Tag wie `day`), das dafür mitkocht
   * (`leftovers`). Es kauft nichts ein und nimmt nichts aus dem Vorrat; gegessen wird es wie jedes andere Gericht. Liegt
   * der Tag vor dem Plan (< 0, V5.3 Teil 5), ist das Gericht schon gekocht und steht nicht im Plan; `portions` sind dann
   * genau die, die es für die Reste gekocht hat.
   */
  leftoverOf?: { day: number; mealType: MealType };
}

export interface ShoppingItem {
  ingredientId: string;
  unit: Unit;
  needed: number;
  fromPantry: number;
  packs: number;
  packSize: number;
  /** Richtpreis in Euro; die App rechnet in die Landeswährung um. */
  price: number;
  /** Menge, die nach dem Plan übrig bleibt. */
  leftover: number;
  /** Rest hält über das Planende hinaus und wandert in den Vorrat für den nächsten Plan. */
  durable: boolean;
}

export interface SpoilageWarning {
  ingredientId: string;
  shelfLifeDays: number;
  day: number;
}

export interface MealPlan {
  meals: PlannedMeal[];
  shoppingList: ShoppingItem[];
  totalPrice: number;
  /** Anteil der gekauften verderblichen Menge, der übrig bleibt (0 = keine Reste). */
  wasteRatio: number;
  /** Vorräte, die der Plan nicht aufbraucht. */
  unusedPantry: PantryItem[];
  dailyKcalPerPerson: number[];
  /** Zutaten, die nach Ablauf der Haltbarkeit eingeplant wurden. */
  spoilageWarnings: SpoilageWarning[];
}

export interface WeekPlan extends MealPlan {
  /** Erster Tag dieser Woche im Monatsplan (0 = Starttag). */
  startDay: number;
  days: number;
  /** Was nach dieser Woche voraussichtlich im Vorrat bleibt (Startvorrat der nächsten Woche). */
  endPantry: PantryItem[];
  /**
   * Für so viele Personen ist die Woche geplant (`PlanRequest.people`); Plätze mit Gästen stehen in
   * `MonthPlan.slotPeople`. Wochen können verschieden sein, wenn sich die Zahl im Fragebogen ändert und nur ein Teil des
   * Monats neu geplant wird (Tauschen, „Rest der Woche neu berechnen“). Fehlt bei Plänen von vor dem 25.12.2026 – dann
   * gilt die Zahl aus den Einstellungen.
   */
  people?: number;
}

/** Ein Monat, geplant und eingekauft in Wochenblöcken, damit Frisches frisch bleibt. */
export interface MonthPlan {
  /** Datum des ersten Tages (YYYY-MM-DD). */
  startDate: string;
  weeks: WeekPlan[];
  /**
   * Mahlzeiten, die jemand an einem Tag entfernt hat („Tag:Mahlzeit“, Tag ab `startDate`; in der App
   * lib/dayEdit.ts). Fehlt, solange nichts entfernt ist.
   */
  skipped?: string[];
  /**
   * Mahlzeiten des Fragebogens, mit denen der Plan geplant wurde: Ein fixiertes Gericht einer anderen Mahlzeit ist im
   * Tagesdialog hinzugefügt und bleibt beim Neuplanen (in der App lib/replan.ts). Fehlt bei Plänen von vor dem 24.12.2026.
   */
  mealTypes?: MealType[];
  /**
   * Personen je Platz („Tag:Mahlzeit“, Tag ab `startDate`), wo sie von der Zahl ihrer Woche (`WeekPlan.people`, sonst
   * den Einstellungen) abweichen – Gäste (in der App lib/dayEdit.ts, Backlog V4.3): Die Portionen des Gerichts dort sind
   * für so viele Personen, die Kalorien je Person bleiben. Fehlt, solange es keine gibt.
   */
  slotPeople?: Record<string, number>;
}
