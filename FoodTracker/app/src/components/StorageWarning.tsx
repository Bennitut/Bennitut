import { Text, View } from "react-native";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import { useAppTheme } from "./ui";

/**
 * Hinweis unter „Heute“ und im Profil, wenn Tagebuch, übriger Zustand oder der Verlauf der Plan-Tage nicht gespeichert
 * werden konnten.
 */
export function StorageWarning() {
  const { colors, styles } = useAppTheme();
  const { storageIssues } = useStore();
  const { t } = useI18n();
  const key =
    storageIssues.diary === "unreadable"
      ? "storage.diaryUnreadable"
      : storageIssues.diary === "failed"
        ? "storage.diaryFailed"
        : storageIssues.state
          ? "storage.stateFailed"
          : storageIssues.history
            ? "storage.historyFailed"
            : null;
  if (!key) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.dangerTint, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.danger }}>
      <Text style={[styles.text, { color: colors.danger, fontWeight: "600" }]}>{t(key)}</Text>
    </View>
  );
}
