import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { PlanRecipeDialog } from "../components/PlanRecipeDialog";
import { RecipeRow } from "../components/RecipeRow";
import { Button, Card, Chip, ChipRow, Muted, Screen, ShowMore, useAppTheme } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { pantrySections, reservedMissing, type PantryRecipe } from "../lib/pantryRecipes";
import { PAGE_SIZE, firstPage } from "../lib/recipeLists";
import { extraLines, missingOnList } from "../lib/shoppingExtras";
import { useStore } from "../lib/store";
import { usePantryRecipes } from "../lib/usePantryRecipes";

/**
 * „Was kann ich damit kochen?“ (Backlog V5.2 Teil 2): Rezepte mit dem, was im Vorrat ist und der Plan nicht mehr braucht –
 * oben die, die bald Ablaufendes verbrauchen, darunter die, für die das meiste schon da ist (lib/pantryRecipes.ts). Je
 * Rezept, wie viele Zutaten da sind, was bald abläuft, was fehlt und was im Vorrat für den Plan verplant ist. Ohne KI
 * und ohne Server. „📅 Einplanen“ setzt einen Vorschlag an einen Tag des Plans (Teil 3, components/PlanRecipeDialog.tsx),
 * „🛒 Fehlendes auf die Liste“ setzt, was ihm fehlt, unter „Zusätzlich“ auf die Einkaufsliste (Teil 4).
 */
export default function LeftoversScreen() {
  const { colors } = useAppTheme();
  const { settings } = useStore();
  const { t } = useI18n();
  const { list, empty } = usePantryRecipes();
  const sections = useMemo(() => pantrySections(list), [list]);
  // Wie in „Entdecken“: zuerst 30 je Abschnitt, „Mehr anzeigen“ jeweils 30 weitere (jede Zeile lädt ein Foto).
  const [soonLimit, setSoonLimit] = useState(PAGE_SIZE);
  const [mostLimit, setMostLimit] = useState(PAGE_SIZE);
  // Der Vorschlag, der gerade eingeplant wird (Teil 3). Er bleibt im Dialog, auch wenn er danach aus der Liste fällt –
  // was der Plan jetzt braucht, ist verplant.
  const [planning, setPlanning] = useState<PantryRecipe | null>(null);

  if (empty) {
    return (
      <Screen>
        <Card title={t("tabs.pantry")} icon="🧺">
          <Muted>{t("leftovers.emptyPantry")}</Muted>
          <Button
            label={t("pantry.add")}
            // Zurück zu den Tabs (statt eines zweiten Satzes Tabs darüber), dort öffnet der Vorrat gleich die Auswahl.
            onPress={() => router.dismissTo({ pathname: "/pantry", params: { add: String(Date.now()) } })}
          />
        </Card>
      </Screen>
    );
  }

  const soon = firstPage(sections.soon, soonLimit);
  const most = firstPage(sections.most, mostLimit);
  return (
    <Screen>
      <Muted>{t("leftovers.intro", { n: settings.people })}</Muted>
      {soon.total > 0 ? (
        <Card title={t("leftovers.soonTitle")} icon="⏳" tint={colors.accentTint}>
          <Rows entries={soon.shown} onPlan={setPlanning} />
          <ShowMore shown={soon.shown.length} total={soon.total} onPress={() => setSoonLimit((n) => n + PAGE_SIZE)} />
        </Card>
      ) : null}
      {most.total > 0 ? (
        <Card title={t("leftovers.mostTitle")} icon="🧺">
          <Rows entries={most.shown} onPlan={setPlanning} />
          <ShowMore shown={most.shown.length} total={most.total} onPress={() => setMostLimit((n) => n + PAGE_SIZE)} />
        </Card>
      ) : null}
      {soon.total + most.total === 0 ? (
        <Card>
          <Muted>{t("leftovers.none")}</Muted>
        </Card>
      ) : null}
      <PlanRecipeDialog entry={planning} onClose={() => setPlanning(null)} />
    </Screen>
  );
}

/**
 * Die Rezepte eines Abschnitts; ein Tipp öffnet das Rezept. Darunter „📅 Einplanen“ und – fehlt etwas – „🛒 Fehlendes auf
 * die Liste“ (Teil 4: Zeilen „Zusätzlich“ der Einkaufsliste, lib/shoppingExtras.ts); steht es schon drauf, führt
 * „✓ Auf der Einkaufsliste“ dorthin. Außerhalb der Zeile, damit nicht ein Knopf im anderen steckt (im Browser wären das
 * verschachtelte Schaltflächen); bündig mit dem Namen neben dem Foto.
 */
function Rows({ entries, onPlan }: { entries: PantryRecipe[]; onPlan: (entry: PantryRecipe) => void }) {
  const { favoriteIds, shoppingExtras, addMissingToShopping } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  // Das Rezept, dessen Fehlendes gerade auf die Liste kam: Darunter steht, was jetzt dort steht.
  const [added, setAdded] = useState<string | null>(null);
  return entries.map((entry) => {
    const name = i18n.recipe(entry.recipe).name;
    const onList = missingOnList(shoppingExtras, entry.recipe.id, entry.missing);
    return (
      <View key={entry.recipe.id}>
        <RecipeRow
          recipe={entry.recipe}
          favorite={favoriteIds.includes(entry.recipe.id)}
          subtitle={t("pantry.coverage", { have: entry.have, total: entry.total })}
          details={<Details entry={entry} />}
        />
        <View style={{ marginLeft: THUMB_INDENT, marginBottom: 6, gap: 4 }}>
          <ChipRow>
            <Chip label={t("leftovers.plan")} accessibilityLabel={t("leftovers.planA11y", { name })} onPress={() => onPlan(entry)} />
            {entry.missing.length === 0 ? null : onList ? (
              <Chip label={t("leftovers.onList")} accessibilityLabel={t("leftovers.onListA11y", { name })} onPress={() => router.dismissTo("/shopping")} />
            ) : (
              <Chip
                label={t("leftovers.addMissing")}
                accessibilityLabel={t("leftovers.addMissingA11y", { name })}
                onPress={() => {
                  addMissingToShopping(entry.recipe.id, entry.missing);
                  setAdded(entry.recipe.id);
                }}
              />
            )}
          </ChipRow>
          {added === entry.recipe.id && onList ? <AddedNote recipeId={entry.recipe.id} /> : null}
        </View>
      </View>
    );
  });
}

/** Nach „🛒 Fehlendes auf die Liste“: was für dieses Rezept jetzt unter „Zusätzlich“ steht, in ganzen Packungen. */
function AddedNote({ recipeId }: { recipeId: string }) {
  const { colors, styles } = useAppTheme();
  const { shoppingExtras, ingredients } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const items = extraLines(shoppingExtras, ingredients)
    .filter((line) => line.recipeIds.includes(recipeId))
    .map((line) => {
      const unit = ingredients.get(line.ingredientId)?.unit ?? "g";
      const packs = t("shopping.packs", { packs: line.packs, size: i18n.number(line.packSize), unit: i18n.unit(unit) });
      return t("leftovers.item", { name: i18n.ingredientName(line.ingredientId), amount: packs });
    })
    .join(", ");
  return (
    <Text style={[styles.text, { color: colors.primary, fontWeight: "600" }]} aria-live="polite">
      {t("leftovers.added", { items })}
    </Text>
  );
}

/** Breite des Vorschaubilds (64) plus Abstand in der Zeile (8): So steht „📅 Einplanen“ unter dem Namen. */
const THUMB_INDENT = 72;

/** Unter dem Rezept: was bald abläuft, was fehlt und was im Vorrat für den Plan verplant ist. */
function Details({ entry }: { entry: PantryRecipe }) {
  const { colors, styles } = useAppTheme();
  const { ingredients } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const items = (list: { ingredientId: string; amount: number }[]) =>
    list
      .map(({ ingredientId, amount }) => {
        const unit = ingredients.get(ingredientId)?.unit;
        return t("leftovers.item", { name: i18n.ingredientName(ingredientId), amount: unit ? i18n.amount(amount, unit) : i18n.number(amount) });
      })
      .join(", ");
  const soonText = (name: string, daysLeft: number) => {
    if (daysLeft < 0) return t("leftovers.soonExpired", { name });
    if (daysLeft === 0) return t("leftovers.soonToday", { name });
    if (daysLeft === 1) return t("leftovers.soonDay", { name });
    return t("leftovers.soonDays", { name, n: daysLeft });
  };
  const planned = reservedMissing(entry);
  return (
    <>
      {entry.soon.length > 0 ? (
        // Farben wie unter „Bald verbrauchen“ im Vorrat: heute bzw. überfällig rot, sonst orange.
        <Text style={styles.muted}>
          {"⏳ "}
          {entry.soon.map((s, k) => (
            <Text key={s.ingredientId} style={{ color: s.daysLeft <= 0 ? colors.danger : colors.warning, fontWeight: "600" }}>
              {k > 0 ? " · " : ""}
              {soonText(i18n.ingredientName(s.ingredientId), s.daysLeft)}
            </Text>
          ))}
        </Text>
      ) : null}
      {entry.missing.length > 0 ? <Muted>{t("leftovers.missing", { items: items(entry.missing) })}</Muted> : null}
      {planned.length > 0 ? <Muted>{t("leftovers.planned", { items: items(planned) })}</Muted> : null}
    </>
  );
}
