import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, Chip, ChipRow, Muted, ProgressBar, Screen, useAppTheme } from "../../components/ui";
import { communityCache } from "../../lib/communityCache";
import { cookSteps, pageAt, parseCookParams } from "../../lib/cooking";
import { formatDay } from "../../lib/dates";
import { ingredientEmoji } from "../../lib/emoji";
import { useI18n } from "../../lib/i18n";
import { plannedAmounts, portionAmounts, type AmountLine } from "../../lib/recipeAmounts";
import { stepsLanguage } from "../../lib/recipeText";
import { useStore } from "../../lib/store";
import { useKeepScreenOn } from "../../lib/useKeepScreenOn";

/** Zutaten mit Mengen wie im Rezept; `large` für die Schritte, die man aus etwas Abstand liest. */
function AmountRows({ lines, large = false }: { lines: AmountLine[]; large?: boolean }) {
  const { colors, styles } = useAppTheme();
  const { ingredients } = useStore();
  const i18n = useI18n();
  const size = large ? 18 : 15;
  return lines.map((line) => {
    const ingredient = ingredients.get(line.ingredientId);
    const amount = (value: number) => (ingredient ? i18n.amount(value, ingredient.unit) : i18n.number(value));
    return (
      <View key={line.ingredientId} style={styles.row}>
        <Text style={{ fontSize: size + 1, width: size + 10 }}>{ingredientEmoji(ingredient)}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.text, { fontSize: size }]}>{i18n.ingredientName(line.ingredientId)}</Text>
          {line.extra > 0 ? <Text style={[styles.muted, { color: colors.primary }]}>{i18n.t("recipes.planExtra", { amount: amount(line.extra) })}</Text> : null}
        </View>
        <Text style={[styles.text, { fontSize: size, fontWeight: "700" }]}>{amount(line.amount)}</Text>
      </View>
    );
  });
}

/**
 * Kochmodus (Backlog V5.1 Teil 2): vorab alle Zutaten mit den Mengen, die das Rezept zeigt (aus dem Plan für alle am
 * Platz, umschaltbar auf eine Portion), dann ein Schritt je Seite in großer Schrift mit den Zutaten des Schritts. Blättern
 * per Wischen, mit „Weiter“ und „Zurück“ und im Browser mit den Pfeiltasten; der Bildschirm bleibt an. Die gezeigte Seite
 * folgt immer der Bildlaufposition (lib/cooking.ts: pageAt) – so passen Kopfzeile und Knöpfe auch nach dem Wischen.
 */
export default function CookScreen() {
  const { colors, styles } = useAppTheme();
  const { id, slot, portion } = useLocalSearchParams<{ id?: string; slot?: string; portion?: string }>();
  const params = useMemo(() => parseCookParams({ id, slot, portion }), [id, slot, portion]);
  const store = useStore();
  const { recipes, ingredients, settings, plan } = store;
  const i18n = useI18n();
  const { t } = i18n;
  const insets = useSafeAreaInsets();
  const [perPortion, setPerPortion] = useState(params.perPortion);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const scroller = useRef<ScrollViewInstance>(null);
  // Gezeigte Seite und Breite für die Ereignisse beim Bildlauf, ohne auf das nächste Rendern zu warten.
  const shown = useRef({ page: 0, width: 0 });
  const awake = useKeepScreenOn("cook");

  const recipe = params.recipeId ? (recipes.get(params.recipeId) ?? communityCache.get(params.recipeId)?.recipe) : undefined;
  const view = useMemo(() => {
    if (!recipe) return null;
    const planned = plannedAmounts(plan, params.slot, recipe, settings.people);
    const lines = planned && !perPortion ? planned.lines : portionAmounts(recipe);
    const text = i18n.recipe(recipe);
    return { planned, lines, text, steps: cookSteps(text, stepsLanguage(recipe, i18n.language), lines, ingredients) };
  }, [recipe, plan, params.slot, settings.people, perPortion, i18n, ingredients]);
  const pageCount = (view?.steps.length ?? 0) + 1;

  const goTo = useCallback(
    (target: number) => {
      const next = Math.min(pageCount - 1, Math.max(0, target));
      scroller.current?.scrollTo({ x: next * shown.current.width, animated: true });
    },
    [pageCount],
  );

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = pageAt(e.nativeEvent.contentOffset.x, shown.current.width, pageCount);
    if (next === shown.current.page) return;
    shown.current.page = next;
    setPage(next);
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    shown.current.width = width;
    setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
  };
  // Neue Breite (größeres Browserfenster): auf derselben Seite bleiben.
  useEffect(() => {
    if (size.width > 0) scroller.current?.scrollTo({ x: shown.current.page * size.width, animated: false });
  }, [size.width]);

  // Im Browser blättern auch die Pfeiltasten – außer beim Tippen in einem Feld.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      e.preventDefault();
      goTo(page + step);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [page, goTo]);

  if (!recipe || !view) {
    return (
      <Screen>
        <Muted>{t("recipes.notFound")}</Muted>
      </Screen>
    );
  }

  const { planned, lines, text, steps } = view;
  const showPlanned = planned !== null && !perPortion;
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/recipe/${encodeURIComponent(recipe.id)}`));
  const pageStyle = { width: size.width, height: size.height };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: text.name }} />
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 8 }}>
        <View style={styles.row}>
          <Text style={[styles.label, { fontSize: 16 }]} aria-live="polite">
            {page === 0 ? t("cook.overview") : t("cook.stepOf", { n: page, total: steps.length })}
          </Text>
          {awake ? <Muted>{t("cook.awake")}</Muted> : null}
        </View>
        <ProgressBar value={page} max={Math.max(1, steps.length)} />
      </View>

      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={onLayout}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        testID="cook-pages"
      >
        <ScrollView style={pageStyle} contentContainerStyle={styles.screenContent}>
          <Card title={showPlanned ? t("recipes.ingredientsFor", { n: planned.people }) : t("recipes.ingredients")} icon="🧺">
            <Muted>{steps.length > 0 ? t("cook.prepare") : t("cook.noSteps")}</Muted>
            {planned ? (
              <>
                <Muted>
                  {t("recipes.planSlot", { day: formatDay(planned.date, i18n.language), meal: i18n.mealType(planned.mealType), portions: i18n.number(planned.portions) })}
                </Muted>
                <ChipRow>
                  <Chip label={t("recipes.amountsPeople", { n: planned.people })} selected={!perPortion} onPress={() => setPerPortion(false)} />
                  <Chip label={t("recipes.amountsPortion")} selected={perPortion} onPress={() => setPerPortion(true)} />
                </ChipRow>
              </>
            ) : null}
            <AmountRows lines={lines} />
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
        </ScrollView>
        {steps.map((step, i) => (
          <ScrollView key={i} style={pageStyle} contentContainerStyle={styles.screenContent}>
            <Card>
              <Text style={{ fontSize: 24, lineHeight: 34, fontWeight: "500", color: colors.text }}>{step.text}</Text>
            </Card>
            {step.ingredients.length > 0 || step.other.length > 0 ? (
              <Card title={t("cook.forStep")} icon="🧺">
                <AmountRows lines={step.ingredients} large />
                {step.other.map((line, k) => (
                  <Text key={k} style={[styles.text, { fontSize: 18 }]}>
                    • {line}
                  </Text>
                ))}
              </Card>
            ) : null}
          </ScrollView>
        ))}
      </ScrollView>

      <View
        style={{
          flexDirection: "row",
          gap: 10,
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 10 + insets.bottom,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        {page > 0 ? (
          <View style={{ flex: 1 }}>
            <Button label={t("cook.back")} variant="secondary" onPress={() => goTo(page - 1)} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          {page === 0 && steps.length > 0 ? (
            <Button label={t("cook.begin")} onPress={() => goTo(1)} />
          ) : page < pageCount - 1 ? (
            <Button label={t("cook.next")} onPress={() => goTo(page + 1)} />
          ) : (
            <Button label={t("cook.done")} onPress={leave} />
          )}
        </View>
      </View>
    </View>
  );
}
