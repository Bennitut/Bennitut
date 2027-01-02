import { Stack, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, Linking, Text, View } from "react-native";
import { useAiConsent } from "../../components/AiConsent";
import { AiStarting } from "../../components/AiStarting";
import { ComingSoonNote } from "../../components/ComingSoon";
import { LeftoverNote } from "../../components/LeftoverNote";
import { Button, Card, Chip, ChipRow, ErrorText, Muted, NutrientRow, Screen, useAppTheme } from "../../components/ui";
import { api, hasServer } from "../../lib/api";
import { ImproveCard, PhotoGallery, RatingCard } from "../../components/RecipeFeedback";
import { communityCache } from "../../lib/communityCache";
import { confirmAction } from "../../lib/confirmDialog";
import { cookHref } from "../../lib/cooking";
import { formatDay } from "../../lib/dates";
import { recipeSourceKey } from "../../lib/household";
import { CATALOG_VIDEO_LANGUAGES } from "../../lib/catalog";
import { ingredientEmoji } from "../../lib/emoji";
import { useI18n } from "../../lib/i18n";
import { recipeNutrients } from "../../lib/nutrition";
import { newId } from "../../lib/pantry";
import { serverRemovesRatings } from "../../lib/ratings";
import { parseSlotParam, plannedAmounts, portionAmounts } from "../../lib/recipeAmounts";
import { photoSource } from "../../lib/recipePhotos";
import { needsTranslation } from "../../lib/recipeText";
import { shareAccess, sharedName } from "../../lib/sharing";
import { useStore } from "../../lib/store";
import type { Recipe } from "../../lib/types";
import { useServerHealth } from "../../lib/useServerHealth";
import { videosForLanguage, youtubeSearchUrl } from "../../lib/videos";

const OWN_KINDS: Recipe["source"]["kind"][] = ["eigen", "import"];

const PLATFORM_NAMES = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", web: "Web" } as const;

/** Suchseiten der Plattformen; TikTok und Instagram bieten keine offene Video-API für Rezepte. */
const searchLinks = (query: string) => {
  const q = encodeURIComponent(query);
  return [
    { label: "YouTube", url: youtubeSearchUrl(query) },
    { label: "TikTok", url: `https://www.tiktok.com/search?q=${q}` },
    { label: "Instagram", url: `https://www.instagram.com/explore/search/keyword/?q=${q}` },
  ];
};

export default function RecipeDetailScreen() {
  const { colors, styles } = useAppTheme();
  // `slot`: aus dem Plan geöffnet (V4.3 Teil 3b) – Kalendertag und Mahlzeit, z. B. „2026-12-27:dinner“ (lib/recipeAmounts.ts).
  const { id, slot } = useLocalSearchParams<{ id: string; slot?: string }>();
  const store = useStore();
  const { recipes, ingredients, favoriteIds, myRecipes, shared, settings, isAdmin, catalogOverrides, auth } = store;
  const i18n = useI18n();
  const { t } = i18n;
  const [busy, setBusy] = useState<"translate" | "share" | "favorite" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Aus dem Plan geöffnet: Mengen für alle am Platz oder – umgeschaltet – für eine Portion.
  const [perPortion, setPerPortion] = useState(false);
  const consent = useAiConsent();
  // „Bewertung zurücknehmen“ (Sterne und Galerie) nur bei einem Server, der es kann – ältere kennen es nicht.
  const removableRatings = serverRemovesRatings(useServerHealth());

  const cached = communityCache.get(id);
  const recipe = recipes.get(id) ?? cached?.recipe;
  if (!recipe) {
    return (
      <Screen>
        <Muted>{t("recipes.notFound")}</Muted>
      </Screen>
    );
  }

  const text = i18n.recipe(recipe);
  const isOwn = myRecipes.some((r) => r.id === recipe.id) && OWN_KINDS.includes(recipe.source.kind);
  const isFavorite = favoriteIds.includes(recipe.id);
  const communityId = shared[recipe.id];
  const author = recipe.source.kind === "community" ? recipe.source.author : null;
  const allVideos = recipe.media?.videos ?? [];
  const videoQuery = `${text.name} ${t("recipes.searchSuffix")}`;
  // Nur Videos in der gewählten Sprache; gibt es keins, sucht derselbe Knopf auf YouTube in dieser Sprache.
  const { videos, searchUrl: videoSearchUrl } = videosForLanguage(recipe, i18n.language, videoQuery, CATALOG_VIDEO_LANGUAGES);
  const importUrl = recipe.source.kind === "import" ? recipe.source.url : undefined;
  const sourceUrl = importUrl && !allVideos.some((v) => v.url === importUrl) ? importUrl : undefined;
  const image = store.imageFor(recipe);
  // Übersetzen braucht Claude über den Server; ohne Server ein Hinweis statt eines Knopfs, der „Keine Verbindung“ meldet.
  const untranslated = needsTranslation(recipe, i18n.language);
  // Aus dem Plan: Zutaten für alle, die dort essen (Gäste), samt Resteverwertung – steht dort inzwischen ein anderes
  // Gericht, wie bisher je Portion.
  const planned = plannedAmounts(store.plan, parseSlotParam(slot), recipe, settings.people);
  const showPlanned = planned !== null && !perPortion;
  const lines = showPlanned ? planned.lines : portionAmounts(recipe);

  const run = async (kind: NonNullable<typeof busy>, action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(i18n.error(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleFavorite = () =>
    run("favorite", async () => {
      // Bei Community-Rezepten zählt der Server die Favoriten, damit beliebte Rezepte oben stehen.
      if (recipe.source.kind === "community") await api.toggleLike(recipe.source.communityId);
      store.setFavorite(recipe, !isFavorite);
    });

  const translateNow = async () => {
    if (!(await consent.ask("translate"))) return;
    await run("translate", async () => {
      const translated = await api.translateRecipe(
        { name: recipe.name, steps: recipe.steps, otherIngredients: recipe.otherIngredients },
        i18n.language,
      );
      store.cacheTranslation(recipe.id, i18n.language, translated);
    });
  };

  // Teilen nur mit Konto (lib/sharing.ts); „Aus der Community entfernen“ auch ohne – für Rezepte, die dieses Gerät
  // früher ohne Konto geteilt hat.
  const access = shareAccess({ server: hasServer(), signedIn: auth !== null });
  const toggleShare = () =>
    run("share", async () => {
      if (communityId) {
        await api.unshareRecipe(communityId);
        store.setShared(recipe.id, null);
        return;
      }
      if (!auth) return;
      const entry = await api.shareRecipe(sharedName(settings.displayName, auth.user.name), recipe);
      store.setShared(recipe.id, entry.id);
    });

  /** Kopie zum Anpassen – so lässt sich jedes Rezept an die eigenen Wünsche anpassen. */
  const copyToMine = () => {
    const copy: Recipe = { ...recipe, id: `eigen_${newId()}`, source: { kind: "eigen" } };
    store.saveRecipe(copy);
    router.replace(`/recipe/edit?id=${encodeURIComponent(copy.id)}`);
  };

  const remove = async () => {
    if (!(await confirmAction({ title: t("recipes.deleteConfirm"), message: text.name, confirm: t("common.delete"), cancel: t("common.cancel") }))) return;
    if (communityId) api.unshareRecipe(communityId).catch(() => {});
    store.setShared(recipe.id, null);
    store.deleteRecipe(recipe.id);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: text.name }} />
      {consent.dialog}
      {image ? (
        <View style={{ gap: 4 }}>
          <Image source={photoSource(image)} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 14 }} resizeMode="cover" accessibilityIgnoresInvertColors />
          {image.credit ? (
            <Text
              style={[styles.muted, image.source ? { textDecorationLine: "underline" } : null]}
              onPress={image.source ? () => Linking.openURL(image.source!) : undefined}
            >
              {t("recipes.photoCredit", { credit: image.credit })}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Card>
        <Text style={styles.heading}>{text.name}</Text>
        <Muted>
          {[
            t(`recipes.sources.${recipeSourceKey(recipe, myRecipes.some((r) => r.id === recipe.id))}`),
            author ? t("recipes.by", { name: author }) : null,
            t("common.minutes", { n: recipe.cookMinutes }),
            recipe.mealTypes.map(i18n.mealType).join(", "),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Muted>
        <NutrientRow nutrients={recipeNutrients(recipe, ingredients)} />
        <Muted>{t("recipes.perServing")}</Muted>
        <View style={styles.chipRow}>
          <Button label={isFavorite ? t("recipes.unfavorite") : t("recipes.favorite")} variant="secondary" onPress={toggleFavorite} loading={busy === "favorite"} />
          {untranslated && hasServer() ? (
            <Button label={busy === "translate" ? t("recipes.translating") : t("recipes.translate")} variant="secondary" onPress={translateNow} loading={busy === "translate"} />
          ) : null}
          {sourceUrl ? <Button label={t("recipes.openOriginal")} variant="secondary" onPress={() => Linking.openURL(sourceUrl)} /> : null}
        </View>
        {untranslated && !hasServer() ? <ComingSoonNote text={t("recipes.translateSoon")} /> : null}
        {busy === "translate" ? <AiStarting /> : null}
        <ErrorText message={error} />
        {/* Kochmodus (V5.1): aus dem Plan mit dem Platz und der gewählten Menge – für alle oder eine Portion. */}
        {text.steps.length > 0 ? (
          <>
            <Button label={t("cook.start")} onPress={() => router.push(cookHref(recipe.id, planned, perPortion))} />
            <Muted>{t("cook.startHint")}</Muted>
          </>
        ) : null}
      </Card>

      <Card>
        {videos.map((video) => (
          <Button
            key={video.url}
            label={`${t("recipes.watchVideo")} · ${PLATFORM_NAMES[video.platform]}${video.author ? ` · ${video.author}` : ""}`}
            onPress={() => Linking.openURL(video.url)}
          />
        ))}
        {videos[0]?.title ? <Muted>{videos[0].title}</Muted> : null}
        {videoSearchUrl ? (
          <>
            <Button label={`${t("recipes.findVideo")} · YouTube`} onPress={() => Linking.openURL(videoSearchUrl)} />
            <Muted>{t("recipes.noVideoInLanguage")}</Muted>
          </>
        ) : null}
        <Text style={styles.label}>{t("recipes.moreVideos")}</Text>
        <View style={styles.chipRow}>
          {searchLinks(videoQuery).map((link) => (
            <Button key={link.label} label={link.label} variant="secondary" onPress={() => Linking.openURL(link.url)} />
          ))}
        </View>
      </Card>

      <RatingCard recipe={recipe} removable={removableRatings} />

      <Card title={showPlanned ? t(planned.link?.kind === "leftovers" ? "recipes.ingredientsForDouble" : "recipes.ingredientsFor", { n: planned.people }) : t("recipes.ingredients")} icon="🧺">
        {planned ? (
          <>
            <Muted>
              {t("recipes.planSlot", { day: formatDay(planned.date, i18n.language), meal: i18n.mealType(planned.mealType), portions: i18n.number(planned.portions) })}
            </Muted>
            <LeftoverNote link={planned.link} />
            <ChipRow>
              <Chip label={t("recipes.amountsPeople", { n: planned.people })} selected={!perPortion} onPress={() => setPerPortion(false)} />
              <Chip label={t("recipes.amountsPortion")} selected={perPortion} onPress={() => setPerPortion(true)} />
            </ChipRow>
          </>
        ) : null}
        {lines.map((line) => {
          const ingredient = ingredients.get(line.ingredientId);
          const amount = (value: number) => (ingredient ? i18n.amount(value, ingredient.unit) : i18n.number(value));
          return (
            <View key={line.ingredientId} style={styles.row}>
              <Text style={{ fontSize: 16, width: 24 }}>{ingredientEmoji(ingredient)}</Text>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.text}>{i18n.ingredientName(line.ingredientId)}</Text>
                {line.extra > 0 ? <Text style={[styles.muted, { color: colors.primary }]}>{t("recipes.planExtra", { amount: amount(line.extra) })}</Text> : null}
              </View>
              <Muted>{amount(line.amount)}</Muted>
            </View>
          );
        })}
        {text.otherIngredients.length > 0 ? (
          <>
            <Text style={[styles.label, { marginTop: 8 }]}>{t("recipes.otherIngredients")}</Text>
            {text.otherIngredients.map((line, i) => (
              <Text key={i} style={styles.text}>
                • {line}
              </Text>
            ))}
          </>
        ) : null}
      </Card>

      {text.steps.length > 0 ? (
        <Card title={t("recipes.steps")} icon="👩‍🍳" tint={colors.accentTint}>
          {text.steps.map((step, i) => (
            <Text key={i} style={styles.text}>
              {i + 1}. {step}
            </Text>
          ))}
        </Card>
      ) : null}

      <PhotoGallery recipe={recipe} removable={removableRatings} />
      <ImproveCard recipe={recipe} />

      <Card>
        {isOwn ? (
          <>
            <Button label={t("common.edit")} variant="secondary" onPress={() => router.push(`/recipe/edit?id=${encodeURIComponent(recipe.id)}`)} />
            {hasServer() && (communityId || access === "ok") ? (
              <>
                <Button label={communityId ? t("recipes.unshare") : t("recipes.share")} variant="secondary" onPress={toggleShare} loading={busy === "share"} />
                {communityId ? <Muted>{t("recipes.shared")}</Muted> : null}
              </>
            ) : null}
            {/* Ohne Konto: wofür es eins braucht, statt eines Knopfs, den der Server ablehnt. */}
            {access === "account" && !communityId ? (
              <>
                <Muted>{t("recipes.shareNeedsAccount")}</Muted>
                <Button label={t("account.signInOrRegister")} variant="secondary" onPress={() => router.push("/login")} />
              </>
            ) : null}
            <Button label={t("common.delete")} variant="secondary" onPress={remove} />
            {/* Ohne Server kein Teilen: Hinweis statt eines Knopfs, der nur „Keine Verbindung“ meldet. */}
            {hasServer() ? null : <ComingSoonNote text={t("recipes.shareSoon")} />}
          </>
        ) : (
          <Button label={t("recipes.copyToMine")} variant="secondary" onPress={copyToMine} />
        )}
      </Card>
      {isAdmin && (recipe.source.kind === "katalog" || recipe.source.kind === "community") ? (
        <Card title={t("admin.title")} icon="🛠️" tint={colors.accentTint}>
          <Muted>{t("admin.adminEditHint")}</Muted>
          {recipe.source.kind === "katalog" ? (
            <>
              <Button label={t("admin.editAsAdmin")} onPress={() => router.push(`/recipe/edit?id=${encodeURIComponent(recipe.id)}&admin=1`)} />
              <Button
                label={t("admin.hide")}
                variant="secondary"
                onPress={async () => {
                  if (!(await confirmAction({ title: t("admin.hide"), message: text.name, confirm: "OK", cancel: t("common.cancel") }))) return;
                  await run("share", async () => {
                    await api.adminSaveRecipe(recipe.id, { hidden: true });
                    await store.refreshOverrides();
                    router.back();
                  });
                }}
              />
              {catalogOverrides[recipe.id] ? (
                <Button
                  label={t("admin.reset")}
                  variant="secondary"
                  onPress={() =>
                    run("share", async () => {
                      await api.adminResetRecipe(recipe.id);
                      await store.refreshOverrides();
                    })
                  }
                />
              ) : null}
            </>
          ) : recipe.source.kind === "community" ? (
            <Button
              label={t("admin.deleteCommunity")}
              variant="secondary"
              onPress={() => {
                const communityId = recipe.source.kind === "community" ? recipe.source.communityId : "";
                run("share", async () => {
                  await api.adminDeleteCommunity(communityId);
                  router.back();
                });
              }}
            />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
