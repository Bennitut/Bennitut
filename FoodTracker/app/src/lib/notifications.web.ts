import type { PlannedReminder } from "./reminders";
import type { NotificationPermission, ReminderChanges } from "./reminderSchedule";

// Erinnerungen im Browser (Backlog V5.7 Teil 2): gibt es nicht – die Karte im Profil sagt ehrlich „nur in der App auf dem
// Handy“, und nichts wird geplant. Dieselben Namen wie lib/notifications.ts, damit TypeScript und Metro beide finden.

export const NOTIFICATIONS_SUPPORTED = false;

export async function getNotificationPermission(): Promise<NotificationPermission> {
  return "denied";
}

export async function requestNotificationPermission(_channel: string): Promise<NotificationPermission> {
  return "denied";
}

export async function syncReminders(_planned: readonly PlannedReminder[], _channel: string, _now?: Date): Promise<ReminderChanges> {
  return { cancel: [], schedule: [] };
}

/** Im Browser gibt es keine Erinnerungen und damit auch keine Tipps darauf. */
export function watchReminderTaps(_open: (url: PlannedReminder["url"]) => void, _options: { replay: boolean }): () => void {
  return () => {};
}

export async function openNotificationSettings(): Promise<void> {}
