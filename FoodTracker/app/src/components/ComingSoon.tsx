import { View } from "react-native";
import { useI18n } from "../lib/i18n";
import { Badge, Card, Muted, useAppTheme } from "./ui";

/** Freundlicher Hinweis statt Fehlermeldung, wenn eine Funktion den Server braucht, die App aber ohne läuft. */
export function ComingSoon() {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  return (
    <Card title={t("comingSoon.title")} icon="🚧" tint={colors.accentTint}>
      <Muted>{t("comingSoon.text")}</Muted>
    </Card>
  );
}

/**
 * Derselbe Hinweis innerhalb einer Karte, z. B. unter „Teilen“ im Rezept: Abzeichen „🚧 Bald verfügbar“ und ein Satz,
 * was bis dahin ohne Server geht.
 */
export function ComingSoonNote({ text }: { text: string }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  return (
    <View style={{ gap: 6 }}>
      <Badge label={`🚧 ${t("comingSoon.title")}`} color={colors.warning} tint={colors.accentTint} />
      <Muted>{text}</Muted>
    </View>
  );
}
