// Automatische Sicherung des Tagebuchs auf dem Server – je Gerät an oder aus (Backlog V0.1 Teil 2b). Ohne Konto lässt
// sich die Sicherung im Profil mit „Sicherung auf dem Server löschen“ löschen (Benjamins Antwort 2 vom 10.12.2026);
// danach bleibt sie auf diesem Gerät aus, bis man sie wieder einschaltet – sonst lüde die App beim nächsten Abgleich
// alles wieder hoch. V0.2 ergänzt den Schalter um die Einwilligung vor der ersten Sicherung (Antwort 1). Ohne native
// Module, damit es in test/ läuft.
import type { DiaryState } from "./diary";
import type { ServerHealth } from "./serverStatus";

export interface DiaryBackup {
  /** true: Das Tagebuch geht automatisch auf den Server – mit Konto ins Konto, sonst unter der Geräte-Kennung. */
  on: boolean;
  /** Wann zuletzt ein- oder ausgeschaltet (ISO); null = nie umgeschaltet, es gilt die Voreinstellung. */
  at: string | null;
}

/** Voreinstellung: an, wie bisher – bis V0.2 vor der ersten Sicherung fragt. */
export const DEFAULT_DIARY_BACKUP: DiaryBackup = { on: true, at: null };

/** Ein- oder ausschalten, jetzt. */
export function switchDiaryBackup(on: boolean, now = new Date()): DiaryBackup {
  return { on, at: now.toISOString() };
}

/**
 * Gespeicherten Wert prüfen: Ältere Fassungen der App kennen ihn nicht (dann die Voreinstellung). Unlesbares gilt als
 * aus – lieber nichts senden; im Profil lässt sich die Sicherung wieder einschalten.
 */
export function readDiaryBackup(raw: unknown): DiaryBackup {
  if (raw === undefined) return DEFAULT_DIARY_BACKUP;
  const off: DiaryBackup = { on: false, at: null };
  if (!raw || typeof raw !== "object") return off;
  const { on, at } = raw as Record<string, unknown>;
  if (typeof on !== "boolean") return off;
  if (at !== null && (typeof at !== "string" || Number.isNaN(Date.parse(at)))) return off;
  return { on, at };
}

/**
 * Nach „Sicherung auf dem Server löschen“: Die Marke des letzten Abgleichs gehört zu einer Sicherung, die es nicht mehr
 * gibt – ohne sie gleicht die App nach dem Einschalten von vorn ab (alles hoch, alles zurück). Einträge, Löschmarken und
 * was noch hoch muss, bleiben auf dem Gerät. Die Marke eines Kontos bleibt: Dessen Sicherung löscht der Server nicht.
 */
export function forgetServerBackup(diary: DiaryState, deviceOwner: string): DiaryState {
  return diary.sync?.owner === deviceOwner ? { ...diary, sync: null } : diary;
}

/** Ob der Server die Sicherung eines Geräts löschen kann (`diary.deleteDevice` in /api/health); ältere Server nicht. */
export function serverDeletesBackup(health: ServerHealth | null | undefined): boolean {
  return !!health?.ok && health.diary?.deleteDevice === true;
}

export type DeleteBackupResult = "deleted" | "offline" | "failed";

/** Die Schritte, die der Store (lib/store.tsx) dafür ausführt. */
export interface DeleteBackupSteps {
  /** Sicherung auf diesem Gerät ausschalten – ab jetzt beginnt kein Abgleich des Tagebuchs mehr. */
  switchOff: () => void;
  /** Wartet, bis ein gerade laufender Abgleich fertig ist. */
  idle: () => Promise<void>;
  /** DELETE /api/diary/device. */
  remove: () => Promise<void>;
  /** Gelöscht: die Marke des letzten Abgleichs vergessen (`forgetServerBackup`). */
  deleted: () => void;
  /** Nicht gelöscht: den vorigen Stand des Schalters wiederherstellen – der Server hat die Sicherung ja noch. */
  restore: () => void;
}

/**
 * Löscht die Sicherung dieses Geräts auf dem Server. Erst aus, dann warten, bis ein laufender Abgleich fertig ist, und
 * erst dann löschen – sonst legte ein Abgleich, der gerade unterwegs ist, die Sicherung gleich wieder an. Klappt das
 * Löschen nicht, gilt wieder der vorige Stand: „offline“ ohne Verbindung, sonst „failed“.
 */
export async function deleteServerBackup(steps: DeleteBackupSteps): Promise<DeleteBackupResult> {
  steps.switchOff();
  try {
    await steps.idle();
    await steps.remove();
  } catch (e) {
    steps.restore();
    return (e as { code?: unknown } | null)?.code === "network" ? "offline" : "failed";
  }
  steps.deleted();
  return "deleted";
}
