import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { ComingSoon } from "../components/ComingSoon";
import { DirectoryListing } from "../components/DirectoryListing";
import { Badge, Button, Card, ErrorText, IconBubble, Input, Muted, Screen, useAppTheme } from "../components/ui";
import { api, hasServer } from "../lib/api";
import { serverHasDirectoryConsent } from "../lib/directoryConsent";
import { useI18n } from "../lib/i18n";
import { useServerHealth } from "../lib/useServerHealth";
import { useStore } from "../lib/store";
import type { DirectoryUser } from "../lib/types";

export default function UsersScreen() {
  const { colors, styles } = useAppTheme();
  const { auth, directoryStatus } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  // Ins Verzeichnis kommt nur, wer zustimmt (lib/directoryConsent.ts) – oben der Schalter dafür; ältere Server zeigen alle.
  const directoryOffered = serverHasDirectoryConsent(useServerHealth());
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<DirectoryUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Neu laden auch, wenn man sich hier oder im Profil hinein- bzw. herausnimmt (`directoryStatus`).
  useEffect(() => {
    if (!auth) return;
    const timer = setTimeout(() => {
      api
        .users(query)
        .then((list) => {
          setUsers(list);
          setError(null);
        })
        .catch((e) => setError(i18n.error(e)));
    }, 250);
    return () => clearTimeout(timer);
  }, [auth, query, i18n, directoryStatus]);

  // Ohne Server gibt es keine Konten – „Bald verfügbar“ statt „Bitte melde dich an“ mit einem Knopf ins Leere.
  if (!hasServer()) {
    return (
      <Screen>
        <ComingSoon />
      </Screen>
    );
  }

  if (!auth) {
    return (
      <Screen>
        <Card title={t("account.directoryTitle")} icon="👥">
          <Muted>{t("account.needSignIn")}</Muted>
          <Button label={t("account.signIn")} onPress={() => router.push("/login")} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      {directoryOffered && directoryStatus !== "unknown" ? (
        <Card>
          <DirectoryListing offered />
        </Card>
      ) : null}
      <Input value={query} onChangeText={setQuery} placeholder={t("account.search")} accessibilityLabel={t("account.search")} />
      <ErrorText message={error} />
      <Card>
        {users?.length === 0 ? <Muted>{t(directoryOffered ? "account.directoryEmpty" : "account.directoryNoMatch")}</Muted> : null}
        {(users ?? []).map((user) => (
          <View key={user.id} style={[styles.row, { paddingVertical: 6 }]}>
            <IconBubble emoji={user.name.slice(0, 1).toUpperCase()} tint={user.role === "admin" ? colors.accentTint : colors.selected} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.text, { fontWeight: "600" }]}>
                {user.name}
                {user.id === auth.user.id ? ` (${t("feedback.you")})` : ""}
              </Text>
              <Muted>
                {t("account.joined", { date: new Date(user.createdAt).toLocaleDateString(i18n.language) })} ·{" "}
                {t("account.stats", { photos: user.photos, recipes: user.recipes })}
              </Muted>
            </View>
            <Badge
              label={user.role === "admin" ? t("account.roleAdmin") : t("account.roleUser")}
              color={user.role === "admin" ? colors.warning : colors.primary}
              tint={user.role === "admin" ? colors.accentTint : colors.selected}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
