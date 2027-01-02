import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { AccountManage } from "../components/AccountManage";
import { ComingSoonNote } from "../components/ComingSoon";
import { DiaryConsentQuestion } from "../components/DiaryConsent";
import { DirectoryListing } from "../components/DirectoryListing";
import { HouseholdCard } from "../components/HouseholdCard";
import { legalDraftState } from "../components/Legal";
import { PhotoQuotaHint } from "../components/PhotoSpace";
import { ReminderCard } from "../components/ReminderCard";
import { StorageWarning } from "../components/StorageWarning";
import { SyncConsentCard, SyncConsentQuestion } from "../components/SyncConsent";
import { Badge, Button, Card, Chip, ChipRow, Field, Muted, NutrientRow, Screen, ShowMore, SyncedInput, useAppTheme } from "../components/ui";
import { WaterGoalCard } from "../components/WaterCard";
import { WeightCard, WeightCurve } from "../components/WeightCard";
import type { TKey } from "../i18n";
import { providerName } from "../lib/account";
import { api, hasServer } from "../lib/api";
import { confirmAction } from "../lib/confirmDialog";
import type { DataKind } from "../lib/dataSync";
import { serverHasDirectoryConsent } from "../lib/directoryConsent";
import { formatDate, formatDay } from "../lib/dates";
import { HISTORY_RANGES, backupFileName, diaryCsv, diaryJson, historySummary, type HistoryRange } from "../lib/history";
import { offerFile, pickBackupFile } from "../lib/historyFiles";
import { useI18n } from "../lib/i18n";
import { photoSpaceMb, type PhotoUsage } from "../lib/photoSpace";
import { leftoverPlanning } from "../lib/profile";
import { serverLine, type ServerHealth } from "../lib/serverStatus";
import { today } from "../lib/pantry";
import { useStore } from "../lib/store";
import { THEME_PREFERENCES } from "../lib/theme";
import { formatLiters } from "../lib/water";
import { formatWeight, formatWeightChange } from "../lib/weight";

const RANGE_LABELS: Record<HistoryRange, TKey> = { 7: "profile.days7", 30: "profile.days30", 365: "history.days365", all: "history.daysAll" };
const BAR_LEGEND: Record<"day" | "week" | "month", TKey> = { day: "history.barsDay", week: "history.barsWeek", month: "history.barsMonth" };
const WATER_LEGEND: Record<"day" | "week" | "month", TKey> = {
  day: "history.waterBarsDay",
  week: "history.waterBarsWeek",
  month: "history.waterBarsMonth",
};
const WEIGHT_LEGEND: Record<"day" | "week" | "month", TKey> = {
  day: "history.weightPointsDay",
  week: "history.weightPointsWeek",
  month: "history.weightPointsMonth",
};
/** Was zu einer Art des Abgleichs gehört – für den Hinweis, wenn ein älterer Server sie nicht kennt. */
const KIND_LABELS: Record<DataKind, TKey> = {
  settings: "history.kindSettings",
  plan: "history.kindPlan",
  pantry: "history.kindPantry",
  recipes: "history.kindRecipes",
  favorites: "history.kindFavorites",
  texts: "history.kindTexts",
  photos: "history.kindPhotos",
  history: "history.kindHistory",
  extras: "history.kindExtras",
};
/** Zeile „Reste einplanen“ bei den Essgewohnheiten (V5.3 Teil 4b). */
const LEFTOVER_PLANNING: Record<ReturnType<typeof leftoverPlanning>, TKey> = {
  off: "profile.leftoversOff",
  on: "profile.leftoversOn",
  needsMeals: "profile.leftoversNeedsMeals",
};
/** Tage pro Seite in der Liste der vergangenen Tage. */
const DAYS_PAGE = 30;

/** Balken der Ernährungshistorie, älteste links; die Linie markiert das Ziel (Kalorien bzw. Wasser). */
function GoalBars({ bars, goal, height }: { bars: { key: string; value: number; color: string }[]; goal: number; height: number }) {
  const { colors } = useAppTheme();
  const max = Math.max(goal * 1.3, ...bars.map((bar) => bar.value));
  return (
    <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: bars.length <= 7 ? 6 : bars.length <= 31 ? 2 : 1, marginTop: 8 }}>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: (goal / max) * height, height: 1, backgroundColor: colors.muted }} />
      {bars.map((bar) => (
        <View
          key={bar.key}
          style={{ flex: 1, height: Math.max(2, (bar.value / max) * height), borderRadius: bars.length > 60 ? 1 : 3, backgroundColor: bar.color }}
        />
      ))}
    </View>
  );
}

export default function ProfileScreen() {
  const { colors, styles, scheme } = useAppTheme();
  const {
    settings,
    updateSettings,
    diaryState,
    importDiary,
    diarySync,
    backupStatus,
    backupRenewal,
    switchOffDiaryBackup,
    refreshConsents,
    dataSyncStatus,
    syncStatus,
    askSyncConsent,
    switchOffSync,
    refreshSync,
    auth,
    setAuth,
    isAdmin,
    deviceClaim,
    aiConsent,
    aiStatus,
    switchOffAi,
    historyRange: range,
    setHistoryRange,
  } = useStore();
  const i18n = useI18n();
  const { t } = i18n;
  const [shownDays, setShownDays] = useState(DAYS_PAGE);
  const [backupMessage, setBackupMessage] = useState<{ text: string; error: boolean } | null>(null);
  /** Ergebnis von „Sicherung ausschalten“; `switchingOff`, solange der Server löscht. */
  const [serverBackupMessage, setServerBackupMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [switchingOff, setSwitchingOff] = useState(false);
  /** „Automatische Sicherung einschalten“: zeigt die Frage mit dem Kern von B5 (components/DiaryConsent.tsx). */
  const [askingBackup, setAskingBackup] = useState(false);
  /** „Abgleich mit dem Konto einschalten“: zeigt die Frage mit dem Kern von B6 (components/SyncConsent.tsx). */
  const [askingSync, setAskingSync] = useState(false);
  /** Ergebnis von „Abgleich ausschalten“; `switchingSyncOff`, solange der Server löscht. */
  const [syncMessage, setSyncMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [switchingSyncOff, setSwitchingSyncOff] = useState(false);
  /** Bestätigung nach „Konto löschen“ (dann ist man abgemeldet). */
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  /** Fehler bei „Erlaubnis widerrufen“ (KI-Funktionen); `revokingAi`, solange der Server widerruft. */
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [revokingAi, setRevokingAi] = useState(false);
  // Beim Öffnen holen, was andere Geräte geändert haben (Tagebuch; mit Konto auch Plan, Vorrat und Einstellungen), und
  // die Einwilligungen – mit Konto gilt die des Kontos, auch ein Widerruf auf einem anderen Gerät.
  useFocusEffect(
    useCallback(() => {
      if (!hasServer()) return;
      refreshSync();
      refreshConsents();
    }, [refreshSync, refreshConsents]),
  );
  // undefined = wird geprüft, null = keine Antwort. Bei jedem Öffnen neu, z. B. nachdem Ollama gestartet wurde.
  const [health, setHealth] = useState<ServerHealth | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      if (!hasServer()) return;
      let active = true;
      api
        .health()
        .then((h) => active && setHealth(h))
        .catch(() => active && setHealth(null));
      return () => {
        active = false;
      };
    }, []),
  );
  const server = serverLine(health);
  // Platz für Fotos im Konto (lib/photoSpace.ts): bei jedem Öffnen neu, angemeldet; ohne Antwort (älterer Server, keine
  // Verbindung) keine Zeile.
  const [photoUsage, setPhotoUsage] = useState<PhotoUsage | null>(null);
  const signedInToken = auth?.token ?? null;
  useFocusEffect(
    useCallback(() => {
      setPhotoUsage(null);
      if (!hasServer() || !signedInToken) return;
      let active = true;
      api
        .storage()
        .then((usage) => active && setPhotoUsage(usage))
        .catch(() => active && setPhotoUsage(null));
      return () => {
        active = false;
      };
    }, [signedInToken]),
  );
  const photoSpace = photoUsage ? photoSpaceMb(photoUsage) : null;
  const target = settings.kcalPerPersonPerDay;
  const list = (items: string[]) => (items.length > 0 ? items.join(", ") : t("profile.none"));

  // Mit den Gläsern Wasser (V5.5 Teil 3): Sie zählen nicht als Mahlzeit, haben aber eigene Werte und Balken.
  const history = useMemo(() => historySummary(diaryState.entries, range, today()), [diaryState.entries, range]);
  const thisYear = today().slice(0, 4);
  const liters = (ml: number) => formatLiters(ml, i18n.language);
  // Gewicht (V5.6 Teil 2) in der gewählten Einheit, gespeichert ist es in kg.
  const weightUnit = settings.weightUnit;
  const weightText = (kg: number) => formatWeight(kg, weightUnit, i18n.language);
  const firstWeight = history.weight.first;
  const lastWeight = history.weight.last;

  /** „14:05“ bzw. mit Datum, wenn es nicht heute war. */
  const syncTime = (iso: string | null) => {
    const at = iso ? new Date(iso) : null;
    const time = at ? at.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }) : "";
    const sameDay = at && at.toDateString() === new Date().toDateString();
    return at && !sameDay ? `${at.toLocaleDateString(i18n.language)} ${time}` : time;
  };
  const syncText = (() => {
    switch (diarySync.state) {
      case "off":
        return t("history.syncLocal");
      case "unasked":
        // Der Text hat sich geändert (Fassung 2, V5.6 Teil 3): Die bisherige Sicherung pausiert bis zur Antwort.
        return t(backupRenewal ? "diaryConsent.paused" : "diaryConsent.unasked");
      case "disabled":
        return t("history.syncDisabled");
      case "synced":
        return t("history.syncDone", { time: syncTime(diarySync.at) });
      case "syncing":
        return t("history.syncRunning");
      case "offline":
        return t("history.syncOffline");
      default:
        return t("history.syncWaiting");
    }
  })();
  // Plan, Einkaufsliste, Vorrat und Essgewohnheiten: nur mit Konto auf allen Geräten (lib/dataSync.ts).
  const dataText = (() => {
    switch (dataSyncStatus.state) {
      case "off":
        return null;
      case "local":
        return t("history.dataLocal");
      case "unasked":
        return t("syncConsent.unasked");
      case "disabled":
        return t("syncConsent.disabled");
      case "synced":
        // Ein älterer Server kennt nicht alles, was diese App abgleicht: sagen, was auf dem Gerät bleibt.
        if (dataSyncStatus.lacking.length > 0) {
          const kinds = dataSyncStatus.lacking.map((kind) => t(KIND_LABELS[kind])).join(", ");
          return t("history.dataPartial", { time: syncTime(dataSyncStatus.at), kinds });
        }
        return t("history.dataDone", { time: syncTime(dataSyncStatus.at) });
      case "syncing":
        return t("history.dataRunning");
      case "offline":
        return t("history.dataOffline");
      default:
        return t("history.dataWaiting");
    }
  })();

  const exportHistory = async (kind: "csv" | "json") => {
    setBackupMessage(null);
    const name = backupFileName(today(), kind);
    const text =
      kind === "json"
        ? diaryJson(diaryState)
        : diaryCsv(
            // Mit den Gläsern Wasser (V5.5) und dem Gewicht (V5.6): eigene Zeilen mit der Menge in „Wasser (ml)“ bzw. dem
            // Gewicht in der gewählten Einheit.
            diaryState.entries,
            {
              date: t("history.csvDate"),
              time: t("history.csvTime"),
              title: t("history.csvTitle"),
              kcal: t("history.csvKcal"),
              protein: t("history.csvProtein"),
              carbs: t("history.csvCarbs"),
              fat: t("history.csvFat"),
              source: t("history.csvSource"),
              sources: {
                foto: t("history.sourceFoto"),
                plan: t("history.sourcePlan"),
                manuell: t("history.sourceManuell"),
                wasser: t("history.sourceWasser"),
                gewicht: t("history.sourceGewicht"),
              },
              water: t("history.csvWater"),
              weight: t(settings.weightUnit === "lb" ? "history.csvWeightLb" : "history.csvWeightKg"),
            },
            // Deutsch, Französisch, Italienisch und Spanisch schreiben 1,5 – Excel trennt dort Spalten mit „;“.
            i18n.language !== "en",
            settings.weightUnit,
          );
    try {
      if ((await offerFile(name, text, kind, t("profile.history"))) === "downloaded") {
        setBackupMessage({ text: t("history.exportDone", { name }), error: false });
      }
    } catch {
      setBackupMessage({ text: t("history.exportFailed"), error: true });
    }
  };

  // „Sicherung ausschalten“ mit und ohne Konto (lib/diaryBackup.ts): Widerruf der Einwilligung, der Server löscht die
  // Sicherung – mit Konto für alle Geräte. Auf dem Gerät bleibt alles; einschalten lässt sie sich hier wieder.
  const switchOffBackup = async () => {
    setServerBackupMessage(null);
    const sure = await confirmAction({
      title: t("diaryConsent.switchOffTitle"),
      message: t("diaryConsent.switchOffText"),
      confirm: t("diaryConsent.switchOffConfirm"),
      cancel: t("common.cancel"),
    });
    if (!sure) return;
    setSwitchingOff(true);
    const result = await switchOffDiaryBackup();
    setSwitchingOff(false);
    setServerBackupMessage(
      result === "deleted" || result === "local"
        ? { text: t(result === "deleted" ? "diaryConsent.switchedOff" : "diaryConsent.switchedOffLocal"), error: false }
        : { text: t(result === "offline" ? "diaryConsent.switchOffOffline" : "diaryConsent.switchOffFailed"), error: true },
    );
  };

  // „Abgleich ausschalten“ (lib/syncConsent.ts): Widerruf der Einwilligung, der Server löscht alles Abgeglichene – für
  // alle Geräte des Kontos. Auf dem Gerät bleibt alles; einschalten lässt sich der Abgleich hier wieder.
  const switchOffDataSync = async () => {
    setSyncMessage(null);
    const sure = await confirmAction({
      title: t("syncConsent.switchOffTitle"),
      message: t("syncConsent.switchOffText"),
      confirm: t("syncConsent.switchOffConfirm"),
      cancel: t("common.cancel"),
    });
    if (!sure) return;
    setSwitchingSyncOff(true);
    const result = await switchOffSync();
    setSwitchingSyncOff(false);
    setSyncMessage(
      result === "deleted" || result === "local"
        ? { text: t(result === "deleted" ? "syncConsent.switchedOff" : "syncConsent.switchedOffLocal"), error: false }
        : { text: t(result === "offline" ? "syncConsent.switchOffOffline" : "syncConsent.switchOffFailed"), error: true },
    );
  };

  // „Erlaubnis widerrufen“ (lib/aiConsent.ts): gilt sofort; der Server weist den Widerruf nach, mit Konto gilt er für alle
  // Geräte. Ohne Verbindung bleibt die Erlaubnis – sonst käme sie beim nächsten Blick auf den Server zurück.
  const revokeAi = async () => {
    setAiMessage(null);
    setRevokingAi(true);
    const result = await switchOffAi();
    setRevokingAi(false);
    if (result === "offline" || result === "failed") setAiMessage(t(result === "offline" ? "aiConsent.revokeOffline" : "aiConsent.revokeFailed"));
  };

  const importHistory = async () => {
    setBackupMessage(null);
    let text: string | null;
    try {
      text = await pickBackupFile();
    } catch {
      setBackupMessage({ text: t("history.importFailed"), error: true });
      return;
    }
    if (text === null) return;
    const result = importDiary(text);
    setBackupMessage(
      result.ok
        ? { text: t("history.imported", { added: result.added, updated: result.updated, unchanged: result.unchanged }), error: false }
        : { text: t(result.error === "not_json" ? "history.importNotJson" : "history.importNotBackup"), error: true },
    );
  };

  return (
    <Screen>
      <StorageWarning />
      <Card title={t("account.title")} icon="🔐">
        {auth ? (
          <>
            <View style={styles.row}>
              <Text style={[styles.text, { flex: 1, fontWeight: "600" }]}>{t("account.signedInAs", { name: auth.user.name })}</Text>
              <Badge
                label={auth.user.role === "admin" ? t("account.roleAdmin") : t("account.roleUser")}
                color={auth.user.role === "admin" ? colors.warning : colors.primary}
                tint={auth.user.role === "admin" ? colors.accentTint : colors.selected}
              />
            </View>
            <Muted>
              {auth.user.email ?? ""} {t("account.via", { provider: providerName(auth.user.provider, t("account.providerEmail")) })}
            </Muted>
            {photoSpace ? (
              <Text style={styles.text}>
                {photoSpace.limit === null
                  ? t("account.photoSpaceUnlimited", { used: i18n.number(photoSpace.used) })
                  : t("account.photoSpace", { used: i18n.number(photoSpace.used), limit: i18n.number(photoSpace.limit) })}
              </Text>
            ) : null}
            {deviceClaim ? <Text style={styles.text}>{t("account.deviceClaimed")}</Text> : null}
            {/* Ins Verzeichnis nur mit Zustimmung (lib/directoryConsent.ts); ältere Server zeigen alle Konten. */}
            <DirectoryListing offered={serverHasDirectoryConsent(health)} />
            <Button label={t("account.directory")} variant="secondary" onPress={() => router.push("/users")} />
            {isAdmin ? <Button label={t("account.adminArea")} onPress={() => router.push("/admin")} /> : null}
            <Button
              label={t("account.signOut")}
              variant="secondary"
              onPress={() => {
                api.logout().catch(() => {});
                setAuth(null);
              }}
            />
          </>
        ) : hasServer() ? (
          <>
            {accountNotice ? <Text style={styles.text}>{accountNotice}</Text> : null}
            <Muted>{t("account.notSignedIn")}</Muted>
            <Button label={t("account.signInOrRegister")} onPress={() => router.push("/login")} />
          </>
        ) : (
          // Ohne Server keine Anmeldung: Hinweis statt eines Knopfs, der zu „Ohne Verbindung … keine Anmeldung“ führt.
          <ComingSoonNote text={t("account.signInSoon")} />
        )}
        {hasServer() ? <Muted>{t(server.key, { model: server.model })}</Muted> : null}
      </Card>
      {/* Nach der Anmeldung: vor dem Abgleich mit dem Konto fragen (lib/syncConsent.ts). */}
      <SyncConsentCard />
      {auth ? <AccountManage auth={auth} onDeleted={() => setAccountNotice(t("account.deleted"))} /> : null}
      {/* Haushalt teilen (V5.8 Teil 3): nur mit Konto und einem Server, der Haushalte kennt; je Konto neu. */}
      <HouseholdCard key={auth?.user.id ?? "none"} health={health} />

      <Card title={t("profile.you")} icon="🙋">
        {/* Den Namen sehen andere nur beim Teilen und bei öffentlichen Fotos – beides geht nur mit Server. */}
        {hasServer() ? (
          <Field label={t("settings.displayName")} hint={t("settings.displayNameHint")}>
            <SyncedInput
              value={settings.displayName}
              accessibilityLabel={t("settings.displayName")}
              maxLength={40}
              normalize={(text) => text.trim()}
              onChangeValue={(displayName) => updateSettings({ displayName })}
            />
          </Field>
        ) : null}
        <Text style={styles.text}>
          {t(`goals.${settings.goal}`)} · {t("profile.kcal", { kcal: target })}
        </Text>
        {settings.body ? (
          <Muted>
            {t(`sex.${settings.body.sex}`)} ·{" "}
            {t("profile.body", { age: settings.body.age, height: settings.body.heightCm, weight: settings.body.weightKg })} ·{" "}
            {t(`activity.${settings.body.activity}`)}
          </Muted>
        ) : null}
      </Card>

      <Card title={t("profile.habits")} icon="🥗">
        <Text style={styles.text}>
          {[t(`diets.${settings.diet}`), ...settings.rules.map((r) => t(`rules.${r}`))].join(" · ")}
        </Text>
        <Muted>{t("profile.allergiesLabel", { list: list(settings.allergens.map((a) => t(`allergens.${a}`))) })}</Muted>
        <Muted>{t("profile.dislikesLabel", { list: list(settings.excludeIngredients.map((id) => i18n.ingredientName(id))) })}</Muted>
        <Muted>{t("profile.cuisinesLabel", { list: list(settings.cuisines.map((c) => t(`cuisines.${c}`))) })}</Muted>
        <Muted>
          👥 {settings.people} · {settings.mealTypes.map((m) => i18n.mealType(m)).join(", ")} · ⏱{" "}
          {settings.maxCookMinutes === 0 ? t("settings.noLimit") : t("common.minutes", { n: settings.maxCookMinutes })}
        </Muted>
        <Muted>
          {t("onboarding.budgetTitle")}: {t(`budget.${settings.budget}`)} · {t(`variety.${settings.variety}`)}
        </Muted>
        {/* Reste einplanen (V5.3 Teil 4b): an, aus oder an ohne Mittag- bzw. Abendessen im Plan. */}
        <Muted>{t(LEFTOVER_PLANNING[leftoverPlanning(settings)])}</Muted>
        <Button label={t("profile.editHabits")} onPress={() => router.push("/onboarding")} />
      </Card>

      {/* Wasser trinken (V5.5 Teil 2): Tagesziel für die Karte auf „Heute“, mit Konto auf allen Geräten. */}
      <WaterGoalCard />
      {/* Gewicht (V5.6 Teil 2): eintragen, ändern und löschen, kg oder lb; die Kurve steht in der Ernährungshistorie. */}
      <WeightCard />
      {/* Erinnerungen (V5.7 Teil 2): einzeln einschalten, nur auf diesem Gerät; im Browser der Hinweis „nur in der App“. */}
      <ReminderCard />

      <Card title={t("profile.history")} icon="📈" tint={colors.accentTint}>
        {/* Standard „Alles“; welchen Zeitraum man zuletzt gewählt hat, merkt sich das Gerät (V4.1). */}
        <ChipRow>
          {HISTORY_RANGES.map((r) => (
            <Chip
              key={r}
              label={t(RANGE_LABELS[r])}
              selected={range === r}
              onPress={() => {
                setHistoryRange(r);
                setShownDays(DAYS_PAGE);
              }}
            />
          ))}
        </ChipRow>
        {/* Nichts löscht Einträge von selbst (lib/diary.ts); was Browser oder Gerät löschen, deckt die Sicherung unten ab. */}
        <Muted>{t("history.keptForever")}</Muted>
        {history.list.length === 0 ? (
          <Muted>{t("profile.noHistory")}</Muted>
        ) : (
          <>
            {history.days.length > 0 ? (
              <>
              <Text style={styles.text}>{t("profile.avgKcal", { kcal: Math.round(history.avg.kcal), target })}</Text>
              <Muted>
                {t("profile.avgMacros", {
                  protein: Math.round(history.avg.protein),
                  carbs: Math.round(history.avg.carbs),
                  fat: Math.round(history.avg.fat),
                })}
              </Muted>
              <Muted>{t("profile.daysLogged", { n: history.days.length, total: history.totalDays })}</Muted>
              {/* Balken pro Tag, Woche oder Monat (Ø pro erfasstem Tag), älteste links; die Linie markiert das Kalorienziel. */}
              <GoalBars
                height={90}
                goal={target}
                bars={history.bars.map((bar) => ({
                  key: bar.start,
                  value: bar.kcal,
                  color: bar.kcal > target * 1.1 ? colors.accent : bar.logged > 0 ? colors.primary : colors.border,
                }))}
              />
              <View style={styles.row}>
                <Muted>{formatDate(history.from, i18n.language)}</Muted>
                <Muted>{formatDate(history.to, i18n.language)}</Muted>
              </View>
              <Muted>{t(BAR_LEGEND[history.unit])}</Muted>
              {history.top.length > 0 ? (
                <Field label={t("profile.topMeals")}>
                  {history.top.map(([title, n]) => (
                    <Muted key={title}>
                      {n}× {title}
                    </Muted>
                  ))}
                </Field>
              ) : null}
              </>
            ) : null}
            {/* Gewicht (V5.6 Teil 2): zuletzt und die Änderung im Zeitraum, je Balken ein Punkt der Kurve (Ø der Tage mit
                Gewicht). Ohne Ziellinie und ohne Wertung – keine Diät-Versprechen. */}
            {firstWeight && lastWeight ? (
              <Field label={`⚖️ ${t("weight.title")}`}>
                <Text style={styles.text}>
                  {t("history.weightLast", { weight: weightText(lastWeight.kg), unit: weightUnit, date: formatDate(lastWeight.date, i18n.language) })}
                </Text>
                {firstWeight.date !== lastWeight.date ? (
                  <Muted>
                    {t("history.weightChange", {
                      change: formatWeightChange(lastWeight.kg - firstWeight.kg, weightUnit, i18n.language),
                      unit: weightUnit,
                      date: formatDate(firstWeight.date, i18n.language),
                    })}
                  </Muted>
                ) : null}
                <Muted>{t("history.weightDays", { n: history.weight.days, total: history.totalDays })}</Muted>
                <WeightCurve
                  bars={history.bars}
                  unit={weightUnit}
                  label={
                    firstWeight.date !== lastWeight.date
                      ? t("history.weightChart", {
                          first: weightText(firstWeight.kg),
                          last: weightText(lastWeight.kg),
                          unit: weightUnit,
                          firstDate: formatDate(firstWeight.date, i18n.language),
                          lastDate: formatDate(lastWeight.date, i18n.language),
                        })
                      : t("history.weightChartOne", { weight: weightText(lastWeight.kg), unit: weightUnit, date: formatDate(lastWeight.date, i18n.language) })
                  }
                />
                <View style={styles.row}>
                  <Muted>{formatDate(history.from, i18n.language)}</Muted>
                  <Muted>{formatDate(history.to, i18n.language)}</Muted>
                </View>
                <Muted>{t(WEIGHT_LEGEND[history.unit])}</Muted>
              </Field>
            ) : null}
            {/* Wasser (V5.5 Teil 3): Ø an Tagen mit Wasser, je Balken genauso; die Linie ist das Tagesziel aus dem Profil.
                Über dem Ziel bleibt der Balken blau – mehr Wasser ist kein Zuviel. */}
            {history.water.days > 0 ? (
              <Field label={`💧 ${t("water.title")}`}>
                <Text style={styles.text}>{t("history.waterAvg", { liters: liters(history.water.avg), goal: liters(settings.waterGoalMl) })}</Text>
                <Muted>{t("history.waterDays", { n: history.water.days, total: history.totalDays })}</Muted>
                <GoalBars
                  height={60}
                  goal={settings.waterGoalMl}
                  bars={history.bars.map((bar) => ({ key: bar.start, value: bar.water, color: bar.waterDays > 0 ? colors.water : colors.border }))}
                />
                <View style={styles.row}>
                  <Muted>{formatDate(history.from, i18n.language)}</Muted>
                  <Muted>{formatDate(history.to, i18n.language)}</Muted>
                </View>
                <Muted>{t(WATER_LEGEND[history.unit])}</Muted>
              </Field>
            ) : null}
            {/* Alle Tage mit Mahlzeiten, Wasser oder Gewicht, neueste zuerst, zum Blättern in Seiten zu 30 Tagen. */}
            {history.list.slice(0, shownDays).map((d) => (
              <View key={d.date} style={{ gap: 2, paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
                <View style={styles.row}>
                  <Text style={[styles.text, { flex: 1, fontWeight: "600" }]}>{formatDay(d.date, i18n.language, d.date.slice(0, 4) !== thisYear)}</Text>
                  {d.entries.length > 0 ? (
                    <Muted>
                      {Math.round(d.total.kcal)} kcal · {t("profile.entries", { n: d.entries.length })}
                    </Muted>
                  ) : null}
                </View>
                {d.entries.length > 0 ? <Muted>{d.entries.map((e) => e.title).join(", ")}</Muted> : null}
                {d.entries.length > 0 ? <NutrientRow nutrients={d.total} /> : null}
                {d.water > 0 ? <Muted>{t("history.dayWater", { liters: liters(d.water) })}</Muted> : null}
                {d.weight !== null ? <Muted>{t("history.dayWeight", { weight: weightText(d.weight), unit: weightUnit })}</Muted> : null}
              </View>
            ))}
            <ShowMore shown={Math.min(shownDays, history.list.length)} total={history.list.length} onPress={() => setShownDays((n) => n + DAYS_PAGE)} />
          </>
        )}
      </Card>

      <Card title={t("history.backupTitle")} icon="💾">
        <Text style={styles.text}>{syncText}</Text>
        {hasServer() && backupStatus === "on" ? (
          <>
            {/* Ein älterer Server kennt Wasser nicht (V5.5): Die Gläser warten auf dem Gerät, bis er aktualisiert ist. */}
            {diarySync.waitingForServer > 0 ? <Muted>{t("history.waterWaiting")}</Muted> : null}
            {/* Das Gewicht nimmt der Server nur mit Konto an, mit Konto ein älterer Server nicht (V5.6 Teil 3). */}
            {diarySync.weightWaiting > 0 ? <Muted>{t(auth ? "history.weightWaiting" : "history.weightNeedsAccount")}</Muted> : null}
            <Muted>{t(auth ? "history.syncSignedIn" : "history.syncAccount")}</Muted>
            <Button label={t("diaryConsent.switchOff")} variant="secondary" loading={switchingOff} onPress={switchOffBackup} />
          </>
        ) : null}
        {/* Ohne Einwilligung: erst die Frage mit dem Kern von B5, dann „Ja, sichern“ (components/DiaryConsent.tsx). */}
        {hasServer() && backupStatus !== "on" ? (
          askingBackup ? (
            <DiaryConsentQuestion onDone={() => setAskingBackup(false)} onCancel={() => setAskingBackup(false)} />
          ) : (
            <Button
              label={t("diaryConsent.switchOn")}
              onPress={() => {
                setServerBackupMessage(null);
                setAskingBackup(true);
              }}
            />
          )
        ) : null}
        {serverBackupMessage ? <Text style={serverBackupMessage.error ? styles.error : styles.text}>{serverBackupMessage.text}</Text> : null}
        {dataText ? <Text style={styles.text}>{dataText}</Text> : null}
        {/* Ein Foto hatte im Konto keinen Platz mehr (lib/photoSpace.ts): Neue Fotos bleiben vorerst auf dem Gerät. */}
        <PhotoQuotaHint />
        {/* Abgleich mit dem Konto: ohne Einwilligung erst die Frage mit dem Kern von B6 (oben, sonst hier hinter dem
            Knopf), mit Einwilligung ausschaltbar (components/SyncConsent.tsx). */}
        {auth && hasServer() ? (
          syncStatus === "on" ? (
            <Button label={t("syncConsent.switchOff")} variant="secondary" loading={switchingSyncOff} onPress={switchOffDataSync} />
          ) : askingSync ? (
            <SyncConsentQuestion onDone={() => setAskingSync(false)} onCancel={() => setAskingSync(false)} />
          ) : askSyncConsent ? null : (
            <Button
              label={t("syncConsent.switchOn")}
              onPress={() => {
                setSyncMessage(null);
                setAskingSync(true);
              }}
            />
          )
        ) : null}
        {syncMessage ? <Text style={syncMessage.error ? styles.error : styles.text}>{syncMessage.text}</Text> : null}
        <Button label={t("history.exportCsv")} variant="secondary" onPress={() => exportHistory("csv")} />
        <Button label={t("history.exportJson")} variant="secondary" onPress={() => exportHistory("json")} />
        <Button label={t("history.importJson")} variant="secondary" onPress={importHistory} />
        <Muted>{t("history.exportHint")}</Muted>
        {backupMessage ? <Text style={backupMessage.error ? styles.error : styles.text}>{backupMessage.text}</Text> : null}
      </Card>

      {/* Einwilligung in die KI-Funktionen (lib/aiConsent.ts) für den angemeldeten Besitzer: ansehen und widerrufen. Ohne
          Server gibt es keine KI. */}
      {hasServer() ? (
        <Card title={t("aiConsent.profileTitle")} icon="🤖">
          {aiStatus === "on" && aiConsent.at ? (
            <>
              <Text style={styles.text}>{t("aiConsent.profileGranted", { date: formatDate(today(new Date(aiConsent.at)), i18n.language) })}</Text>
              <Muted>{t("aiConsent.profileGrantedHint")}</Muted>
              {auth ? <Muted>{t("aiConsent.profileAccount")}</Muted> : null}
              <Button label={t("aiConsent.revoke")} variant="secondary" loading={revokingAi} onPress={revokeAi} />
            </>
          ) : (
            <Muted>{t(aiStatus === "off" ? "aiConsent.revoked" : "aiConsent.profileNotYet")}</Muted>
          )}
          {aiMessage ? <Text style={styles.error}>{aiMessage}</Text> : null}
        </Card>
      ) : null}

      {/* Hell, dunkel oder wie das Gerät (lib/theme.ts); gilt sofort, mit Konto auch auf den anderen Geräten. */}
      <Card title={t("settings.appearance")} icon="🌓">
        <ChipRow>
          {THEME_PREFERENCES.map((theme) => (
            <Chip key={theme} label={t(`settings.themes.${theme}`)} selected={settings.theme === theme} onPress={() => updateSettings({ theme })} />
          ))}
        </ChipRow>
        {settings.theme === "auto" ? <Muted>{t(scheme === "dark" ? "settings.themeAutoDark" : "settings.themeAutoLight")}</Muted> : null}
      </Card>

      <Button label={`🌐 ${t("profile.settings")} ›`} variant="secondary" onPress={() => router.push("/settings")} />
      <Button label={`🖥️ ${t("server.title")} ›`} variant="secondary" onPress={() => router.push("/server")} />
      <Button label={`${t("contact.button")} ›`} variant="secondary" onPress={() => router.push("/contact")} />
      <Button
        label={`§ ${t("legal.title")}${legalDraftState().draft ? ` · ${t("legal.draftBadge")}` : ""} ›`}
        variant="secondary"
        onPress={() => router.push("/legal")}
      />
    </Screen>
  );
}
