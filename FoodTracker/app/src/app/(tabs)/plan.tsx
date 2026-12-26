import { Link, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useAiConsent } from "../../components/AiConsent";
import { AiStarting } from "../../components/AiStarting";
import { DayDialog } from "../../components/DayDialog";
import { RecipeThumb } from "../../components/RecipeThumb";
import { SyncConsentCard } from "../../components/SyncConsent";
import { Button, Card, Chip, ChipRow, ErrorText, Muted, Screen, ShowMore, SyncedInput, useAppTheme } from "../../components/ui";
import { ApiError, hasServer, api } from "../../lib/api";
import { MONTH_WEEKS, PlanError, matchesPreferences, planMonth, weekOfDay } from "../../lib/catalog";
import { addDays, daysBetween, formatDay } from "../../lib/dates";
import { dayOverview } from "../../lib/dayDialog";
import { basePeople, leftoverLink, linkLeftovers, peopleAt, replanWeek, type DayEditRefusal } from "../../lib/dayEdit";
import { useI18n } from "../../lib/i18n";
import { aggregatePantry, today } from "../../lib/pantry";
import { pastPlanDays, type PastMeal } from "../../lib/planHistory";
import { parseDayParam } from "../../lib/planRecipe";
import { planOptions } from "../../lib/profile";
import { plannedRecipeHref } from "../../lib/recipeAmounts";
import { PAGE_SIZE, firstPage } from "../../lib/recipeLists";
import { finishReplan, mealKey, prepareReplan } from "../../lib/replan";
import { useStore } from "../../lib/store";
import { MEAL_TYPES, type LockedMeal, type MonthPlan, type PlannedMeal, type Recipe, type WeekPlan } from "../../lib/types";

/** Kleinere Suchtiefe auf dem Handy: gleiche Qualität, halbe Rechenzeit. */
const DEVICE_EFFORT = 0.5;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function PlanScreen() {
  const { colors, styles } = useAppTheme();
  const store = useStore();
  const { settings, pantry, plan, setPlan, eatenMeals, markMealEaten, toggleLock, recipes, userRecipes, favoriteIds, catalog, ingredients } = store;
  const i18n = useI18n();
  const { t } = i18n;
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [swap, setSwap] = useState<PlannedMeal | null>(null);
  const [alternatives, setAlternatives] = useState<string[]>([]);
  const [alternativesLimit, setAlternativesLimit] = useState(PAGE_SIZE);
  const consent = useAiConsent();
  const todayIndex = plan ? daysBetween(plan.startDate, today()) : 0;
  const [selectedWeek, setSelectedWeek] = useState(() => weekOfDay(Math.max(0, todayIndex)));
  // „🕘 Verlauf“ statt einer Woche: vergangene Plan-Tage, in Seiten zu 30 Tagen (lib/planHistory.ts).
  const [showHistory, setShowHistory] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(PAGE_SIZE);
  // Tagesdialog (V4.2): Tag ab Planbeginn, dessen Gerichte gerade geändert werden.
  const [dayDialog, setDayDialog] = useState<number | null>(null);
  const loading = progress !== null;
  // „📅 Im Plan ansehen“ nach dem Einplanen (V5.2 Teil 3, `?date=<Kalendertag>&open=<Zeitpunkt>`): die Woche des Tages
  // und – heute und später – sein Tagesdialog. `open` ist jedes Mal ein anderer Wert, damit derselbe Tag auch ein zweites
  // Mal aufgeht (Muster „Zustand an Eingaben anpassen“ wie `?add=` im Vorrat); erst, wenn der Plan geladen ist.
  const { date: openDate, open: openAt } = useLocalSearchParams<{ date?: string; open?: string }>();
  const [openHandled, setOpenHandled] = useState<string | undefined>(undefined);
  if (openAt && openAt !== openHandled && plan) {
    setOpenHandled(openAt);
    const day = parseDayParam(openDate, plan);
    if (day !== null) {
      setShowHistory(false);
      setSelectedWeek(weekOfDay(day));
      if (day >= todayIndex) setDayDialog(day);
    }
  }
  const closeDayDialog = () => {
    setDayDialog(null);
    // Sonst öffnet ein Neuladen im Browser den Tag noch einmal.
    if (openAt) router.setParams({ date: undefined, open: undefined });
  };

  const options = planOptions(settings);

  /** Was der Planer auf dem Handy bekommt; fixierte und entfernte Plätze kommen je nach Anlass dazu. */
  const plannerRequest = () => ({
    ...options,
    people: settings.people,
    kcalPerPersonPerDay: settings.kcalPerPersonPerDay,
    mealTypes: settings.mealTypes,
    pantry: aggregatePantry(pantry),
    favoriteRecipeIds: favoriteIds,
    recipeRatings: store.ratingAverages(),
    effort: DEVICE_EFFORT,
  });

  /**
   * Plant den Monat ab Woche `fromWeek` (frühere Wochen bleiben, wie sie sind).
   * Mit Wünschen schlägt Claude über den Server neue Rezepte vor; sonst rechnet das Handy selbst.
   */
  const createPlan = async (fromWeek = 0, extraLock?: LockedMeal) => {
    if (!settings.onboarded) {
      router.push("/onboarding");
      return;
    }
    // Ohne Server (Web-Version) gibt es kein Wunschfeld; früher eingetragene Wünsche bleiben gespeichert,
    // lösen aber keine Anfrage und keinen Hinweis „braucht eine Verbindung“ aus. Wünsche zählen nur für den ganzen Monat.
    const wishes = hasServer() && fromWeek === 0 ? settings.preferences.trim() : "";
    // Wünsche gehen an die KI: vorher fragen. Ohne Erlaubnis plant das Handy wie ohne Wünsche.
    const useWishes = wishes !== "" && (await consent.ask("wishes"));
    setError(null);
    setNotice(wishes && !useWishes ? t("plan.aiDeclined") : null);
    setProgress(fromWeek + 1);
    // Vergangenes und Gegessenes bleibt, wie es war (lib/replan.ts). Ab der ersten Woche rechnet der Planer mit dem Vorrat
    // von heute – der enthält, was Gerichte aus Vorrat nehmen, den der Plan nicht kannte (V5.2 Teil 3b); ab einer
    // späteren Woche mit dem Rest der Vorwoche, dann bringen die Gerichte ihn mit.
    const replan = prepareReplan({
      plan,
      fromWeek,
      swapped: extraLock,
      fromStock: fromWeek > 0,
      mealTypes: settings.mealTypes,
      today: today(),
      eaten: eatenMeals,
      hasRecipe: (id) => recipes.has(id),
    });
    const { startDate, keepWeeks, locked, skipped, slotPeople } = replan;
    // Doppelt gekochte Gerichte und ihre Reste (V5.3) bleiben ein Paar, auch mit einer Woche, die bleibt.
    const linked = (month: MonthPlan, extra: Recipe[] = []) =>
      linkLeftovers(finishReplan(month, replan), { ingredients, recipe: (id) => recipes.get(id) ?? extra.find((r) => r.id === id) });
    // Was im Tagesdialog geändert wurde: hinzugefügte Gerichte sind fixiert, entfernte Mahlzeiten plant er nicht, Plätze
    // mit Gästen für deren Personen.
    const request = { ...plannerRequest(), locked, skipped, slotPeople };

    if (useWishes) {
      try {
        const result = await api.plan({ ...request, startDate, recipes: userRecipes, preferences: wishes, language: i18n.language });
        setPlan(linked(result.plan, result.extraRecipes), result.extraRecipes);
        setProgress(null);
        return;
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "network") {
          setError(i18n.error(e));
          setProgress(null);
          return;
        }
        setNotice(t("plan.aiOffline"));
      }
    }

    try {
      let month: MonthPlan = { startDate, weeks: keepWeeks };
      for (let week = keepWeeks.length; week < MONTH_WEEKS.length; week++) {
        setProgress(week + 1);
        // Kurz Luft holen, damit die Fortschrittsanzeige erscheint.
        await wait(30);
        month = planMonth({
          request,
          recipes: [...catalog.recipes, ...userRecipes],
          ingredients,
          startDate,
          keepWeeks: month.weeks,
          untilWeek: week + 1,
        });
      }
      setPlan(linked(month), []);
      setSelectedWeek(Math.max(fromWeek, weekOfDay(Math.max(0, daysBetween(startDate, today())))));
      setShowHistory(false);
    } catch (e) {
      setError(e instanceof PlanError ? t(`errors.plan_${e.code}`) : i18n.error(e));
    } finally {
      setProgress(null);
    }
  };

  /**
   * „Rest der Woche neu berechnen“ im Tagesdialog (V4.2 Teil 3b): nur die Woche des Tages, um die Änderungen herum; die
   * anderen Wochen behalten ihre Gerichte (lib/dayEdit.ts). Ohne KI-Wünsche – die gelten nur für den ganzen Monat.
   * Gibt die Fehlermeldung für den Dialog zurück oder null.
   */
  const replanRestOfWeek = async (day: number): Promise<string | null> => {
    if (!plan) return null;
    setNotice(null);
    setProgress(weekOfDay(day) + 1);
    // Kurz Luft holen, damit der Fortschritt erscheint.
    await wait(30);
    try {
      const month = replanWeek({
        plan,
        day,
        request: plannerRequest(),
        recipes: [...catalog.recipes, ...userRecipes],
        ingredients,
        today: today(),
        eaten: eatenMeals,
        recipe: (id) => recipes.get(id),
      });
      setPlan(month, []);
      return null;
    } catch (e) {
      return e instanceof PlanError ? t(`errors.plan_${e.code}`) : i18n.error(e);
    } finally {
      setProgress(null);
    }
  };

  // Nach dem Fragebogen direkt den ersten Plan erstellen. Der Start läuft im nächsten Tick,
  // damit der Effekt nicht selbst State setzt (sonst rendert alles doppelt) und ein doppelt
  // ausgeführter Effekt (Strict Mode) nicht zwei Pläne rechnet.
  useEffect(() => {
    if (!store.pendingPlan || !settings.onboarded) return;
    const timer = setTimeout(() => {
      store.setPendingPlan(false);
      createPlan(0);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.pendingPlan, settings.onboarded]);

  const openSwap = (meal: PlannedMeal) => {
    const ids = [...new Map([...catalog.recipes, ...userRecipes].map((r) => [r.id, r])).values()]
      .filter((r) => r.mealTypes.includes(meal.mealType) && matchesPreferences(r, options, ingredients))
      .map((r) => r.id);
    // Favoriten zuerst.
    setAlternatives(ids.sort((a, b) => Number(favoriteIds.includes(b)) - Number(favoriteIds.includes(a))));
    setAlternativesLimit(PAGE_SIZE);
    setSwap(meal);
  };
  // Ohne Einschränkungen passen fast 190 Rezepte: zuerst nur einen Teil zeigen, jede Zeile lädt ein Foto (siehe PAGE_SIZE).
  const alternativesPage = firstPage(alternatives, alternativesLimit);

  const chooseAlternative = (recipeId: string) => {
    if (!swap) return;
    const target = swap;
    setSwap(null);
    // Ab der Woche des getauschten Gerichts neu planen, damit die Einkäufe wieder aufgehen.
    createPlan(weekOfDay(target.day), { day: target.day, mealType: target.mealType, recipeId });
  };

  const prefSummary = [
    t(`diets.${settings.diet}`),
    ...settings.rules.map((r) => t(`rules.${r}`)),
    settings.allergens.length > 0 ? t("plan.allergiesShort", { list: settings.allergens.map((a) => t(`allergens.${a}`)).join(", ") }) : null,
    t("common.perPerson", { kcal: settings.kcalPerPersonPerDay }),
  ].filter(Boolean);

  const week: WeekPlan | undefined = plan?.weeks[selectedWeek];
  const days = week ? Array.from({ length: week.days }, (_, i) => week.startDay + i) : [];
  const allDailyKcal = plan ? plan.weeks.flatMap((w) => w.dailyKcalPerPerson) : [];
  const monthPrice = plan ? plan.weeks.reduce((s, w) => s + w.totalPrice, 0) : 0;
  const avgKcal = allDailyKcal.length ? Math.round(allDailyKcal.reduce((a, b) => a + b, 0) / allDailyKcal.length) : 0;
  // Verlauf: vergangene Tage früherer Pläne und des aktuellen, neueste zuerst – nur berechnet, wenn er offen ist.
  const thisYear = today().slice(0, 4);
  const historyPage = firstPage(showHistory ? pastPlanDays(store.planHistory, plan, eatenMeals, today()) : [], historyLimit);

  /** Gäste an einem Gericht zurück auf die Zahl seiner Woche (V4.3) – ein Tipp, ändern lässt es sich im Tagesdialog. */
  const resetPeople = (meal: PlannedMeal, people: number) => {
    const refused: DayEditRefusal | null = store.editPlanDay({ kind: "people", slot: { day: meal.day, mealType: meal.mealType }, people });
    setError(refused ? t(refused === "past" || refused === "eaten" ? `plan.dayRefused_${refused}` : "plan.dayRefused_changed") : null);
  };

  const renderMeal = (meal: PlannedMeal) => {
    const recipe = recipes.get(meal.recipeId);
    const name = recipe ? i18n.recipe(recipe).name : meal.recipeName;
    const eaten = eatenMeals.includes(mealKey(meal));
    const image = recipe ? store.imageFor(recipe) : undefined;
    // Gäste (V4.3): „👥 6“ an Gerichten für andere als die Zahl ihrer Woche.
    const people = peopleAt(plan!, meal, settings.people);
    const base = basePeople(plan!, meal.day, settings.people);
    // Doppelt gekocht bzw. Reste (V5.3): wann die Reste kommen bzw. von welchem Gericht sie sind.
    const link = leftoverLink(plan!, meal);
    return (
      <View key={mealKey(meal)} style={{ gap: 4, paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
        {/* Das Rezept mit dem Platz: Zutaten für alle, die dort essen, samt Resteverwertung (V4.3 Teil 3b). */}
        <Pressable onPress={() => router.push(plannedRecipeHref(plan!.startDate, meal))} style={[styles.row, { justifyContent: "flex-start" }]}>
          <RecipeThumb image={image} />
          <View style={{ flex: 1, gap: 2 }}>
            <Muted>
              {i18n.mealType(meal.mealType)}
              {meal.locked ? " · 🔒" : ""}
              {favoriteIds.includes(meal.recipeId) ? " · ♥" : ""}
              {people !== base ? ` · 👥 ${people}` : ""}
            </Muted>
            <Text style={[styles.text, { fontWeight: "600" }]}>{name}</Text>
            <Muted>
              {t("common.portions", { n: i18n.number(meal.portions) })} · {t("common.perPerson", { kcal: meal.nutrientsPerPortion.kcal })}
            </Muted>
            {link ? (
              <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>
                {t(link.kind === "leftovers" ? "plan.doubled" : "plan.leftoverOf", {
                  day: formatDay(addDays(plan!.startDate, link.day), i18n.language),
                  meal: i18n.mealType(link.mealType),
                })}
              </Text>
            ) : null}
            {link?.kind === "leftoverOf" && !eaten && meal.day >= todayIndex ? <Muted>{t("plan.fridgeShort")}</Muted> : null}
          </View>
        </Pressable>
        {meal.extras.length > 0 ? (
          <Text style={[styles.muted, { color: colors.primary }]}>
            {t("plan.extras", { list: meal.extras.map((e) => `${i18n.amount(e.amount, e.unit)} ${i18n.ingredientName(e.ingredientId)}`).join(", ") })}
          </Text>
        ) : null}
        <ChipRow>
          <Chip label={eaten ? t("plan.eaten") : t("plan.markEaten")} selected={eaten} disabled={eaten} onPress={() => markMealEaten(meal, name)} />
          <Chip label={meal.locked ? `🔒 ${t("plan.unlock")}` : t("plan.lock")} selected={meal.locked} onPress={() => toggleLock(meal)} />
          {/* Gegessenes ist im Tagebuch und aus dem Vorrat gebucht: nicht mehr tauschen. */}
          <Chip label={`⇄ ${t("plan.swap")}`} onPress={() => openSwap(meal)} disabled={loading || eaten} />
          {people !== base && !eaten && meal.day >= todayIndex && recipe ? (
            <Chip label={`👥 ${t("plan.peopleReset", { n: base })}`} onPress={() => resetPeople(meal, base)} disabled={loading} />
          ) : null}
        </ChipRow>
      </View>
    );
  };

  /** Gericht im Verlauf: nur zum Ansehen; das Rezept öffnet sich, solange es das Rezept noch gibt. */
  const renderPastMeal = (date: string, meal: PastMeal) => {
    const recipe = recipes.get(meal.recipeId);
    const content = (
      <View style={{ gap: 2 }}>
        <Muted>{i18n.mealType(meal.mealType)}</Muted>
        <Text style={[styles.text, { fontWeight: "600" }]}>{recipe ? i18n.recipe(recipe).name : meal.recipeName}</Text>
        <Muted>
          {t("common.portions", { n: i18n.number(meal.portions) })} · {t("common.perPerson", { kcal: meal.kcalPerPortion })}
        </Muted>
        {meal.eaten ? <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>{t("plan.historyEaten")}</Text> : null}
      </View>
    );
    return (
      <View key={`${date}:${meal.mealType}`} style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
        {recipe ? (
          <Pressable onPress={() => router.push(`/recipe/${encodeURIComponent(meal.recipeId)}`)} accessibilityRole="button">
            {content}
          </Pressable>
        ) : (
          content
        )}
      </View>
    );
  };

  return (
    <Screen>
      {consent.dialog}
      {/* Neues Gerät nach der Anmeldung: Plan und Essgewohnheiten kommen erst nach „Ja, abgleichen“ vom Konto. */}
      {!settings.onboarded ? <SyncConsentCard /> : null}
      {!settings.onboarded ? (
        <Card title={t("plan.onboardingTitle")} icon="👋">
          <Muted>{t("plan.onboardingText")}</Muted>
          <Button label={t("plan.onboardingStart")} onPress={() => router.push("/onboarding")} />
          {/* Neues Gerät: erst anmelden, dann kommen Plan und Essgewohnheiten vom Konto (lib/dataSync.ts). */}
          {hasServer() && !store.auth ? (
            <>
              <Muted>{t("plan.onboardingSignInText")}</Muted>
              <Button label={t("plan.onboardingSignIn")} variant="secondary" onPress={() => router.push("/login")} />
            </>
          ) : null}
        </Card>
      ) : (
        <Card title={plan ? t("plan.monthSummary") : t("plan.createMonth")} icon="📅">
          <Text style={styles.text}>{prefSummary.join(" · ")}</Text>
          <Link href="/onboarding" style={[styles.text, { color: colors.primary }]}>
            {t("plan.editPreferences")} ›
          </Link>
          {/* Wünsche für neue KI-Rezepte braucht Claude über den Server; ohne ihn bleibt die Karte aufgeräumt. */}
          {hasServer() ? (
            <SyncedInput
              placeholder={t("plan.wishesPlaceholder")}
              value={settings.preferences}
              // So viel nimmt der Server für Wünsche an (POST /api/plan).
              maxLength={1000}
              onChangeValue={(preferences) => store.updateSettings({ preferences })}
            />
          ) : null}
          <Muted>{t("plan.pantryHint", { n: aggregatePantry(pantry).length })}</Muted>
          <Button label={plan ? t("plan.recreate") : t("plan.createMonth")} onPress={() => createPlan(0)} loading={loading} />
          {loading ? <Muted>{t("plan.progress", { n: progress!, total: MONTH_WEEKS.length })}</Muted> : null}
          <AiStarting />
          {plan && !loading ? <Muted>{t("plan.replanHint")}</Muted> : null}
          {notice ? <Text style={styles.warning}>{notice}</Text> : null}
          <ErrorText message={error} />
        </Card>
      )}

      {plan ? (
        <Card>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[
              { emoji: "💶", value: i18n.price(monthPrice), label: t("plan.statPrice"), tint: colors.accentTint, color: colors.warning },
              { emoji: "🍽️", value: String(plan.weeks.reduce((n, w) => n + w.meals.length, 0)), label: t("plan.statMeals"), tint: colors.selected, color: colors.primary },
              { emoji: "🔥", value: String(avgKcal), label: t("plan.statKcal"), tint: colors.violetTint, color: colors.violet },
            ].map((stat) => (
              <View key={stat.label} style={{ flex: 1, backgroundColor: stat.tint, borderRadius: 16, padding: 10, alignItems: "center", gap: 2 }}>
                <Text style={{ fontSize: 20 }}>{stat.emoji}</Text>
                <Text style={{ fontSize: 16, fontWeight: "800", color: stat.color }} numberOfLines={1} adjustsFontSizeToFit>
                  {stat.value}
                </Text>
                <Text style={[styles.muted, { textAlign: "center" }]}>{stat.label}</Text>
              </View>
            ))}
          </View>
          {plan.weeks.flatMap((w) => w.spoilageWarnings).map((w) => (
            <Text key={`${w.ingredientId}-${w.day}`} style={styles.warning}>
              {t("plan.spoilage", { name: i18n.ingredientName(w.ingredientId), days: w.shelfLifeDays, day: w.day + 1 })}
            </Text>
          ))}
        </Card>
      ) : null}

      {plan ? (
        <ChipRow>
          {plan.weeks.map((w, i) => (
            <Chip
              key={i}
              label={`${t("plan.week", { n: i + 1 })} · ${formatDay(addDays(plan.startDate, w.startDay), i18n.language)}`}
              selected={!showHistory && selectedWeek === i}
              onPress={() => {
                setShowHistory(false);
                setSelectedWeek(i);
              }}
            />
          ))}
          <Chip
            label={t("plan.history")}
            selected={showHistory}
            onPress={() => {
              setShowHistory(true);
              setHistoryLimit(PAGE_SIZE);
            }}
          />
        </ChipRow>
      ) : null}

      {plan && showHistory ? (
        <>
          <Muted>{t(historyPage.total === 0 ? "plan.historyEmpty" : "plan.historyIntro")}</Muted>
          {historyPage.shown.map((day) => (
            <Card key={day.date} style={{ paddingTop: 0, overflow: "hidden" }}>
              <View style={{ marginHorizontal: -18, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: colors.selected }}>
                <Text style={[styles.cardTitle, { color: colors.primary }]} accessibilityRole="header">
                  📅 {formatDay(day.date, i18n.language, day.date.slice(0, 4) !== thisYear)}
                </Text>
              </View>
              {day.meals.map((meal) => renderPastMeal(day.date, meal))}
            </Card>
          ))}
          <ShowMore shown={historyPage.shown.length} total={historyPage.total} onPress={() => setHistoryLimit((n) => n + PAGE_SIZE)} />
        </>
      ) : null}

      {week && !showHistory ? <Muted>{t("plan.weekPrice", { price: t("plan.approx", { price: i18n.price(week.totalPrice) }) })}</Muted> : null}

      {(showHistory ? [] : days).map((day) => {
        const isToday = day === todayIndex;
        // Heute und später: Kopfzeile antippen öffnet den Tagesdialog (Gerichte ersetzen, entfernen, hinzufügen).
        const editable = day >= todayIndex;
        const skipped = dayOverview(plan!, day, { todayIndex, eaten: eatenMeals, people: settings.people })?.slots.filter((s) => s.skipped) ?? [];
        const headerText = isToday ? colors.primaryText : colors.primary;
        return (
          <Card key={day} style={{ paddingTop: 0, overflow: "hidden" }}>
            {/* Farbige Kopfzeile je Tag; heute in Grün hervorgehoben. */}
            <Pressable
              onPress={() => setDayDialog(day)}
              disabled={!editable || loading}
              accessibilityRole={editable ? "button" : undefined}
              style={({ pressed }) => ({
                marginHorizontal: -18,
                paddingHorizontal: 18,
                paddingVertical: 12,
                backgroundColor: isToday ? colors.primary : colors.selected,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontSize: 18 }}>{isToday ? "⭐" : "📅"}</Text>
              <Text style={[styles.cardTitle, { flex: 1, color: headerText }]}>
                {formatDay(addDays(plan!.startDate, day), i18n.language)}
                {isToday ? ` · ${t("tabs.today")}` : ""}
              </Text>
              {editable ? <Text style={{ fontSize: 14, fontWeight: "700", color: headerText }}>✏️ {t("plan.dayEdit")}</Text> : null}
            </Pressable>
            {/* Gerichte und entfernte Mahlzeiten („… entfällt“) in der Reihenfolge Frühstück, Mittag-, Abendessen. */}
            {[...week!.meals.filter((m) => m.day === day).map((meal) => ({ mealType: meal.mealType, meal })), ...skipped]
              .sort((a, b) => MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType))
              .map((entry) =>
                entry.meal ? (
                  renderMeal(entry.meal)
                ) : (
                  <View key={entry.mealType} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: colors.border }}>
                    <Muted>{t("plan.daySkipped", { meal: i18n.mealType(entry.mealType) })}</Muted>
                  </View>
                ),
              )}
          </Card>
        );
      })}

      <DayDialog day={dayDialog} onClose={closeDayDialog} onReplanWeek={replanRestOfWeek} replanning={loading} />

      <Modal visible={swap !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSwap(null)}>
        <View style={[styles.screen, { padding: 16, gap: 12 }]}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, { flex: 1 }]}>
              {swap && plan ? t("plan.swapTitle", { meal: i18n.mealType(swap.mealType), day: formatDay(addDays(plan.startDate, swap.day), i18n.language) }) : ""}
            </Text>
            <Button label={t("common.close")} variant="secondary" onPress={() => setSwap(null)} />
          </View>
          <Muted>{t("plan.swapHint")}</Muted>
          {alternatives.length === 0 ? (
            <Muted>{t("plan.noAlternatives")}</Muted>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
              {alternativesPage.shown.map((id) => {
                const recipe = recipes.get(id);
                if (!recipe) return null;
                return (
                  <Pressable key={id} onPress={() => chooseAlternative(id)} style={[styles.card, styles.row, { justifyContent: "flex-start" }]} accessibilityRole="button">
                    <RecipeThumb image={store.imageFor(recipe)} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.text}>
                        {favoriteIds.includes(id) ? "♥ " : ""}
                        {i18n.recipe(recipe).name}
                      </Text>
                      <Muted>{t("common.minutes", { n: recipe.cookMinutes })}</Muted>
                    </View>
                  </Pressable>
                );
              })}
              <ShowMore shown={alternativesPage.shown.length} total={alternativesPage.total} onPress={() => setAlternativesLimit((n) => n + PAGE_SIZE)} />
            </ScrollView>
          )}
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
        </View>
      </Modal>
    </Screen>
  );
}
