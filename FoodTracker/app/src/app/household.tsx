import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, Text, View } from "react-native";
import { ComingSoon } from "../components/ComingSoon";
import { HouseholdCard } from "../components/HouseholdCard";
import { SyncConsentCard } from "../components/SyncConsent";
import { Button, Card, Muted, Screen, useAppTheme } from "../components/ui";
import { hasServer, probeServer } from "../lib/api";
import { inviteFromLink, joinLinkView } from "../lib/household";
import { useI18n } from "../lib/i18n";
import type { ServerHealth } from "../lib/serverStatus";
import { useStore } from "../lib/store";

/**
 * Antwort von GET /api/health mit viel Geduld: Wer über einen Link kommt, trifft den Gratis-Server oft schlafend an – er
 * braucht zum Aufwachen bis zu einer Minute (probeServer), länger als die 10 Sekunden gewöhnlicher Anfragen. undefined,
 * solange geprüft wird; null ohne Antwort. `retry` prüft noch einmal.
 */
function usePatientHealth(): { health: ServerHealth | null | undefined; retry: () => void } {
  const { server } = useStore();
  const [attempt, setAttempt] = useState(0);
  const [checked, setChecked] = useState<{ url: string; attempt: number; health: ServerHealth | null } | null>(null);
  useEffect(() => {
    const url = server.url;
    if (!url) return;
    let active = true;
    void probeServer(url).then((health) => active && setChecked({ url, attempt, health }));
    return () => {
      active = false;
    };
  }, [server.url, attempt]);
  const current = checked && checked.url === server.url && checked.attempt === attempt;
  return { health: current ? checked.health : undefined, retry: () => setAttempt((n) => n + 1) };
}

/**
 * Link zum Beitreten (Backlog V5.8 Teil 3b): …/household?code=ABCDE-FGHJK aus einer geteilten Einladung öffnet die Karte
 * „🏠 Haushalt“ mit eingetragenem Code (lib/household.ts, `inviteFromLink` und `joinLinkView`). Der Link allein ändert
 * nichts – „Mitnehmen“ oder „Ersetzen“ wählen und „Beitreten“ tippt man selbst. Ohne Konto erst „Anmelden oder
 * registrieren“; die Anmeldung kehrt hierher zurück. Den Code nimmt die Seite nur, wenn er wie ein Code aussieht.
 */
export default function HouseholdScreen() {
  const { styles } = useAppTheme();
  const { ready, auth } = useStore();
  const { health, retry } = usePatientHealth();
  const { t } = useI18n();
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const invite = inviteFromLink(params.code);
  const view = joinLinkView({ ready, server: hasServer(), signedIn: !!auth, health });
  // Aus einem Link geöffnet, liegt oft nichts darunter – dann zur Startseite statt zurück ins Leere.
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const continueButton = <Button label={t("household.linkContinue")} variant="secondary" onPress={leave} />;

  // Fehler sagt das iPhone selbst an – VoiceOver liest aria-live nicht vor (wie `say` in components/HouseholdCard.tsx).
  const problem = view === "offline" ? t("household.linkOffline") : invite.invalid ? t("household.linkInvalid") : null;
  useEffect(() => {
    if (problem && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(problem);
  }, [problem]);

  // Ohne Server gibt es keine Haushalte – „Bald verfügbar“ wie bei der Anmeldung.
  if (view === "noServer") {
    return (
      <Screen>
        <ComingSoon />
        {continueButton}
      </Screen>
    );
  }

  return (
    <Screen>
      <Card title={t("household.linkTitle")} icon="🔑">
        <Text style={styles.text}>{t("household.linkIntro")}</Text>
        <View aria-live="polite" style={{ gap: 10 }}>
          {invite.invalid ? <Text style={styles.error}>{t("household.linkInvalid")}</Text> : null}
          {view === "loading" || view === "checking" ? <Muted>{t("household.linkChecking")}</Muted> : null}
          {view === "offline" ? <Text style={styles.error}>{t("household.linkOffline")}</Text> : null}
          {view === "unsupported" ? <Muted>{t("household.linkUnsupported")}</Muted> : null}
          {view === "signIn" ? <Muted>{t("household.linkSignIn")}</Muted> : null}
        </View>
        {view === "offline" ? <Button label={t("household.linkRetry")} onPress={retry} /> : null}
        {view === "signIn" ? <Button label={t("account.signInOrRegister")} onPress={() => router.push("/login")} /> : null}
      </Card>
      {view === "card" ? (
        <>
          {/* Die Frage nach dem Abgleich wie oben im Profil – ohne sie zeigt die Karte keinen eigenen Knopf dafür. */}
          <SyncConsentCard />
          {/* Je Konto und Code neu: Ein anderer Link oder ein anderes Konto beginnt mit dem eigenen Code. */}
          <HouseholdCard key={`${auth?.user.id ?? "none"}:${invite.code ?? ""}`} health={health} linkCode={invite.code ?? undefined} />
        </>
      ) : null}
      {continueButton}
    </Screen>
  );
}
