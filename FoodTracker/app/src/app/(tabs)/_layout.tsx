import { Link } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LegalHeaderLink } from "../../components/Legal";
import { useAppTheme } from "../../components/ui";
import { useI18n } from "../../lib/i18n";

/** Emoji-Symbol; der aktive Tab bekommt einen farbigen Hintergrund. */
function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  const { colors } = useAppTheme();
  return (
    <View
      style={{
        width: 40,
        height: 26,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? colors.selected : "transparent",
      }}
    >
      <Text style={{ fontSize: 17, lineHeight: 22, opacity: focused ? 1 : 0.55 }}>{emoji}</Text>
    </View>
  );
}

const TAB_LABELS = ["tabs.today", "tabs.scan", "tabs.plan", "tabs.recipes", "tabs.pantry", "tabs.shopping"] as const;

const icon = (emoji: string) => {
  const renderTabIcon = ({ focused }: { focused: boolean }) => <TabIcon emoji={emoji} focused={focused} />;
  return renderTabIcon;
};

export default function TabsLayout() {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  // Die Standardhöhe (49) reicht nicht für Emoji und Beschriftung, wenn unten kein Home-Indikator Platz lässt
  // (Browser, iPhone SE) – die Beschriftung wäre abgeschnitten.
  const tallTabBar = Platform.OS === "web" || insets.bottom === 0;
  // Bei 360 px Breite (kleine Android-Handys) hat jeder der sechs Tabs 60 px; mit 1 px statt 5 px Rand bleiben 58 px für
  // die Beschriftung. Bei 11 px passen gut zehn Buchstaben; ist in einer Sprache eine Beschriftung länger
  // („Aujourd'hui“), bekommen dort alle 10 px – die Standardgröße von React Navigation. Prüft der Web-Rauchtest bei
  // 360 px in fünf Sprachen.
  const longLabel = TAB_LABELS.some((key) => t(key).length > 10);
  const profileButton = () => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginRight: 16 }}>
      {/* Web-Version: „Impressum“ von jeder Seite aus erreichbar; in der App steht er im Profil. */}
      {Platform.OS === "web" ? <LegalHeaderLink /> : null}
      <Link href="/profile" accessibilityLabel={t("profile.title")}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.selected, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 18 }}>{t("profile.open")}</Text>
        </View>
      </Link>
    </View>
  );
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        // Der negative Rand holt 2 × 4 px vom Innenabstand, den React Navigation im Tab lässt (nicht einstellbar); im
        // Browser begrenzt react-native-web einzeilige Texte zusätzlich auf 100 % – das hebt maxWidth wieder auf.
        tabBarLabelStyle: { fontSize: longLabel ? 10 : 11, fontWeight: "600", marginHorizontal: -4, ...(Platform.OS === "web" ? { maxWidth: "200%" } : null) },
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, ...(tallTabBar ? { height: 58 + insets.bottom } : null) },
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontSize: 22, fontWeight: "800", color: colors.text },
        headerTitleAlign: "left",
        headerShadowVisible: false,
        headerRight: profileButton,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tabs.today"), tabBarIcon: icon("☀️") }} />
      <Tabs.Screen name="scan" options={{ title: t("tabs.scan"), tabBarIcon: icon("📸") }} />
      <Tabs.Screen name="plan" options={{ title: t("tabs.plan"), tabBarIcon: icon("📅") }} />
      <Tabs.Screen name="recipes" options={{ title: t("tabs.recipes"), tabBarIcon: icon("🍳") }} />
      <Tabs.Screen name="pantry" options={{ title: t("tabs.pantry"), tabBarIcon: icon("🧺") }} />
      <Tabs.Screen name="shopping" options={{ title: t("tabs.shopping"), tabBarIcon: icon("🛒") }} />
    </Tabs>
  );
}
