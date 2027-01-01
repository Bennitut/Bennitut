// Erinnerungen (Backlog V5.7 Teil 2): die Karte „🔔 Erinnerungen“ im Profil. Je Erinnerung ein Schalter und ihre Uhrzeit –
// je Mahlzeit, Einkaufen mit Wochentag, Vorrat am Vortag, Wasser von–bis mit Abstand. Alles ist aus, bis man es hier
// einschaltet; erst dann fragt das Betriebssystem nach der Erlaubnis. Gilt nur für dieses Gerät, nichts geht an einen
// Server. Geplant wird im Hintergrund (lib/useReminders.ts); im Browser gibt es keine Erinnerungen.
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, AppState, Platform, Text, View } from "react-native";
import { formatDay } from "../lib/dates";
import { useI18n } from "../lib/i18n";
import { NOTIFICATIONS_SUPPORTED, getNotificationPermission, openNotificationSettings, requestNotificationPermission } from "../lib/notifications";
import { today } from "../lib/pantry";
import { WATER_EVERY_HOURS, anyReminderOn, plannedReminders, type Weekday } from "../lib/reminders";
import {
  TIME_STEP_MINUTES,
  formatClock,
  isReminderOn,
  nextReminderDay,
  setReminderTime,
  shiftTime,
  shiftWaterWindow,
  switchReminder,
  weekdayName,
  type NotificationPermission,
  type ReminderSwitch,
  type TimedSwitch,
} from "../lib/reminderSchedule";
import { useStore } from "../lib/store";
import { MEAL_TYPES } from "../lib/types";
import { requestReminderSync, useReminderInput } from "../lib/useReminders";
import { Button, Card, Chip, ChipRow, Field, Muted, useAppTheme } from "./ui";

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Wo die Erlaubnis zuletzt abgelehnt wurde: bei einem Schalter oder beim Knopf „erlauben“ oben in der Karte. */
type RefusedAt = ReminderSwitch | "allow";

/** „－ 08:00 ＋“: früher bzw. später; am Rand gesperrt. */
function TimeStepper({
  label,
  value,
  earlier,
  later,
  earlierLabel,
  laterLabel,
  onChange,
}: {
  label?: string;
  value: string;
  earlier: string;
  later: string;
  earlierLabel: string;
  laterLabel: string;
  onChange: (time: string) => void;
}) {
  const { styles } = useAppTheme();
  const { language } = useI18n();
  const change = (time: string) => {
    onChange(time);
    // VoiceOver liest aria-live nicht vor: auf dem iPhone die neue Uhrzeit ansagen (Android und Browser über aria-live).
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(formatClock(time, language));
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {label ? <Text style={[styles.text, { minWidth: 40 }]}>{label}</Text> : null}
      <View style={{ width: 56 }}>
        <Button label="－" variant="secondary" accessibilityLabel={earlierLabel} disabled={earlier === value} onPress={() => change(earlier)} />
      </View>
      <Text style={[styles.text, { minWidth: 76, textAlign: "center", fontWeight: "700" }]} aria-live="polite">
        {formatClock(value, language)}
      </Text>
      <View style={{ width: 56 }}>
        <Button label="＋" variant="secondary" accessibilityLabel={laterLabel} disabled={later === value} onPress={() => change(later)} />
      </View>
    </View>
  );
}

export function ReminderCard() {
  const { styles } = useAppTheme();
  const { reminders, setReminders } = useStore();
  const i18n = useI18n();
  const { t, language } = i18n;
  const input = useReminderInput();
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  /** Abgelehnt: Der Hinweis mit „Einstellungen öffnen“ steht dort, wo man getippt hat; der Schalter bleibt aus. */
  const [refusedAt, setRefusedAt] = useState<RefusedAt | null>(null);
  const [asking, setAsking] = useState(false);
  // Während das Betriebssystem fragt, können sich die Einstellungen ändern: danach auf dem neuesten Stand weiterschalten.
  const latest = useRef(reminders);
  const refused = useRef(refusedAt);
  useEffect(() => {
    latest.current = reminders;
    refused.current = refusedAt;
  });
  const anyOn = anyReminderOn(reminders);

  // Ob Mitteilungen (noch) erlaubt sind, nur nachsehen, wenn etwas eingeschaltet ist oder gerade abgelehnt wurde – beim
  // Öffnen des Profils und beim Zurückkommen aus den Einstellungen. Sonst lädt die App expo-notifications gar nicht erst.
  const check = useCallback(() => {
    if (!NOTIFICATIONS_SUPPORTED || (!anyReminderOn(latest.current) && refused.current === null)) return;
    getNotificationPermission()
      .then((result) => {
        setPermission(result);
        if (result === "granted") setRefusedAt(null);
      })
      .catch(() => undefined);
  }, []);
  useFocusEffect(check);
  useEffect(() => {
    if (!NOTIFICATIONS_SUPPORTED) return;
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") check();
    });
    return () => subscription.remove();
  }, [check]);

  if (!NOTIFICATIONS_SUPPORTED) {
    return (
      <Card title={t("reminders.title")} icon="🔔">
        <Muted>{t("reminders.webOnly")}</Muted>
      </Card>
    );
  }

  /** Nach dem Ablehnen: beim Schalter „… dann hier einschalten“, beim Knopf oben „kommen wieder, sobald erlaubt“. */
  const refusedText = (at: RefusedAt) => t(at === "allow" ? "reminders.blocked" : "reminders.refused");

  /** Abgelehnt: Hinweis an der Stelle, wo man getippt hat, und für Screenreader gleich angesagt. */
  const refuse = (at: RefusedAt) => {
    setRefusedAt(at);
    AccessibilityInfo.announceForAccessibility(refusedText(at));
  };

  /** Einschalten fragt beim ersten Mal nach der Erlaubnis; ohne sie bleibt der Schalter aus. Ausschalten geht immer. */
  const turn = async (which: ReminderSwitch, on: boolean) => {
    if (!on) {
      setReminders(switchReminder(latest.current, which, false));
      return;
    }
    setAsking(true);
    let result: NotificationPermission;
    try {
      result = await requestNotificationPermission(t("reminders.channel"));
    } catch {
      result = "denied";
    }
    setAsking(false);
    setPermission(result);
    if (result === "granted") {
      setRefusedAt(null);
      setReminders(switchReminder(latest.current, which, true));
    } else {
      refuse(which);
    }
  };

  /** Erlaubnis nachholen, wenn etwas eingeschaltet ist, das Betriebssystem aber noch nicht gefragt hat. */
  const allow = async () => {
    setAsking(true);
    let result: NotificationPermission;
    try {
      result = await requestNotificationPermission(t("reminders.channel"));
    } catch {
      result = "denied";
    }
    setAsking(false);
    setPermission(result);
    if (result === "granted") {
      setRefusedAt(null);
      // Die Einstellungen haben sich nicht geändert: also ausdrücklich planen lassen.
      requestReminderSync();
    } else {
      refuse("allow");
    }
  };

  const openSettings = () => void openNotificationSettings().catch(() => undefined);

  /** Hinweis nach dem Ablehnen – nur an der Stelle, wo man getippt hat. */
  const refusal = (at: RefusedAt) =>
    refusedAt === at ? (
      <>
        <Text style={styles.warning}>{refusedText(at)}</Text>
        <Button label={t("reminders.openSettings")} variant="secondary" onPress={openSettings} />
      </>
    ) : null;

  const switchChip = (which: ReminderSwitch, label: string, name: string) => (
    <Chip
      label={label}
      selected={isReminderOn(reminders, which)}
      disabled={asking}
      accessibilityLabel={t("reminders.switchLabel", { what: name })}
      onPress={() => void turn(which, !isReminderOn(reminders, which))}
    />
  );

  const timeStepper = (which: TimedSwitch, time: string, name: string) => (
    <TimeStepper
      value={time}
      earlier={shiftTime(time, -TIME_STEP_MINUTES)}
      later={shiftTime(time, TIME_STEP_MINUTES)}
      earlierLabel={t("reminders.earlierQuarter", { what: name })}
      laterLabel={t("reminders.laterQuarter", { what: name })}
      onChange={(value) => setReminders(setReminderTime(reminders, which, value))}
    />
  );

  const { water, shopping, pantry } = reminders;
  const shoppingName = t("reminders.shoppingName");
  const pantryName = t("reminders.pantryName");
  const waterName = t("reminders.waterName");
  // Eingeschaltet, aber das Betriebssystem zeigt nichts: abgelehnt (dann die Einstellungen) oder nie gefragt (dann fragen).
  const blocked = anyOn && refusedAt === null && (permission === "denied" || permission === "undetermined") ? permission : null;
  // Was als Nächstes kommt – erst, wenn die Erlaubnis sicher da ist; sonst käme nichts davon an.
  const next = anyOn && permission === "granted" ? (plannedReminders({ ...input, now: new Date() })[0] ?? null) : undefined;

  return (
    <Card title={t("reminders.title")} icon="🔔">
      <Muted>{t("reminders.intro")}</Muted>
      {blocked === "denied" ? (
        <>
          <Text style={styles.warning}>{t("reminders.blocked")}</Text>
          <Button label={t("reminders.openSettings")} variant="secondary" onPress={openSettings} />
        </>
      ) : blocked === "undetermined" ? (
        <>
          <Text style={styles.warning}>{t("reminders.notAsked")}</Text>
          <Button label={t("reminders.allow")} loading={asking} onPress={() => void allow()} />
        </>
      ) : (
        refusal("allow")
      )}

      <Field label={t("reminders.meals")} hint={t("reminders.mealsHint")}>
        {MEAL_TYPES.map((meal) => {
          const name = i18n.mealType(meal);
          return (
            <View key={meal} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                {switchChip(meal, name, name)}
                {reminders.meals[meal].on ? timeStepper(meal, reminders.meals[meal].time, name) : null}
              </View>
              {refusal(meal)}
            </View>
          );
        })}
      </Field>

      <View style={{ gap: 6 }}>
        <ChipRow>{switchChip("shopping", `🛒 ${shoppingName}`, shoppingName)}</ChipRow>
        {refusal("shopping")}
        {shopping.on ? (
          <>
            <ChipRow>
              {WEEKDAYS.map((day) => (
                <Chip
                  key={day}
                  label={weekdayName(day, language)}
                  accessibilityLabel={t("reminders.weekdayLabel", { day: weekdayName(day, language, "long") })}
                  selected={shopping.weekday === day}
                  onPress={() => setReminders({ ...reminders, shopping: { ...shopping, weekday: day } })}
                />
              ))}
            </ChipRow>
            {timeStepper("shopping", shopping.time, shoppingName)}
          </>
        ) : null}
        <Muted>{t("reminders.shoppingHint")}</Muted>
      </View>

      <View style={{ gap: 6 }}>
        <ChipRow>{switchChip("pantry", `⏳ ${pantryName}`, pantryName)}</ChipRow>
        {refusal("pantry")}
        {pantry.on ? timeStepper("pantry", pantry.time, pantryName) : null}
        <Muted>{t("reminders.pantryHint")}</Muted>
      </View>

      <View style={{ gap: 6 }}>
        <ChipRow>{switchChip("water", `💧 ${waterName}`, waterName)}</ChipRow>
        {refusal("water")}
        {water.on ? (
          <>
            <TimeStepper
              label={t("reminders.from")}
              value={water.from}
              earlier={shiftWaterWindow(water, "from", -1).from}
              later={shiftWaterWindow(water, "from", 1).from}
              earlierLabel={t("reminders.earlierHour", { what: t("reminders.waterFirst") })}
              laterLabel={t("reminders.laterHour", { what: t("reminders.waterFirst") })}
              onChange={(from) => setReminders({ ...reminders, water: { ...water, from } })}
            />
            <TimeStepper
              label={t("reminders.to")}
              value={water.to}
              earlier={shiftWaterWindow(water, "to", -1).to}
              later={shiftWaterWindow(water, "to", 1).to}
              earlierLabel={t("reminders.earlierHour", { what: t("reminders.waterLast") })}
              laterLabel={t("reminders.laterHour", { what: t("reminders.waterLast") })}
              onChange={(to) => setReminders({ ...reminders, water: { ...water, to } })}
            />
            <ChipRow>
              {WATER_EVERY_HOURS.map((hours) => (
                <Chip
                  key={hours}
                  label={t("reminders.every", { n: hours })}
                  accessibilityLabel={t("reminders.everyLabel", { n: hours })}
                  selected={water.everyHours === hours}
                  onPress={() => setReminders({ ...reminders, water: { ...water, everyHours: hours } })}
                />
              ))}
            </ChipRow>
          </>
        ) : null}
        <Muted>{t("reminders.waterHint")}</Muted>
      </View>

      {next === undefined ? null : next ? (
        <Text style={styles.text}>
          {nextReminderDay(next.date, today()) === "today"
            ? t("reminders.nextToday", { time: formatClock(next.time, language), title: next.title })
            : nextReminderDay(next.date, today()) === "tomorrow"
              ? t("reminders.nextTomorrow", { time: formatClock(next.time, language), title: next.title })
              : t("reminders.nextLater", { day: formatDay(next.date, language), time: formatClock(next.time, language), title: next.title })}
        </Text>
      ) : (
        <Muted>{t("reminders.nothingNext")}</Muted>
      )}
      <Muted>{t("reminders.week")}</Muted>
    </Card>
  );
}
