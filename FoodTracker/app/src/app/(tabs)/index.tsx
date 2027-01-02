import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { DiaryConsentCard } from "../../components/DiaryConsent";
import { InstallHint } from "../../components/InstallHint";
import { PhotoQuotaHint } from "../../components/PhotoSpace";
import { RecipeThumb } from "../../components/RecipeThumb";
import { StorageWarning } from "../../components/StorageWarning";
import { SyncConsentCard } from "../../components/SyncConsent";
import { WaterCard } from "../../components/WaterCard";
import { Card, Chip, HeroCard, Muted, ProgressBar, Screen, useAppTheme } from "../../components/ui";
import { addDays, daysBetween, formatDay } from "../../lib/dates";
import { leftoverLink } from "../../lib/dayEdit";
import { useI18n } from "../../lib/i18n";
import { sumNutrients, today } from "../../lib/pantry";
import { plannedRecipeHref } from "../../lib/recipeAmounts";
import { mealKey } from "../../lib/replan";
import { useStore } from "../../lib/store";

export default function TodayScreen() {
  const { colors, styles } = useAppTheme();
  const { diary, settings, removeDiaryEntry, plan, recipes, eatenMeals, markMealEaten, imageFor } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const dayIndex = plan ? daysBetween(plan.startDate, today()) : -1;
  const planned = plan ? plan.weeks.flatMap((w) => w.meals).filter((m) => m.day === dayIndex) : [];
  const entries = diary.filter((e) => e.date === today());
  const total = sumNutrients(entries.map((e) => e.nutrients));
  const target = settings.kcalPerPersonPerDay;

  return (
    <Screen>
      <StorageWarning />
      {/* Ein Foto hatte im Konto keinen Platz mehr (lib/photoSpace.ts): Neue Fotos bleiben vorerst auf dem Gerät. */}
      <PhotoQuotaHint boxed />
      <HeroCard>
        <Text style={styles.heroMuted}>🔥 {t("today.caloriesToday")}</Text>
        <Text style={styles.heroHeading}>
          {Math.round(total.kcal)} <Text style={[styles.heroMuted, { fontSize: 16 }]}>{t("today.ofTarget", { target })}</Text>
        </Text>
        <ProgressBar value={total.kcal} max={target} light />
        <View style={[styles.row, { marginTop: 4 }]}>
          {[
            ["💪", Math.round(total.protein), t("today.protein")],
            ["🍞", Math.round(total.carbs), t("today.carbs")],
            ["🥑", Math.round(total.fat), t("today.fat")],
          ].map(([emoji, grams, label]) => (
            <View key={String(label)} style={{ flex: 1, alignItems: "center", backgroundColor: colors.heroTile, borderRadius: 14, paddingVertical: 8 }}>
              <Text style={{ fontSize: 18 }}>{emoji}</Text>
              <Text style={[styles.heroText, { fontWeight: "800" }]}>{grams} g</Text>
              <Text style={styles.heroMuted}>{label}</Text>
            </View>
          ))}
        </View>
      </HeroCard>

      {/* Erst wer schon einen Plan hat, bekommt im Browser den Hinweis, FoodTracker als App abzulegen. */}
      {plan ? <InstallHint /> : null}

      {planned.length > 0 ? (
        <Card title={t("today.planned")} icon="🍽️">
          {planned.map((meal) => {
            const recipe = recipes.get(meal.recipeId);
            const name = recipe ? i18n.recipe(recipe).name : meal.recipeName;
            const eaten = eatenMeals.includes(mealKey(meal));
            const image = recipe ? imageFor(recipe) : undefined;
            // Doppelt gekocht bzw. Reste (V5.3): wann die Reste kommen bzw. von welchem Gericht sie sind.
            const link = leftoverLink(plan!, meal);
            return (
              <View key={mealKey(meal)} style={[styles.row, { paddingVertical: 4 }]}>
                <RecipeThumb image={image} />
                {/* Mit dem Platz im Plan: das Rezept zeigt die Mengen für alle, die heute mitessen (V4.3 Teil 3b). */}
                <Pressable style={{ flex: 1, gap: 2 }} onPress={() => router.push(plannedRecipeHref(plan!.startDate, meal))}>
                  <Muted>{i18n.mealType(meal.mealType)}</Muted>
                  <Text style={styles.text}>{name}</Text>
                  {link ? (
                    <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>
                      {t(link.kind === "leftovers" ? "plan.doubled" : "plan.leftoverOf", {
                        day: formatDay(addDays(plan!.startDate, link.day), i18n.language),
                        meal: i18n.mealType(link.mealType),
                      })}
                    </Text>
                  ) : null}
                  {link?.kind === "leftoverOf" && !eaten ? <Muted>{t("plan.fridgeShort")}</Muted> : null}
                </Pressable>
                <Chip label={eaten ? t("plan.eaten") : t("plan.markEaten")} selected={eaten} disabled={eaten} onPress={() => markMealEaten(meal, name)} />
              </View>
            );
          })}
        </Card>
      ) : null}

      {/* Wasser trinken (V5.5 Teil 2): ein Tipp gibt ein Glas dazu, Fortschritt zum Tagesziel aus dem Profil. */}
      <WaterCard />

      <Card title={t("today.meals")} icon="📝" tint={colors.violetTint}>
        {entries.length === 0 ? (
          <Muted>{t("today.empty")}</Muted>
        ) : (
          entries.map((entry) => (
            <View key={entry.id} style={[styles.row, { paddingVertical: 6 }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.text}>{entry.title}</Text>
                <Muted>
                  {entry.time} · {t(`today.sources.${entry.source}`)} · {Math.round(entry.nutrients.kcal)} kcal
                </Muted>
              </View>
              <Pressable accessibilityLabel={t("today.deleteEntry")} onPress={() => removeDiaryEntry(entry.id)} hitSlop={10}>
                <Text style={styles.muted}>✕</Text>
              </Pressable>
            </View>
          ))
        )}
      </Card>

      {/* Nach der Anmeldung: vor dem Abgleich mit dem Konto fragen (lib/syncConsent.ts). */}
      <SyncConsentCard />
      {/* Nach dem ersten Eintrag, mit Server: vor der Sicherung des Tagebuchs fragen (lib/diaryBackup.ts). */}
      <DiaryConsentCard />
    </Screen>
  );
}
