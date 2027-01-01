import { router } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import { ParentalNotice } from "./PasswordSignIn";
import { Button, Card, Muted, useAppTheme } from "./ui";

/**
 * Die Frage vor der Sicherung des Tagebuchs auf dem Server (lib/diaryBackup.ts, Datenschutzerklärung B5): was gesichert
 * wird, ausdrückliche Einwilligung für Gesundheitsdaten (Art. 9 DSGVO), Widerruf jederzeit, Eltern-Hinweis. „Ja,
 * sichern“ weist die Einwilligung auf dem Server nach, erst dann beginnt die Sicherung. `onCancel`: im Profil statt
 * „Nein“ ein „Abbrechen“, das nichts speichert. Kommt die Frage wieder, weil sich der Text geändert hat (Fassung 2 mit
 * Wasser und Gewicht, V5.6 Teil 3), sagt sie zuerst, was neu ist und was „Nein“ dann bewirkt.
 */
export function DiaryConsentQuestion({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const { styles } = useAppTheme();
  const { t } = useI18n();
  const { answerDiaryBackup, backupRenewal } = useStore();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (yes: boolean) => {
    if (busy) return;
    setError(null);
    setBusy(yes ? "yes" : "no");
    const result = await answerDiaryBackup(yes);
    setBusy(null);
    if (result === "done") onDone?.();
    else setError(t(result === "offline" ? "diaryConsent.offline" : "diaryConsent.failed"));
  };

  return (
    <>
      {backupRenewal ? <Text style={[styles.text, { fontWeight: "600" }]}>{t("diaryConsent.renewed")}</Text> : null}
      <Text style={styles.text}>{t("diaryConsent.what")}</Text>
      <Muted>{t("diaryConsent.health")}</Muted>
      <Muted>{t("diaryConsent.revoke")}</Muted>
      <ParentalNotice text={t("diaryConsent.parental")} />
      <Button label={`§ ${t("account.privacyLink")}`} variant="secondary" onPress={() => router.push("/legal")} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label={t("diaryConsent.accept")} loading={busy === "yes"} onPress={() => answer(true)} />
      {/* Bei einer Erneuerung gibt es schon eine Sicherung: „Nein“ (ausschalten und löschen) auch im Profil, wo es
          „Sicherung ausschalten“ bis zur Antwort nicht gibt. */}
      {!onCancel || backupRenewal ? (
        <Button label={t("diaryConsent.decline")} variant="secondary" loading={busy === "no"} onPress={() => answer(false)} />
      ) : null}
      {onCancel ? <Button label={t("common.cancel")} variant="secondary" onPress={onCancel} /> : null}
    </>
  );
}

/** Die Frage als Karte auf „Heute“ – nach dem ersten Eintrag, sobald ein Server eingestellt ist, bis zur Antwort. */
export function DiaryConsentCard() {
  const { t } = useI18n();
  const { askDiaryBackup } = useStore();
  if (!askDiaryBackup) return null;
  return (
    <Card title={t("diaryConsent.title")} icon="☁️">
      <DiaryConsentQuestion />
    </Card>
  );
}
