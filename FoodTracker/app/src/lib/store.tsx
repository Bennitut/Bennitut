import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { isUILanguage, regionFromCode } from "../i18n";
import {
  AI_CONSENT_VERSION,
  DEFAULT_AI_CONSENT,
  adoptAiConsent,
  aiConsentStatus,
  aiConsentToRecord,
  aiConsentVersion,
  answerAiConsent,
  fromServerAiConsent,
  readAiConsent,
  type AiConsent,
} from "./aiConsent";
import { recordConsent, switchOffConsent, unknownRoute, withdrawOnServer, type ConsentStatus } from "./consent";
import {
  ApiError,
  DEFAULT_SERVER,
  api,
  hasServer,
  serverReady,
  serverUrl,
  setAiConsent as setApiAiConsent,
  setAuthToken,
  setDeviceId,
  setServer as setApiServer,
} from "./api";
import { INGREDIENTS, RECIPES, applyOverrides } from "./catalog";
import { daysBetween } from "./dates";
import { applyDayEdit, type DayEdit, type DayEditRefusal, type DayEditResult } from "./dayEdit";
import { emptyDataSync, lastSynced, pendingChanges, readDataSync, sameKinds, syncData, syncedWith, trackChanges, userRecipeList, withPastDaysKept, type DataKind, type DataSync } from "./dataSync";
import { claimedAnything, needsDeviceClaim, type DeviceClaim } from "./deviceClaim";
import { randomDeviceId } from "./deviceId";
import {
  addEntry,
  addGlass,
  emptyDiary,
  heldBackByServer,
  loadDiary,
  pendingUploads,
  removeEntry,
  removeWeight,
  saveDiary,
  setWeight,
  syncDiary,
  undoGlass,
  type DiaryState,
} from "./diary";
import {
  DEFAULT_DIARY_BACKUP,
  DIARY_CONSENT_VERSION,
  afterConsentRequired,
  answerDiaryBackup,
  consentRequired,
  diaryBackupRenewal,
  diaryBackupStatus,
  forgetServerBackup,
  fromServerConsent,
  readDiaryBackup,
  recordDiaryConsent,
  removeServerBackup,
  showDiaryQuestion,
  switchOffDiaryBackup,
  type DiaryBackup,
  type DiaryBackupStatus,
  type SwitchOffResult,
} from "./diaryBackup";
import { DEFAULT_HISTORY_RANGE, importDiaryJson, readHistoryRange, type HistoryRange, type ImportResult } from "./history";
import { addToPantry, consumeMeal, migrateStock, newId, nowTime, setPantryAmount, today, type StockItem } from "./pantry";
import { nextPhotoQuotaNotice, type PhotoQuotaNotice } from "./photoSpace";
import { keepPastDays, loadPlanHistory, savePlanHistory, type PlanHistory } from "./planHistory";
import { readKcalDismissal, type KcalDismissal } from "./profile";
import { DEFAULT_REMINDERS, readReminders, type ReminderSettings } from "./reminders";
import { withStoredTexts } from "./recipeText";
import { carryEaten, mealKey } from "./replan";
import { loadSession, sessionFor, sessionWriter, type Session } from "./session";
import {
  SERVER_KEY,
  deviceIdFor,
  effectiveServer,
  emptyServerSetting,
  knownDeviceId,
  readServerSetting,
  serverKey,
  withCustom,
  type ServerAddress,
  type ServerSetting,
} from "./serverAddress";
import { resolveImage, resolveImageUri } from "./serverImages";
import { RECIPE_PHOTO_FILES } from "./recipePhotoFiles";
import { withPhotoFile, type ShownImage } from "./recipePhotos";
import { DIRECTORY_CONSENT_VERSION, directoryStatus, fromServerDirectory, type DirectoryConsent, type DirectoryStatus } from "./directoryConsent";
import { sessionStore } from "./sessionStore";
import { checkedToBook, deliveryToBook } from "./shopping";
import { addMissing, bookExtras, readShoppingExtras, removeExtra, toggleExtra, type ShoppingExtra } from "./shoppingExtras";
import { shopOrder, withShopOrder, type Category, type ShopSettings } from "./shopOrder";
import {
  DEFAULT_SYNC_CONSENT,
  SYNC_CONSENT_VERSION,
  afterSyncConsentRequired,
  answerSyncConsent,
  forgetSyncMarks,
  fromServerSyncConsent,
  readSyncConsent,
  removeServerSync,
  showSyncQuestion,
  syncConsentStatus,
  type SyncConsent,
  type SyncConsentStatus,
} from "./syncConsent";
import type {
  DiaryEntry,
  Ingredient,
  MealEntry,
  MonthPlan,
  MyPhoto,
  Order,
  PantryItem,
  PlannedMeal,
  RatingSummary,
  Recipe,
  RecipeOverride,
  RecipePhoto,
  RecipeText,
  Settings,
} from "./types";
import { DEFAULT_GLASS_ML, DEFAULT_WATER_GOAL_ML, isMeal } from "./water";
import { defaultWeightUnit } from "./weight";

/**
 * Zustand der App unter einem Schlüssel. Das Tagebuch gehört nicht dazu: Es liegt unter eigenen Schlüsseln
 * (lib/diary.ts), damit es auch gespeichert wird, wenn Fotos und importierte Rezepte den Speicher füllen, und damit
 * kein neuer Plan, Fragebogen oder Neustart des übrigen Zustands Einträge löschen kann. Ebenso der Verlauf vergangener
 * Plan-Tage (`planHistory`, lib/planHistory.ts): Er gehört zum Zustand, wird aber unter eigenen Schlüsseln gespeichert.
 */
interface PersistedState {
  deviceId: string;
  /** Lagerbestand in der Küche, je Einkauf ein Posten. */
  pantry: StockItem[];
  plan: MonthPlan | null;
  /**
   * Vergangene Tage früherer Pläne – was geplant war und ob es gegessen wurde. Kommt bei jeder Änderung an Plan oder
   * Gegessenem dazu (`keepPastDays`), nichts daraus wird automatisch gelöscht.
   */
  planHistory: PlanHistory;
  /** Rezepte, die nur im aktuellen Plan vorkommen (z. B. KI-Vorschläge). */
  planRecipes: Recipe[];
  /** Gegessene Mahlzeiten im aktuellen Plan als "Tag:Mahlzeit". */
  eatenMeals: string[];
  /** Abgehakte Einträge der Einkaufsliste ("Woche:Zutat"), gelten für den aktuellen Plan. */
  shoppingChecked: string[];
  /**
   * Einträge der Einkaufsliste ("Woche:Zutat"), die schon im Vorrat gebucht sind – über „Abgehaktes in den Vorrat“ oder
   * eine gelieferte Bestellung. Gelten für den aktuellen Plan; so kommt nichts doppelt in den Vorrat.
   */
  shoppingBooked: string[];
  /**
   * Zeilen „Zusätzlich“ der Einkaufsliste (lib/shoppingExtras.ts, V5.2 Teil 4): Fehlendes aus „Was kann ich kochen?“,
   * unabhängig vom Plan – bleiben bei einem neuen Plan und gehen über „Abgehaktes in den Vorrat“ in den Vorrat.
   */
  shoppingExtras: ShoppingExtra[];
  orders: Order[];
  /** Eigene und importierte Rezepte. */
  myRecipes: Recipe[];
  favoriteIds: string[];
  /** Kopien favorisierter Community-Rezepte, damit sie offline und im Plan verfügbar sind. */
  savedRecipes: Recipe[];
  /** Eigene Rezepte, die in der Community geteilt sind: Rezept-ID → Community-ID. */
  shared: Record<string, string>;
  /** Von Claude übersetzte Rezepttexte: Rezept-ID → Sprache → Text. */
  translations: Record<string, Record<string, RecipeText>>;
  /** Mit Claude verbesserte Rezepttexte: Rezept-ID → Sprache → Text; ersetzen den Originaltext. */
  textOverrides: Record<string, Record<string, RecipeText>>;
  /** Rezepte, die von diesem Gerät gemeldet wurden. */
  flaggedIds: string[];
  /** Eigene Rezeptfotos (privat oder zusätzlich öffentlich in der Galerie), mit Konto auf allen Geräten (lib/dataSync.ts). */
  myPhotos: MyPhoto[];
  /** Zuletzt geladene Bewertungen aller Rezepte (für Planung und Anzeige, auch offline). */
  ratings: Record<string, RatingSummary>;
  /** Änderungen der Admins an Katalogrezepten (zuletzt geladener Stand, gilt auch offline). */
  catalogOverrides: Record<string, RecipeOverride>;
  /**
   * Konto, in das die Daten dieses Geräts auf dem Server zuletzt übernommen wurden (lib/deviceClaim.ts); null =
   * abgemeldet bzw. noch nicht übernommen.
   */
  claimedFor: string | null;
  /**
   * Antwort auf die Frage nach den KI-Funktionen (lib/aiConsent.ts): noch nicht gefragt, „Einverstanden“ mit der Fassung
   * der Einwilligung oder widerrufen – je Besitzer (Konto bzw. Geräte-Kennung), kein Abgleich; mit Konto gilt die
   * Einwilligung des Kontos (GET /api/consents).
   */
  aiConsent: AiConsent;
  /** Zeitraum der Ernährungshistorie im Profil (lib/history.ts) – merkt sich nur dieses Gerät, kein Abgleich. */
  historyRange: HistoryRange;
  /**
   * „Nein, danke“ beim Vorschlag fürs Kalorienziel (Backlog V5.6 Teil 3b, lib/profile.ts): beide Gewichte beim
   * Ablehnen – merkt sich nur dieses Gerät, kein Abgleich (das Gewicht aus dem Tagebuch geht nur mit Konto und der
   * Einwilligung in die Sicherung auf den Server). null = nicht abgelehnt.
   */
  kcalDismissal: KcalDismissal | null;
  /**
   * Erinnerungen (Backlog V5.7, lib/reminders.ts): was eingeschaltet ist und zu welcher Uhrzeit – merkt sich nur dieses
   * Gerät, kein Abgleich (Benachrichtigungen erlaubt man je Gerät). Standard: alles aus.
   */
  reminders: ReminderSettings;
  /**
   * Antwort auf die Frage nach der Sicherung des Tagebuchs auf dem Server (lib/diaryBackup.ts): noch nicht gefragt,
   * „Ja, sichern“ mit der Fassung der Einwilligung oder aus – je Besitzer (Konto bzw. Geräte-Kennung), kein Abgleich;
   * mit Konto gilt die Einwilligung des Kontos (GET /api/consents).
   */
  diaryBackup: DiaryBackup;
  /**
   * Antwort auf die Frage nach dem Abgleich mit dem Konto (lib/syncConsent.ts): noch nicht gefragt, „Ja, abgleichen“ mit
   * der Fassung der Einwilligung oder aus – je Konto, kein Abgleich; es gilt die Einwilligung des Kontos (GET
   * /api/consents). Ohne Ja gleicht `dataSync` nichts ab.
   */
  syncConsent: SyncConsent;
  settings: Settings;
  /**
   * Abgleich von Einstellungen, Plan mit Einkaufsliste, Vorrat, eigenen Rezepten, Favoriten, Rezepttexten, eigenen
   * Fotos und dem Verlauf der Plan-Tage mit dem Konto (lib/dataSync.ts): Zeitpunkt jeder Änderung, was noch hoch muss,
   * letzter Abgleich. Steht hier, damit er immer zusammen mit diesen Daten gespeichert wird.
   */
  dataSync: DataSync;
}

/** Fest eingebauter Katalog – funktioniert auch ohne Verbindung zum Server. */
const baseCatalog = { ingredients: INGREDIENTS, recipes: RECIPES };

const STORAGE_KEY = "foodtracker/state/v2";
const LEGACY_STORAGE_KEY = "foodtracker/state/v1";

function defaultSettings(): Settings {
  const locale = getLocales()[0];
  return {
    language: isUILanguage(locale?.languageCode) ? locale.languageCode : "en",
    region: regionFromCode(locale?.regionCode),
    displayName: "",
    kcalPerPersonPerDay: 2000,
    people: 1,
    days: 7,
    mealTypes: ["breakfast", "lunch", "dinner"],
    diet: "alles",
    allergens: [],
    excludeIngredients: [],
    maxCookMinutes: 0,
    preferences: "",
    onboarded: false,
    rules: [],
    goal: "halten",
    body: null,
    cuisines: [],
    budget: "normal",
    variety: "normal",
    theme: "auto",
    planLeftovers: false,
    shops: [],
    shopId: "",
    waterGlassMl: DEFAULT_GLASS_ML,
    waterGoalMl: DEFAULT_WATER_GOAL_ML,
    // Pfund nur, wo man das Körpergewicht so angibt (V5.6, lib/weight.ts) – die Regionen der App kennen die USA nicht.
    weightUnit: defaultWeightUnit(locale?.regionCode),
  };
}

function initialState(): PersistedState {
  return {
    deviceId: randomDeviceId(),
    pantry: [],
    plan: null,
    planHistory: {},
    planRecipes: [],
    eatenMeals: [],
    shoppingChecked: [],
    shoppingBooked: [],
    shoppingExtras: [],
    orders: [],
    myRecipes: [],
    favoriteIds: [],
    savedRecipes: [],
    shared: {},
    translations: {},
    textOverrides: {},
    flaggedIds: [],
    myPhotos: [],
    ratings: {},
    catalogOverrides: {},
    claimedFor: null,
    aiConsent: DEFAULT_AI_CONSENT,
    historyRange: DEFAULT_HISTORY_RANGE,
    kcalDismissal: null,
    reminders: DEFAULT_REMINDERS,
    diaryBackup: DEFAULT_DIARY_BACKUP,
    syncConsent: DEFAULT_SYNC_CONSENT,
    settings: defaultSettings(),
    dataSync: emptyDataSync(),
  };
}

/** Unlesbaren Inhalt beiseitelegen, bevor er überschrieben wird. */
const keepCorrupt = (key: string, raw: string) => AsyncStorage.setItem(`${key}/kaputt-${Date.now()}`, raw).catch(() => {});

/**
 * Lädt den gespeicherten Zustand; aus Version 1 wird der Vorrat übernommen. `legacyDiary`: Tagebuch vom alten
 * Speicherort (bis November 2026 lag es hier mit drin) – lib/diary.ts übernimmt es in den eigenen Speicher.
 * `legacyAuth`: Anmeldung vom alten Speicherort – lib/session.ts übernimmt sie in den sicheren Speicher.
 */
async function loadState(): Promise<{ state: PersistedState; legacyDiary: unknown; legacyAuth?: unknown }> {
  const base = initialState();
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (raw) {
    let parsed: (Partial<PersistedState> & { catalog?: unknown; diary?: unknown; auth?: unknown }) | null = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      await keepCorrupt(STORAGE_KEY, raw);
    }
    if (!parsed) return { state: base, legacyDiary: undefined };
    // Ältere Versionen speicherten auch den Katalog (kommt jetzt immer aus der App) und die Anmeldung (jetzt in
    // lib/session.ts, auf dem Handy verschlüsselt).
    const { catalog: _oldCatalog, diary: legacyDiary, auth: legacyAuth, ...saved } = parsed;
    // Pläne aus Versionen vor dem Monatsplan werden verworfen (das Tagebuch bleibt).
    const plan = saved.plan && "weeks" in saved.plan ? saved.plan : null;
    const state: PersistedState = {
      ...base,
      ...saved,
      plan,
      // Steht unter eigenen Schlüsseln und wird danach geladen (lib/planHistory.ts).
      planHistory: base.planHistory,
      eatenMeals: plan ? (saved.eatenMeals ?? []).filter((e): e is string => typeof e === "string") : [],
      shoppingChecked: plan ? (saved.shoppingChecked ?? []).filter((e): e is string => typeof e === "string") : [],
      shoppingBooked: plan ? (saved.shoppingBooked ?? []).filter((e): e is string => typeof e === "string") : [],
      shoppingExtras: readShoppingExtras(saved.shoppingExtras),
      pantry: migrateStock(saved.pantry ?? []),
      aiConsent: readAiConsent(saved.aiConsent),
      historyRange: readHistoryRange(saved.historyRange),
      kcalDismissal: readKcalDismissal(saved.kcalDismissal),
      reminders: readReminders(saved.reminders),
      diaryBackup: readDiaryBackup(saved.diaryBackup),
      syncConsent: readSyncConsent(saved.syncConsent),
      settings: { ...base.settings, ...saved.settings },
      dataSync: base.dataSync,
    };
    // Ohne Abgleich-Stand (Daten von vor dem Abgleich): alles mit dem Zeitpunkt 0, siehe lib/dataSync.ts.
    return { state: { ...state, dataSync: readDataSync(saved.dataSync, state) }, legacyDiary, legacyAuth };
  }
  const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
  if (!legacy) return { state: base, legacyDiary: undefined };
  let old: { diary?: unknown; pantry?: PantryItem[]; settings?: Partial<Settings> };
  try {
    old = JSON.parse(legacy);
  } catch {
    return { state: base, legacyDiary: undefined };
  }
  const state: PersistedState = {
    ...base,
    pantry: migrateStock(old.pantry ?? []),
    settings: {
      ...base.settings,
      kcalPerPersonPerDay: old.settings?.kcalPerPersonPerDay ?? base.settings.kcalPerPersonPerDay,
      people: old.settings?.people ?? base.settings.people,
      days: old.settings?.days ?? base.settings.days,
    },
  };
  return { state: { ...state, dataSync: readDataSync(undefined, state) }, legacyDiary: old.diary };
}

/**
 * Hinweis, wenn etwas nicht gespeichert werden konnte (Tagebuch: unlesbar bzw. Speichern gescheitert; Verlauf der
 * Plan-Tage: unlesbar oder Speichern gescheitert).
 */
export interface StorageIssues {
  diary: "unreadable" | "failed" | null;
  state: boolean;
  history: boolean;
}

/**
 * Sicherung des Tagebuchs auf dem Server: aus (kein Server), noch nicht gefragt (`unasked`), ausgeschaltet bzw. Nein
 * (`disabled`, lib/diaryBackup.ts), gleich, läuft, erledigt oder Server nicht erreichbar.
 */
export interface DiarySyncStatus {
  state: "off" | "unasked" | "disabled" | "waiting" | "syncing" | "synced" | "offline";
  pending: number;
  /**
   * Gläser Wasser, die der Server laut seiner letzten Antwort für diesen Besitzer nicht annimmt (ein älterer Server,
   * lib/diary.ts): Sie bleiben auf dem Gerät, bis er sie kennt – das Profil sagt es; `state` und `pending` gelten für
   * die übrigen. Ein wartendes Gewicht (V5.6: ohne Konto bzw. ohne Einwilligung in Fassung 2) zählt hier nicht.
   */
  waitingForServer: number;
  /**
   * Gewichte, die der Server laut seiner letzten Antwort für diesen Besitzer nicht annimmt (V5.6 Teil 3: ohne Konto
   * immer, mit Konto bei einem älteren Server) – für die Hinweise in der Karte „⚖️ Gewicht“ und unter 💾 Sicherung.
   */
  weightWaiting: number;
  /** Letzter erfolgreicher Abgleich (ISO). */
  at: string | null;
}

/**
 * Abgleich von Einstellungen, Plan, Vorrat, eigenen Rezepten, Favoriten, Rezepttexten und eigenen Fotos mit dem Konto:
 * aus (kein Server), nur auf dem Gerät (ohne Konto), mit Konto noch nicht gefragt (`unasked`) bzw. ausgeschaltet oder Nein
 * (`disabled`, lib/syncConsent.ts), gleich, läuft, erledigt oder Server nicht erreichbar.
 */
export interface DataSyncStatus {
  state: "off" | "local" | "unasked" | "disabled" | "waiting" | "syncing" | "synced" | "offline";
  pending: number;
  /** Letzter erfolgreicher Abgleich aller Arten (ISO) – ohne die, die der Server nicht kennt (`lacking`). */
  at: string | null;
  /**
   * Arten, die der Server nicht kennt (er ist älter als die App): Sie bleiben auf dem Gerät, bis er sie kennt; `state`
   * und `pending` gelten für die übrigen.
   */
  lacking: DataKind[];
}

interface Store extends PersistedState {
  ready: boolean;
  /** Angemeldetes Konto mit Sitzungstoken; null = anonym. Gespeichert über lib/session.ts. */
  auth: Session | null;
  /** Alle Mahlzeiten im Tagebuch (ohne Wasser, lib/water.ts), nach Tag und Uhrzeit sortiert. */
  diary: MealEntry[];
  /** Tagebuch samt Löschmarken (für den Export). */
  diaryState: DiaryState;
  /** Übernimmt eine Sicherung (JSON) ins Tagebuch, ohne Doppeltes. */
  importDiary: (text: string) => Omit<Extract<ImportResult, { ok: true }>, "state"> | Extract<ImportResult, { ok: false }>;
  /** Zeitraum der Ernährungshistorie wählen; das Gerät merkt ihn sich. */
  setHistoryRange: (range: HistoryRange) => void;
  /** „Nein, danke“ beim Vorschlag fürs Kalorienziel (lib/profile.ts); null = nicht abgelehnt. Nur auf diesem Gerät. */
  kcalDismissal: KcalDismissal | null;
  setKcalDismissal: (value: KcalDismissal | null) => void;
  /** Erinnerungen ein- und ausschalten bzw. Uhrzeiten ändern (lib/reminders.ts). Nur auf diesem Gerät. */
  setReminders: (reminders: ReminderSettings) => void;
  diarySync: DiarySyncStatus;
  /** Was für den angemeldeten Besitzer (Konto bzw. Gerät) bei der Sicherung gilt (lib/diaryBackup.ts). */
  backupStatus: DiaryBackupStatus;
  /** Die Frage nach der Sicherung auf „Heute“ zeigen (nach dem ersten Eintrag, mit Server, bis zur Antwort). */
  askDiaryBackup: boolean;
  /**
   * Die Frage kommt wieder, weil sich der Text geändert hat (lib/diaryBackup.ts, diaryBackupRenewal): Dieser Besitzer
   * hatte einer älteren Fassung zugestimmt – bis zur Antwort pausiert die Sicherung.
   */
  backupRenewal: boolean;
  /**
   * Antwort auf die Frage: „Ja, sichern“ weist die Einwilligung auf dem Server nach (PUT /api/consents/diary), dann
   * beginnt die Sicherung; „Nein“ merkt sich die Antwort und löscht eine Sicherung, die es schon geben kann (bisher
   * automatisch). „offline“ bzw. „failed“: nicht geklappt, die Frage bleibt.
   */
  answerDiaryBackup: (yes: boolean) => Promise<"done" | "offline" | "failed">;
  /**
   * „Sicherung ausschalten“ (DELETE /api/consents/diary): Widerruf – der Server löscht die Sicherung, auf dem Gerät
   * bleibt alles; mit Konto gilt das für alle Geräte des Kontos.
   */
  switchOffDiaryBackup: () => Promise<SwitchOffResult>;
  /** Einwilligungen beim Server nachfragen (GET /api/consents) – z. B. beim Öffnen des Profils. */
  refreshConsents: () => Promise<void>;
  /** Was für das angemeldete Konto beim Abgleich gilt (lib/syncConsent.ts); ohne Konto ohne Bedeutung. */
  syncStatus: SyncConsentStatus;
  /** Die Frage nach dem Abgleich zeigen (angemeldet, Gerät übernommen, Einwilligung des Kontos bekannt, bis zur Antwort). */
  askSyncConsent: boolean;
  /**
   * Antwort auf die Frage: „Ja, abgleichen“ weist die Einwilligung auf dem Server nach (PUT /api/consents/sync), dann
   * beginnt der Abgleich; „Nein“ merkt sich die Antwort für das Konto und löscht, was schon abgeglichen sein kann (bisher
   * ohne Frage). „offline“ bzw. „failed“: nicht geklappt, die Frage bleibt.
   */
  answerSyncConsent: (yes: boolean) => Promise<"done" | "offline" | "failed">;
  /**
   * „Abgleich ausschalten“ (DELETE /api/consents/sync): Widerruf – der Server löscht alles Abgeglichene samt Fotos, für
   * alle Geräte des Kontos; auf dem Gerät bleibt alles.
   */
  switchOffSync: () => Promise<SwitchOffResult>;
  /** Abgleich von Einstellungen, Plan, Vorrat, eigenen Rezepten, Favoriten, Rezepttexten und eigenen Fotos mit dem Konto. */
  dataSyncStatus: DataSyncStatus;
  /**
   * Platz für Fotos im Konto voll (lib/photoSpace.ts): Im letzten Abgleich mit Fotos hatte eines keinen Platz, es
   * bleibt auf dem Gerät; `limitBytes`: Grenze je Konto. null sonst, ohne Abgleich und für andere Konten.
   */
  photoQuota: PhotoQuotaNotice | null;
  /** Jetzt mit dem Server abgleichen – Tagebuch und alle Daten des Kontos (z. B. beim Öffnen des Profils). */
  refreshSync: () => void;
  /**
   * Die Daten des Kontos jetzt abgleichen und warten, bis es fertig ist (V5.8 Teil 4: vor dem Anlegen eines Haushalts,
   * dem Beitreten und dem Gehen, damit keine Änderung an Plan, Vorrat oder „Zusätzlich“ auf dem Gerät hängen bleibt).
   * Läuft schon ein Abgleich, erst auf ihn warten. Ohne Server bzw. ohne Abgleich für dieses Konto nichts zu tun.
   * Scheitert er, kommt sein Fehler zurück (etwa ohne Verbindung).
   */
  syncNow: () => Promise<void>;
  storageIssues: StorageIssues;
  catalog: typeof baseCatalog;
  /**
   * Anmelden (Konto und Token speichern) bzw. mit null abmelden. Nach „Konto löschen“ (`accountDeleted`) bleibt die
   * Sicherung des Tagebuchs aus, bis man sie wieder einschaltet – sonst ginge die Historie gleich wieder auf den Server.
   */
  setAuth: (auth: Session | null, options?: { accountDeleted?: boolean }) => void;
  /** Was nach der Anmeldung vom Gerät ins Konto übernommen wurde – nur wenn etwas dabei war, nur in dieser Sitzung. */
  deviceClaim: DeviceClaim | null;
  isAdmin: boolean;
  /** Lädt die Änderungen der Admins an Katalogrezepten neu. */
  refreshOverrides: () => Promise<void>;
  ingredients: Map<string, Ingredient>;
  /** Alle bekannten Rezepte: Katalog, eigene, gespeicherte Community-Rezepte und Plan-Rezepte. */
  recipes: Map<string, Recipe>;
  /** Rezepte, die der Server zusätzlich zum Katalog kennen muss. */
  userRecipes: Recipe[];
  addDiaryEntry: (entry: Omit<MealEntry, "id" | "date" | "time">) => void;
  removeDiaryEntry: (id: string) => void;
  /**
   * Ein Glas Wasser für heute mit so vielen ml (Karte auf „Heute“, V5.5 Teil 2): ein Eintrag im Tagebuch wie jede
   * Mahlzeit, gesichert und abgeglichen mit dem Tagebuch (lib/water.ts). Eine Menge außerhalb von 50 bis 2000 ml zählt nicht.
   */
  drinkWater: (ml: number) => void;
  /** „Rückgängig“: nimmt das zuletzt eingetragene Glas von heute zurück, auch eines von einem anderen Gerät. */
  undoWater: () => void;
  /**
   * Gewicht eines Tages eintragen oder ändern (Karte „Gewicht“ im Profil, V5.6 Teil 2): je Tag ein Wert, ein neuer ersetzt
   * ihn (lib/diary.ts, setWeight); gespeichert in kg, außerhalb von 20 bis 400 kg ändert sich nichts.
   */
  saveWeight: (date: string, kg: number) => void;
  /** Gewicht eines Tages löschen – mit Löschmarke, damit es beim Abgleich nicht zurückkommt. */
  deleteWeight: (date: string) => void;
  addPantryItems: (items: PantryItem[]) => void;
  /** Setzt die Gesamtmenge einer Zutat im Vorrat (0 = entfernen). */
  setPantryAmount: (ingredientId: string, amount: number) => void;
  setPlan: (plan: MonthPlan, extraRecipes: Recipe[]) => void;
  markMealEaten: (meal: PlannedMeal, title: string) => void;
  toggleShoppingItem: (key: string) => void;
  /**
   * Bucht die abgehakten, noch nicht gebuchten Zeilen einer Woche (ab 0; null ohne Plan) und die abgehakten Zeilen
   * „Zusätzlich“ als ganze Packungen in den Vorrat. Die Zeilen „Zusätzlich“ sind danach weg.
   */
  bookCheckedShopping: (week: number | null) => void;
  /** Was einem Rezept fehlt, als Zeilen „Zusätzlich“ auf die Einkaufsliste (lib/shoppingExtras.ts, nichts doppelt). */
  addMissingToShopping: (recipeId: string, missing: readonly { ingredientId: string; amount: number }[]) => void;
  /** Haken an einer Zeile „Zusätzlich“ an bzw. weg. */
  toggleShoppingExtra: (ingredientId: string) => void;
  /** Eine Zeile „Zusätzlich“ von der Einkaufsliste nehmen. */
  removeShoppingExtra: (ingredientId: string) => void;
  /**
   * Neue Reihenfolge der Bereiche im gewählten Laden (lib/shopOrder.ts, V5.4), berechnet aus der aktuellen – so geht bei
   * schnellen Tipps nichts verloren. Die erste Änderung legt den ersten Laden an; mit Konto abgeglichen.
   */
  changeShopOrder: (change: (order: Category[]) => Category[]) => void;
  /**
   * Läden ändern (lib/shopOrder.ts, V5.4 Teil 2: wählen, „＋ Laden“, umbenennen, löschen), berechnet aus den aktuellen
   * Einstellungen; liefert `change` dieselben Werte, ändert sich nichts. Mit Konto abgeglichen.
   */
  changeShops: (change: (settings: ShopSettings) => ShopSettings) => void;
  toggleLock: (meal: PlannedMeal) => void;
  /**
   * Ein Gericht eines Tages ersetzen, entfernen oder hinzufügen (Tagesdialog im Plan, lib/dayEdit.ts): Die anderen Tage
   * bleiben, die Einkaufsliste rechnet nach; mit Konto abgeglichen. null, wenn es geklappt hat, sonst der Grund.
   */
  editPlanDay: (edit: DayEdit) => DayEditRefusal | null;
  /** Nach dem Fragebogen soll der Plan-Tab gleich einen Plan erstellen. */
  pendingPlan: boolean;
  setPendingPlan: (pending: boolean) => void;
  saveOrder: (order: Order) => void;
  /** Neuer Stand einer Bestellung; ist sie gerade geliefert worden, kommt die Ware (ohne schon Gebuchtes) in den Vorrat. */
  receiveOrder: (order: Order, delivered: PantryItem[]) => void;
  updateSettings: (settings: Partial<Settings>) => void;
  saveRecipe: (recipe: Recipe) => void;
  deleteRecipe: (id: string) => void;
  setFavorite: (recipe: Recipe, favorite: boolean) => void;
  cacheTranslation: (recipeId: string, language: string, text: RecipeText) => void;
  setTextOverride: (recipeId: string, language: string, text: RecipeText | null) => void;
  markFlagged: (recipeId: string) => void;
  addMyPhoto: (photo: MyPhoto) => void;
  updateMyPhoto: (id: string, patch: Partial<MyPhoto>) => void;
  removeMyPhoto: (id: string) => void;
  setRating: (recipeId: string, rating: RatingSummary) => void;
  /** Bestbewertete öffentliche Fotos je Rezept (nicht gespeichert, wird beim Start geladen). */
  topPhotos: Record<string, RecipePhoto>;
  /** Lädt Bewertungen und Top-Fotos vom Server; ohne Verbindung bleibt der letzte Stand. */
  refreshFeedback: () => Promise<void>;
  /**
   * Anzeigefoto: eigenes Foto, sonst bestbewertetes Galeriefoto, sonst Katalogfoto – dieses aus der eigenen Datei
   * (`file`, lib/recipePhotos.ts) statt von Wikimedia oder Flickr. Anzeigen mit photoSource().
   */
  imageFor: (recipe: Recipe) => ShownImage | undefined;
  /** Durchschnittliche Sterne je Rezept mit mindestens einer Bewertung (für den Planer). */
  ratingAverages: () => Record<string, number>;
  setShared: (recipeId: string, communityId: string | null) => void;
  /** Was für den angemeldeten Besitzer (Konto bzw. Gerät) bei den KI-Funktionen gilt (lib/aiConsent.ts). */
  aiStatus: ConsentStatus;
  /**
   * „Einverstanden“ vor einer KI-Funktion: weist die Einwilligung auf dem Server nach (PUT /api/consents/ai, ein älterer
   * Server ohne Einwilligungen: nur auf dem Gerät) und gilt dann sofort für die nächste KI-Anfrage. „offline“ bzw.
   * „failed“: nicht geklappt, die App schickt nichts an die KI.
   */
  giveAiConsent: () => Promise<"done" | "offline" | "failed">;
  /**
   * „Erlaubnis widerrufen“ (DELETE /api/consents/ai): gilt sofort, mit Konto auch auf den anderen Geräten. Klappt es
   * nicht, bleibt die Erlaubnis (sonst brächte der nächste Blick auf den Server sie zurück).
   */
  switchOffAi: () => Promise<SwitchOffResult>;
  /**
   * Steht das angemeldete Konto im Nutzerverzeichnis (lib/directoryConsent.ts)? Laut der letzten Antwort des Servers;
   * „unknown“ ohne Konto und bis GET /api/consents für das Konto beantwortet ist.
   */
  directoryStatus: DirectoryStatus;
  /** „Im Nutzerverzeichnis zeigen“ an bzw. aus (PUT bzw. DELETE /api/consents/directory); wirft, wenn es nicht klappt. */
  setDirectoryListing: (on: boolean) => Promise<void>;
  /** Server, mit dem die App spricht (lib/serverAddress.ts), und die Standard-Adresse ohne Eintrag. */
  server: ServerAddress;
  defaultServer: ServerAddress;
  /**
   * Andere Adresse verwenden (null = Standard). Meldet beim bisherigen Server ab – das Token gehört ihm; Tagebuch, Plan,
   * Vorrat und Rezepte bleiben auf dem Gerät und gleichen sich mit dem neuen Server ab (bei einer anderen Datenbank von
   * vorn, lib/diary.ts). Ein anderer Server bekommt eine eigene Geräte-ID.
   */
  setServer: (custom: string | null) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(initialState);
  const [session, setSession] = useState<Session | null>(null);
  const writeSession = useRef<((session: Session | null) => Promise<void>) | null>(null);
  const [diary, setDiary] = useState<DiaryState>(emptyDiary);
  const [ready, setReady] = useState(false);
  const [pendingPlan, setPendingPlan] = useState(false);
  const [topPhotos, setTopPhotos] = useState<Record<string, RecipePhoto>>({});
  const [storageIssues, setStorageIssues] = useState<StorageIssues>({ diary: null, state: false, history: false });
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "offline">("idle");
  const [syncRequest, setSyncRequest] = useState(0);
  const [dataSyncState, setDataSyncState] = useState<"idle" | "syncing" | "offline">("idle");
  const [dataSyncRequest, setDataSyncRequest] = useState(0);
  /**
   * Arten des Abgleichs, die der Server in dieser Sitzung nicht kennt (älter als die App, lib/dataSync.ts): Bei ihnen
   * wartet die App, statt es nach jedem Abgleich sofort wieder zu versuchen. Neu gefragt wird beim nächsten Start, beim
   * Öffnen des Profils, beim Zurückkehren in die App und mit einem anderen Server.
   */
  const [serverLacks, setServerLacks] = useState<DataKind[]>([]);
  /**
   * Hinweis „Platz für Fotos voll“ (lib/photoSpace.ts): seit einem Abgleich, in dem ein Foto im Konto keinen Platz
   * hatte, bis ein neues Foto wieder Platz hat – für diese Sitzung und nur für das Konto, bei dem es passiert ist.
   */
  const [photoQuotaNotice, setPhotoQuotaNotice] = useState<PhotoQuotaNotice | null>(null);
  const [deviceClaim, setDeviceClaim] = useState<DeviceClaim | null>(null);
  /**
   * Besitzer, für den GET /api/consents in dieser Sitzung beantwortet ist (bzw. ein älterer Server keine Einwilligungen
   * kennt) – erst dann fragt die App nach dem Abgleich (lib/syncConsent.ts, showSyncQuestion).
   */
  const [consentsFor, setConsentsFor] = useState<string | null>(null);
  /** Was der Server zuletzt zum Eintrag des Kontos im Nutzerverzeichnis gesagt hat – nur im Speicher (lib/directoryConsent.ts). */
  const [directoryConsent, setDirectoryConsent] = useState<DirectoryConsent | null>(null);
  /**
   * Zählt jede Antwort auf dem Gerät (Ja, Nein, ausschalten): Eine Antwort von GET /api/consents, die vorher losging,
   * überschreibt sie nicht mehr (z. B. ein alter Widerruf, während der Server nach dem Ja noch aufwacht).
   */
  const consentEpoch = useRef(0);
  /** Im Profil eingetragene Server-Adresse und Geräte-IDs je Adresse (eigener Schlüssel, lib/serverAddress.ts). */
  const [serverSetting, setServerSetting] = useState<ServerSetting>(emptyServerSetting);
  const server = useMemo(() => effectiveServer(serverSetting, DEFAULT_SERVER), [serverSetting]);
  // Speichern: was darf geschrieben werden (nach einem Lesefehler nichts, damit nichts überschrieben wird), was steht
  // schon im Speicher, und das Tagebuch vom alten Speicherort, bis es unter dem eigenen Schlüssel gespeichert ist.
  // Dasselbe für den Verlauf der Plan-Tage (`history…`).
  const persist = useRef({
    main: true,
    diary: true,
    legacyDiary: undefined as unknown,
    written: new Map<string, string>(),
    queue: Promise.resolve(),
    history: true,
    historyWritten: new Map<string, string>(),
    historyQueue: Promise.resolve(),
  });
  // Abgleich des Tagebuchs: läuft gerade, schon einmal geholt, neuester Stand; `paused` hält neue Abgleiche an, während
  // die Sicherung auf dem Server gelöscht wird, `idle` wird fertig, wenn der laufende Abgleich fertig ist.
  const sync = useRef({ running: false, pulled: false, latest: emptyDiary(), paused: false, idle: Promise.resolve() });
  // Abgleich von Einstellungen, Plan und Vorrat: läuft gerade, schon einmal geholt (für dieses Konto), neuester Zustand;
  // `paused` und `idle` wie beim Tagebuch – für „Abgleich ausschalten“ (lib/syncConsent.ts). `asks` zählt, wie oft neu
  // gefragt werden sollte (`pulled` auf false): Ein Abgleich, der vorher begann, gilt danach nicht als „geholt“ – etwa
  // einer, der vor dem Beitreten in einen Haushalt begann (V5.8 Teil 4a).
  const dataRef = useRef({ running: false, pulled: false, asks: 0, owner: "", latest: state, paused: false, idle: Promise.resolve() });
  // Gerade abgehakte Mahlzeiten (Plan-Start und Mahlzeit), damit ein schneller Doppeltipp nicht zweimal einträgt.
  const marked = useRef(new Set<string>());

  useEffect(() => {
    (async () => {
      let loaded: Awaited<ReturnType<typeof loadState>>;
      try {
        loaded = await loadState();
      } catch {
        // Speicher nicht lesbar: in dieser Sitzung nichts speichern, sonst wäre der alte Zustand weg.
        persist.current.main = false;
        loaded = { state: initialState(), legacyDiary: undefined };
        setStorageIssues((i) => ({ ...i, state: true }));
      }
      try {
        const loadedDiary = await loadDiary(AsyncStorage, loaded.legacyDiary);
        persist.current.written = loadedDiary.written;
        if (loadedDiary.migrated) {
          // Erst unter dem eigenen Schlüssel speichern; bis das klappt, bleibt das Tagebuch auch am alten Ort.
          persist.current.legacyDiary = loaded.legacyDiary;
          await saveDiary(AsyncStorage, loadedDiary.state, loadedDiary.written).then(
            () => (persist.current.legacyDiary = undefined),
            () => setStorageIssues((i) => ({ ...i, diary: "failed" })),
          );
        }
        setDiary(loadedDiary.state);
      } catch {
        persist.current.diary = false;
        persist.current.legacyDiary = loaded.legacyDiary;
        setStorageIssues((i) => ({ ...i, diary: "unreadable" }));
      }
      let planHistory: PlanHistory = {};
      try {
        const loadedHistory = await loadPlanHistory(AsyncStorage);
        persist.current.historyWritten = loadedHistory.written;
        planHistory = loadedHistory.history;
      } catch {
        // Speicher nicht lesbar: in dieser Sitzung den Verlauf nicht speichern, sonst wäre der gespeicherte weg.
        persist.current.history = false;
        setStorageIssues((i) => ({ ...i, history: true }));
      }
      // Server-Adresse aus dem Profil (sonst die Standard-Adresse) und die Geräte-ID dafür – vor der ersten Anfrage.
      let setting = emptyServerSetting();
      try {
        setting = readServerSetting(await AsyncStorage.getItem(SERVER_KEY));
      } catch {
        // unlesbar: Standard-Adresse
      }
      const ids = deviceIdFor(setting, loaded.state.deviceId, randomDeviceId);
      if (ids.setting !== setting) AsyncStorage.setItem(SERVER_KEY, JSON.stringify(ids.setting)).catch(() => {});
      setApiServer(effectiveServer(ids.setting, DEFAULT_SERVER));
      const storedSession = await loadSession(sessionStore, loaded.legacyAuth);
      // Eine Anmeldung bei einem anderen Server gilt hier nicht (und wird gelöscht, siehe writeSession).
      const loadedSession = sessionFor(storedSession, serverKey(ids.setting));
      writeSession.current = sessionWriter(sessionStore, storedSession);
      setDeviceId(ids.id);
      setAuthToken(loadedSession?.token ?? null);
      // Eine Einwilligung in die KI-Funktionen von vor V0.2 Teil 4 galt für das ganze Gerät: Sie gehört jetzt dem, der
      // angemeldet ist (bzw. dem Gerät); der Server weist sie nachträglich nach (refreshConsents, lib/aiConsent.ts).
      const ownerAtStart = loadedSession ? `user:${loadedSession.user.id}` : `device:${ids.id}`;
      const aiConsent = adoptAiConsent(loaded.state.aiConsent, ownerAtStart);
      setApiAiConsent(aiConsentVersion(aiConsent, ownerAtStart));
      serverReady();
      setServerSetting(ids.setting);
      setSession(loadedSession);
      setState({ ...loaded.state, aiConsent, planHistory });
      setReady(true);
    })().finally(() => serverReady());
  }, []);

  useEffect(() => {
    if (!ready || !persist.current.main) return;
    const legacyDiary = persist.current.legacyDiary;
    // Der Verlauf der Plan-Tage hat eigene Schlüssel (unten).
    const { planHistory: _planHistory, ...main } = state;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(legacyDiary === undefined ? main : { ...main, diary: legacyDiary })).then(
      () => setStorageIssues((i) => (i.state ? { ...i, state: false } : i)),
      () => setStorageIssues((i) => (i.state ? i : { ...i, state: true })),
    );
  }, [state, ready]);

  // Verlauf der Plan-Tage: nacheinander und nur, was sich geändert hat (lib/planHistory.ts).
  const planHistory = state.planHistory;
  useEffect(() => {
    if (!ready || !persist.current.history) return;
    const p = persist.current;
    p.historyQueue = p.historyQueue
      .then(() => savePlanHistory(AsyncStorage, planHistory, p.historyWritten))
      .then(
        () => setStorageIssues((i) => (i.history ? { ...i, history: false } : i)),
        () => setStorageIssues((i) => (i.history ? i : { ...i, history: true })),
      );
  }, [planHistory, ready]);

  // Anmelden, Abmelden und neue Kontodaten (Name, Rolle) sofort merken – unabhängig vom übrigen Zustand.
  useEffect(() => {
    if (ready) writeSession.current?.(session);
  }, [session, ready]);

  useEffect(() => {
    sync.current.latest = diary;
    if (!ready || !persist.current.diary) return;
    const p = persist.current;
    // Nacheinander speichern, damit ein älterer Stand nie einen neueren überschreibt.
    p.queue = p.queue
      .then(() => saveDiary(AsyncStorage, diary, p.written))
      .then(
        () => {
          p.legacyDiary = undefined;
          setStorageIssues((i) => (i.diary === "failed" ? { ...i, diary: null } : i));
        },
        () => setStorageIssues((i) => (i.diary ? i : { ...i, diary: "failed" })),
      );
  }, [diary, ready]);

  /**
   * Zustand ändern und merken, was davon mit dem Konto abgeglichen werden muss (lib/dataSync.ts). Alle Änderungen auf
   * diesem Gerät laufen hierüber; nur das Übernehmen vom Server nicht (das muss nicht wieder hoch). Ändern sich Plan
   * oder Gegessenes, kommen die vergangenen Tage des bisherigen Plans in den Verlauf (lib/planHistory.ts).
   */
  const update = useCallback(
    (change: (s: PersistedState) => PersistedState) =>
      setState((s) => {
        const changed = change(s);
        if (changed === s) return s;
        const next = keepPastDays(s, changed, today());
        const dataSync = trackChanges(next.dataSync, s, next);
        return dataSync === next.dataSync ? next : { ...next, dataSync };
      }),
    [],
  );

  /**
   * Beim nächsten Durchlauf auch ohne eigene Änderungen beim Server nachfragen – Tagebuch, Einstellungen, Plan und Vorrat
   * (z. B. beim Öffnen des Profils oder wenn die App wieder in den Vordergrund kommt).
   */
  const refreshSync = useCallback(() => {
    sync.current.pulled = false;
    dataRef.current.asks++;
    dataRef.current.pulled = false;
    // Vielleicht ist der Server inzwischen aktualisiert: auch die Arten wieder anbieten, die er nicht kannte.
    setServerLacks((lacks) => (lacks.length > 0 ? [] : lacks));
    setSyncRequest((n) => n + 1);
    setDataSyncRequest((n) => n + 1);
  }, []);

  // Zurück in der App bzw. im Browser-Tab: holen, was andere Geräte inzwischen geändert haben.
  useEffect(() => {
    if (!server.url) return;
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") refreshSync();
    });
    return () => subscription.remove();
  }, [refreshSync, server.url]);

  // Sicherung auf dem Server: beim Start einmal abgleichen, danach kurz nach jeder Änderung und nach dem An- oder
  // Abmelden (dann geht alles hoch und alles kommt zurück). Ohne Verbindung in einer Minute noch einmal. Nur mit
  // Einwilligung für diesen Besitzer – Konto bzw. Gerät (lib/diaryBackup.ts).
  const deviceId = knownDeviceId(serverSetting, state.deviceId);
  const owner = session ? `user:${session.user.id}` : `device:${deviceId}`;
  // Nur, was der Server annimmt, stößt einen Abgleich an: Wasser bei einem älteren Server wartet, ohne dass der
  // Abgleich immer wieder anfängt (lib/diary.ts).
  const uploads = useMemo(() => pendingUploads(diary), [diary]);
  const pendingCount = uploads.send.length;
  const meals = useMemo(() => diary.entries.filter(isMeal), [diary.entries]);
  const syncedOwner = diary.sync?.owner;
  const backupStatus = diaryBackupStatus(state.diaryBackup, owner);
  const backupOn = backupStatus === "on";
  // Einwilligung in die KI-Funktionen für diesen Besitzer (lib/aiConsent.ts): Nach dem An- und Abmelden gilt die des
  // neuen Besitzers – die KI-Anfragen nennen nur seine Fassung (lib/api.ts), ohne fragt die App vorher.
  const aiStatus = aiConsentStatus(state.aiConsent, owner);
  const aiVersion = aiConsentVersion(state.aiConsent, owner);
  const directory = directoryStatus(directoryConsent, owner);
  useEffect(() => {
    if (ready) setApiAiConsent(aiVersion);
  }, [ready, aiVersion]);
  useEffect(() => {
    if (!ready || !server.url || !backupOn) return;
    const s = sync.current;
    if (s.running || (s.pulled && pendingCount === 0 && syncedOwner === owner)) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(
      async () => {
        // Gerade wird die Sicherung auf dem Server gelöscht: keinen Abgleich beginnen, der sie wieder anlegt.
        if (s.paused) return;
        s.running = true;
        let finished = () => {};
        s.idle = new Promise<void>((resolve) => (finished = resolve));
        setSyncState("syncing");
        try {
          const apply = await syncDiary(s.latest, owner, api.diarySync);
          s.pulled = true;
          setDiary((current) => apply(current));
          setSyncState("idle");
          // Während des Abgleichs Geändertes gleich hinterherschicken.
          setSyncRequest((n) => n + 1);
        } catch (e) {
          const refused = consentRequired(e);
          if (refused) {
            // Der Server kennt für diesen Besitzer keine Einwilligung (mehr): nach einem Widerruf, etwa auf einem
            // anderen Gerät des Kontos, bleibt die Sicherung aus; sonst (z. B. leere Datenbank) fragt die App neu
            // (lib/diaryBackup.ts). Kein neuer Versuch – ohne Ja beginnt kein Abgleich.
            setState((st) => {
              const diaryBackup = afterConsentRequired(st.diaryBackup, owner, refused.consent);
              return diaryBackup === st.diaryBackup ? st : { ...st, diaryBackup };
            });
            if (refused.consent?.action === "withdrawn") setDiary((d) => forgetServerBackup(d, owner));
            setSyncState("idle");
            return;
          }
          if (e instanceof ApiError && e.code.startsWith("auth_")) {
            // Sitzung abgelaufen: abmelden, dann geht die Historie wieder unter der Geräte-ID in die Sicherung.
            setAuthToken(null);
            setSession(null);
          } else {
            retry = setTimeout(() => setSyncRequest((n) => n + 1), 60_000);
          }
          setSyncState("offline");
        } finally {
          s.running = false;
          finished();
        }
      },
      pendingCount > 0 ? 1500 : 0,
    );
    return () => {
      clearTimeout(timer);
      if (retry) clearTimeout(retry);
    };
  }, [ready, owner, pendingCount, syncedOwner, syncRequest, server.url, backupOn]);

  // Abgleich von Einstellungen, Plan mit Einkaufsliste, Vorrat, eigenen Rezepten, Favoriten, Rezepttexten und eigenen
  // Fotos – nur mit Konto (lib/dataSync.ts): beim Start bzw. nach der Anmeldung einmal, danach kurz nach jeder Änderung;
  // ohne Verbindung in einer Minute noch einmal. Ein anderes Konto als beim letzten Mal bekommt alles vom Gerät und schickt alles zurück.
  // Arten, die der Server nicht kennt (`serverLacks`), zählen dabei nicht – sonst finge der Abgleich sofort wieder an.
  const signedIn = session !== null;
  // Nur mit Einwilligung für dieses Konto (lib/syncConsent.ts, V0.2 Teil 3b) – ohne Ja bleibt alles auf dem Gerät.
  const syncStatus = syncConsentStatus(state.syncConsent, owner);
  const syncOn = signedIn && syncStatus === "on";
  const dataPending = pendingChanges(state.dataSync, serverLacks);
  const dataSyncedFor = syncedWith(state.dataSync, owner, serverLacks);
  useEffect(() => {
    dataRef.current.latest = state;
  }, [state]);
  /**
   * Ein Abgleich mit dem Stand von jetzt. Läuft schon einer oder wird der Abgleich gerade ausgeschaltet, beginnt keiner
   * („skipped“). „offline“: ohne Verbindung bzw. Fehler des Servers – später noch einmal; „stopped“: keine Einwilligung
   * (mehr) bzw. Sitzung abgelaufen – kein neuer Versuch. Bei beiden der Fehler dazu.
   */
  const runDataSync = useCallback(async (): Promise<{ result: "done" | "skipped" } | { result: "offline" | "stopped"; error: unknown }> => {
    const d = dataRef.current;
    // Gerade wird der Abgleich ausgeschaltet und auf dem Server gelöscht: keinen beginnen, der wieder etwas anlegt.
    if (d.paused || d.running) return { result: "skipped" };
    d.running = true;
    const asks = d.asks;
    let finished = () => {};
    d.idle = new Promise<void>((resolve) => (finished = resolve));
    setDataSyncState("syncing");
    try {
      const { apply, unknown, photoQuota, imagesSent } = await syncData(d.latest, owner, api.dataSync, { skip: serverLacks });
      // Wurde währenddessen neu gefragt (etwa nach dem Beitreten in einen Haushalt), gleich noch einmal.
      if (d.asks === asks) d.pulled = true;
      // Ohne update: Was vom Server kommt, muss nicht wieder hoch. Ersetzt es den Plan, bleiben dessen vergangene
      // Tage im Verlauf (lib/planHistory.ts) – die gehen dann auch ins Konto.
      const now = Date.now();
      const settle = (current: PersistedState) => withPastDaysKept(current, apply(current), today(), now);
      // Schon jetzt für einen gleich folgenden Abgleich (syncNow) – er begänne sonst mit dem Stand von vorher; nach dem
      // Zeichnen gilt wieder der Zustand der App.
      d.latest = settle(d.latest);
      setState(settle);
      setServerLacks((lacks) => (sameKinds(lacks, unknown) ? lacks : unknown));
      // Fotos ohne Platz im Konto bleiben auf dem Gerät – dazu der Hinweis auf „Heute“ und im Profil.
      setPhotoQuotaNotice((notice) => nextPhotoQuotaNotice(notice, owner, { photoQuota, imagesSent }));
      setDataSyncState("idle");
      // Während des Abgleichs Geändertes gleich hinterherschicken.
      setDataSyncRequest((n) => n + 1);
      return { result: "done" };
    } catch (e) {
      const refused = consentRequired(e);
      if (refused) {
        // Der Server kennt für dieses Konto keine Einwilligung (mehr) – V0.2 Teil 3c: Nach einem Widerruf, etwa auf
        // einem anderen Gerät, bleibt der Abgleich auch hier aus, und die Marken gelten nicht mehr (der Server hat
        // alles gelöscht); sonst (z. B. weil ein älterer Server das Ja nicht speichern konnte) fragt die App neu
        // (lib/syncConsent.ts). Kein neuer Versuch – ohne Ja beginnt kein Abgleich.
        setState((st) => {
          const syncConsent = afterSyncConsentRequired(st.syncConsent, owner, refused.consent);
          const dataSync = refused.consent?.action === "withdrawn" ? forgetSyncMarks(st.dataSync, owner) : st.dataSync;
          return syncConsent === st.syncConsent && dataSync === st.dataSync ? st : { ...st, syncConsent, dataSync };
        });
        setDataSyncState("idle");
        return { result: "stopped", error: e };
      }
      setDataSyncState("offline");
      if (e instanceof ApiError && e.code.startsWith("auth_")) {
        // Sitzung abgelaufen: abmelden; Plan, Vorrat und Einstellungen bleiben auf dem Gerät.
        setAuthToken(null);
        setSession(null);
        return { result: "stopped", error: e };
      }
      return { result: "offline", error: e };
    } finally {
      d.running = false;
      finished();
    }
  }, [owner, serverLacks]);
  useEffect(() => {
    if (!ready || !server.url || !syncOn) return;
    const d = dataRef.current;
    if (d.owner !== owner) {
      d.owner = owner;
      d.asks++;
      d.pulled = false;
    }
    if (d.running || (d.pulled && dataPending === 0 && dataSyncedFor)) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(
      async () => {
        // Ohne Verbindung in einer Minute noch einmal.
        if ((await runDataSync()).result === "offline") retry = setTimeout(() => setDataSyncRequest((n) => n + 1), 60_000);
      },
      dataPending > 0 ? 1500 : 0,
    );
    return () => {
      clearTimeout(timer);
      if (retry) clearTimeout(retry);
    };
  }, [ready, owner, syncOn, dataPending, dataSyncedFor, dataSyncRequest, server.url, serverLacks, runDataSync]);

  /**
   * Einwilligungen beim Server nachfragen (lib/diaryBackup.ts): Mit Konto gilt die des Kontos – auch eine Zustimmung
   * oder ein Widerruf auf einem anderen Gerät. Nach einem Widerruf hat der Server die Sicherung gelöscht, die Marke des
   * letzten Abgleichs gilt dann nicht mehr. Ältere Server ohne Einwilligungen bzw. ohne Verbindung: nichts ändert sich.
   */
  const refreshConsents = useCallback((): Promise<void> => {
    if (!server.url) return Promise.resolve();
    const who = owner;
    const epoch = consentEpoch.current;
    return api.consents().then(
      ({ owner: answered, consents }) => {
        if (answered !== who) return;
        // Inzwischen auf dem Gerät geantwortet: Die Antwort des Servers ist älter.
        if (consentEpoch.current === epoch) {
          const diaryConsent = consents?.diary;
          // Den Abgleich gibt es nur mit Konto (lib/syncConsent.ts); nach einem Widerruf hat der Server alles gelöscht,
          // die Marken des letzten Abgleichs gelten dann nicht mehr.
          const syncEvent = who.startsWith("user:") ? consents?.sync : undefined;
          // KI-Funktionen mit und ohne Konto (lib/aiConsent.ts): Nach der Anmeldung gilt die des Kontos.
          const aiEvent = consents?.ai;
          setState((s) => {
            const diaryBackup = fromServerConsent(s.diaryBackup, who, diaryConsent);
            const syncConsent = fromServerSyncConsent(s.syncConsent, who, syncEvent);
            const dataSync = syncEvent?.action === "withdrawn" ? forgetSyncMarks(s.dataSync, who) : s.dataSync;
            const aiConsent = fromServerAiConsent(s.aiConsent, who, aiEvent);
            if (diaryBackup === s.diaryBackup && syncConsent === s.syncConsent && dataSync === s.dataSync && aiConsent === s.aiConsent) return s;
            return { ...s, diaryBackup, syncConsent, dataSync, aiConsent };
          });
          if (diaryConsent?.action === "withdrawn") setDiary((d) => forgetServerBackup(d, who));
          // Nutzerverzeichnis (nur mit Konto): Wer drinsteht, entscheidet der Server – die App zeigt nur den Schalter.
          setDirectoryConsent(fromServerDirectory(who, consents?.directory));
          // Eine Zustimmung, die der Server nicht kennt (von vor V0.2 Teil 4 bzw. von einem älteren Server), einmal
          // nachträglich nachweisen; klappt es nicht, beim nächsten Nachfragen.
          const toRecord = aiConsentToRecord(dataRef.current.latest.aiConsent, who, aiEvent);
          if (toRecord !== null) api.giveConsent("ai", toRecord).catch(() => {});
        }
        setConsentsFor(who);
      },
      (e) => {
        // Ein älterer Server ohne Einwilligungen (404): Er weiß nichts dazu – die App fragt selbst.
        if (unknownRoute(e)) setConsentsFor(who);
      },
    );
  }, [server.url, owner]);

  // Angemeldet und schon übernommen (z. B. beim Start): die Einwilligungen des Kontos holen – auf einem anderen Gerät kann
  // es inzwischen geantwortet haben. Vorher fragt die App nicht nach dem Abgleich (showSyncQuestion). Ohne Konto, wenn
  // die KI-Funktionen erlaubt sind: Der Server soll die Zustimmung nachweisen (lib/aiConsent.ts, aiConsentToRecord).
  const claimed = session !== null && state.claimedFor === session.user.id;
  useEffect(() => {
    if (!ready || !server.url || consentsFor === owner) return;
    if (!claimed && !(session === null && aiStatus === "on")) return;
    refreshConsents();
    // Nur beim Start bzw. für ein anderes Konto; einen Fehlschlag holen Profil und Rückkehr in die App nach.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, server.url, claimed, owner]);

  // Zurück in der App bzw. im Browser-Tab: auch die Einwilligungen des Kontos nachfragen – etwa ein Ja oder ein Widerruf
  // auf einem anderen Gerät.
  useEffect(() => {
    if (!server.url || !claimed) return;
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") refreshConsents();
    });
    return () => subscription.remove();
  }, [refreshConsents, server.url, claimed]);

  // Nach jeder Anmeldung einmal: Was dieses Gerät ohne Konto auf dem Server hat (Fotos, Sterne, geteilte Rezepte,
  // Favoriten, Meldungen, Sicherung des Tagebuchs mit den Einwilligungen), gehört danach dem Konto
  // (lib/deviceClaim.ts); danach gilt die Einwilligung des Kontos. Ohne Verbindung beim nächsten Start noch einmal.
  // setAuth setzt `claimedFor` zurück, damit auch kommt, was ohne Konto dazukam.
  const accountId = session?.user.id ?? null;
  useEffect(() => {
    if (!ready || !server.url || !needsDeviceClaim(accountId, state.claimedFor)) return;
    let current = true;
    api.claimDevice().then(
      async (claim) => {
        if (!current) return;
        // Erst die Einwilligung des Kontos holen, dann als übernommen merken – sonst stünde die Frage nach der
        // Sicherung auf „Heute“ kurz da, obwohl das Konto schon zugestimmt hat.
        await refreshConsents();
        if (!current) return;
        setState((s) => ({ ...s, claimedFor: accountId }));
        if (!claimedAnything(claim)) return;
        setDeviceClaim(claim);
        // Die übernommenen Sterne und Fotos zählen jetzt als „meine“.
        Promise.all([api.ratings(), api.topPhotos()])
          .then(([ratings, top]) => {
            setState((s) => ({ ...s, ratings }));
            setTopPhotos(top);
          })
          .catch(() => {});
      },
      () => {
        // Kein Server, abgelaufene Sitzung o. Ä.: beim nächsten Start bzw. nach der nächsten Anmeldung noch einmal.
      },
    );
    return () => {
      current = false;
    };
  }, [ready, accountId, state.claimedFor, server.url, refreshConsents]);

  // Bewertungen, Galerie-Fotos, Admin-Änderungen und Konto einmal beim Start (und nach einem Wechsel des Servers)
  // laden; ohne Server gilt der gespeicherte Stand.
  useEffect(() => {
    if (!ready) return;
    api
      .overrides()
      .then((catalogOverrides) => setState((s) => ({ ...s, catalogOverrides })))
      .catch(() => {});
    if (session) {
      const { token } = session;
      api
        .me()
        // Nur für dieselbe Sitzung übernehmen – wer inzwischen ein anderes Konto angemeldet hat, behält dessen Daten.
        .then((user) => setSession((s) => (s?.token === token ? { ...s, user } : s)))
        .catch((e) => {
          // Abgelaufene oder gesperrte Sitzung: abmelden. Netzwerkfehler ändern nichts.
          if (e instanceof ApiError && e.code.startsWith("auth_")) {
            setAuthToken(null);
            setSession(null);
          }
        });
    }
    Promise.all([api.ratings(), api.topPhotos()])
      .then(([ratings, top]) => {
        setState((s) => ({ ...s, ratings }));
        setTopPhotos(top);
      })
      .catch(() => {});
    // Absichtlich nur einmal nach dem Laden bzw. Wechseln des Servers: eine spätere Anmeldung bringt das Konto über
    // setAuth mit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, server.url]);

  const store = useMemo<Store>(() => {
    // Katalog mit den Änderungen der Admins; ausgeblendete Rezepte fallen weg.
    const catalog = { ingredients: baseCatalog.ingredients, recipes: applyOverrides(baseCatalog.recipes, state.catalogOverrides) };
    const ingredients = new Map(catalog.ingredients.map((i) => [i.id, i]));
    // Jedes Rezept einmal – das eigene vor einer Kopie im Plan (V5.8 Teil 4b).
    const userRecipes = userRecipeList(state);
    const recipes = new Map<string, Recipe>();
    for (const recipe of [...catalog.recipes, ...userRecipes]) {
      recipes.set(recipe.id, withStoredTexts(recipe, state.translations[recipe.id], state.textOverrides[recipe.id]));
    }
    /**
     * Sicherung für diesen Besitzer ausschalten und auf dem Server löschen (lib/diaryBackup.ts): erst aus, dann auf
     * einen laufenden Abgleich warten, dann widerrufen – ein älterer Server ohne Einwilligungen löscht ohne Konto über
     * DELETE /api/diary/device. Klappt es nicht, gilt der vorige Stand.
     */
    const switchOff = async (): Promise<SwitchOffResult> => {
      consentEpoch.current++;
      const previous = state.diaryBackup;
      const who = owner;
      const s = sync.current;
      const result = await switchOffDiaryBackup({
        switchOff: () => {
          s.paused = true;
          setState((st) => ({ ...st, diaryBackup: answerDiaryBackup(false, who) }));
        },
        idle: () => s.idle,
        remove: () =>
          removeServerBackup({
            withdraw: () => api.withdrawConsent("diary"),
            deleteDevice: session ? null : () => api.deleteDeviceBackup(),
          }),
        deleted: () => setDiary((d) => forgetServerBackup(d, who)),
        restore: () => {
          setState((st) => ({ ...st, diaryBackup: previous }));
          setSyncRequest((n) => n + 1);
        },
      });
      s.paused = false;
      return result;
    };
    /**
     * Abgleich für dieses Konto ausschalten und auf dem Server löschen (lib/syncConsent.ts): erst aus, dann auf einen
     * laufenden Abgleich warten, dann widerrufen – der Server löscht alles Abgeglichene samt Fotos. Gelöscht: die Marken
     * vergessen, nach dem Einschalten gleicht die App von vorn ab. Klappt es nicht, gilt der vorige Stand.
     */
    const switchOffSyncConsent = async (): Promise<SwitchOffResult> => {
      consentEpoch.current++;
      const previous = state.syncConsent;
      const who = owner;
      const d = dataRef.current;
      const result = await switchOffConsent({
        switchOff: () => {
          d.paused = true;
          setState((st) => ({ ...st, syncConsent: answerSyncConsent(false, who) }));
        },
        idle: () => d.idle,
        remove: () => removeServerSync(() => api.withdrawConsent("sync")),
        deleted: () =>
          setState((st) => {
            const dataSync = forgetSyncMarks(st.dataSync, who);
            return dataSync === st.dataSync ? st : { ...st, dataSync };
          }),
        restore: () => {
          setState((st) => ({ ...st, syncConsent: previous }));
          setDataSyncRequest((n) => n + 1);
        },
      });
      d.paused = false;
      return result;
    };
    /**
     * „Erlaubnis widerrufen“ (lib/aiConsent.ts): sofort aus – auch für eine KI-Anfrage, die gleich losginge –, dann auf
     * dem Server widerrufen (mit Konto für alle Geräte). Klappt das nicht, gilt der vorige Stand: Sonst brächte der
     * nächste Blick auf den Server (GET /api/consents) die Zustimmung zurück.
     */
    const switchOffAiConsent = (): Promise<SwitchOffResult> => {
      consentEpoch.current++;
      const previous = state.aiConsent;
      const who = owner;
      return switchOffConsent({
        switchOff: () => {
          setApiAiConsent(null);
          setState((st) => ({ ...st, aiConsent: answerAiConsent(false, who) }));
        },
        // KI-Anfragen laufen nicht im Hintergrund weiter wie ein Abgleich – nichts abzuwarten.
        idle: () => Promise.resolve(),
        remove: () => (hasServer() ? withdrawOnServer(() => api.withdrawConsent("ai")) : Promise.resolve("unsupported" as const)),
        // Der Server speichert nichts, was auf dieser Einwilligung beruht (server/src/app.ts) – nichts zu vergessen.
        deleted: () => {},
        restore: () => {
          setApiAiConsent(aiConsentVersion(previous, who));
          setState((st) => ({ ...st, aiConsent: previous }));
        },
      });
    };
    return {
      ...state,
      ready,
      catalog,
      ingredients,
      recipes,
      userRecipes,
      diary: meals,
      diaryState: diary,
      addDiaryEntry: (entry) => {
        const added = { ...entry, id: newId(), date: today(), time: nowTime() };
        setDiary((d) => addEntry(d, added));
      },
      removeDiaryEntry: (id) => setDiary((d) => removeEntry(d, id)),
      drinkWater: (ml) => {
        const id = newId();
        const date = today();
        const time = nowTime();
        setDiary((d) => addGlass(d, id, date, time, ml));
      },
      // Am aktuellen Stand rechnen: Bei schnellen Tipps nimmt jeder ein anderes Glas zurück.
      undoWater: () => setDiary((d) => undoGlass(d, today())),
      saveWeight: (date, kg) => {
        const id = newId();
        const time = nowTime();
        setDiary((d) => setWeight(d, id, date, time, kg));
      },
      deleteWeight: (date) => setDiary((d) => removeWeight(d, date)),
      importDiary: (text) => {
        const result = importDiaryJson(diary, text);
        if (!result.ok) return result;
        setDiary((d) => {
          const again = importDiaryJson(d, text);
          return again.ok ? again.state : d;
        });
        const { state: _state, ...counts } = result;
        return counts;
      },
      // Ohne update: Die Wahl gilt nur auf diesem Gerät und geht nicht in den Abgleich (lib/dataSync.ts).
      setHistoryRange: (historyRange) => setState((s) => (s.historyRange === historyRange ? s : { ...s, historyRange })),
      // Ebenso ohne update: Das „Nein, danke“ enthält das Gewicht zurzeit aus dem Tagebuch und bleibt auf dem Gerät.
      kcalDismissal: state.kcalDismissal,
      setKcalDismissal: (kcalDismissal) => setState((s) => (s.kcalDismissal === kcalDismissal ? s : { ...s, kcalDismissal })),
      // Ebenso ohne update: Erinnerungen gelten je Gerät (lib/reminders.ts).
      setReminders: (reminders) => setState((s) => (s.reminders === reminders ? s : { ...s, reminders })),
      // Ohne update: Die Antwort gilt nur für diesen Besitzer auf diesem Gerät und geht nicht in den Abgleich
      // (lib/dataSync.ts); mit Konto kommt die des Kontos über GET /api/consents.
      backupStatus,
      askDiaryBackup: showDiaryQuestion({
        server: hasServer(),
        entries: diary.entries.length,
        status: backupStatus,
        signedIn: session !== null,
        claimed: session !== null && state.claimedFor === session.user.id,
      }),
      backupRenewal: diaryBackupRenewal(state.diaryBackup, owner),
      answerDiaryBackup: async (yes) => {
        const who = owner;
        consentEpoch.current++;
        if (yes) {
          try {
            await recordDiaryConsent(() => api.giveConsent("diary", DIARY_CONSENT_VERSION));
          } catch (e) {
            return e instanceof ApiError && e.code === "network" ? "offline" : "failed";
          }
          setState((st) => ({ ...st, diaryBackup: answerDiaryBackup(true, who) }));
          sync.current.pulled = false;
          setSyncRequest((n) => n + 1);
          return "done";
        }
        // Nein: Ohne Konto und ohne bisherigen Abgleich gibt es auf dem Server nichts zu löschen.
        if (!session && diary.sync?.owner !== who) {
          setState((st) => ({ ...st, diaryBackup: answerDiaryBackup(false, who) }));
          return "done";
        }
        const result = await switchOff();
        return result === "offline" || result === "failed" ? result : "done";
      },
      switchOffDiaryBackup: () => switchOff(),
      refreshConsents,
      // Ohne update: Die Antwort gilt für das Konto und geht nicht in den Abgleich (lib/dataSync.ts); auf anderen Geräten
      // kommt sie über GET /api/consents.
      syncStatus,
      askSyncConsent: showSyncQuestion({ server: hasServer(), signedIn, claimed, checked: consentsFor === owner, status: syncStatus }),
      answerSyncConsent: async (yes) => {
        if (!session) return "failed";
        const who = owner;
        consentEpoch.current++;
        if (yes) {
          try {
            await recordConsent(() => api.giveConsent("sync", SYNC_CONSENT_VERSION));
          } catch (e) {
            return e instanceof ApiError && e.code === "network" ? "offline" : "failed";
          }
          setState((st) => ({ ...st, syncConsent: answerSyncConsent(true, who) }));
          dataRef.current.asks++;
          dataRef.current.pulled = false;
          setDataSyncRequest((n) => n + 1);
          return "done";
        }
        // Nein: Was vor V0.2 Teil 3b ohne Frage abgeglichen wurde, kann noch auf dem Server liegen – widerrufen und löschen.
        const result = await switchOffSyncConsent();
        return result === "offline" || result === "failed" ? result : "done";
      },
      switchOffSync: () => switchOffSyncConsent(),
      diarySync: {
        state: !hasServer()
          ? "off"
          : backupStatus === "unasked"
            ? "unasked"
            : backupStatus === "off"
              ? "disabled"
              : syncState === "syncing"
                ? "syncing"
                : syncState === "offline"
                  ? "offline"
                  : pendingCount > 0 || diary.sync?.owner !== owner
                    ? "waiting"
                    : "synced",
        pending: pendingCount,
        // Erst nach der Antwort des Servers für diesen Besitzer bekannt (lib/diary.ts) – vorher kein Hinweis im Profil.
        // Nur Wasser (Hinweis für einen älteren Server); ein wartendes Gewicht (ohne Konto bzw. Fassung 2) zählt hier nicht.
        waitingForServer: heldBackByServer(diary, owner, "wasser"),
        weightWaiting: heldBackByServer(diary, owner, "gewicht"),
        at: diary.sync?.at ?? null,
      },
      dataSyncStatus: {
        state: !hasServer()
          ? "off"
          : !session
            ? "local"
            : syncStatus === "unasked"
              ? "unasked"
              : syncStatus === "off"
                ? "disabled"
                : dataSyncState === "syncing"
                  ? "syncing"
                  : dataSyncState === "offline"
                    ? "offline"
                    : pendingChanges(state.dataSync, serverLacks) > 0 || !syncedWith(state.dataSync, owner, serverLacks)
                      ? "waiting"
                      : "synced",
        pending: pendingChanges(state.dataSync, serverLacks),
        at: lastSynced(state.dataSync, serverLacks),
        lacking: hasServer() && session ? serverLacks : [],
      },
      photoQuota: syncOn && photoQuotaNotice?.owner === owner ? photoQuotaNotice : null,
      refreshSync,
      syncNow: async () => {
        if (!hasServer() || !syncOn) return;
        const d = dataRef.current;
        // Ein laufender Abgleich kannte die letzten Änderungen vielleicht noch nicht: erst auf ihn warten.
        while (d.running) await d.idle;
        const outcome = await runDataSync();
        if (outcome.result === "offline" || outcome.result === "stopped") {
          // Ohne Verbindung versucht es der gewohnte Abgleich gleich wieder.
          if (outcome.result === "offline") setDataSyncRequest((n) => n + 1);
          throw outcome.error;
        }
      },
      storageIssues,
      addPantryItems: (items) => update((s) => ({ ...s, pantry: addToPantry(s.pantry, items) })),
      setPantryAmount: (ingredientId, amount) =>
        update((s) => ({ ...s, pantry: setPantryAmount(s.pantry, ingredientId, Math.max(0, amount)) })),
      pendingPlan,
      setPendingPlan,
      setPlan: (plan, extraRecipes) =>
        update((s) => {
          // KI-Rezepte aus dem alten Plan behalten, solange sie noch eingeplant sind.
          const used = new Set(plan.weeks.flatMap((w) => w.meals.map((m) => m.recipeId)));
          const planRecipes = [...s.planRecipes, ...extraRecipes].filter((r) => used.has(r.id));
          // Abgehakte Einkäufe bleiben, wenn derselbe Monat neu geplant wurde; Gegessenes bleibt beim Gericht, auch wenn
          // der neue Plan heute beginnt (lib/replan.ts).
          const samePlan = s.plan?.startDate === plan.startDate;
          return {
            ...s,
            plan,
            planRecipes,
            eatenMeals: carryEaten(s.plan, plan, s.eatenMeals),
            shoppingChecked: samePlan ? s.shoppingChecked : [],
            shoppingBooked: samePlan ? s.shoppingBooked : [],
          };
        }),
      markMealEaten: (meal, title) => {
        const key = mealKey(meal);
        const once = `${state.plan?.startDate}:${key}`;
        const recipe = recipes.get(meal.recipeId);
        if (!recipe || state.eatenMeals.includes(key) || marked.current.has(once)) return;
        marked.current.add(once);
        update((s) =>
          s.eatenMeals.includes(key) ? s : { ...s, eatenMeals: [...s.eatenMeals, key], pantry: consumeMeal(s.pantry, meal, recipe) },
        );
        const entry: DiaryEntry = { id: newId(), date: today(), time: nowTime(), title, nutrients: meal.nutrientsPerPortion, source: "plan" };
        setDiary((d) => addEntry(d, entry));
      },
      toggleShoppingItem: (key) =>
        update((s) => ({
          ...s,
          shoppingChecked: s.shoppingChecked.includes(key) ? s.shoppingChecked.filter((k) => k !== key) : [...s.shoppingChecked, key],
        })),
      bookCheckedShopping: (week) =>
        update((s) => {
          const list = week === null ? undefined : s.plan?.weeks[week]?.shoppingList;
          const booking = list && week !== null ? checkedToBook(list, week, s.shoppingChecked, s.shoppingBooked) : { items: [], keys: [] };
          const extras = bookExtras(s.shoppingExtras, ingredients);
          if (booking.keys.length === 0 && extras.extras === s.shoppingExtras) return s;
          return {
            ...s,
            pantry: addToPantry(s.pantry, [...booking.items, ...extras.items]),
            shoppingBooked: booking.keys.length > 0 ? [...s.shoppingBooked, ...booking.keys] : s.shoppingBooked,
            shoppingExtras: extras.extras,
          };
        }),
      addMissingToShopping: (recipeId, missing) =>
        update((s) => {
          const shoppingExtras = addMissing(s.shoppingExtras, recipeId, missing, ingredients, new Date().toISOString());
          return shoppingExtras === s.shoppingExtras ? s : { ...s, shoppingExtras };
        }),
      toggleShoppingExtra: (ingredientId) =>
        update((s) => {
          const shoppingExtras = toggleExtra(s.shoppingExtras, ingredientId);
          return shoppingExtras === s.shoppingExtras ? s : { ...s, shoppingExtras };
        }),
      removeShoppingExtra: (ingredientId) =>
        update((s) => {
          const shoppingExtras = removeExtra(s.shoppingExtras, ingredientId);
          return shoppingExtras === s.shoppingExtras ? s : { ...s, shoppingExtras };
        }),
      changeShopOrder: (change) =>
        update((s) => {
          const next = withShopOrder(s.settings, change(shopOrder(s.settings)));
          return next.shops === s.settings.shops && next.shopId === s.settings.shopId ? s : { ...s, settings: { ...s.settings, ...next } };
        }),
      changeShops: (change) =>
        update((s) => {
          const next = change({ shops: s.settings.shops, shopId: s.settings.shopId });
          return next.shops === s.settings.shops && next.shopId === s.settings.shopId ? s : { ...s, settings: { ...s.settings, shops: next.shops, shopId: next.shopId } };
        }),
      toggleLock: (meal) =>
        update((s) =>
          s.plan
            ? {
                ...s,
                plan: {
                  ...s.plan,
                  weeks: s.plan.weeks.map((w) => ({
                    ...w,
                    meals: w.meals.map((m) => (mealKey(m) === mealKey(meal) ? { ...m, locked: !m.locked } : m)),
                  })),
                },
              }
            : s,
        ),
      editPlanDay: (edit) => {
        // Erst am gezeigten Stand prüfen (für die Antwort an den Dialog), dann am neuesten Stand ändern.
        const run = (s: PersistedState): DayEditResult =>
          s.plan
            ? applyDayEdit(s.plan, edit, {
                todayIndex: daysBetween(s.plan.startDate, today()),
                eaten: s.eatenMeals,
                people: s.settings.people,
                ingredients,
                recipe: (id) => recipes.get(id),
              })
            : { refused: "outside" };
        const shown = run(state);
        if ("refused" in shown) return shown.refused;
        update((s) => {
          const result = s === state ? shown : run(s);
          return "plan" in result ? { ...s, plan: result.plan } : s;
        });
        return null;
      },
      saveOrder: (order) => update((s) => ({ ...s, orders: [order, ...s.orders.filter((o) => o.id !== order.id)] })),
      receiveOrder: (order, delivered) =>
        update((s) => {
          const previous = s.orders.find((o) => o.id === order.id);
          // Der Server kennt die Woche nicht; sie steht nur in der gespeicherten Bestellung.
          const merged: Order = { ...order, forWeek: order.forWeek ?? previous?.forWeek };
          const orders = [merged, ...s.orders.filter((o) => o.id !== order.id)];
          // Genau einmal buchen: nur beim Wechsel auf „geliefert“.
          if (order.status !== "geliefert" || previous?.status === "geliefert") return { ...s, orders };
          const booking = deliveryToBook(delivered, merged.forWeek, s.plan?.startDate, s.shoppingBooked);
          return {
            ...s,
            orders,
            pantry: addToPantry(s.pantry, booking.items),
            shoppingBooked: [...s.shoppingBooked, ...booking.keys.filter((k) => !s.shoppingBooked.includes(k))],
          };
        }),
      updateSettings: (settings) => update((s) => ({ ...s, settings: { ...s.settings, ...settings } })),
      saveRecipe: (recipe) =>
        update((s) => ({ ...s, myRecipes: [recipe, ...s.myRecipes.filter((r) => r.id !== recipe.id)] })),
      deleteRecipe: (id) =>
        update((s) => ({
          ...s,
          myRecipes: s.myRecipes.filter((r) => r.id !== id),
          favoriteIds: s.favoriteIds.filter((f) => f !== id),
        })),
      setFavorite: (recipe, favorite) =>
        update((s) => {
          const isCommunity = recipe.source.kind === "community";
          return {
            ...s,
            favoriteIds: favorite ? [...new Set([...s.favoriteIds, recipe.id])] : s.favoriteIds.filter((f) => f !== recipe.id),
            savedRecipes: isCommunity
              ? favorite
                ? [recipe, ...s.savedRecipes.filter((r) => r.id !== recipe.id)]
                : s.savedRecipes.filter((r) => r.id !== recipe.id)
              : s.savedRecipes,
          };
        }),
      setShared: (recipeId, communityId) =>
        update((s) => {
          const shared = { ...s.shared };
          if (communityId) shared[recipeId] = communityId;
          else delete shared[recipeId];
          return { ...s, shared };
        }),
      cacheTranslation: (recipeId, language, text) =>
        update((s) => ({
          ...s,
          translations: { ...s.translations, [recipeId]: { ...s.translations[recipeId], [language]: text } },
        })),
      setTextOverride: (recipeId, language, text) =>
        update((s) => {
          const forRecipe = { ...s.textOverrides[recipeId] };
          if (text) forRecipe[language] = text;
          else delete forRecipe[language];
          return { ...s, textOverrides: { ...s.textOverrides, [recipeId]: forRecipe } };
        }),
      markFlagged: (recipeId) =>
        update((s) => (s.flaggedIds.includes(recipeId) ? s : { ...s, flaggedIds: [...s.flaggedIds, recipeId] })),
      addMyPhoto: (photo) => update((s) => ({ ...s, myPhotos: [photo, ...s.myPhotos] })),
      updateMyPhoto: (id, patch) => update((s) => ({ ...s, myPhotos: s.myPhotos.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      removeMyPhoto: (id) => update((s) => ({ ...s, myPhotos: s.myPhotos.filter((p) => p.id !== id) })),
      auth: session,
      deviceClaim,
      setAuth: (auth, options) => {
        setAuthToken(auth?.token ?? null);
        // Die Anmeldung gilt nur für den Server, bei dem sie entstand (lib/session.ts).
        setSession(auth ? { ...auth, server: serverKey(serverSetting) } : null);
        setDeviceClaim(null);
        setConsentsFor(null);
        update((s) => ({
          ...s,
          // Nach jeder An- und Abmeldung übernimmt die nächste Anmeldung, was das Gerät dann ohne Konto hat.
          claimedFor: null,
          // Der Kontoname wird auch als Anzeigename für geteilte Rezepte genutzt.
          settings: auth && !s.settings.displayName ? { ...s.settings, displayName: auth.user.name } : s.settings,
          // Nach „Konto löschen“ nicht gleich wieder unter der Geräte-Kennung sichern (lib/diaryBackup.ts).
          diaryBackup: !auth && options?.accountDeleted ? answerDiaryBackup(false, `device:${deviceId}`) : s.diaryBackup,
        }));
      },
      isAdmin: session?.user.role === "admin",
      refreshOverrides: async () => {
        const catalogOverrides = await api.overrides();
        update((s) => ({ ...s, catalogOverrides }));
      },
      setRating: (recipeId, rating) => update((s) => ({ ...s, ratings: { ...s.ratings, [recipeId]: rating } })),
      topPhotos,
      refreshFeedback: async () => {
        const [ratings, top] = await Promise.all([api.ratings(), api.topPhotos()]);
        update((s) => ({ ...s, ratings }));
        setTopPhotos(top);
      },
      imageFor: (recipe) => {
        // Eigene Fotos von anderen Geräten des Kontos kommen als Pfad im Bildspeicher (lib/dataSync.ts) – ohne Server
        // nicht zu sehen, dann gilt das nächste.
        for (const own of state.myPhotos) {
          const uri = own.recipeId === recipe.id ? resolveImageUri(own.uri, serverUrl()) : undefined;
          if (uri) return { uri };
        }
        const top = topPhotos[recipe.id];
        if (top) return { uri: top.uri, credit: top.authorName || undefined };
        // Fotos geteilter Rezepte liegen im Bildspeicher des Servers (Pfad statt data-URI, lib/serverImages.ts);
        // Katalogfotos – auch in Kopien – kommen aus der eigenen Datei.
        return withPhotoFile(resolveImage(recipe.media?.image, serverUrl()), RECIPE_PHOTO_FILES);
      },
      ratingAverages: () =>
        Object.fromEntries(Object.entries(state.ratings).filter(([, r]) => r.count > 0).map(([id, r]) => [id, r.avg])),
      // Ohne update: Die Antwort gilt für diesen Besitzer und geht nicht in den Abgleich (lib/dataSync.ts); mit Konto kommt
      // sie auf den anderen Geräten über GET /api/consents.
      aiStatus,
      giveAiConsent: async () => {
        const who = owner;
        consentEpoch.current++;
        if (hasServer()) {
          try {
            await recordConsent(() => api.giveConsent("ai", AI_CONSENT_VERSION));
          } catch (e) {
            return e instanceof ApiError && e.code === "network" ? "offline" : "failed";
          }
        }
        const answer = answerAiConsent(true, who);
        // Sofort, nicht erst nach dem nächsten Rendern: Gleich nach „Einverstanden“ geht die Anfrage los.
        setApiAiConsent(answer.version);
        setState((st) => ({ ...st, aiConsent: answer }));
        return "done";
      },
      switchOffAi: () => switchOffAiConsent(),
      directoryStatus: directory,
      setDirectoryListing: async (on: boolean) => {
        const who = owner;
        // Eine Antwort von GET /api/consents, die vorher losging, überschreibt diese nicht mehr.
        consentEpoch.current++;
        const { consent } = on ? await api.giveConsent("directory", DIRECTORY_CONSENT_VERSION) : await api.withdrawConsent("directory");
        setDirectoryConsent(fromServerDirectory(who, consent));
      },
      server,
      defaultServer: DEFAULT_SERVER,
      setServer: (custom) => {
        const target = withCustom(serverSetting, custom, DEFAULT_SERVER);
        if (target === serverSetting) return;
        const next = deviceIdFor(target, state.deviceId, randomDeviceId);
        // Beim bisherigen Server abmelden – die Anfrage geht noch dorthin (lib/api.ts), danach gilt die neue Adresse.
        if (session) api.logout().catch(() => {});
        setApiServer(effectiveServer(next.setting, DEFAULT_SERVER));
        setDeviceId(next.id);
        setAuthToken(null);
        setSession(null);
        setDeviceClaim(null);
        setConsentsFor(null);
        setDirectoryConsent(null);
        setTopPhotos({});
        setServerSetting(next.setting);
        setState((s) => ({ ...s, claimedFor: null }));
        AsyncStorage.setItem(SERVER_KEY, JSON.stringify(next.setting)).catch(() => {});
        // Mit dem neuen Server gleich abgleichen (Tagebuch auch ohne Konto) und dessen Bewertungen holen.
        sync.current.pulled = false;
        dataRef.current.asks++;
        dataRef.current.pulled = false;
        setServerLacks([]);
        setPhotoQuotaNotice(null);
        setSyncRequest((n) => n + 1);
        setDataSyncRequest((n) => n + 1);
      },
    };
  }, [state, session, diary, meals, pendingCount, ready, pendingPlan, topPhotos, storageIssues, syncState, dataSyncState, serverLacks, photoQuotaNotice, syncOn, owner, deviceId, backupStatus, syncStatus, aiStatus, directory, signedIn, claimed, consentsFor, refreshSync, runDataSync, refreshConsents, update, deviceClaim, serverSetting, server]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore muss innerhalb von StoreProvider verwendet werden");
  return store;
}
