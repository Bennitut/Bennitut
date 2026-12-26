import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import { ParentalNotice } from "./PasswordSignIn";
import { Button, Card, Muted, useAppTheme } from "./ui";

/**
 * Die Frage vor dem Abgleich mit dem Konto (lib/syncConsent.ts, Datenschutzerklärung B6): was abgeglichen wird,
 * ausdrückliche Einwilligung für Gesundheitsdaten (Unverträglichkeiten, Körperdaten; Art. 9 DSGVO), Widerruf jederzeit,
 * Eltern-Hinweis. „Ja, abgleichen“ weist die Einwilligung auf dem Server nach, erst dann beginnt der Abgleich.
 * `onCancel`: im Profil statt „Nein“ ein „Abbrechen“, das nichts speichert.
 */
export function SyncConsentQuestion({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const { styles } = useAppTheme();
  const { t } = useI18n();
  const { answerSyncConsent } = useStore();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (yes: boolean) => {
    if (busy) return;
    setError(null);
    setBusy(yes ? "yes" : "no");
    const result = await answerSyncConsent(yes);
    setBusy(null);
    if (result === "done") onDone?.();
    else setError(t(result === "offline" ? "diaryConsent.offline" : "diaryConsent.failed"));
  };

  return (
    <>
      <Text style={styles.text}>{t("syncConsent.what")}</Text>
      <Muted>{t("syncConsent.health")}</Muted>
      <Muted>{t("syncConsent.revoke")}</Muted>
      <ParentalNotice text={t("diaryConsent.parental")} />
      <Button label={`§ ${t("account.privacyLink")}`} variant="secondary" onPress={() => router.push("/legal")} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label={t("syncConsent.accept")} loading={busy === "yes"} onPress={() => answer(true)} />
      {onCancel ? (
        <Button label={t("common.cancel")} variant="secondary" onPress={onCancel} />
      ) : (
        <Button label={t("syncConsent.decline")} variant="secondary" loading={busy === "no"} onPress={() => answer(false)} />
      )}
    </>
  );
}

/**
 * Die Frage als Karte – nach der Anmeldung auf „Heute“, im Plan (neues Gerät: erst nach dem Ja kommen Plan und
 * Essgewohnheiten vom Konto) und oben im Profil, bis zur Antwort.
 */
export function SyncConsentCard() {
  const { t } = useI18n();
  const { askSyncConsent } = useStore();
  if (!askSyncConsent) return null;
  return (
    <Card title={t("syncConsent.title")} icon="🔄">
      <SyncConsentQuestion />
    </Card>
  );
}
