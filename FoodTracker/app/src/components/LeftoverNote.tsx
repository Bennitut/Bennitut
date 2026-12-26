import { Text } from "react-native";
import { formatDay } from "../lib/dates";
import { useI18n } from "../lib/i18n";
import type { PlannedAmounts } from "../lib/recipeAmounts";
import { useAppTheme } from "./ui";

/**
 * Im Rezept und im Kochmodus aus dem Plan (Backlog V5.3 Teil 3): Ein doppelt gekochtes Gericht sagt, wie viele Portionen
 * es für die Reste mitkocht und wann sie kommen – die Mengen darüber sind für beide Mahlzeiten –, Reste sagen, von welchem
 * Gericht sie sind.
 */
export function LeftoverNote({ link }: { link: PlannedAmounts["link"] }) {
  const { colors, styles } = useAppTheme();
  const i18n = useI18n();
  if (!link) return null;
  const words = { day: formatDay(link.date, i18n.language), meal: i18n.mealType(link.mealType) };
  return (
    <Text style={[styles.muted, { color: colors.primary, fontWeight: "600" }]}>
      {link.kind === "leftovers" ? i18n.t("recipes.planDoubled", { ...words, portions: i18n.number(link.portions) }) : i18n.t("recipes.planLeftovers", words)}
    </Text>
  );
}
