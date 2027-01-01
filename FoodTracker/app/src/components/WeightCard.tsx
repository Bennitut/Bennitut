// Gewicht und Fortschritt (Backlog V5.6 Teil 2): die Karte „Gewicht“ im Profil zum Eintragen, Ändern und Löschen – für
// heute oder einen Tag davor, in kg oder lb – und die Kurve in der Ernährungshistorie. Jedes Wiegen ist ein Eintrag im
// Tagebuch (lib/weight.ts): für immer gespeichert und in den Dateien der Sicherung dabei; auf den Server geht es nur mit
// Konto und der Einwilligung in Fassung 2 (Teil 3, lib/diaryBackup.ts) – die Karte sagt, wo es liegt (weightBackup).
import { useState } from "react";
import { Text, View } from "react-native";
import { hasServer } from "../lib/api";
import { confirmAction } from "../lib/confirmDialog";
import { addDays, formatDate, formatDay } from "../lib/dates";
import type { HistoryBar } from "../lib/history";
import { useI18n } from "../lib/i18n";
import { lineChart } from "../lib/lineChart";
import { today as todayOf } from "../lib/pantry";
import { useStore } from "../lib/store";
import {
  WEIGHT_EARLIEST_DAY,
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  WEIGHT_UNITS,
  formatWeight,
  kgToLb,
  stepWeightDay,
  weightAxis,
  weightBackup,
  weightOfDay,
  weightToSave,
  type WeightBackup,
  type WeightUnit,
} from "../lib/weight";
import { Button, Card, Chip, ChipRow, Field, Input, Muted, useAppTheme } from "./ui";

/** Beispiel in der Meldung bei einer unbrauchbaren Eingabe (in lb umgerechnet). */
const EXAMPLE_KG = 72.5;

/** Hinweis unter der Karte: wo das Gewicht liegt (V5.6 Teil 3). */
const STORED_TEXT = {
  device: "weight.storedDevice",
  needsAccount: "weight.storedNeedsAccount",
  needsConsent: "weight.storedNeedsConsent",
  waiting: "weight.storedWaiting",
  account: "weight.storedAccount",
} as const satisfies Record<WeightBackup, string>;

/**
 * Karte „Gewicht“: ein Tag (heute oder davor, mit ‹ und ›), sein Wert, ein Feld zum Eintragen bzw. Ändern, „Löschen“
 * mit Rückfrage und die Einheit kg oder lb (mit Konto auf allen Geräten). Je Tag ein Wert – Speichern ersetzt ihn.
 */
export function WeightCard() {
  const { colors, styles } = useAppTheme();
  const { diaryState, settings, saveWeight, deleteWeight, updateSettings, auth, backupStatus, diarySync } = useStore();
  const { t, language } = useI18n();
  const now = todayOf();
  // null heißt „heute“ – so springt die Karte nach Mitternacht von selbst auf den neuen Tag, statt den nächsten Wert
  // still beim Vortag einzutragen. Mit umgestellter Uhr nie ein Tag nach heute.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked !== null && picked < now ? picked : now;
  const unit = settings.weightUnit;
  const { kg } = weightOfDay(diaryState.entries, day);
  const shown = (value: number) => formatWeight(value, unit, language);
  // Was im Feld steht: der Wert des Tages, bis man tippt. Ändern sich Tag, Wert (auch von einem anderen Gerät) oder
  // Einheit, zeigt das Feld wieder den Wert des Tages – ohne Effekt, der den Zustand nachzieht. Wer selbst Tag, Einheit
  // oder Wert ändert, verwirft das Getippte, damit es bei der Rückkehr nicht wieder auftaucht.
  const key = `${day}|${kg ?? ""}|${unit}`;
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const edited = draft?.key === key;
  const text = edited ? draft.text : kg !== null ? shown(kg) : "";
  const reset = () => {
    setDraft(null);
    setError(null);
  };
  const withYear = day.slice(0, 4) !== now.slice(0, 4);
  const dayName =
    day === now
      ? t("weight.dayToday", { day: formatDay(day, language) })
      : day === addDays(now, -1)
        ? t("weight.dayYesterday", { day: formatDay(day, language) })
        : formatDay(day, language, withYear);

  const go = (direction: 1 | -1) => {
    const next = stepWeightDay(day, direction, now);
    setPicked(next === now ? null : next);
    reset();
  };
  const save = () => {
    // Unverändert speichert nichts – die Anzeige mit einer Nachkommastelle würde den Wert sonst runden (lib/weight.ts).
    const result = weightToSave(text, unit, kg, edited);
    if (result.kind === "invalid") {
      setError(t("weight.invalid", { min: shown(WEIGHT_MIN_KG), max: shown(WEIGHT_MAX_KG), unit, example: shown(EXAMPLE_KG) }));
      return;
    }
    reset();
    if (result.kind === "save") saveWeight(day, result.kg);
  };
  const remove = async () => {
    if (kg === null) return;
    const ok = await confirmAction({
      title: t("weight.removeConfirm", { day: formatDate(day, language) }),
      message: `${shown(kg)} ${unit}`,
      confirm: t("common.delete"),
      cancel: t("common.cancel"),
    });
    if (!ok) return;
    deleteWeight(day);
    reset();
  };

  return (
    <Card title={t("weight.title")} icon="⚖️" tint={colors.violetTint}>
      <View style={styles.row}>
        <View style={{ width: 56 }}>
          <Button label="‹" variant="secondary" accessibilityLabel={t("weight.prevDay")} disabled={day <= WEIGHT_EARLIEST_DAY} onPress={() => go(-1)} />
        </View>
        {/* Live-Bereiche als View: Auf Android wirkt aria-live nur an einer View, nicht an Text. */}
        <View style={{ flex: 1 }} aria-live="polite">
          <Text style={[styles.text, { textAlign: "center", fontWeight: "700" }]}>{dayName}</Text>
        </View>
        <View style={{ width: 56 }}>
          <Button label="›" variant="secondary" accessibilityLabel={t("weight.nextDay")} disabled={day >= now} onPress={() => go(1)} />
        </View>
      </View>
      {day !== now ? (
        <ChipRow>
          <Chip
            label={t("weight.toToday")}
            onPress={() => {
              setPicked(null);
              reset();
            }}
          />
        </ChipRow>
      ) : null}
      {/* Nach dem Speichern oder Löschen liest der Screenreader den neuen Stand vor (Android und Browser). */}
      <View aria-live="polite">
        <Text style={[styles.text, { fontWeight: "700" }]}>{kg !== null ? t("weight.current", { weight: shown(kg), unit }) : t("weight.none")}</Text>
      </View>
      <Field label={t("weight.inputLabel", { unit })}>
        <View style={styles.row}>
          {/* minWidth 0: Im Browser hat ein Eingabefeld sonst eine Mindestbreite und schöbe „Speichern“ über den Rand. */}
          <Input
            style={{ flex: 1, minWidth: 0 }}
            value={text}
            onChangeText={(value) => {
              setDraft({ key, text: value });
              setError(null);
            }}
            inputMode="decimal"
            maxLength={7}
            returnKeyType="done"
            onSubmitEditing={save}
            accessibilityLabel={t("weight.inputLabel", { unit })}
          />
          <View style={{ width: 120 }}>
            <Button label={t("common.save")} onPress={save} />
          </View>
        </View>
        {/* Der Live-Bereich steht immer da, damit eine neue Meldung auch angesagt wird. */}
        <View aria-live="polite">{error ? <Text style={styles.error}>{error}</Text> : null}</View>
      </Field>
      {kg !== null ? (
        <Button
          label={t("weight.remove")}
          variant="secondary"
          accessibilityLabel={t("weight.removeLabel", { day: formatDate(day, language) })}
          onPress={remove}
        />
      ) : null}
      <Field label={t("weight.unitLabel")}>
        <ChipRow>
          {WEIGHT_UNITS.map((option) => (
            <Chip
              key={option}
              label={option}
              accessibilityLabel={t(option === "kg" ? "weight.unitKg" : "weight.unitLb")}
              selected={unit === option}
              onPress={() => {
                updateSettings({ weightUnit: option });
                reset();
              }}
            />
          ))}
        </ChipRow>
      </Field>
      <Muted>{t("weight.hint")}</Muted>
      <Muted>{t(STORED_TEXT[weightBackup({ server: hasServer(), signedIn: auth !== null, backup: backupStatus, heldBack: diarySync.weightWaiting })])}</Muted>
      <Muted>{t("weight.files")}</Muted>
    </Card>
  );
}

/** Radius der Punkte und Abstand der Kurve vom oberen und unteren Rand. */
const DOT = 4;
/** Dicke der Striche zwischen den Punkten. */
const LINE = 2;
const CURVE_HEIGHT = 90;

/**
 * Kurve des Gewichts in der Ernährungshistorie: je Balken der Historie (Tag, Woche oder Monat) ein Punkt mit dem Ø der
 * Tage mit Gewicht, älteste links; Plätze ohne Gewicht überspringt die Linie. Links die Achse in ganzen kg bzw. lb
 * (mindestens 2 kg bzw. 4 lb, lib/weight.ts). Ohne SVG aus Views (lib/lineChart.ts); Screenreader hören `label`.
 */
export function WeightCurve({ bars, unit, label }: { bars: readonly HistoryBar[]; unit: WeightUnit; label: string }) {
  const { colors, styles } = useAppTheme();
  const [width, setWidth] = useState(0);
  const values = bars.map((bar) => (bar.weightDays > 0 ? (unit === "lb" ? kgToLb(bar.weight) : bar.weight) : null));
  const axis = weightAxis(
    values.filter((value): value is number => value !== null),
    unit,
  );
  if (!axis) return null;
  const { points, segments } = lineChart(values, { width, height: CURVE_HEIGHT }, axis, DOT);
  const axisLabel = (value: number) => (
    <Text style={[styles.muted, { fontSize: 12 }]}>
      {value} {unit}
    </Text>
  );
  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
      <View style={{ height: CURVE_HEIGHT, justifyContent: "space-between" }}>
        {axisLabel(axis.hi)}
        {axisLabel(axis.lo)}
      </View>
      <View
        style={{ flex: 1, height: CURVE_HEIGHT }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      >
        <View style={{ position: "absolute", left: 0, right: 0, top: DOT, height: 1, backgroundColor: colors.border }} />
        <View style={{ position: "absolute", left: 0, right: 0, bottom: DOT, height: 1, backgroundColor: colors.border }} />
        {segments.map((segment, i) => (
          <View
            key={`line-${i}`}
            style={{
              position: "absolute",
              left: segment.cx - segment.length / 2,
              top: segment.cy - LINE / 2,
              width: segment.length,
              height: LINE,
              borderRadius: LINE / 2,
              backgroundColor: colors.violet,
              transform: [{ rotate: `${segment.angle}rad` }],
            }}
          />
        ))}
        {points.map((point) => (
          <View
            key={`dot-${point.index}`}
            style={{
              position: "absolute",
              left: point.x - DOT,
              top: point.y - DOT,
              width: 2 * DOT,
              height: 2 * DOT,
              borderRadius: DOT,
              backgroundColor: colors.violet,
            }}
          />
        ))}
      </View>
    </View>
  );
}
