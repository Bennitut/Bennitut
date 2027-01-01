import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, usePathname } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useI18n } from "./i18n";
import { NOTIFICATIONS_SUPPORTED, getNotificationPermission, syncReminders, watchReminderTaps } from "./notifications";
import { keepOpenOnTap } from "./reminderSchedule";
import { anyReminderOn, plannedReminders, type PlannedReminder, type ReminderInput } from "./reminders";
import { useStore } from "./store";

// Erinnerungen planen (Backlog V5.7 Teil 2): was lib/reminders.ts für die nächsten sieben Tage vorsieht, kommt über
// lib/notifications.ts zum Betriebssystem – beim Start, wenn die App wieder nach vorn kommt und kurz nach jeder Änderung
// an Plan, Gegessenem, Vorrat, Tagebuch, Sprache oder Einstellungen. Dazu der Tipp auf eine Erinnerung (Teil 3). Nur am
// Handy; im Browser gibt es keine Erinnerungen.

/** So lange nach der letzten Änderung wird geplant – Tippen im Profil oder ein Abgleich lösen so nur einmal aus. */
const SYNC_DELAY_MS = 1500;

/**
 * Merkt sich über Neustarts hinweg, dass beim Betriebssystem Erinnerungen liegen könnten. Nur dann muss die App bei
 * allem ausgeschaltet noch einmal absagen – etwa, wenn sie gleich nach dem Ausschalten beendet wurde.
 */
const SCHEDULED_KEY = "foodtracker/reminders/v1";

/** Unlesbar gilt als „vielleicht“: lieber einmal zu viel absagen als Erinnerungen weiterlaufen lassen. */
const readScheduledMark = () =>
  AsyncStorage.getItem(SCHEDULED_KEY)
    .then((value) => value !== null)
    .catch(() => true);
const writeScheduledMark = (scheduled: boolean) =>
  (scheduled ? AsyncStorage.setItem(SCHEDULED_KEY, "1") : AsyncStorage.removeItem(SCHEDULED_KEY)).catch(() => undefined);

const syncRequests = new Set<() => void>();

/** Gleich planen, ohne dass sich etwas im Store geändert hat – etwa, sobald Mitteilungen erlaubt sind. */
export function requestReminderSync(): void {
  for (const request of syncRequests) request();
}

/** Eingaben für `plannedReminders` aus dem Store, in der Sprache der App (ohne Uhrzeit – die kommt beim Planen dazu). */
export function useReminderInput(): Omit<ReminderInput, "now"> {
  const { reminders, plan, eatenMeals, diaryState, settings, pantry, ingredients, recipes } = useStore();
  const i18n = useI18n();
  const entries = diaryState.entries;
  const waterGoalMl = settings.waterGoalMl;
  return useMemo(
    () => ({
      settings: reminders,
      plan,
      eaten: eatenMeals,
      diary: entries,
      waterGoalMl,
      pantry,
      ingredients,
      texts: {
        language: i18n.language,
        t: i18n.t,
        mealType: i18n.mealType,
        // Wie auf „Heute“: der Name in der Sprache der App, sonst wie im Plan gespeichert.
        dish: (meal) => {
          const recipe = recipes.get(meal.recipeId);
          return recipe ? i18n.recipe(recipe).name : meal.recipeName;
        },
        ingredient: i18n.ingredientName,
      },
    }),
    [reminders, plan, eatenMeals, entries, waterGoalMl, pantry, ingredients, recipes, i18n],
  );
}

/**
 * Plant die Erinnerungen beim Betriebssystem (nur Geändertes, lib/reminderSchedule.ts). Immer nur ein Durchgang auf einmal;
 * was währenddessen passiert, holt ein weiterer Durchgang gleich danach nach. Ohne Erlaubnis plant sie nichts – das sagt
 * die Karte im Profil –, absagen geht immer. Ist alles aus und liegt nichts beim Betriebssystem (`SCHEDULED_KEY`), lädt
 * sie expo-notifications gar nicht erst.
 */
export function useReminderSync(): void {
  const { ready } = useStore();
  const input = useReminderInput();
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const running = useRef(false);
  const again = useRef(false);
  /** Eine Änderung wartet noch auf ihren Durchgang (entprellt). */
  const pending = useRef(false);
  /** Ob beim Betriebssystem Erinnerungen liegen könnten (`SCHEDULED_KEY`); null, bis es gelesen ist. */
  const scheduled = useRef<boolean | null>(null);

  const run = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        pending.current = false;
        const current = latest.current;
        const on = anyReminderOn(current.settings);
        if (scheduled.current === null) scheduled.current = await readScheduledMark();
        if (!on && !scheduled.current) continue;
        const now = new Date();
        const planned = plannedReminders({ ...current, now });
        // Ohne Erlaubnis kämen die Mitteilungen nicht an: warten, bis sie da ist (die Karte sagt es und fragt beim
        // Einschalten). Absagen geht immer.
        if (planned.length > 0 && (await getNotificationPermission()) !== "granted") continue;
        // Erst merken, dann planen – so sagt auch ein Neustart mitten im Planen später noch ab.
        if (planned.length > 0 && !scheduled.current) {
          scheduled.current = true;
          await writeScheduledMark(true);
        }
        // Ist alles aus, geht auch Fälliges weg, das das Betriebssystem noch nicht gezeigt hat (ohne `now`).
        await syncReminders(planned, current.texts.t("reminders.channel"), on ? now : undefined);
        if (!on) {
          scheduled.current = false;
          await writeScheduledMark(false);
        }
      } while (again.current);
    } catch {
      // Das Betriebssystem hat abgelehnt (selten): beim nächsten Anlass – Änderung oder Rückkehr in die App – noch einmal.
    } finally {
      running.current = false;
    }
  }, []);

  // Beim Start, sobald die Daten geladen sind, und kurz nach jeder Änderung.
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED || !ready) return;
    pending.current = true;
    const timer = setTimeout(() => void run(), SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, input, run]);

  // Zurück in der App: Die Zeit ist weitergelaufen – Vergangenes ist weg, für den nächsten Tag kommt Neues dazu. Auf dem
  // Weg in den Hintergrund eine wartende Änderung sofort planen: Danach hält iOS die App womöglich lange an, die
  // Benachrichtigungen aber kommen weiter (etwa gleich nach dem Ausschalten). Dazu, wenn die Karte im Profil darum bittet
  // (requestReminderSync).
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED || !ready) return;
    const request = () => void run();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active" || pending.current) request();
    });
    syncRequests.add(request);
    return () => {
      subscription.remove();
      syncRequests.delete(request);
    };
  }, [ready, run]);
}

/**
 * Ein Tipp auf eine Erinnerung öffnet „Heute“, die Einkaufsliste bzw. den Vorrat (Backlog V5.7 Teil 3) – auch, wenn die
 * App dafür erst startet. `dismissTo` schließt, was darüber offen ist (Rezept, Kochmodus, Profil), und wechselt den Tab
 * wie „Auf die Liste“ bei den Resten; ändern tut der Tipp nichts, und Bildschirme mit Eingaben bleiben offen
 * (`keepOpenOnTap`). Beobachtet wird ab dem Start, wenn beim Betriebssystem Erinnerungen liegen konnten (`SCHEDULED_KEY`
 * – nur dann kann ein Tipp die App gestartet haben), sonst ab dem ersten Einschalten; danach, bis die App endet. Vorher
 * lädt expo-notifications gar nicht erst.
 */
export function useReminderTaps(): void {
  const { ready, reminders } = useStore();
  const on = anyReminderOn(reminders);
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  useEffect(() => {
    currentPath.current = pathname;
  });
  /** Ob beim Start Erinnerungen beim Betriebssystem liegen konnten; null, bis es gelesen ist. */
  const [scheduledAtStart, setScheduledAtStart] = useState<boolean | null>(null);
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED || !ready) return;
    let cancelled = false;
    void readScheduledMark().then((maybe) => {
      if (!cancelled) setScheduledAtStart(maybe);
    });
    return () => {
      cancelled = true;
    };
  }, [ready]);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (stop.current || scheduledAtStart === null || !(scheduledAtStart || on)) return;
    // Den letzten Tipp nur beim Start öffnen: Schaltet man Erinnerungen erst später ein, stammt er von vorher, als die App
    // nicht hinsah – ihn jetzt zu öffnen, risse einen aus dem Profil.
    const open = (url: PlannedReminder["url"]) => {
      if (!keepOpenOnTap(currentPath.current)) router.dismissTo(url);
    };
    stop.current = watchReminderTaps(open, { replay: scheduledAtStart });
  }, [scheduledAtStart, on]);
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );
}
