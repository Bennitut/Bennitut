import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { recipeSourceKey } from "../lib/household";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import type { Recipe } from "../lib/types";
import { RecipeThumb } from "./RecipeThumb";
import { Muted, useAppTheme } from "./ui";

/** Rezept in einer Liste; ein Tipp öffnet es. `details`: weitere Zeilen unter Quelle und Kochzeit (z. B. was fehlt). */
export function RecipeRow({ recipe, favorite, subtitle, details }: { recipe: Recipe; favorite: boolean; subtitle?: string; details?: ReactNode }) {
  const { styles } = useAppTheme();
  const i18n = useI18n();
  const { t } = i18n;
  const { imageFor, ratings, myRecipes } = useStore();
  const image = imageFor(recipe);
  const rating = ratings[recipe.id];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/recipe/${encodeURIComponent(recipe.id)}`)}
      style={[styles.row, { paddingVertical: 8 }]}
    >
      <RecipeThumb image={image} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.text}>{i18n.recipe(recipe).name}</Text>
        <Muted>
          {[
            rating?.count ? `★ ${i18n.number(rating.avg)}` : null,
            t(`recipes.sources.${recipeSourceKey(recipe, myRecipes.some((r) => r.id === recipe.id))}`),
            t("common.minutes", { n: recipe.cookMinutes }),
            subtitle,
          ].filter(Boolean).join(" · ")}
        </Muted>
        {details}
      </View>
      <Text style={styles.text}>{favorite ? "♥" : ""} ›</Text>
    </Pressable>
  );
}
