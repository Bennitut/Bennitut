import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LeftoverNote } from "../../components/LeftoverNote";
import { Button, Card, Chip, ChipRow, Muted, ProgressBar, Screen, useAppTheme } from "../../components/ui";
import { communityCache } from "../../lib/communityCache";
import {
  addTime,
  cookEaten,
  cookSteps,
  formatTimer,
  pageAt,
  parseCookParams,
  pauseTimer,
  resumeTimer,
  stopTimer,
  tapTimer,
  timerId,
  timerLeft,
  timerState,
  type CookTimer,
  type TimeMention,
} from "../../lib/cooking";
import { cookTimers } from "../../lib/cookTimers";
import { formatDay } from "../../lib/dates";
import { ingredientEmoji } from "../../lib/emoji";
import { useI18n } from "../../lib/i18n";
import { plannedAmounts, portionAmounts, type AmountLine, type PlanSlotRef } from "../../lib/recipeAmounts";
import { stepsLanguage } from "../../lib/recipeText";
import { useStore } from "../../lib/store";
import { prepareAlarm } from "../../lib/timerAlarm";
import type { Recipe } from "../../lib/types";
import { useCookTimers } from "../../lib/useCookTimers";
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

/** Text eines Schritts in großer Schrift; die Zeitangaben darin fett, damit man sie den Timer-Tasten zuordnet. */
function StepText({ text, mentions }: { text: string; mentions: TimeMention[] }) {
  const { colors } = useAppTheme();
  const parts: ReactNode[] = [];
  let at = 0;
  mentions.forEach((mention, k) => {
    if (mention.start > at) parts.push(text.slice(at, mention.start));
    parts.push(
      <Text key={k} style={{ fontWeight: "800", color: colors.primary }}>
        {text.slice(mention.start, mention.end)}
      </Text>,
    );
    at = mention.end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return <Text style={{ fontSize: 24, lineHeight: 34, fontWeight: "500", color: colors.text }}>{parts}</Text>;
}

/**
 * Taste „⏱ 10:00“ einer Zeitangabe (V5.1 Teil 3): startet ihren Timer; läuft er, zeigt sie die Restzeit und hält ihn mit
 * einem Tipp an („⏸“), angehalten setzt ein Tipp ihn fort, abgelaufen („⏰“) beendet ihn ein Tipp (lib/cooking.ts: tapTimer).
 */
function TimerButton({ mention, timer, now, onPress }: { mention: TimeMention; timer: CookTimer | undefined; now: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const state = timer ? timerState(timer, now) : null;
  const time = formatTimer(timer ? timerLeft(timer, now) : mention.seconds * 1000);
  const look = {
    idle: { icon: "⏱", label: t("cook.timerStart", { time }), background: colors.selected, color: colors.primary, border: colors.selected },
    running: { icon: "⏳", label: t("cook.timerPause", { time }), background: colors.primary, color: colors.primaryText, border: colors.primary },
    paused: { icon: "⏸\uFE0F", label: t("cook.timerResume", { time }), background: colors.card, color: colors.primary, border: colors.primary },
    done: { icon: "⏰", label: t("cook.timerStop"), background: colors.accentTint, color: colors.warning, border: colors.warning },
  }[state ?? "idle"];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={look.label}
      onPress={onPress}
      style={({ pressed }) => [
        { minHeight: 44, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: look.border, backgroundColor: look.background, justifyContent: "center" },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={{ color: look.color, fontSize: 20, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{`${look.icon} ${time}`}</Text>
    </Pressable>
  );
}

/** Kleine Taste in der Leiste der Timer; `label` für Screenreader, wenn die Aufschrift nur ein Zeichen ist. */
function BarButton({ text, label, onPress }: { text: string; label: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        { minWidth: 44, minHeight: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={{ color: colors.primary, fontSize: 16, fontWeight: "700" }}>{text}</Text>
    </Pressable>
  );
}

/**
 * Leiste über allen Schritten (V5.1 Teil 3): je Timer die Restzeit, zu welchem Schritt er gehört (ein Tipp blättert
 * dorthin), Anhalten bzw. Fortsetzen, „+1 Min.“ und Beenden; ein abgelaufener steht in Orange da, bis man ihn beendet
 * oder verlängert. Darunter der Hinweis, dass Timer nur bei offener App klingeln.
 */
function TimerBar({ timers, now, onGoTo, onChange }: { timers: CookTimer[]; now: number; onGoTo: (step: number) => void; onChange: (update: (timers: CookTimer[], now: number) => CookTimer[]) => void }) {
  const { colors, styles } = useAppTheme();
  const { t } = useI18n();
  if (timers.length === 0) return null;
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 6 }} testID="cook-timers">
      {timers.map((timer) => {
        const state = timerState(timer, now);
        const time = formatTimer(timerLeft(timer, now));
        const color = state === "done" ? colors.warning : state === "running" ? colors.primary : colors.text;
        const step = t("cook.timerStep", { n: timer.step + 1, time: formatTimer(timer.seconds * 1000) });
        return (
          <View
            key={timer.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingVertical: 6,
              paddingHorizontal: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: state === "done" ? colors.warning : colors.border,
              backgroundColor: state === "done" ? colors.accentTint : state === "running" ? colors.selected : colors.card,
            }}
          >
            <Pressable accessibilityRole="button" accessibilityLabel={t("cook.timerGoTo", { n: timer.step + 1 })} onPress={() => onGoTo(timer.step)} style={{ flex: 1 }}>
              <Text style={{ color, fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{state === "done" ? t("cook.timerDone") : time}</Text>
              <Text style={styles.muted}>{state === "paused" ? `${t("cook.timerPaused")} · ${step}` : step}</Text>
            </Pressable>
            {state === "running" ? <BarButton text={"⏸\uFE0F"} label={t("cook.timerPause", { time })} onPress={() => onChange((list, at) => pauseTimer(list, timer.id, at))} /> : null}
            {state === "paused" ? <BarButton text={"▶\uFE0F"} label={t("cook.timerResume", { time })} onPress={() => onChange((list, at) => resumeTimer(list, timer.id, at))} /> : null}
            <BarButton text={t("cook.timerAdd")} label={t("cook.timerAddLabel")} onPress={() => onChange((list, at) => addTime(list, timer.id, 60, at))} />
            <BarButton text="✕" label={t("cook.timerStop")} onPress={() => onChange((list) => stopTimer(list, timer.id))} />
          </View>
        );
      })}
      <Muted>{t("cook.timerHint")}</Muted>
    </View>
  );
}

/**
 * „Als gegessen abhaken“ am Ende des Kochmodus (V5.1 Teil 4, lib/cooking.ts: cookEaten): aus dem Plan geöffnet wie
 * „Gegessen“ im Plan – eine Portion ins Tagebuch, die Zutaten für alle am Platz aus dem Vorrat –, sonst eine Portion des
 * Rezepts ins Tagebuch. Ein Tipp bucht einmal; danach steht da, was gebucht ist.
 */
function EatenCard({ recipe, name, slot, people }: { recipe: Recipe; name: string; slot: PlanSlotRef | null; people: number }) {
  const { colors, styles } = useAppTheme();
  const { t } = useI18n();
  const { plan, ingredients, eatenMeals, markMealEaten, addDiaryEntry } = useStore();
  const [logged, setLogged] = useState(false);
  // Zwei schnelle Tipps vor dem nächsten Rendern sollen nicht zwei Portionen eintragen.
  const once = useRef(false);
  const eaten = cookEaten({ plan, slot, recipe, ingredients, eaten: eatenMeals });
  const done = eaten.kind === "plan" ? eaten.done : logged;
  const kcal = Math.round(eaten.nutrients.kcal);
  const markEaten = () => {
    if (once.current) return;
    once.current = true;
    if (eaten.kind === "plan") {
      markMealEaten(eaten.meal, name);
      return;
    }
    addDiaryEntry({ title: name, nutrients: eaten.nutrients, source: "manuell" });
    setLogged(true);
  };
  return (
    <Card title={t("cook.eatenTitle")} icon="🍽️">
      {done ? (
        <Text style={[styles.text, { color: colors.primary, fontWeight: "600" }]} aria-live="polite">
          {t(eaten.kind === "plan" ? "cook.eatenPlanDone" : "cook.eatenPortionDone")}
        </Text>
      ) : (
        <>
          <Muted>{eaten.kind === "plan" ? t("cook.eatenPlanHint", { kcal, people }) : t("cook.eatenPortionHint", { kcal })}</Muted>
          <Button label={t("cook.markEaten")} onPress={markEaten} />
        </>
      )}
    </Card>
  );
}

/**
 * Kochmodus (Backlog V5.1 Teil 2): vorab alle Zutaten mit den Mengen, die das Rezept zeigt (aus dem Plan für alle am
 * Platz, umschaltbar auf eine Portion), dann ein Schritt je Seite in großer Schrift mit den Zutaten des Schritts. Blättern
 * per Wischen, mit „Weiter“ und „Zurück“ und im Browser mit den Pfeiltasten; der Bildschirm bleibt an. Die gezeigte Seite
 * folgt immer der Bildlaufposition (lib/cooking.ts: pageAt) – so passen Kopfzeile und Knöpfe auch nach dem Wischen.
 * Teil 3: Jede Zeitangabe ist eine Timer-Taste; die Timer stehen in einer Leiste über allen Schritten und gehören der App
 * (lib/cookTimers.ts) – sie laufen weiter, wenn man den Kochmodus verlässt, und klingeln, solange die App offen ist.
 * Teil 4: Unter dem letzten Schritt „✓ Als gegessen abhaken“ (EatenCard).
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
  const { timers, now } = useCookTimers(params.recipeId ?? "");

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
  // Am Ende: unter dem letzten Schritt bzw. – bei einem Rezept ohne Schritte – unter der Übersicht.
  const eatenCard = <EatenCard recipe={recipe} name={text.name} slot={params.slot} people={planned?.people ?? 1} />;
  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/recipe/${encodeURIComponent(recipe.id)}`));
  const pageStyle = { width: size.width, height: size.height };
  // Jeder Tipp auf einen Timer ist auch die Gelegenheit, den Ton freizuschalten (Browser erlauben ihn erst nach einem Tipp).
  const changeTimers = (update: (list: CookTimer[], at: number) => CookTimer[]) => {
    prepareAlarm();
    cookTimers.change(recipe.id, Date.now(), update);
  };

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
      <TimerBar timers={timers} now={now} onGoTo={(step) => goTo(step + 1)} onChange={changeTimers} />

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
          <Card title={showPlanned ? t(planned.link?.kind === "leftovers" ? "recipes.ingredientsForDouble" : "recipes.ingredientsFor", { n: planned.people }) : t("recipes.ingredients")} icon="🧺">
            <Muted>{steps.length > 0 ? t("cook.prepare") : t("cook.noSteps")}</Muted>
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
          {steps.length === 0 ? eatenCard : null}
        </ScrollView>
        {steps.map((step, i) => (
          <ScrollView key={i} style={pageStyle} contentContainerStyle={styles.screenContent}>
            <Card>
              <StepText text={step.text} mentions={step.timers} />
              {step.timers.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {step.timers.map((mention, k) => {
                    const id = timerId(i, k);
                    return (
                      <TimerButton
                        key={id}
                        mention={mention}
                        timer={timers.find((timer) => timer.id === id)}
                        now={now}
                        onPress={() => changeTimers((list, at) => tapTimer(list, { id, step: i, seconds: mention.seconds }, at))}
                      />
                    );
                  })}
                </View>
              ) : null}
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
            {i === steps.length - 1 ? eatenCard : null}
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
