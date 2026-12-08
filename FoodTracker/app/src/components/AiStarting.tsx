import { useSyncExternalStore } from "react";
import { View } from "react-native";
import { aiStartingStore } from "../lib/aiWarmup";
import { useI18n } from "../lib/i18n";
import { Muted } from "./ui";

/**
 * „Die KI wird gestartet …“ unter dem Knopf einer KI-Funktion, solange der Server vorher das Modell lädt (lib/aiWarmup.ts,
 * Backlog V3.1) – nur, wenn das länger als einen Moment dauert.
 */
export function AiStarting() {
  const starting = useSyncExternalStore(aiStartingStore.subscribe, aiStartingStore.get, aiStartingStore.get);
  const { t } = useI18n();
  if (!starting) return null;
  return (
    <View accessibilityLiveRegion="polite">
      <Muted>{t("common.aiStarting")}</Muted>
    </View>
  );
}
