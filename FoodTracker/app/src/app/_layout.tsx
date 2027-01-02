import { Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import type { ReactNode } from "react";
import { Platform, View } from "react-native";
import { LegalHeaderLink } from "../components/Legal";
import { AppThemeProvider, useAppTheme } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { NOTIFICATIONS_SUPPORTED } from "../lib/notifications";
import { StoreProvider, useStore } from "../lib/store";
import { useReminderSync, useReminderTaps } from "../lib/useReminders";

/** Web-Version: „Impressum“ oben rechts auf jeder Seite (die Tabs zeigen ihn neben dem Profil-Knopf). */
const webLegalLink = Platform.OS === "web" ? () => <LegalHeaderLink edge /> : undefined;

function RootStack() {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: colors.primary,
        headerBackButtonDisplayMode: "minimal",
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontWeight: "700", color: colors.text },
        contentStyle: { backgroundColor: colors.background },
        headerRight: webLegalLink,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="recipe/[id]" options={{ title: "" }} />
      <Stack.Screen name="recipe/cook" options={{ title: "" }} />
      <Stack.Screen name="recipe/edit" options={{ title: t("editor.newTitle"), presentation: "modal" }} />
      <Stack.Screen name="recipe/import" options={{ title: t("import.title"), presentation: "modal" }} />
      <Stack.Screen name="leftovers" options={{ title: t("leftovers.title") }} />
      <Stack.Screen name="settings" options={{ title: t("profile.settings") }} />
      <Stack.Screen name="server" options={{ title: t("server.title") }} />
      <Stack.Screen name="profile" options={{ title: t("profile.title") }} />
      <Stack.Screen name="login" options={{ title: t("account.signIn"), presentation: "modal" }} />
      <Stack.Screen name="users" options={{ title: t("account.directoryTitle") }} />
      <Stack.Screen name="admin" options={{ title: t("admin.title") }} />
      <Stack.Screen name="onboarding" options={{ title: t("onboarding.title"), presentation: "modal" }} />
      <Stack.Screen name="legal" options={{ title: t("legal.title"), headerRight: () => null }} />
      <Stack.Screen name="contact" options={{ title: t("contact.title") }} />
      <Stack.Screen name="household" options={{ title: t("household.title") }} />
    </Stack>
  );
}

/** Farben der Navigation und der Statusleiste im aktuellen Schema; im breiten Browserfenster eine schmale Spalte. */
function ThemedApp() {
  const { colors, navigation, scheme } = useAppTheme();
  return (
    <ThemeProvider value={navigation}>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      {Platform.OS === "web" ? (
        // Im breiten Browserfenster bleibt die App eine schmale Spalte in der Mitte, statt sich zu strecken.
        <View style={{ flex: 1, backgroundColor: colors.frame }}>
          <View style={{ flex: 1, width: "100%", maxWidth: 600, alignSelf: "center", backgroundColor: colors.background }}>
            <RootStack />
          </View>
        </View>
      ) : (
        <RootStack />
      )}
    </ThemeProvider>
  );
}

/**
 * Darstellung aus 👤 Profil: hell, dunkel oder wie das Gerät (iPhone, Android, Browser) – dann wechselt die App mit,
 * sobald sich das Gerät umstellt. Bis die Einstellungen geladen sind, wie das Gerät.
 */
function StoredTheme({ children }: { children: ReactNode }) {
  const { settings } = useStore();
  return <AppThemeProvider preference={settings.theme}>{children}</AppThemeProvider>;
}

/**
 * Plant die Erinnerungen beim Betriebssystem (Backlog V5.7 Teil 2) und öffnet nach einem Tipp darauf den passenden
 * Bildschirm (Teil 3) – nur am Handy, im Browser gibt es keine.
 */
function ReminderScheduler() {
  useReminderSync();
  useReminderTaps();
  return null;
}

export default function RootLayout() {
  return (
    <StoreProvider>
      {NOTIFICATIONS_SUPPORTED ? <ReminderScheduler /> : null}
      <StoredTheme>
        <ThemedApp />
      </StoredTheme>
    </StoreProvider>
  );
}
