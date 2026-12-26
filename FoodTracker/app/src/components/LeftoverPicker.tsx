import { ScrollView, Text, View } from "react-native";
import { addDays, formatDay } from "../lib/dates";
import { leftoverChoices, leftoverDayChoice } from "../lib/dayDialog";
import type { MealSlot } from "../lib/dayEdit";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import type { MonthPlan, PlannedMeal } from "../lib/types";
import { Button, Chip, ChipRow, ErrorText, Muted, useAppTheme } from "./ui";

/**
 * „🍳 Doppelt kochen“ (Backlog V5.3 Teil 3): Tag (später am selben Tag bis drei Tage danach) und Mahlzeit für die Reste
 * des Gerichts an `slot`, vorgewählt wie in `defaultLeftoverChoice` (lib/dayDialog.ts); darunter, was dort wegfällt bzw.
 * warum es nicht geht, und der Hinweis zur Haltbarkeit im Kühlschrank. Erst der Knopf ändert den Plan (`onApply`).
 * Im Tagesdialog im Plan und in der Bestätigung nach „📅 Einplanen“ (Teil 3b) – dieselbe Auswahl an beiden Stellen.
 */
export function LeftoverPicker({
  plan,
  slot,
  todayIndex,
  eaten,
  target,
  onTarget,
  onApply,
  onBack,
  disabled = false,
  error = null,
}: {
  plan: MonthPlan;
  /** Das Gericht, das doppelt gekocht wird. */
  slot: MealSlot;
  todayIndex: number;
  eaten: readonly string[];
  /** Gewählter Platz für die Reste; null, wenn keiner geht. */
  target: MealSlot | null;
  onTarget: (next: MealSlot | null) => void;
  /** „🍳 Doppelt kochen“ mit dem gewählten Platz. */
  onApply: (target: MealSlot) => void;
  onBack: () => void;
  /** Der Plan wird gerade berechnet: solange nichts ändern. */
  disabled?: boolean;
  /** Warum die Änderung nicht ging. */
  error?: string | null;
}) {
  const { colors, styles } = useAppTheme();
  const { recipes } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  /** Name des Rezepts in der gewählten Sprache – ist es gelöscht, wie im Plan gespeichert. */
  const mealName = (meal: PlannedMeal) => {
    const recipe = recipes.get(meal.recipeId);
    return recipe ? i18n.recipe(recipe).name : meal.recipeName;
  };
  const source = plan.weeks.flatMap((w) => w.meals).find((m) => m.day === slot.day && m.mealType === slot.mealType);
  const choices = leftoverChoices(plan, slot, { todayIndex, eaten });
  const days = [...new Set(choices.map((c) => c.day))];
  const chosen = target ? choices.find((c) => c.day === target.day && c.mealType === target.mealType) : undefined;
  const status = !chosen
    ? null
    : chosen.current
      ? { text: t("plan.cookDoubleCurrent"), warn: false }
      : chosen.blocked
        ? {
            text: t(chosen.blocked === "eaten" ? "plan.cookDoubleEaten" : chosen.meal?.leftoverOf ? "plan.cookDoubleOccupiedRest" : "plan.cookDoubleOccupiedDish"),
            warn: true,
          }
        : { text: chosen.meal ? t("plan.cookDoubleReplaces", { name: mealName(chosen.meal) }) : t("plan.cookDoubleFree"), warn: false };
  return (
    <>
      <View style={styles.row}>
        <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
          {t("plan.cookDoubleTitle", { name: source ? mealName(source) : "" })}
        </Text>
        <Button label={t("common.back")} variant="secondary" onPress={onBack} />
      </View>
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 40 }}>
        <Muted>{t("plan.cookDoubleIntro")}</Muted>
        <Text style={styles.label} accessibilityRole="header">
          {t("plan.cookDoubleWhen")}
        </Text>
        <ChipRow>
          {days.map((d) => (
            <Chip
              key={d}
              label={formatDay(addDays(plan.startDate, d), i18n.language)}
              selected={chosen?.day === d}
              onPress={() => onTarget(leftoverDayChoice(choices, d, target?.mealType ?? "lunch"))}
              disabled={disabled}
            />
          ))}
        </ChipRow>
        <Text style={styles.label} accessibilityRole="header">
          {t("plan.cookDoubleMeal")}
        </Text>
        <ChipRow>
          {choices
            .filter((c) => c.day === chosen?.day)
            .map((c) => (
              <Chip
                key={c.mealType}
                label={i18n.mealType(c.mealType)}
                selected={c.mealType === chosen?.mealType}
                onPress={() => onTarget({ day: c.day, mealType: c.mealType })}
                disabled={disabled}
              />
            ))}
        </ChipRow>
        {status ? (
          <Text style={status.warn ? styles.warning : [styles.text, chosen?.current ? { color: colors.primary, fontWeight: "600" } : null]} accessibilityLiveRegion="polite">
            {status.text}
          </Text>
        ) : null}
        <ErrorText message={error} />
        <Button
          label={`🍳 ${t("plan.cookDouble")}`}
          onPress={() => chosen && onApply({ day: chosen.day, mealType: chosen.mealType })}
          disabled={!chosen || !!chosen.blocked || chosen.current || disabled}
        />
        <Muted>{t("plan.fridgeHint")}</Muted>
      </ScrollView>
    </>
  );
}
