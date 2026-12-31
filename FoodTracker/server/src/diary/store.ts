import type { Db } from "../storage/db.js";
import { SyncStore, type SyncKind, type SyncRecord } from "../storage/sync.js";

export { SyncFullError as DiaryFullError } from "../storage/sync.js";

/**
 * Woher ein Eintrag kommt – „wasser“ ist ein Glas Wasser (Backlog V5.5, app/src/lib/water.ts), „gewicht“ ein Wiegen
 * (Backlog V5.6, app/src/lib/weight.ts). Der Server nennt in jeder Antwort auf den Abgleich die Quellen, die er für den
 * Besitzer annimmt (`sources`, diarySourcesFor); ältere Server kennen nur die ersten drei und nennen keine – die App
 * schickt ihnen dann nur Mahlzeiten, der Rest wartet auf dem Gerät.
 */
export const DIARY_SOURCES = ["foto", "plan", "manuell", "wasser", "gewicht"] as const;
export type DiarySource = (typeof DIARY_SOURCES)[number];
/** Menge eines Glases in ml (wie app/src/lib/water.ts, readWaterAmount). */
export const WATER_MIN_ML = 50;
export const WATER_MAX_ML = 2000;
/** Gewicht eines Eintrags in kg, höchstens zwei Nachkommastellen (wie app/src/lib/weight.ts, readWeightKg). */
export const WEIGHT_MIN_KG = 20;
export const WEIGHT_MAX_KG = 400;
/**
 * Ab dieser Fassung nennt die Einwilligung in die Sicherung des Tagebuchs das Gewicht (app/src/lib/diaryBackup.ts,
 * DIARY_CONSENT_VERSION; Datenschutzerklärung B5).
 */
export const WEIGHT_CONSENT_VERSION = 2;

/**
 * Quellen, die der Server für einen Besitzer annimmt. Das Gewicht ist ein Gesundheitsdatum (Art. 9 DSGVO): nur mit Konto
 * (Backlog V5.6 – mit Export, Löschen und Anmeldung in der eigenen Hand, nicht unter einer Geräte-Kennung) und mit der
 * Einwilligung in eine Fassung, die es nennt (`consentVersion`: Fassung der geltenden Einwilligung „diary“).
 */
export function diarySourcesFor(owner: string, consentVersion: number): DiarySource[] {
  const weight = owner.startsWith("user:") && consentVersion >= WEIGHT_CONSENT_VERSION;
  return DIARY_SOURCES.filter((source) => source !== "gewicht" || weight);
}

/** Tagebucheintrag, wie ihn die App schickt (app/src/lib/types.ts, DiaryEntry). */
export interface DiaryEntryData {
  id: string;
  date: string;
  time: string;
  title: string;
  nutrients: { kcal: number; protein: number; carbs: number; fat: number };
  source: DiarySource;
  /** Nur bei `source: "wasser"`: getrunkene Menge in ml. */
  water?: number;
  /** Nur bei `source: "gewicht"`: Körpergewicht in kg. */
  weight?: number;
  updatedAt?: string;
}

/** Eintrag oder Löschmarke (`entry: null`); `updatedAt` immer als ISO-Zeitpunkt mit Millisekunden und „Z“. */
export interface DiaryRecord {
  id: string;
  updatedAt: string;
  entry: DiaryEntryData | null;
}

export interface DiarySyncResult {
  rev: number;
  changes: DiaryRecord[];
  more: boolean;
  /** Kennung der Datenbank (storage/identity.ts) – die App merkt sie sich mit `rev`. */
  database: string;
  /**
   * true: Die App kannte eine andere Datenbank (neuer Server, neue Adresse) oder eine Revision, die der Server nicht mehr
   * hat (Sicherung gelöscht, z. B. nach 12 Monaten ohne Anfrage – storage/retention.ts). Nichts wurde übernommen, `rev`
   * und `changes` gelten nicht – die App gleicht von vorn ab (`since` 0, alles hoch).
   */
  reset?: true;
}

/** Art in der Tabelle für den Abgleich (storage/sync.ts). */
export const DIARY_KIND = "diary";
/** Höchstens so viele Datensätze pro Antwort; den Rest holt die App mit `since` = `rev` (more = true). */
export const DIARY_PAGE_SIZE = 5000;
/** Höchstens so viele Einträge und Löschmarken pro Konto bzw. Gerät (Schutz vor Missbrauch; reicht für Jahrzehnte). */
export const DIARY_MAX_RECORDS = 200_000;

/** Gespeichert wird der Eintrag ohne ID und Zeitpunkt – die stehen in eigenen Spalten. */
export type DiaryData = Omit<DiaryEntryData, "id" | "updatedAt">;
export function diaryData(entry: object): DiaryData {
  const { id: _id, updatedAt: _updatedAt, ...data } = entry as DiaryEntryData;
  return data;
}

const toSync = (r: DiaryRecord): SyncRecord<DiaryData> => ({ id: r.id, updatedAt: r.updatedAt, data: r.entry ? diaryData(r.entry) : null });
const fromSync = (r: SyncRecord<DiaryData>): DiaryRecord => ({
  id: r.id,
  updatedAt: r.updatedAt,
  entry: r.data ? { ...r.data, id: r.id, updatedAt: r.updatedAt } : null,
});

/**
 * Sicherung der Ernährungshistorie in der Datenbank (Tabelle sync_records, Art „diary“): pro Konto („user:<id>“),
 * sonst pro Geräte-ID („device:<id>“). Gelöschtes bleibt als Löschmarke ohne Inhalt, damit es von anderen Geräten nicht
 * zurückkommt. Bis 27.11.2026 lag sie als eine Datei pro Besitzer unter `data/diary/` (Umzug in storage/legacy.ts).
 */
export class DiaryStore {
  private readonly store: SyncStore;
  private readonly kind: SyncKind;

  constructor(db: Db, pageSize = DIARY_PAGE_SIZE, maxRecords = DIARY_MAX_RECORDS) {
    this.store = new SyncStore(db);
    this.kind = { name: DIARY_KIND, pageSize, maxRecords };
  }

  /**
   * Übernimmt `changes` (was neuer ist) und liefert, was seit `since` dazugekommen ist – ohne das gerade
   * Übernommene, dafür mit der Fassung des Servers, wo die geschickte älter war. Wirft DiaryFullError, ohne etwas zu
   * ändern, wenn der Besitzer zu viele Einträge hätte. `database`: Kennung der Datenbank, mit der die App zuletzt
   * abgeglichen hat (ältere Apps schicken keine) – passt sie nicht, ändert sich nichts und die Antwort sagt `reset`.
   * Ebenso, wenn `since` über der Revision des Servers liegt (die Sicherung war gelöscht) oder vor dem letzten Löschen mit
   * Konto (`clear`): Ohne `reset` ginge, was die App schon hochgeladen hatte, nie wieder hoch. Ältere Apps kennen
   * `reset` nicht – für sie wie bisher.
   */
  async sync(owner: string, since: number, changes: readonly DiaryRecord[], database?: string): Promise<DiarySyncResult> {
    const id = await this.store.databaseId();
    const reset = (): DiarySyncResult => ({ rev: 0, changes: [], more: false, database: id, reset: true });
    if (database !== undefined && database !== id) return reset();
    if (database !== undefined && (await this.store.stale(owner, { [this.kind.name]: since }))) return reset();
    const result = await this.store.sync(this.kind, owner, since, changes.map(toSync));
    return { ...result, changes: result.changes.map(fromSync), database: id };
  }

  /**
   * Übernimmt die Sicherung von `from` (z. B. „device:<id>“) in `to` („user:<id>“), danach hat `from` keine mehr. Neuere
   * Fassung gewinnt, bei Gleichstand das Löschen. Liefert die Zahl übernommener Einträge (ohne Löschmarken); wirft
   * DiaryFullError, ohne etwas zu ändern, wenn `to` dafür zu voll ist.
   */
  transfer(from: string, to: string): Promise<number> {
    return this.store.transfer(this.kind, from, to);
  }

  /** Anzahl gespeicherter Einträge (ohne Löschmarken), z. B. für Tests. */
  count(owner: string): Promise<number> {
    return this.store.count(this.kind, owner);
  }

  /** Alle Einträge ohne Löschmarken, nach Tag und Uhrzeit sortiert – für „Meine Daten exportieren“. */
  async entries(owner: string): Promise<DiaryEntryData[]> {
    return (await this.store.records<DiaryData>(this.kind, owner))
      .flatMap((r) => (r.data ? [fromSync(r).entry!] : []))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`) || a.id.localeCompare(b.id));
  }

  /** Die ganze Sicherung eines Besitzers entfernen – samt Zähler (ohne Konto: nur ein Gerät, das seinen Stand vergisst). */
  remove(owner: string): Promise<void> {
    return this.store.remove(owner, this.kind);
  }

  /**
   * Die Sicherung eines Kontos löschen, den Zähler aber behalten (SyncStore.clear): Andere Geräte des Kontos, die vorher
   * abgeglichen haben, gleichen danach von vorn ab.
   */
  clear(owner: string): Promise<void> {
    return this.store.clear(owner, this.kind);
  }
}
