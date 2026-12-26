// Wasser trinken (Backlog V5.5 Teil 2): die Karte auf „Heute“ und das Tagesziel im Profil. Jedes Glas ist ein Eintrag im
// Tagebuch (lib/water.ts) – für immer gespeichert, gesichert und abgeglichen wie die Mahlzeiten; Glasgröße und Tagesziel
// stehen in den Einstellungen und gleichen sich mit dem Konto ab.
import { useState } from "react";
import { Text, View } from "react-native";
import { useI18n } from "../lib/i18n";
import { today } from "../lib/pantry";
import { useStore } from "../lib/store";
import { GLASS_CHOICES, WATER_GOAL_STEP_ML, formatLiters, stepWaterGoal, waterGoalStatus, waterOfDay } from "../lib/water";
import { Button, Card, Chip, ChipRow, Muted, ProgressBar, useAppTheme } from "./ui";

/**
 * Karte „Wasser“ auf „Heute“: ein Tipp gibt ein Glas in der eingestellten Größe dazu, „Rückgängig“ nimmt das zuletzt
 * eingetragene Glas von heute zurück, darüber der Fortschritt zum Tagesziel. Die Glasgröße klappt bei Bedarf auf.
 */
export function WaterCard() {
  const { colors, styles } = useAppTheme();
  const { diaryState, settings, drinkWater, undoWater, updateSettings } = useStore();
  const i18n = useI18n();
  const { t, language } = i18n;
  const [choosing, setChoosing] = useState(false);
  const { ml, last } = waterOfDay(diaryState.entries, today());
  const goal = settings.waterGoalMl;
  const glass = settings.waterGlassMl;
  const { left, reached } = waterGoalStatus(ml, goal);
  const liters = (value: number) => formatLiters(value, language);
  return (
    <Card title={t("water.title")} icon="💧" tint={colors.waterTint}>
      {/* Nach einem Tipp liest der Screenreader die neue Menge vor (Android und Browser). */}
      <Text style={[styles.text, { fontSize: 22, fontWeight: "800" }]} aria-live="polite">
        {t("water.amount", { drunk: liters(ml), goal: liters(goal) })}
      </Text>
      <ProgressBar value={ml} max={goal} color={colors.water} />
      {reached ? (
        <Text style={[styles.text, { color: colors.primary, fontWeight: "700" }]}>{t("water.reached")}</Text>
      ) : (
        <Muted>{t("water.left", { left: liters(left) })}</Muted>
      )}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button label={t("water.add", { ml: glass })} accessibilityLabel={t("water.addLabel", { ml: glass })} onPress={() => drinkWater(glass)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={t("water.undo")}
            variant="secondary"
            disabled={!last}
            accessibilityLabel={last ? t("water.undoLabel", { ml: last.water }) : undefined}
            onPress={undoWater}
          />
        </View>
      </View>
      <ChipRow>
        <Chip
          label={t("water.glass", { ml: glass })}
          accessibilityLabel={t("water.glassLabel", { ml: glass })}
          selected={choosing}
          expanded={choosing}
          onPress={() => setChoosing(!choosing)}
        />
      </ChipRow>
      {choosing ? (
        <>
          <Muted>{t("water.glassHint")}</Muted>
          <ChipRow>
            {GLASS_CHOICES.map((size) => (
              <Chip
                key={size}
                label={`${size} ${i18n.unit("ml")}`}
                selected={size === glass}
                onPress={() => {
                  updateSettings({ waterGlassMl: size });
                  setChoosing(false);
                }}
              />
            ))}
          </ChipRow>
        </>
      ) : null}
    </Card>
  );
}

/**
 * Tagesziel im Profil: in Schritten zu 250 ml von 0,5 bis 6 l (am Rand gesperrt), mit Konto auf allen Geräten; dazu der
 * Richtwert der DGE und der Hinweis für alle, die wegen einer Erkrankung weniger trinken sollen.
 */
export function WaterGoalCard() {
  const { colors, styles } = useAppTheme();
  const { settings, updateSettings } = useStore();
  const { t, language } = useI18n();
  const goal = settings.waterGoalMl;
  const less = stepWaterGoal(goal, -1);
  const more = stepWaterGoal(goal, 1);
  return (
    <Card title={t("water.title")} icon="💧" tint={colors.waterTint}>
      <View style={styles.row}>
        <Text style={[styles.text, { flex: 1, fontWeight: "700" }]} aria-live="polite">
          {t("water.goal", { goal: formatLiters(goal, language) })}
        </Text>
        <View style={{ width: 56 }}>
          <Button
            label="－"
            variant="secondary"
            accessibilityLabel={t("water.goalLess", { step: WATER_GOAL_STEP_ML })}
            disabled={less === goal}
            onPress={() => updateSettings({ waterGoalMl: less })}
          />
        </View>
        <View style={{ width: 56 }}>
          <Button
            label="＋"
            variant="secondary"
            accessibilityLabel={t("water.goalMore", { step: WATER_GOAL_STEP_ML })}
            disabled={more === goal}
            onPress={() => updateSettings({ waterGoalMl: more })}
          />
        </View>
      </View>
      <Muted>{t("water.goalHint")}</Muted>
    </Card>
  );
}
