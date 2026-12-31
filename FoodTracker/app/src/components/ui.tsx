import { useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { useI18n } from "../lib/i18n";
import { draftOf, typeText, withValue } from "../lib/syncedText";
import type { Nutrients } from "../lib/types";
import { useAppTheme } from "./theme";

// Farben und gemeinsame Stile hängen vom Farbschema ab (hell oder dunkel): In Komponenten immer über
// `const { colors, styles } = useAppTheme();` holen, nie als feste Werte.
export { AppThemeProvider, useAppTheme } from "./theme";

export function Screen({ children }: { children: ReactNode }) {
  const { styles } = useAppTheme();
  return (
    // „handled“: Ein Tipp auf einen Knopf wirkt auch bei offener Tastatur (etwa „Speichern“ neben dem Feld für das Gewicht,
    // dessen Ziffernblock auf dem iPhone keine Eingabetaste hat); ein Tipp daneben schließt die Tastatur wie bisher.
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ title, icon, tint, children, style }: { title?: string; icon?: string; tint?: string; children: ReactNode; style?: ViewStyle }) {
  const { styles } = useAppTheme();
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHeader}>
          {icon ? <IconBubble emoji={icon} tint={tint} /> : null}
          <Text style={[styles.cardTitle, { flex: 1 }]}>{title}</Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Farbige Hauptkarte, z. B. für Tagesziel oder Wochensumme; Schrift darauf mit `styles.heroText` usw. */
export function HeroCard({ children }: { children: ReactNode }) {
  const { colors, styles } = useAppTheme();
  return <View style={[styles.card, { backgroundColor: colors.hero }]}>{children}</View>;
}

/** Emoji in einem farbigen Kreis (ohne `tint` in Hellgrün). */
export function IconBubble({ emoji, tint, size = 36 }: { emoji: string; tint?: string; size?: number }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint ?? colors.selected, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: size * 0.5 }}>{emoji}</Text>
    </View>
  );
}

/** Kleines farbiges Etikett (ohne Angaben grün auf Hellgrün). */
export function Badge({ label, color, tint }: { label: string; color?: string; tint?: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ backgroundColor: tint ?? colors.selected, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" }}>
      <Text style={{ color: color ?? colors.primary, fontSize: 12, fontWeight: "700" }}>{label}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  /** "danger": rot, für Endgültiges wie „Konto löschen“. */
  variant?: "primary" | "secondary" | "danger";
  loading?: boolean;
  disabled?: boolean;
  /** Für Screenreader, wenn die Beschriftung allein nicht reicht (z. B. „✏️ Umbenennen“ → „„Billa“ umbenennen“). */
  accessibilityLabel?: string;
}) {
  const { colors, styles } = useAppTheme();
  const primary = variant !== "secondary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        variant === "danger" ? styles.buttonDanger : primary ? styles.buttonPrimary : styles.buttonSecondary,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.primaryText : colors.primary} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? colors.primaryText : colors.primary }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/** „Mehr anzeigen (30 von 236)“ unter einer gekürzten Liste; nichts, sobald alles zu sehen ist. */
export function ShowMore({ shown, total, onPress }: { shown: number; total: number; onPress: () => void }) {
  const { t } = useI18n();
  return shown < total ? <Button label={t("common.showMore", { shown, total })} variant="secondary" onPress={onPress} /> : null;
}

export function Muted({ children }: { children: ReactNode }) {
  const { styles } = useAppTheme();
  return <Text style={styles.muted}>{children}</Text>;
}

export function ErrorText({ message }: { message: string | null }) {
  const { styles } = useAppTheme();
  return message ? <Text style={styles.error}>{message}</Text> : null;
}

export function NutrientRow({ nutrients }: { nutrients: Nutrients }) {
  const { t } = useI18n();
  const { styles } = useAppTheme();
  return (
    <Text style={styles.muted}>
      {t("common.nutrients", {
        kcal: Math.round(nutrients.kcal),
        protein: Math.round(nutrients.protein),
        carbs: Math.round(nutrients.carbs),
        fat: Math.round(nutrients.fat),
      })}
    </Text>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
  disabled,
  accessibilityLabel,
  expanded,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Für Screenreader, wenn die Beschriftung allein nicht reicht (z. B. „👥 6“ → „Personen: 6 – ändern“). */
  accessibilityLabel?: string;
  /** Der Chip klappt etwas auf (z. B. „🥛 Glasgröße“): Screenreader hören „aufgeklappt“ bzw. „zugeklappt“ statt „gewählt“. */
  expanded?: boolean;
}) {
  const { colors, styles } = useAppTheme();
  const toggle = expanded === undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // Zustand für Screenreader. react-native-web 0.21 übergeht accessibilityState, und aria-selected gibt es für
      // Schaltflächen im Browser nicht – dort heißt es „gedrückt“ (aria-pressed). In der App „ausgewählt“.
      // aria-disabled setzt Pressable im Browser selbst.
      aria-pressed={Platform.OS === "web" && toggle ? selected : undefined}
      aria-selected={Platform.OS === "web" || !toggle ? undefined : selected}
      aria-expanded={expanded}
      aria-disabled={Platform.OS === "web" ? undefined : !!disabled}
      onPress={onPress}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && { color: colors.primaryText }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  const { styles } = useAppTheme();
  return <View style={styles.chipRow}>{children}</View>;
}

/**
 * Eingabefeld in den Farben des Schemas (Rahmen, Hintergrund, Schrift und Platzhalter); `style` ergänzt nur Maße wie
 * Höhe oder Breite.
 */
export function Input({ style, ...props }: TextInputProps) {
  const { colors, styles } = useAppTheme();
  return <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, style]} />;
}

/**
 * Textfeld für eine Einstellung, die mit dem Konto auch von einem anderen Gerät kommt (Aufgabe 13): Kommt ein neuer Wert
 * vom Abgleich, zeigt das Feld ihn, und Weitertippen baut darauf auf. `normalize` (z. B. ohne Leerzeichen am Ende) gilt
 * nur für den gespeicherten Wert – im Feld bleibt stehen, was getippt wurde (lib/syncedText.ts).
 */
export function SyncedInput({
  value,
  onChangeValue,
  normalize,
  ...props
}: Omit<TextInputProps, "value" | "defaultValue" | "onChangeText"> & {
  value: string;
  onChangeValue: (value: string) => void;
  normalize?: (text: string) => string;
}) {
  const [draft, setDraft] = useState(() => draftOf(value));
  const shown = withValue(draft, value);
  return (
    <Input
      {...props}
      value={shown.text}
      onChangeText={(text) => {
        const saved = normalize ? normalize(text) : text;
        setDraft(typeText(text, saved));
        onChangeValue(saved);
      }}
    />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const { styles } = useAppTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {hint ? <Muted>{hint}</Muted> : null}
    </View>
  );
}

/**
 * Fortschritt; `light` auf der Hauptkarte (HeroCard). `color`: eigene Farbe aus dem Schema, die auch über dem Ziel bleibt
 * (Wasser: mehr ist kein Zuviel wie bei den Kalorien).
 */
export function ProgressBar({ value, max, light = false, color }: { value: number; max: number; light?: boolean; color?: string }) {
  const { colors, styles } = useAppTheme();
  const ratio = Math.min(value / Math.max(max, 1), 1);
  const fill = color ?? (light ? colors.onHero : value > max ? colors.accent : colors.primary);
  return (
    <View style={[styles.progressTrack, light && { backgroundColor: colors.heroTrack }]}>
      <View style={[styles.progressFill, { width: `${ratio * 100}%`, backgroundColor: fill }]} />
    </View>
  );
}
