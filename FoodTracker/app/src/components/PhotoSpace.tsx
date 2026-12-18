import { Text, View } from "react-native";
import { useI18n } from "../lib/i18n";
import { photoSpaceMb } from "../lib/photoSpace";
import { useStore } from "../lib/store";
import { useAppTheme } from "./ui";

/**
 * Hinweis auf „Heute“ und im Profil, wenn im Abgleich mit dem Konto ein Foto keinen Platz mehr hatte (lib/photoSpace.ts):
 * Neue Fotos bleiben vorerst nur auf diesem Gerät. `boxed`: als eigener Kasten (auf „Heute“), sonst als Textzeile.
 */
export function PhotoQuotaHint({ boxed = false }: { boxed?: boolean }) {
  const { colors, styles } = useAppTheme();
  const { photoQuota } = useStore();
  const i18n = useI18n();
  if (!photoQuota) return null;
  const { limit } = photoSpaceMb({ usedBytes: 0, limitBytes: photoQuota.limitBytes });
  const text = <Text style={[styles.text, { color: colors.warning, fontWeight: boxed ? "600" : "400" }]}>{i18n.t("history.photoQuotaFull", { limit: i18n.number(limit ?? 0) })}</Text>;
  if (!boxed) return text;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: colors.accentTint, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.warning }}>
      {text}
    </View>
  );
}
