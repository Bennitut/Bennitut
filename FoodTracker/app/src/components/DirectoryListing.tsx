import { useState } from "react";
import { Text, View } from "react-native";
import { useI18n } from "../lib/i18n";
import { useStore } from "../lib/store";
import { Chip, ChipRow, ErrorText, Muted, useAppTheme } from "./ui";

/**
 * „Im Nutzerverzeichnis zeigen“ für das angemeldete Konto (Backlog V0.2 Teil 5, lib/directoryConsent.ts) – im Profil
 * und oben im Verzeichnis. Nur, wenn der Server die Zustimmung kennt (`offered`) und für dieses Konto schon gesagt hat,
 * ob es drinsteht; sonst nichts.
 */
export function DirectoryListing({ offered }: { offered: boolean }) {
  const { styles } = useAppTheme();
  const i18n = useI18n();
  const { t } = i18n;
  const { auth, directoryStatus, setDirectoryListing } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!auth || !offered || directoryStatus === "unknown") return null;
  const listed = directoryStatus === "on";

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await setDirectoryListing(!listed);
    } catch (e) {
      setError(i18n.error(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.text}>{t(listed ? "account.directoryListed" : "account.directoryNotListed")}</Text>
      <ChipRow>
        <Chip label={t("account.directoryShow")} selected={listed} onPress={toggle} disabled={busy} />
      </ChipRow>
      <Muted>{t("account.directoryShowHint")}</Muted>
      <ErrorText message={error} />
    </View>
  );
}
