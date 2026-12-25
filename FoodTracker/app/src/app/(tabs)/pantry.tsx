import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { IngredientPicker } from "../../components/IngredientPicker";
import { RecipeRow } from "../../components/RecipeRow";
import { Button, Card, Field, IconBubble, Input, Muted, Screen, useAppTheme } from "../../components/ui";
import { CATEGORY_EMOJI, CATEGORY_ORDER, ingredientEmoji } from "../../lib/emoji";
import { useI18n } from "../../lib/i18n";
import { daysLeft, totalOf } from "../../lib/pantry";
import { MOST_SHARE, SOON_DAYS, pantrySections } from "../../lib/pantryRecipes";
import { useStore } from "../../lib/store";
import type { Ingredient } from "../../lib/types";
import { usePantryRecipes } from "../../lib/usePantryRecipes";

/** Die Karte „Damit kannst du kochen“ zeigt höchstens so viele Rezepte, und nur solche, die mindestens zur Hälfte da sind. */
const SUGGESTIONS = 6;

interface Row {
  ingredient: Ingredient;
  amount: number;
  daysLeft: number | null;
}

export default function PantryScreen() {
  const { categories, colors, styles } = useAppTheme();
  const { pantry, ingredients, setPantryAmount, favoriteIds } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState<{ ingredient: Ingredient; amount: string } | null>(null);
  // „＋ Lebensmittel hinzufügen“ aus „Was kann ich damit kochen?“ bei leerem Vorrat (`?add=<Zeitpunkt>`): öffnet die
  // Auswahl gleich – jedes Mal neu, weil der Wert jedes Mal ein anderer ist (Muster „Zustand an Eingaben anpassen“).
  const { add } = useLocalSearchParams<{ add?: string }>();
  const [addHandled, setAddHandled] = useState<string | undefined>(undefined);
  if (add && add !== addHandled) {
    setAddHandled(add);
    setPickerOpen(true);
  }
  const closePicker = () => {
    setPickerOpen(false);
    // Sonst öffnet ein Neuladen im Browser die Auswahl noch einmal.
    if (add) router.setParams({ add: undefined });
  };

  const rows: Row[] = useMemo(() => {
    const ids = [...new Set(pantry.map((s) => s.ingredientId))];
    return ids
      .map((id) => ingredients.get(id))
      .filter((i): i is Ingredient => !!i)
      .map((ingredient) => ({ ingredient, amount: totalOf(pantry, ingredient.id), daysLeft: daysLeft(pantry, ingredient) }))
      .filter((r) => r.amount > 0.01)
      .sort((a, b) => i18n.ingredientName(a.ingredient.id).localeCompare(i18n.ingredientName(b.ingredient.id), i18n.language));
  }, [pantry, ingredients, i18n]);

  const soon = rows.filter((r) => r.daysLeft !== null && r.daysLeft <= SOON_DAYS).sort((a, b) => a.daysLeft! - b.daysLeft!);

  // Rezepte, für die schon viel im Vorrat ist – nur mit dem, was der Plan nicht mehr braucht, passend zu den
  // Essgewohnheiten, bald Ablaufendes zuerst (lib/pantryRecipes.ts, Backlog V5.2). Alle zeigt „Was kann ich damit kochen?“.
  const { list } = usePantryRecipes();
  const suggestions = list.filter((s) => s.coverage >= MOST_SHARE).slice(0, SUGGESTIONS);
  const sections = pantrySections(list);
  const anyLeftovers = sections.soon.length + sections.most.length > 0;
  const openLeftovers = () => router.push("/leftovers");

  const status = (r: Row) => {
    if (r.daysLeft === null) return "";
    if (r.daysLeft < 0) return t("pantry.expired");
    if (r.daysLeft === 0) return t("pantry.lastDay");
    return t("pantry.daysLeft", { n: r.daysLeft });
  };
  const statusColor = (r: Row) =>
    r.daysLeft !== null && r.daysLeft <= 0 ? colors.danger : r.daysLeft !== null && r.daysLeft <= SOON_DAYS ? colors.warning : colors.muted;

  const openEditor = (ingredient: Ingredient, amount: number) => setEditing({ ingredient, amount: String(Math.round(amount * 10) / 10) });

  const saveEdit = () => {
    if (!editing) return;
    const amount = parseFloat(editing.amount.replace(",", "."));
    if (!Number.isNaN(amount)) setPantryAmount(editing.ingredient.id, amount);
    setEditing(null);
  };

  const renderRow = (r: Row) => (
    <Pressable key={r.ingredient.id} onPress={() => openEditor(r.ingredient, r.amount)} style={[styles.row, { paddingVertical: 6 }]} accessibilityRole="button">
      <IconBubble emoji={ingredientEmoji(r.ingredient)} tint={categories[r.ingredient.category].tint} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.text, { fontWeight: "600" }]}>{i18n.ingredientName(r.ingredient.id)}</Text>
        {status(r) ? <Text style={[styles.muted, { color: statusColor(r) }]}>{status(r)}</Text> : null}
      </View>
      <Text style={[styles.text, { fontWeight: "700", color: categories[r.ingredient.category].color }]}>{i18n.amount(r.amount, r.ingredient.unit)}</Text>
    </Pressable>
  );

  return (
    <Screen>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Button label={t("pantry.add")} onPress={() => setPickerOpen(true)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={t("pantry.scanReceipt")} variant="secondary" onPress={() => router.push("/scan")} />
        </View>
      </View>

      {rows.length === 0 ? (
        <Card title={t("tabs.pantry")} icon="🧺">
          <Muted>{t("pantry.empty")}</Muted>
        </Card>
      ) : (
        <>
          {soon.length > 0 ? <Card title={t("pantry.soon")} icon="⏳" tint={colors.accentTint}>{soon.map(renderRow)}</Card> : null}

          {suggestions.length > 0 ? (
            <Card title={t("pantry.cookWith")} icon="🍳">
              {suggestions.map((s) => (
                <RecipeRow
                  key={s.recipe.id}
                  recipe={s.recipe}
                  favorite={favoriteIds.includes(s.recipe.id)}
                  subtitle={t("pantry.coverage", { have: s.have, total: s.total })}
                />
              ))}
              <Button label={t("leftovers.all")} variant="secondary" onPress={openLeftovers} />
            </Card>
          ) : anyLeftovers ? (
            // Kein Rezept zur Hälfte da, aber welche, die bald Ablaufendes verbrauchen: der Weg dorthin ohne Karte.
            <Button label={t("leftovers.open")} variant="secondary" onPress={openLeftovers} />
          ) : null}

          <Muted>{t("pantry.items", { n: rows.length })}</Muted>
          {CATEGORY_ORDER.map((category) => {
            const inCategory = rows.filter((r) => r.ingredient.category === category);
            return inCategory.length === 0 ? null : (
              <Card key={category} title={t(`pantry.categories.${category}`)} icon={CATEGORY_EMOJI[category]} tint={categories[category].tint}>
                {inCategory.map(renderRow)}
              </Card>
            );
          })}
        </>
      )}

      <IngredientPicker
        visible={pickerOpen}
        title={t("pantry.add")}
        onClose={closePicker}
        onSelect={(id) => {
          closePicker();
          const ingredient = ingredients.get(id);
          // Vorschlag: eine Packung zusätzlich zum vorhandenen Bestand.
          if (ingredient) openEditor(ingredient, totalOf(pantry, id) + ingredient.packSize);
        }}
      />

      <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={[styles.backdrop, { padding: 24 }]}>
          {editing ? (
            <Card title={i18n.ingredientName(editing.ingredient.id)}>
              <Field label={t("pantry.amount", { unit: i18n.unit(editing.ingredient.unit) })}>
                <Input
                  value={editing.amount}
                  onChangeText={(amount) => setEditing({ ...editing, amount })}
                  keyboardType="decimal-pad"
                  autoFocus
                  selectTextOnFocus
                  accessibilityLabel={t("pantry.amount", { unit: i18n.unit(editing.ingredient.unit) })}
                />
              </Field>
              <Button label={t("common.save")} onPress={saveEdit} />
              <Button
                label={t("pantry.remove")}
                variant="secondary"
                onPress={() => {
                  setPantryAmount(editing.ingredient.id, 0);
                  setEditing(null);
                }}
              />
              <Button label={t("common.cancel")} variant="secondary" onPress={() => setEditing(null)} />
            </Card>
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}
