import { router } from "expo-router";
import { useCallback, useRef, useState, type ReactElement } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { AI_FEATURE_TEXT, type AiFeature } from "../lib/aiConsent";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import { ParentalNotice } from "./PasswordSignIn";
import { Button, IconBubble, Muted, useAppTheme } from "./ui";

interface Pending {
  feature: AiFeature;
  resolve: (granted: boolean) => void;
}

/**
 * Vor der ersten Nutzung einer KI-Funktion um Erlaubnis fragen (lib/aiConsent.ts). `ask(feature)` liefert true, wenn
 * die Erlaubnis für den angemeldeten Besitzer schon da ist oder gerade erteilt wurde, sonst false (dann nichts senden).
 * „Einverstanden“ weist die Einwilligung erst auf dem Server nach (PUT /api/consents/ai); klappt das nicht, bleibt der
 * Dialog mit einer Meldung offen. `dialog` gehört in den Bildschirm selbst – so erscheint es auch über Bildschirmen, die
 * als Modal geöffnet sind (Rezept-Import).
 */
export function useAiConsent(): { ask: (feature: AiFeature) => Promise<boolean>; dialog: ReactElement } {
  const { aiStatus, giveAiConsent } = useStore();
  const { t } = useI18n();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Die offene Frage auch außerhalb des Renderns kennen (Doppeltipp, Schließen des Dialogs).
  const open = useRef<Pending | null>(null);

  const settle = useCallback((granted: boolean) => {
    const current = open.current;
    open.current = null;
    setPending(null);
    setError(null);
    current?.resolve(granted);
  }, []);

  const ask = useCallback(
    (feature: AiFeature) => {
      if (aiStatus === "on") return Promise.resolve(true);
      // Eine ältere offene Frage (z. B. nach einem Doppeltipp) gilt als „Nicht jetzt“, damit nichts ewig wartet.
      open.current?.resolve(false);
      setError(null);
      return new Promise<boolean>((resolve) => {
        open.current = { feature, resolve };
        setPending(open.current);
      });
    },
    [aiStatus],
  );

  const answer = async (granted: boolean) => {
    if (!granted) {
      settle(false);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await giveAiConsent();
    setBusy(false);
    if (result === "done") settle(true);
    else setError(t(result === "offline" ? "diaryConsent.offline" : "diaryConsent.failed"));
  };

  return {
    ask,
    dialog: (
      <AiConsentDialog
        feature={pending?.feature ?? null}
        busy={busy}
        error={error}
        onAnswer={answer}
        onPrivacy={() => {
          settle(false);
          router.push("/legal");
        }}
      />
    ),
  };
}

/**
 * Der Dialog: was an wen geht, ausdrückliche Einwilligung für Gesundheitsangaben, Eltern-Hinweis, Widerruf. Der Text
 * scrollt, „Einverstanden“ und „Nicht jetzt“ stehen darunter fest – auch auf kleinen Bildschirmen beide gleich sichtbar.
 */
function AiConsentDialog({
  feature,
  busy,
  error,
  onAnswer,
  onPrivacy,
}: {
  feature: AiFeature | null;
  busy: boolean;
  error: string | null;
  onAnswer: (granted: boolean) => void;
  onPrivacy: () => void;
}) {
  const { colors, styles } = useAppTheme();
  const { t } = useI18n();
  return (
    <Modal visible={feature !== null} transparent animationType="fade" onRequestClose={() => onAnswer(false)}>
      <View style={[styles.backdrop, { padding: 16 }]}>
        {feature ? (
          <View style={[styles.card, { width: "100%", maxWidth: 520, maxHeight: "100%", alignSelf: "center", padding: 0, gap: 0 }]}>
            <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }}>
              <View style={styles.cardHeader}>
                <IconBubble emoji="🤖" />
                <Text style={[styles.cardTitle, { flex: 1 }]} accessibilityRole="header">
                  {t("aiConsent.title")}
                </Text>
              </View>
              <Text style={styles.text}>{t(AI_FEATURE_TEXT[feature])}</Text>
              <Muted>{t("aiConsent.recipient")}</Muted>
              <Muted>{t("aiConsent.scope")}</Muted>
              <Muted>{t("aiConsent.health")}</Muted>
              <ParentalNotice text={t("aiConsent.parental")} />
              <Muted>{t("aiConsent.revokeHint")}</Muted>
              <Button label={`§ ${t("account.privacyLink")}`} variant="secondary" onPress={onPrivacy} />
            </ScrollView>
            <View style={{ padding: 18, paddingTop: 12, gap: 10, borderTopWidth: 1, borderColor: colors.border }}>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button label={t("aiConsent.accept")} loading={busy} onPress={() => onAnswer(true)} />
              <Button label={t("aiConsent.decline")} variant="secondary" onPress={() => onAnswer(false)} />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
