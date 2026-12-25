import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { weekOfDay } from "../lib/catalog";
import { confirmAction } from "../lib/confirmDialog";
import { addDays, daysBetween, formatDay } from "../lib/dates";
import { dayOverview, peopleRange, preferenceConflicts, recipeChoices, type DaySlot, type PreferenceConflicts } from "../lib/dayDialog";
import type { DayEdit, DayEditRefusal } from "../lib/dayEdit";
import { useI18n } from "../lib/i18n";
import { today } from "../lib/pantry";
import { unknownStock } from "../lib/planRecipe";
import { planOptions } from "../lib/profile";
import { plannedRecipeHref } from "../lib/recipeAmounts";
import { PAGE_SIZE, firstPage } from "../lib/recipeLists";
import { useStore } from "../lib/store";
import { MAX_MEAL_PEOPLE, type MealType, type PlannedMeal, type Recipe } from "../lib/types";
import { RecipeThumb } from "./RecipeThumb";
import { Button, Chip, ChipRow, ErrorText, Input, Muted, ShowMore, useAppTheme } from "./ui";

/** Welches Gericht gerade ausgewählt wird: ersetzen (mit dem bisherigen Rezept) oder an einem leeren Platz hinzufügen. */
type Picking = { mealType: MealType; kind: "replace"; current: string } | { mealType: MealType; kind: "add" };
/** Wofür gerade die Personen gewählt werden (V4.3): eine Mahlzeit oder der ganze Tag (`null`). */
type PeoplePick = { mealType: MealType | null };

/**
 * Tagesdialog im Plan (Backlog V4.2 Teil 2): die Mahlzeiten eines Tages – je Gericht „Ersetzen“ und „Entfernen“, für
 * entfernte und nicht geplante Mahlzeiten „Hinzufügen“ –, dazu die Kalorien des Tages neben dem Ziel. Die anderen Tage
 * bleiben, die Einkaufsliste rechnet nach (lib/dayEdit.ts); vergangene Tage und Gegessenes nur ansehen. Darunter
 * „Rest der Woche neu berechnen“ (Teil 3b): Der Plan-Tab plant die Woche des Tages um die Änderungen herum neu.
 * Gäste (V4.3 Teil 3a): je Gericht „👥 2“ und oben „Personen am Tag“ – Auswahl von 1 bis 20, zurück auf die Zahl der Woche.
 * Ein Tipp aufs Gericht schließt den Dialog und öffnet das Rezept mit den Mengen für alle am Platz (Teil 3b).
 */
export function DayDialog({
  day,
  onClose,
  onReplanWeek,
  replanning,
}: {
  day: number | null;
  onClose: () => void;
  /** Plant die Woche des Tages neu (`replanWeek` in lib/dayEdit.ts); gibt die Fehlermeldung zurück oder null. */
  onReplanWeek: (day: number) => Promise<string | null>;
  /** Der Plan wird gerade berechnet: Solange ändert der Dialog nichts, der Knopf zeigt den Fortschritt. */
  replanning: boolean;
}) {
  const { colors, styles } = useAppTheme();
  const store = useStore();
  const { plan, settings, eatenMeals, recipes, favoriteIds, ingredients, pantry } = store;
  const i18n = useI18n();
  const { t } = i18n;
  const [picking, setPicking] = useState<Picking | null>(null);
  const [peoplePick, setPeoplePick] = useState<PeoplePick | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [error, setError] = useState<string | null>(null);
  // Woche (ab 1), die gerade neu berechnet wurde – für „✓ Woche 2 ist neu berechnet.“
  const [replanned, setReplanned] = useState<number | null>(null);
  // Der Tag, der gerade offen ist: Kommt das Neuberechnen erst nach dem Schließen zurück, zeigt der Dialog nichts mehr an.
  const openDay = useRef(day);
  useEffect(() => {
    openDay.current = day;
  });

  const view =
    plan && day !== null
      ? dayOverview(plan, day, { todayIndex: daysBetween(plan.startDate, today()), eaten: eatenMeals, people: settings.people, hasRecipe: (id) => recipes.has(id) })
      : null;
  const dayLabel = plan && day !== null ? formatDay(addDays(plan.startDate, day), i18n.language) : "";
  const options = planOptions(settings);
  const week = day !== null ? weekOfDay(day) + 1 : 0;

  const close = () => {
    setPicking(null);
    setPeoplePick(null);
    setQuery("");
    setError(null);
    setReplanned(null);
    onClose();
  };
  const pick = (next: Picking) => {
    setQuery("");
    setLimit(PAGE_SIZE);
    setError(null);
    setReplanned(null);
    setPicking(next);
  };

  const apply = (edit: DayEdit) => {
    const refused: DayEditRefusal | null = store.editPlanDay(edit);
    setPicking(null);
    setPeoplePick(null);
    if (!refused) setError(null);
    else setError(t(refused === "past" || refused === "eaten" ? `plan.dayRefused_${refused}` : "plan.dayRefused_changed"));
  };

  const replanWeek = async () => {
    if (day === null || replanning) return;
    setError(null);
    setReplanned(null);
    const failed = await onReplanWeek(day);
    if (openDay.current !== day) return;
    if (failed) setError(failed);
    else setReplanned(weekOfDay(day) + 1);
  };

  const remove = async (slot: DaySlot) => {
    if (day === null || !slot.meal) return;
    const recipe = recipes.get(slot.meal.recipeId);
    const ok = await confirmAction({
      title: t("plan.dayRemoveConfirm", { meal: i18n.mealType(slot.mealType), day: dayLabel }),
      message: t("plan.dayRemoveMessage", { name: recipe ? i18n.recipe(recipe).name : slot.meal.recipeName }),
      confirm: t("plan.dayRemove"),
      cancel: t("common.cancel"),
    });
    if (ok) apply({ kind: "remove", slot: { day, mealType: slot.mealType } });
  };

  const choose = (recipe: Recipe) => {
    if (day === null || !picking) return;
    const slot = { day, mealType: picking.mealType };
    // Wie beim Einplanen (V5.2 Teil 3b): Was nach dem Planen in den Vorrat kam, kauft die Einkaufsliste nicht noch einmal.
    const stock = plan ? unknownStock(plan, day, recipe, pantry, { today: today(), eaten: eatenMeals, recipe: (id) => recipes.get(id), ingredients }) : [];
    const fromStock = stock.length > 0 ? { fromStock: stock } : {};
    apply(picking.kind === "replace" ? { kind: "replace", slot, recipe, ...fromStock } : { kind: "add", slot, recipe, ...fromStock });
  };

  /** Das Rezept mit dem Platz (lib/recipeAmounts.ts); der Dialog schließt vorher, sonst läge er über dem Rezept. */
  const openRecipe = (meal: PlannedMeal) => {
    if (!plan) return;
    const href = plannedRecipeHref(plan.startDate, meal);
    close();
    router.push(href);
  };

  const pickPeople = (next: PeoplePick) => {
    setError(null);
    setReplanned(null);
    setPeoplePick(next);
  };

  /** Personen für die gewählte Mahlzeit bzw. den ganzen Tag; die Zahl der Woche setzt zurück (lib/dayEdit.ts). */
  const choosePeople = (people: number) => {
    if (day === null || !peoplePick) return;
    apply(peoplePick.mealType ? { kind: "people", slot: { day, mealType: peoplePick.mealType }, people } : { kind: "dayPeople", day, people });
  };

  /** „⚠️ Passt nicht zu deinen Angaben: Vegetarisch · Gluten · Champignons · Halal“ – die Begriffe wie im Fragebogen. */
  const conflictText = (c: PreferenceConflicts) =>
    t("plan.dayConflict", {
      list: [
        ...(c.diet ? [t(`diets.${settings.diet}`)] : []),
        ...c.allergens.map((a) => t(`allergens.${a}`)),
        ...c.dislikes.map((id) => i18n.ingredientName(id)),
        ...c.rules.map((r) => t(`rules.${r}`)),
      ].join(" · "),
    });

  const renderSlot = (slot: DaySlot) => {
    const meal = slot.meal;
    if (!meal) {
      return (
        <View key={slot.mealType} style={[styles.card, { gap: 8 }]}>
          <Muted>
            {t(slot.skipped ? "plan.daySkipped" : "plan.dayNotPlanned", { meal: i18n.mealType(slot.mealType) })}
            {view && slot.people !== view.people ? ` · 👥 ${slot.people}` : ""}
          </Muted>
          {slot.editable ? (
            <ChipRow>
              <Chip label={`＋ ${t("plan.dayAdd")}`} onPress={() => pick({ mealType: slot.mealType, kind: "add" })} disabled={replanning} />
            </ChipRow>
          ) : null}
        </View>
      );
    }
    const recipe = recipes.get(meal.recipeId);
    return (
      <View key={slot.mealType} style={[styles.card, { gap: 8 }]}>
        <Pressable
          onPress={() => openRecipe(meal)}
          disabled={!recipe || replanning}
          accessibilityRole={recipe ? "button" : undefined}
          style={[styles.row, { justifyContent: "flex-start" }]}
        >
          <RecipeThumb image={recipe ? store.imageFor(recipe) : undefined} />
          <View style={{ flex: 1, gap: 2 }}>
            <Muted>
              {i18n.mealType(meal.mealType)}
              {meal.locked ? " · 🔒" : ""}
              {favoriteIds.includes(meal.recipeId) ? " · ♥" : ""}
              {/* Gäste: auch dort sichtbar, wo sich die Zahl nicht mehr ändern lässt (gegessen, vergangen). */}
              {view && slot.people !== view.people && !slot.peopleEditable ? ` · 👥 ${slot.people}` : ""}
            </Muted>
            <Text style={[styles.text, { fontWeight: "600" }]}>{recipe ? i18n.recipe(recipe).name : meal.recipeName}</Text>
            <Muted>
              {t("common.portions", { n: i18n.number(meal.portions) })} · {t("common.perPerson", { kcal: meal.nutrientsPerPortion.kcal })}
            </Muted>
            {slot.eaten ? <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>{t("plan.historyEaten")}</Text> : null}
          </View>
        </Pressable>
        {slot.editable ? (
          <ChipRow>
            <Chip
              label={`⇄ ${t("plan.dayReplace")}`}
              onPress={() => pick({ mealType: slot.mealType, kind: "replace", current: meal.recipeId })}
              disabled={replanning}
            />
            <Chip label={`🗑️ ${t("plan.dayRemove")}`} onPress={() => remove(slot)} disabled={replanning} />
            {/* Gäste (V4.3): nicht bei einem Gericht, dessen Rezept es nicht mehr gibt – die Liste ließe sich nicht nachrechnen. */}
            {slot.peopleEditable ? (
              <Chip
                label={`👥 ${slot.people}`}
                accessibilityLabel={t("plan.peopleA11y", { n: slot.people })}
                selected={view !== null && slot.people !== view.people}
                onPress={() => pickPeople({ mealType: slot.mealType })}
                disabled={replanning}
              />
            ) : null}
          </ChipRow>
        ) : null}
      </View>
    );
  };

  const renderPicker = (current: Picking) => {
    const choices = recipeChoices(recipes.values(), {
      mealType: current.mealType,
      favorites: favoriteIds,
      query,
      name: (recipe) => i18n.recipe(recipe).name,
      fits: (recipe) => preferenceConflicts(recipe, options, ingredients) === null,
      exclude: current.kind === "replace" ? current.current : undefined,
    });
    // Alle Rezepte wären über 200 Fotos auf einmal: zuerst nur einen Teil (wie beim Tauschen).
    const page = firstPage(choices, limit);
    return (
      <>
        <View style={styles.row}>
          <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
            {t("plan.dayPickTitle", { meal: i18n.mealType(current.mealType), day: dayLabel })}
          </Text>
          <Button label={t("common.back")} variant="secondary" onPress={() => setPicking(null)} />
        </View>
        <Input
          placeholder={t("plan.daySearch")}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setLimit(PAGE_SIZE);
          }}
          clearButtonMode="while-editing"
          autoCorrect={false}
        />
        {page.total === 0 ? (
          <Muted>{t("plan.dayNoMatch")}</Muted>
        ) : (
          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {page.shown.map((recipe) => {
              const conflicts = preferenceConflicts(recipe, options, ingredients);
              return (
                <Pressable
                  key={recipe.id}
                  onPress={() => choose(recipe)}
                  style={[styles.card, styles.row, { justifyContent: "flex-start" }]}
                  accessibilityRole="button"
                >
                  <RecipeThumb image={store.imageFor(recipe)} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.text}>
                      {favoriteIds.includes(recipe.id) ? "♥ " : ""}
                      {i18n.recipe(recipe).name}
                    </Text>
                    <Muted>{t("common.minutes", { n: recipe.cookMinutes })}</Muted>
                    {conflicts ? <Text style={styles.warning}>{conflictText(conflicts)}</Text> : null}
                  </View>
                </Pressable>
              );
            })}
            <ShowMore shown={page.shown.length} total={page.total} onPress={() => setLimit((n) => n + PAGE_SIZE)} />
          </ScrollView>
        )}
      </>
    );
  };

  /**
   * Personen wählen (V4.3): 1 bis 20, die gewählte Zahl hervorgehoben (beim ganzen Tag nur, wenn alle Gerichte gleich
   * sind), dazu „Zurück auf …“ zur Zahl der Woche und der Hinweis, dass die App Allergien der Gäste nicht kennt – ohne
   * Abfrage.
   */
  const renderPeoplePicker = (current: PeoplePick) => {
    if (!view) return null;
    const range = peopleRange(view);
    const chosen = current.mealType ? view.slots.find((s) => s.mealType === current.mealType)?.people : range.min === range.max ? range.min : undefined;
    return (
      <>
        <View style={styles.row}>
          <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
            {current.mealType ? t("plan.peopleTitle", { meal: i18n.mealType(current.mealType), day: dayLabel }) : t("plan.peopleDayTitle", { day: dayLabel })}
          </Text>
          <Button label={t("common.back")} variant="secondary" onPress={() => setPeoplePick(null)} />
        </View>
        <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 40 }}>
          <Text style={[styles.text, { fontWeight: "600" }]}>{t("plan.peopleQuestion")}</Text>
          <ChipRow>
            {Array.from({ length: MAX_MEAL_PEOPLE }, (_, i) => i + 1).map((n) => (
              <Chip key={n} label={String(n)} selected={n === chosen} onPress={() => choosePeople(n)} disabled={replanning} />
            ))}
          </ChipRow>
          {chosen !== view.people ? (
            <ChipRow>
              <Chip label={`↺ ${t("plan.peopleReset", { n: view.people })}`} onPress={() => choosePeople(view.people)} disabled={replanning} />
            </ChipRow>
          ) : null}
          <Muted>{t("plan.peopleHint")}</Muted>
          {current.mealType ? null : <Muted>{t("plan.peopleDayHint")}</Muted>}
          <Text style={styles.warning}>{t("plan.peopleAllergies")}</Text>
        </ScrollView>
      </>
    );
  };

  // Vergangene Tage: nur, was geplant war oder entfallen ist.
  const slots = view ? (view.past ? view.slots.filter((s) => s.meal || s.skipped) : view.slots) : [];
  const range = view ? peopleRange(view) : null;
  return (
    <Modal
      visible={view !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => (picking ? setPicking(null) : peoplePick ? setPeoplePick(null) : close())}
    >
      <View style={[styles.screen, { padding: 16, gap: 12 }]}>
        {view && picking ? (
          renderPicker(picking)
        ) : view && peoplePick ? (
          renderPeoplePicker(peoplePick)
        ) : view ? (
          <>
            <View style={styles.row}>
              <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
                📅 {dayLabel}
              </Text>
              <Button label={t("common.close")} variant="secondary" onPress={close} />
            </View>
            <Text style={[styles.text, { fontWeight: "600" }]}>🔥 {t("plan.dayKcal", { kcal: view.kcal, target: settings.kcalPerPersonPerDay })}</Text>
            <Muted>{t(view.past ? "plan.dayPast" : "plan.dayHint")}</Muted>
            {/* Gäste für den ganzen Tag (V4.3); hervorgehoben, sobald ein Gericht für andere als die Zahl der Woche ist. */}
            {!view.past && range ? (
              <ChipRow>
                <Chip
                  label={t("plan.dayPeople", { n: range.min === range.max ? String(range.min) : `${range.min}–${range.max}` })}
                  selected={range.min !== view.people || range.max !== view.people}
                  onPress={() => pickPeople({ mealType: null })}
                  disabled={replanning}
                />
              </ChipRow>
            ) : null}
            {/* Fragebogen geändert, ohne neu zu planen: Die Woche bleibt für ihre Zahl, bis „Neu planen“. */}
            {view.people !== settings.people ? <Muted>{t("plan.peoplePlanned", { n: view.people, m: settings.people })}</Muted> : null}
            <ErrorText message={error} />
            <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 40 }}>
              {slots.map(renderSlot)}
              {/* Heute und später: die übrigen Gerichte der Woche um die Änderungen herum neu planen lassen. */}
              {view.past ? null : (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Button label={`🔄 ${t("plan.dayReplanWeek")}`} variant="secondary" onPress={replanWeek} loading={replanning} />
                  <Muted>{replanning ? t("plan.dayReplanWeekBusy", { n: week }) : t("plan.dayReplanWeekHint")}</Muted>
                  {replanned !== null && !replanning ? (
                    <Text style={[styles.text, { color: colors.primary, fontWeight: "600" }]} accessibilityLiveRegion="polite">
                      {t("plan.dayReplanWeekDone", { n: replanned })}
                    </Text>
                  ) : null}
                </View>
              )}
            </ScrollView>
          </>
        ) : null}
      </View>
    </Modal>
  );
}
