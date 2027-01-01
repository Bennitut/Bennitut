import type * as ExpoNotifications from "expo-notifications";
import { Linking, Platform } from "react-native";
import type { PlannedReminder } from "./reminders";
import {
  reminderChanges,
  reminderContent,
  reminderDate,
  reminderTapHandler,
  scheduledReminders,
  type NotificationPermission,
  type ReminderChanges,
} from "./reminderSchedule";

// Lokale Benachrichtigungen für die Erinnerungen (Backlog V5.7 Teil 2 und 3) – am Handy über expo-notifications (laut
// Expo-Doku zu SDK 58 auch in Expo Go auf iPhone und Android, nur lokal: kein Push, nichts geht an einen Server). Im
// Browser nimmt Metro notifications.web.ts. Was geplant wird, entscheidet lib/reminders.ts, den Vergleich und wohin ein
// Tipp führt lib/reminderSchedule.ts.

/** Am Handy gibt es Erinnerungen, im Browser nicht. */
export const NOTIFICATIONS_SUPPORTED = true;

type Notifications = typeof ExpoNotifications;
let loaded: Notifications | null = null;

/**
 * expo-notifications erst beim ersten Gebrauch laden: Wer keine Erinnerung einschaltet, lädt das Modul nie – und Expo Go
 * meldet dann auch nicht bei jedem Start, dass Push dort nicht geht (wir brauchen nur lokale Benachrichtigungen).
 */
function notifications(): Notifications {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- bewusst erst beim ersten Gebrauch (siehe oben)
  loaded ??= require("expo-notifications") as Notifications;
  return loaded;
}

/** Android-Kanal für alle Erinnerungen (in den Systemeinstellungen einzeln abschaltbar). */
const CHANNEL_ID = "reminders";
let channelName: string | null = null;

/**
 * Android: Kanal anlegen bzw. in der Sprache der App benennen (danach lassen sich nur noch Name und Beschreibung ändern).
 * Android 13 fragt erst nach der Erlaubnis, wenn es einen Kanal gibt. Wichtigkeit „Standard“: mit Ton in der Leiste,
 * aber ohne Einblenden über anderen Apps – eine Erinnerung ist nicht dringend.
 */
async function ensureChannel(name: string): Promise<void> {
  if (Platform.OS !== "android" || channelName === name) return;
  const n = notifications();
  await n.setNotificationChannelAsync(CHANNEL_ID, { name, importance: n.AndroidImportance.DEFAULT });
  channelName = name;
}

function permissionOf(status: ExpoNotifications.NotificationPermissionsStatus): NotificationPermission {
  const n = notifications();
  const ios = status.ios?.status;
  // iOS: auch „vorläufig“ erlaubte Mitteilungen kommen an (leise in der Mitteilungszentrale), so die Expo-Doku.
  if (status.granted || ios === n.IosAuthorizationStatus.PROVISIONAL || ios === n.IosAuthorizationStatus.EPHEMERAL) return "granted";
  // Android meldet eine nie gestellte Frage mitunter als „abgelehnt“ – solange das System noch fragen darf, gilt sie als
  // offen: Dann hilft der Knopf „erlauben“, nicht der Weg in die Einstellungen.
  return status.status === "denied" && !status.canAskAgain ? "denied" : "undetermined";
}

/** Ob Mitteilungen erlaubt sind – ohne zu fragen. */
export async function getNotificationPermission(): Promise<NotificationPermission> {
  return permissionOf(await notifications().getPermissionsAsync());
}

/**
 * Beim ersten Einschalten einer Erinnerung: um Erlaubnis fragen (auf Android vorher den Kanal anlegen). Ist sie schon da,
 * fragt das Betriebssystem nicht; hat man abgelehnt, antwortet es meist ohne zu fragen wieder mit „abgelehnt“.
 */
export async function requestNotificationPermission(channel: string): Promise<NotificationPermission> {
  const n = notifications();
  const current = permissionOf(await n.getPermissionsAsync());
  if (current === "granted") return current;
  await ensureChannel(channel);
  return permissionOf(await n.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
}

/**
 * Erinnerungen beim Betriebssystem auf den Stand von `planned` bringen: nur Geändertes absagen bzw. neu planen, jede
 * einzeln zum Zeitpunkt (Auslöser `DATE`). Andere Benachrichtigungen der App bleiben unberührt; mit `now` auch gerade
 * fällige, die das Betriebssystem noch zeigt (lib/reminderSchedule.ts).
 */
export async function syncReminders(planned: readonly PlannedReminder[], channel: string, now?: Date): Promise<ReminderChanges> {
  const n = notifications();
  const changes = reminderChanges(planned, scheduledReminders(await n.getAllScheduledNotificationsAsync()), now);
  for (const id of changes.cancel) await n.cancelScheduledNotificationAsync(id);
  if (changes.schedule.length > 0) await ensureChannel(channel);
  for (const reminder of changes.schedule) {
    const date = reminderDate(reminder);
    // Ist die Minute inzwischen vorbei, fällt die Erinnerung weg (sie stünde sonst sofort da).
    if (date.getTime() <= Date.now()) continue;
    await n.scheduleNotificationAsync({
      identifier: reminder.id,
      content: reminderContent(reminder),
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
    });
  }
  return changes;
}

/**
 * Tipps auf Erinnerungen beobachten (Backlog V5.7 Teil 3): `open` bekommt den Bildschirm – „/“, „/shopping“ oder
 * „/pantry“. Mit `replay` auch den letzten Tipp, etwa den, mit dem die App gerade gestartet wurde
 * (`getLastNotificationResponse`, so die Expo-Doku zu SDK 58) – nur beim Start, sonst wäre er womöglich alt. Ein
 * erledigter Tipp wird vergessen, damit ihn nichts ein zweites Mal öffnet. Gibt das Ende des Beobachtens zurück.
 */
export function watchReminderTaps(open: (url: PlannedReminder["url"]) => void, { replay }: { replay: boolean }): () => void {
  const n = notifications();
  const handle = reminderTapHandler(open, n.DEFAULT_ACTION_IDENTIFIER);
  const respond = (response: ExpoNotifications.NotificationResponse) => {
    if (handle(response)) n.clearLastNotificationResponse();
  };
  const last = replay ? n.getLastNotificationResponse() : null;
  if (last) respond(last);
  const subscription = n.addNotificationResponseReceivedListener(respond);
  return () => subscription.remove();
}

/** Einstellungen der App im Betriebssystem öffnen – dort erlaubt man die Mitteilungen (in Expo Go die von Expo Go). */
export async function openNotificationSettings(): Promise<void> {
  await Linking.openSettings();
}
