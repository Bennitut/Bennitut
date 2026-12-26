import { router } from "expo-router";
import { useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { addDays, daysBetween, formatDay } from "../lib/dates";
import { defaultLeftoverChoice, leftoverChoices } from "../lib/dayDialog";
import type { DayEditRefusal, MealSlot } from "../lib/dayEdit";
import { useI18n } from "../lib/i18n";
import { today } from "../lib/pantry";
import type { PantryRecipe } from "../lib/pantryRecipes";
import {
  cookDoubleEdit,
  droppedMeals,
  planDayParams,
  planDays,
  plannedDish,
  recipeSlotEdit,
  recipeSlots,
  shoppingChanges,
  spoilsBefore,
  unknownStock,
  type RecipeSlot,
  type ShoppingChange,
} from "../lib/planRecipe";
import { useStore } from "../lib/store";
import type { MealType, MonthPlan } from "../lib/types";
import { LeftoverPicker } from "./LeftoverPicker";
import { Button, Chip, ChipRow, ErrorText, Muted, useAppTheme } from "./ui";

/** So viele Tage zeigt die Auswahl zuerst; „Weitere Tage“ zeigt den Rest des Plans. */
const FIRST_DAYS = 7;

/** Bei jedem Tipp auf „Im Plan ansehen“ ein anderer Wert für `?open=` (nur im Ereignis aufgerufen, nie beim Zeichnen). */
const openStamp = () => String(Date.now());

/** Was eingeplant ist: Tag und Mahlzeit, das ersetzte Gericht und der Plan davor (für die Änderungen der Einkaufsliste). */
interface Planned {
  day: number;
  mealType: MealType;
  replaced: string | null;
  before: MonthPlan;
}

/**
 * „📅 Einplanen“ für einen Vorschlag aus „Was kann ich damit kochen?“ (Backlog V5.2 Teil 3): Tag (ab heute bis zum
 * Planende) und Mahlzeit wählen – an einem freien Platz kommt das Rezept dazu, an einem geplanten ersetzt es das Gericht
 * dort, wie im Tagesdialog (lib/planRecipe.ts, lib/dayEdit.ts). Hält bald Ablaufendes nicht bis zum gewählten Tag, sagt
 * der Dialog es. Danach: was sich auf der Einkaufsliste geändert hat, und „Im Plan ansehen“. Ohne Plan bzw. nach seinem
 * Ende ein Hinweis mit dem Weg zum Plan.
 * „🍳 Doppelt kochen“ in der Bestätigung (Backlog V5.3 Teil 3b): dieselbe Auswahl wie im Tagesdialog (vorgewählt das
 * Mittagessen am nächsten Tag, bis drei Tage danach); danach nennt die Bestätigung die Reste, was für sie wegfällt, und
 * die Änderungen der Einkaufsliste seit dem Einplanen. Vorrat, den der Plan nicht kennt, nimmt das Gericht auch für die
 * Reste.
 */
export function PlanRecipeDialog({ entry, onClose }: { entry: PantryRecipe | null; onClose: () => void }) {
  const { colors, styles } = useAppTheme();
  const store = useStore();
  const { plan, eatenMeals, recipes, pantry, ingredients } = store;
  const i18n = useI18n();
  const { t } = i18n;
  const [chosenDay, setChosenDay] = useState<number | null>(null);
  const [allDays, setAllDays] = useState(false);
  const [planned, setPlanned] = useState<Planned | null>(null);
  // „🍳 Doppelt kochen“ nach dem Einplanen: der gewählte Platz für die Reste, solange die Auswahl offen ist.
  const [doubling, setDoubling] = useState<{ target: MealSlot | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = today();
  const days = plan ? planDays(plan, now) : [];
  const shownDays = allDays ? days : days.slice(0, FIRST_DAYS);
  // Ohne Wahl der erste Tag (heute); ist der gewählte inzwischen vorbei (über Mitternacht offen), ebenso.
  const current = days.find((d) => d.day === chosenDay) ?? days[0];
  const todayIndex = plan ? daysBetween(plan.startDate, now) : 0;
  const slots = plan && current && entry ? recipeSlots(plan, current.day, entry.recipe.id, { todayIndex, eaten: eatenMeals }) : [];
  const spoiling = entry && current ? spoilsBefore(entry.soon, current.offset) : [];

  const close = () => {
    setChosenDay(null);
    setAllDays(false);
    setPlanned(null);
    setDoubling(null);
    setError(null);
    onClose();
  };
  const refusedText = (refused: DayEditRefusal) => t(refused === "past" || refused === "eaten" ? `plan.dayRefused_${refused}` : "plan.dayRefused_changed");

  /** Zum Plan-Tab; mit einem Tag öffnet er dort den Tagesdialog (`?date=`). */
  const toPlan = (day?: number) => {
    const target = plan;
    close();
    router.dismissTo(target && day !== undefined ? { pathname: "/plan", params: planDayParams(target, day, openStamp()) } : "/plan");
  };

  const dayLabel = (d: { date: string; offset: number }) =>
    d.offset === 0 ? t("leftovers.planToday") : d.offset === 1 ? t("leftovers.planTomorrow") : formatDay(d.date, i18n.language);
  const mealName = (recipeId: string, fallback: string) => {
    const recipe = recipes.get(recipeId);
    return recipe ? i18n.recipe(recipe).name : fallback;
  };

  const choose = (slot: RecipeSlot) => {
    if (!plan || !entry || !current) return;
    // Was nach dem Planen in den Vorrat kam, kauft die Einkaufsliste nicht noch einmal (V5.2 Teil 3b).
    const stock = unknownStock(plan, current.day, entry.recipe, pantry, { today: now, eaten: eatenMeals, recipe: (id) => recipes.get(id), ingredients });
    const edit = recipeSlotEdit(current.day, slot, entry.recipe, stock);
    if (!edit) return;
    const refused = store.editPlanDay(edit);
    if (refused) {
      setError(refusedText(refused));
      return;
    }
    setError(null);
    setPlanned({
      day: current.day,
      mealType: slot.mealType,
      replaced: slot.meal ? mealName(slot.meal.recipeId, slot.meal.recipeName) : null,
      before: plan,
    });
  };

  /** „Feta (1 × 200 g), Paprika (1 × 500 g)“ – wie die Zeilen der Einkaufsliste. */
  const items = (list: ShoppingChange[]) =>
    list
      .map((c) =>
        t("leftovers.item", {
          name: i18n.ingredientName(c.ingredientId),
          amount: t("shopping.packs", { packs: Math.abs(c.packs), size: i18n.number(c.packSize), unit: i18n.unit(c.unit) }),
        }),
      )
      .join(", ");

  /** Tag und Mahlzeit eines Platzes, z. B. für „🥡 Reste: Mo., 28.12., Mittagessen“. */
  const slotWords = (slot: MealSlot) => ({ day: plan ? formatDay(addDays(plan.startDate, slot.day), i18n.language) : "", meal: i18n.mealType(slot.mealType) });

  /** „🍳 Doppelt kochen“: vorgewählt, wo die Reste schon stehen, sonst das Mittagessen am nächsten Tag (lib/dayDialog.ts). */
  const startDouble = (slot: MealSlot) => {
    if (!plan) return;
    setError(null);
    setDoubling({ target: defaultLeftoverChoice(leftoverChoices(plan, slot, { todayIndex, eaten: eatenMeals }), slot) });
  };

  /** Doppelt kochen mit dem Vorrat, den der Plan nicht kennt und der noch frei ist; danach zurück zur Bestätigung. */
  const applyDouble = (slot: MealSlot, target: MealSlot) => {
    if (!plan) return;
    const refused = store.editPlanDay(cookDoubleEdit(plan, slot, target, pantry, { today: now, eaten: eatenMeals, recipe: (id) => recipes.get(id), ingredients }));
    if (refused) {
      setError(refusedText(refused));
      return;
    }
    setError(null);
    setDoubling(null);
  };

  const renderPlanned = (done: Planned) => {
    // Gegen den Plan, wie er vor dem Einplanen war: Einplanen und „Doppelt kochen“ haben ihn eben geändert (lib/dayEdit.ts
    // rechnet die Liste nach) – die Bestätigung nennt beides zusammen.
    const changes = plan ? shoppingChanges(done.before, plan) : [];
    const weeks = [...new Set(changes.map((c) => c.week))];
    const date = plan ? formatDay(addDays(plan.startDate, done.day), i18n.language) : "";
    const slot = { day: done.day, mealType: done.mealType };
    const dish = plan && entry ? plannedDish(plan, slot, entry.recipe.id, { todayIndex, eaten: eatenMeals }) : null;
    const dropped = plan ? droppedMeals(done.before, plan, slot) : [];
    return (
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 40 }}>
        <Text style={[styles.text, { color: colors.primary, fontWeight: "700" }]} accessibilityLiveRegion="polite">
          {t("leftovers.planDone", { name: entry ? i18n.recipe(entry.recipe).name : "", meal: i18n.mealType(done.mealType), day: date })}
        </Text>
        {done.replaced ? <Muted>{t("leftovers.planReplaced", { name: done.replaced })}</Muted> : null}
        {/* Doppelt gekocht (V5.3 Teil 3b): wo die Reste stehen, was für sie wegfällt, und wie lange sie halten. */}
        {dish?.link ? (
          <Text style={[styles.text, { color: colors.primary, fontWeight: "600" }]} accessibilityLiveRegion="polite">
            {t("plan.doubled", slotWords(dish.link))}
          </Text>
        ) : null}
        {dropped.map((m) => (
          <Muted key={`${m.day}:${m.mealType}`}>{t("leftovers.planDropped", { name: mealName(m.recipeId, m.recipeName), ...slotWords(m) })}</Muted>
        ))}
        {dish?.link ? <Muted>{t("plan.fridgeShort")}</Muted> : null}
        {changes.length === 0 ? (
          <Text style={styles.text}>{t("leftovers.planShoppingSame")}</Text>
        ) : (
          weeks.map((week) => {
            const more = changes.filter((c) => c.week === week && c.packs > 0);
            const less = changes.filter((c) => c.week === week && c.packs < 0);
            return (
              <View key={week} style={{ gap: 4 }}>
                {more.length > 0 ? <Text style={styles.text}>{t("leftovers.planShoppingMore", { n: week + 1, items: items(more) })}</Text> : null}
                {less.length > 0 ? <Text style={styles.text}>{t("leftovers.planShoppingLess", { n: week + 1, items: items(less) })}</Text> : null}
              </View>
            );
          })
        )}
        {/* Wie im Tagesdialog: hervorgehoben, wenn das Gericht schon für Reste mitkocht – ein Tipp lässt sie umziehen. */}
        {dish?.cookDouble ? (
          <View style={{ gap: 6 }}>
            {dish.link ? null : <Text style={styles.text}>{t("leftovers.planDoubleHint")}</Text>}
            <ChipRow>
              <Chip label={`🍳 ${t("plan.cookDouble")}`} selected={!!dish.link} onPress={() => startDouble(slot)} />
            </ChipRow>
          </View>
        ) : null}
        <Button label={t("leftovers.planView")} onPress={() => toPlan(done.day)} />
        <Button label={t("common.done")} variant="secondary" onPress={close} />
      </ScrollView>
    );
  };

  const renderSlot = (slot: RecipeSlot) => {
    const meal = slot.meal;
    const what = meal
      ? mealName(meal.recipeId, meal.recipeName)
      : t(slot.skipped ? "plan.daySkipped" : "plan.dayNotPlanned", { meal: i18n.mealType(slot.mealType) });
    return (
      <View key={slot.mealType} style={[styles.card, { gap: 8 }]}>
        <View style={{ gap: 2 }}>
          {meal ? <Muted>{i18n.mealType(slot.mealType)}</Muted> : null}
          <Text style={[styles.text, meal ? { fontWeight: "600" } : { color: colors.muted }]}>{what}</Text>
          {slot.blocked === "eaten" ? <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>{t("plan.historyEaten")}</Text> : null}
          {slot.blocked === "same" ? <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>✓ {t("leftovers.planSame")}</Text> : null}
        </View>
        {slot.action ? (
          <ChipRow>
            <Chip
              label={slot.action === "add" ? `＋ ${t("plan.dayAdd")}` : `⇄ ${t("plan.dayReplace")}`}
              accessibilityLabel={`${i18n.mealType(slot.mealType)}: ${t(slot.action === "add" ? "plan.dayAdd" : "plan.dayReplace")}`}
              onPress={() => choose(slot)}
            />
          </ChipRow>
        ) : null}
      </View>
    );
  };

  const renderChoice = () => {
    if (!plan || !current) {
      return (
        <>
          <Muted>{t(plan ? "leftovers.planOver" : "leftovers.planNoPlan")}</Muted>
          <Button label={t("leftovers.planToPlan")} onPress={() => toPlan()} />
        </>
      );
    }
    return (
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 40 }}>
        <Text style={styles.label} accessibilityRole="header">
          {t("leftovers.planWhichDay")}
        </Text>
        <ChipRow>
          {shownDays.map((d) => (
            <Chip key={d.day} label={dayLabel(d)} selected={d.day === current.day} onPress={() => setChosenDay(d.day)} />
          ))}
          {!allDays && days.length > FIRST_DAYS ? (
            <Chip label={t("leftovers.planMoreDays", { n: days.length - FIRST_DAYS })} onPress={() => setAllDays(true)} />
          ) : null}
        </ChipRow>
        {spoiling.length > 0 ? (
          <Text style={styles.warning}>{t("leftovers.planSpoils", { items: spoiling.map((s) => i18n.ingredientName(s.ingredientId)).join(", ") })}</Text>
        ) : null}
        <Text style={styles.label} accessibilityRole="header">
          {t("leftovers.planWhichMeal")}
        </Text>
        <ErrorText message={error} />
        {slots.map(renderSlot)}
        <Muted>{t("leftovers.planHint")}</Muted>
      </ScrollView>
    );
  };

  const backFromDouble = () => {
    setError(null);
    setDoubling(null);
  };

  return (
    <Modal visible={entry !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={doubling ? backFromDouble : close}>
      <View style={[styles.screen, { padding: 16, gap: 12 }]}>
        {entry && planned && doubling && plan ? (
          <LeftoverPicker
            plan={plan}
            slot={{ day: planned.day, mealType: planned.mealType }}
            todayIndex={todayIndex}
            eaten={eatenMeals}
            target={doubling.target}
            onTarget={(next) => setDoubling({ target: next })}
            onApply={(target) => applyDouble({ day: planned.day, mealType: planned.mealType }, target)}
            onBack={backFromDouble}
            error={error}
          />
        ) : (
          <>
            <View style={styles.row}>
              <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
                {entry ? t("leftovers.planTitle", { name: i18n.recipe(entry.recipe).name }) : ""}
              </Text>
              <Button label={t("common.close")} variant="secondary" onPress={close} />
            </View>
            {entry ? (planned ? renderPlanned(planned) : renderChoice()) : null}
          </>
        )}
      </View>
    </Modal>
  );
}
