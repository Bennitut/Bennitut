import { DIARY_KIND } from "../diary/store.js";
import { batches, placeholders, type Db } from "./db.js";

// Speicherfristen (Backlog V0.1 Teil 2, Benjamins Antworten vom 10.12.2026 zu Teil B der Datenschutzerklärung): Die
// Sicherung des Tagebuchs eines Geräts ohne Konto bleibt, bis sie gelöscht wird oder 12 Monate keine Anfrage dieses
// Geräts kam (B5). Ebenso die Einwilligungen eines Geräts ohne Konto (consent/store.ts, Backlog V0.2): Danach beruht
// nichts mehr darauf. Meldungen („Problem melden“) löscht der Server, sobald ein Admin sie erledigt (FeedbackStore.
// resolveFlags), spätestens nach 12 Monaten (B4). Alles andere bleibt, bis es selbst bzw. das Konto gelöscht wird.
// index.ts ruft purgeExpired beim Start und einmal am Tag auf – wie bei den Nachrichten aus dem Kontaktformular und
// den gezählten KI-Kosten.

/** Nach so vielen Monaten ohne Anfrage dieses Geräts löscht der Server die Sicherung des Tagebuchs ohne Konto (B5). */
export const DEVICE_BACKUP_KEEP_MONTHS = 12;
/** Meldungen löscht der Server spätestens nach so vielen Monaten – erledigte schon beim Erledigen (B4). */
export const FLAG_KEEP_MONTHS = 12;
/** So viele Geräte merkt sich DeviceActivity höchstens für den laufenden Tag; danach von vorn (je Gerät ein Schreiben mehr). */
const MAX_MARKED = 50_000;
/** Besitzer der Sicherung eines Geräts ohne Konto heißen „device:<Geräte-Kennung>“ (diary/store.ts). */
const DEVICE_OWNER = "device:";

/** Tag (UTC) eines Zeitpunkts als JJJJ-MM-TT – so steht er in device_activity (Textvergleich = Zeitvergleich). */
export const utcDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Derselbe Zeitpunkt `months` Monate früher (UTC); gibt es den Tag in jenem Monat nicht (z. B. 29.02.), der letzte. */
export function monthsBefore(ms: number, months: number): number {
  const d = new Date(ms);
  const target = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()),
  );
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return target.getTime();
}

/**
 * Tag der letzten Anfrage je Geräte-Kennung mit Sicherung bzw. Einwilligung (Tabelle device_activity, Migration 7).
 * Ändert nur Zeilen, die es schon gibt – die legt purgeExpired für jedes solche Gerät an –, so merkt sich der Server
 * nichts über andere Geräte. Je Gerät und Tag höchstens ein Schreiben in die Datenbank (im Speicher gemerkt).
 */
export class DeviceActivity {
  private day = "";
  private readonly marked = new Set<string>();

  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now,
  ) {}

  /** Eine Anfrage dieses Geräts (Geräte-Kennung ohne „device:“). */
  async seen(device: string): Promise<void> {
    const day = utcDay(this.now());
    if (day !== this.day) {
      this.day = day;
      this.marked.clear();
    }
    if (this.marked.has(device)) return;
    await this.db.run("UPDATE device_activity SET last_seen = ? WHERE device = ? AND last_seen < ?", [day, device, day]);
    if (this.marked.size >= MAX_MARKED) this.marked.clear();
    this.marked.add(device);
  }

  /** Die Sicherung des Geräts ist gelöscht: den Tag vergessen (sonst erst beim nächsten purgeExpired). */
  async forget(device: string): Promise<void> {
    await this.db.run("DELETE FROM device_activity WHERE device = ?", [device]);
  }
}

export interface PurgeResult {
  /** Geräte, deren Sicherung bzw. Einwilligungen gelöscht wurden. */
  devices: number;
  /** Gelöschte Meldungen. */
  flags: number;
}

/**
 * Löscht, was seine Frist überschritten hat: Sicherung des Tagebuchs (Einträge, Löschmarken und Revision) und
 * Einwilligungen von Geräten ohne Konto, von denen 12 Monate keine Anfrage kam, und Meldungen, die älter als 12 Monate
 * sind. Für neue Geräte mit Sicherung bzw. Einwilligung merkt es sich den heutigen Tag (wann das Gerät davor zuletzt
 * fragte, ist nicht bekannt – lieber später löschen als zu früh), für Geräte ohne beides vergisst es ihn.
 */
export async function purgeExpired(db: Db, now = Date.now()): Promise<PurgeResult> {
  const today = utcDay(now);
  const cutoffDay = utcDay(monthsBefore(now, DEVICE_BACKUP_KEEP_MONTHS));
  // Geräte mit Sicherung (Einträge bzw. Löschmarken oder – nach der Übernahme ins Konto – nur noch die Revision) oder
  // mit Einwilligungen.
  const owners = [
    ...(await db.all<{ owner: string }>("SELECT DISTINCT owner FROM sync_records WHERE kind = ? AND owner LIKE ?", [DIARY_KIND, `${DEVICE_OWNER}%`])),
    ...(await db.all<{ owner: string }>("SELECT owner FROM sync_revisions WHERE kind = ? AND owner LIKE ?", [DIARY_KIND, `${DEVICE_OWNER}%`])),
    ...(await db.all<{ owner: string }>("SELECT DISTINCT owner FROM consent_events WHERE owner LIKE ?", [`${DEVICE_OWNER}%`])),
  ];
  const withData = new Set(owners.map((r) => r.owner.slice(DEVICE_OWNER.length)));
  const rows = await db.all<{ device: string; last_seen: string }>("SELECT device, last_seen FROM device_activity");
  const known = new Map(rows.map((r) => [r.device, r.last_seen]));

  const fresh = [...withData].filter((device) => !known.has(device));
  for (const batch of batches(fresh)) {
    await db.run(
      `INSERT INTO device_activity (device, last_seen) VALUES ${batch.map(() => "(?, ?)").join(", ")} ON CONFLICT (device) DO NOTHING`,
      batch.flatMap((device) => [device, today]),
    );
  }
  const orphans = [...known.keys()].filter((device) => !withData.has(device));
  for (const batch of batches(orphans)) await db.run(`DELETE FROM device_activity WHERE device IN (${placeholders(batch)})`, batch);

  let devices = 0;
  for (const [device, lastSeen] of known) {
    if (!withData.has(device) || lastSeen >= cutoffDay) continue;
    const owner = `${DEVICE_OWNER}${device}`;
    // Je Gerät eine Transaktion; die Revision sperren wie beim Abgleich und noch einmal nachsehen – das Gerät kann
    // gerade angefragt haben.
    const removed = await db.transaction(async (tx) => {
      await tx.run("UPDATE sync_revisions SET rev = rev WHERE owner = ? AND kind = ?", [owner, DIARY_KIND]);
      const current = await tx.get<{ last_seen: string }>("SELECT last_seen FROM device_activity WHERE device = ?", [device]);
      if (!current || current.last_seen >= cutoffDay) return false;
      await tx.run("DELETE FROM sync_records WHERE owner = ? AND kind = ?", [owner, DIARY_KIND]);
      await tx.run("DELETE FROM sync_revisions WHERE owner = ? AND kind = ?", [owner, DIARY_KIND]);
      await tx.run("DELETE FROM consent_events WHERE owner = ?", [owner]);
      await tx.run("DELETE FROM device_activity WHERE device = ?", [device]);
      return true;
    });
    if (removed) devices++;
  }

  const flags = await db.run("DELETE FROM recipe_flags WHERE created_at < ?", [new Date(monthsBefore(now, FLAG_KEEP_MONTHS)).toISOString()]);
  return { devices, flags };
}
