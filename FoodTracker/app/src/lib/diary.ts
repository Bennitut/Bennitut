// Tagebuch (Ernährungshistorie): eigener Speicher, Löschmarken und Abgleich mit dem Server.
// Ohne native Module – Speicher und Server werden übergeben –, damit alles in test/ läuft.
//
// Grundsätze:
// - Nur ein Tipp auf „Löschen“ entfernt einen Eintrag. Er bleibt als Löschmarke, damit er beim Abgleich oder beim
//   Import nicht zurückkommt. Fehlt ein Eintrag auf dem Server oder in einer Datei, heißt das nichts.
// - Bei zwei Fassungen desselben Eintrags gewinnt die neuere (`updatedAt`), bei Gleichstand das Löschen.
// - Das Tagebuch liegt nicht mehr im übrigen Zustand der App, sondern unter eigenen Schlüsseln (ein Teil pro Jahr),
//   damit es auch dann gespeichert wird, wenn Plan, Fotos und importierte Rezepte den Speicher füllen.
// - Auch jedes Glas Wasser ist ein Eintrag (`source: "wasser"`, lib/water.ts) und jedes Wiegen (`source: "gewicht"`,
//   lib/weight.ts). Ältere Server kennen Wasser nicht, das Gewicht nimmt der Server nur mit Konto und der Einwilligung in
//   Fassung 2 an: Die App schickt nur, was der Server laut seiner letzten Antwort annimmt (`sources`); der Rest wartet auf
//   dem Gerät.
import { DIARY_SOURCES, type DiaryEntry, type DiarySource } from "./types";
import { readWaterAmount, waterEntry, waterOfDay } from "./water";
import { readWeightKg, weightEntry, weightOfDay, weightTitle } from "./weight";

/** Gelöschter Eintrag. */
export interface DiaryTombstone {
  id: string;
  /** ISO-Zeitpunkt des Löschens. */
  deletedAt: string;
}

/** Letzter erfolgreicher Abgleich: für wen (Konto oder Gerät), bis zu welcher Revision des Servers und wann. */
export interface DiarySyncMark {
  owner: string;
  rev: number;
  at: string;
  /**
   * Kennung der Datenbank des Servers, zu der `rev` gehört (server/src/storage/identity.ts); null = der Server nennt
   * keine (ältere Fassung). Fehlt sie (Marke aus der Zeit davor), gleicht die App einmal von vorn ab.
   */
  db?: string | null;
  /**
   * Quellen, die der Server laut seiner letzten Antwort annimmt (seit Wasser, V5.5); fehlt die Angabe, nimmt er nur
   * Foto, Plan und von Hand an (ältere Server) – Gläser Wasser warten dann auf dem Gerät.
   */
  sources?: string[];
}

export interface DiaryState {
  /** Alle Einträge, jeder mit `updatedAt`, sortiert nach Tag und Uhrzeit. */
  entries: DiaryEntry[];
  deleted: DiaryTombstone[];
  /** IDs mit Änderungen, die der Server noch nicht hat. */
  pending: string[];
  sync: DiarySyncMark | null;
}

/** Ein Eintrag oder eine Löschmarke (`entry: null`), so wie sie zwischen App, Server und Sicherungsdatei wandern. */
export interface DiaryRecord {
  id: string;
  updatedAt: string;
  entry: DiaryEntry | null;
}

export interface DiarySyncRequest {
  /** Kennung der Datenbank, zu der `since` gehört – bei einer anderen übernimmt der Server nichts (`reset`). */
  database?: string;
  /** Revision des letzten Abgleichs; 0 = alles schicken. */
  since: number;
  changes: DiaryRecord[];
}

export interface DiarySyncResponse {
  /** Für wen der Server gespeichert hat: "user:<id>" oder "device:<id>". */
  owner: string;
  /** Bis zu dieser Revision ist die App nach dieser Antwort auf dem Stand. */
  rev: number;
  /** Was die App noch nicht kennt – auch die Fassung des Servers, wenn sie neuer war als die geschickte. */
  changes: DiaryRecord[];
  /** true: Es gibt noch mehr, gleich noch einmal ab `rev` fragen. */
  more: boolean;
  /** Kennung der Datenbank (ältere Server nennen keine). */
  database?: string;
  /**
   * true: Der Server hat eine andere Datenbank als die geschickte `database` (umgezogen, andere Adresse) – er hat nichts
   * übernommen, die App gleicht von vorn ab.
   */
  reset?: boolean;
  /** Quellen, die der Server annimmt (z. B. mit „wasser“); ältere Server nennen keine. */
  sources?: string[];
}

export const emptyDiary = (): DiaryState => ({ entries: [], deleted: [], pending: [], sync: null });

/** Quellen, die jeder Server annimmt – auch einer, der keine nennt. */
export const BASE_SOURCES: readonly DiarySource[] = ["foto", "plan", "manuell"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

const amount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100_000 ? value : null;

/** Einheitliche ISO-Form (immer mit Millisekunden und „Z“), damit Zeitpunkte als Text vergleichbar sind; sonst null. */
export function isoTime(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/** Für Einträge aus der Zeit vor `updatedAt`: Tag und Uhrzeit des Eintrags (Ortszeit). */
function legacyUpdatedAt(date: string, time: string): string {
  return isoTime(`${date}T${time}:00`) ?? new Date(0).toISOString();
}

/**
 * Prüft einen Eintrag aus Speicher, Server oder Sicherungsdatei; null, wenn er unbrauchbar ist. Ein Glas Wasser braucht
 * seine Menge, ein Wiegen sein Gewicht (auf 0,01 kg gerundet); beide haben keine Nährwerte. Bei Mahlzeiten fallen Menge
 * und Gewicht weg.
 */
export function normalizeEntry(raw: unknown): DiaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const n = (e.nutrients && typeof e.nutrients === "object" ? e.nutrients : {}) as Record<string, unknown>;
  if (typeof e.id !== "string" || e.id.length === 0 || e.id.length > 100) return null;
  if (typeof e.date !== "string" || !DATE.test(e.date)) return null;
  const source = DIARY_SOURCES.includes(e.source as DiarySource) ? (e.source as DiarySource) : "manuell";
  const time = typeof e.time === "string" && TIME.test(e.time) ? e.time : "12:00";
  const base = {
    id: e.id,
    date: e.date,
    time,
    title: typeof e.title === "string" ? e.title.slice(0, 300) : "",
  };
  const updatedAt = isoTime(e.updatedAt) ?? legacyUpdatedAt(e.date, time);
  if (source === "wasser") {
    const water = readWaterAmount(e.water);
    if (water === null) return null;
    return { ...base, nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, source, water, updatedAt };
  }
  if (source === "gewicht") {
    const weight = readWeightKg(e.weight);
    if (weight === null) return null;
    return { ...base, nutrients: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, source, weight, updatedAt };
  }
  const kcal = amount(n.kcal);
  if (kcal === null) return null;
  return { ...base, nutrients: { kcal, protein: amount(n.protein) ?? 0, carbs: amount(n.carbs) ?? 0, fat: amount(n.fat) ?? 0 }, source, updatedAt };
}

/** Prüft einen Datensatz vom Server oder aus einer Datei; null, wenn er unbrauchbar ist. */
export function normalizeRecord(raw: unknown): DiaryRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const updatedAt = isoTime(r.updatedAt);
  if (typeof r.id !== "string" || r.id.length === 0 || r.id.length > 100 || !updatedAt) return null;
  if (r.entry === null) return { id: r.id, updatedAt, entry: null };
  const entry = normalizeEntry({ ...(r.entry as object), id: r.id, updatedAt });
  return entry ? { id: r.id, updatedAt, entry } : null;
}

const byDateTime = (a: DiaryEntry, b: DiaryEntry) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id);

/** Neuer Eintrag von heute (Foto, Plan oder von Hand). */
export function addEntry(state: DiaryState, entry: DiaryEntry, now = new Date()): DiaryState {
  if (state.entries.some((e) => e.id === entry.id)) return state;
  const added = { ...entry, updatedAt: now.toISOString() };
  return {
    ...state,
    entries: [...state.entries, added].sort(byDateTime),
    deleted: state.deleted.filter((d) => d.id !== entry.id),
    pending: [...state.pending.filter((p) => p !== entry.id), entry.id],
  };
}

/** Löscht einen Eintrag auf Wunsch – der einzige Weg, auf dem Einträge verschwinden. */
export function removeEntry(state: DiaryState, id: string, now = new Date()): DiaryState {
  if (!state.entries.some((e) => e.id === id)) return state;
  return {
    ...state,
    entries: state.entries.filter((e) => e.id !== id),
    deleted: [...state.deleted.filter((d) => d.id !== id), { id, deletedAt: now.toISOString() }],
    pending: [...state.pending.filter((p) => p !== id), id],
  };
}

/**
 * Ein Glas Wasser (V5.5 Teil 2, Knopf auf „Heute“): ein Eintrag wie jede Mahlzeit. Eine Menge außerhalb von 50 bis
 * 2000 ml ändert nichts.
 */
export function addGlass(state: DiaryState, id: string, date: string, time: string, ml: number, now = new Date()): DiaryState {
  const amount = readWaterAmount(ml);
  return amount === null ? state : addEntry(state, waterEntry(id, date, time, amount), now);
}

/**
 * „Rückgängig“ auf „Heute“: löscht das zuletzt eingetragene Glas des Tages wie jeden Eintrag – mit Löschmarke, damit es
 * beim Abgleich nicht zurückkommt. Ohne Glas an dem Tag bleibt alles, wie es war.
 */
export function undoGlass(state: DiaryState, date: string, now = new Date()): DiaryState {
  const { last } = waterOfDay(state.entries, date);
  return last ? removeEntry(state, last.id, now) : state;
}

/**
 * Gewicht eines Tages eintragen (V5.6): Hat der Tag schon einen Wert, bekommt dieser Eintrag das neue Gewicht, die neue
 * Uhrzeit und einen neuen Zeitpunkt (dieselbe Kennung – `id` gilt nur für einen neuen Eintrag). Weitere Werte desselben
 * Tages (zwei Geräte ohne Verbindung) fallen mit Löschmarke weg, damit je Tag einer bleibt. Ein Gewicht außerhalb von 20
 * bis 400 kg ändert nichts; gespeichert wird auf 0,01 kg gerundet.
 */
export function setWeight(state: DiaryState, id: string, date: string, time: string, kg: number, now = new Date()): DiaryState {
  const weight = readWeightKg(kg);
  if (weight === null) return state;
  const { last, all } = weightOfDay(state.entries, date);
  if (!last) return addEntry(state, weightEntry(id, date, time, weight), now);
  const at = now.toISOString();
  const others = new Set(all.filter((e) => e.id !== last.id).map((e) => e.id));
  const changed = new Set([last.id, ...others]);
  return {
    ...state,
    entries: state.entries
      .filter((e) => !others.has(e.id))
      .map((e) => (e.id === last.id ? { ...e, time, title: weightTitle(weight), weight, updatedAt: at } : e))
      .sort(byDateTime),
    deleted: [...state.deleted.filter((d) => !changed.has(d.id)), ...[...others].map((other) => ({ id: other, deletedAt: at }))],
    pending: [...state.pending.filter((p) => !changed.has(p)), ...changed],
  };
}

/** Gewicht eines Tages löschen (V5.6): alle Werte des Tages, jeweils mit Löschmarke. Ohne Gewicht an dem Tag ändert sich nichts. */
export function removeWeight(state: DiaryState, date: string, now = new Date()): DiaryState {
  return weightOfDay(state.entries, date).all.reduce((current, entry) => removeEntry(current, entry.id, now), state);
}

/** Neuere Fassung gewinnt; bei Gleichstand gewinnt das Löschen, sonst bleibt, was da ist. */
function wins(incoming: { at: string; deleted: boolean }, local: { at: string; deleted: boolean } | undefined): boolean {
  if (!local) return true;
  if (incoming.at !== local.at) return incoming.at > local.at;
  return incoming.deleted && !local.deleted;
}

/**
 * Übernimmt Datensätze vom Server oder aus einer Sicherungsdatei. Nichts verschwindet, weil es dort fehlt; gelöscht
 * wird nur durch eine neuere Löschmarke. `fromServer`: Übernommenes muss nicht mehr hochgeladen werden; sonst (Import)
 * kommt es in `pending`, damit es auch auf den Server gelangt.
 */
export function mergeRecords(
  state: DiaryState,
  records: DiaryRecord[],
  { fromServer }: { fromServer: boolean },
): { state: DiaryState; added: number; updated: number; removed: number } {
  const entries = new Map(state.entries.map((e) => [e.id, e]));
  const deleted = new Map(state.deleted.map((d) => [d.id, d]));
  const pending = new Set(state.pending);
  let added = 0;
  let updated = 0;
  let removed = 0;
  let changed = false;
  for (const record of records) {
    const entry = entries.get(record.id);
    const tombstone = deleted.get(record.id);
    const local = entry ? { at: entry.updatedAt ?? "", deleted: false } : tombstone ? { at: tombstone.deletedAt, deleted: true } : undefined;
    if (!wins({ at: record.updatedAt, deleted: record.entry === null }, local)) continue;
    changed = true;
    if (record.entry) {
      entries.set(record.id, { ...record.entry, id: record.id, updatedAt: record.updatedAt });
      deleted.delete(record.id);
      if (entry) updated++;
      else added++;
    } else {
      entries.delete(record.id);
      deleted.set(record.id, { id: record.id, deletedAt: record.updatedAt });
      if (entry) removed++;
    }
    if (fromServer) pending.delete(record.id);
    else pending.add(record.id);
  }
  if (!changed) return { state, added, updated, removed };
  return {
    state: { ...state, entries: [...entries.values()].sort(byDateTime), deleted: [...deleted.values()], pending: [...pending] },
    added,
    updated,
    removed,
  };
}

/** Datensätze zum Hochladen: alle (ohne `ids`) oder nur die genannten. */
export function recordsFor(state: DiaryState, ids?: Iterable<string>): DiaryRecord[] {
  const entries = new Map(state.entries.map((e) => [e.id, e]));
  const deleted = new Map(state.deleted.map((d) => [d.id, d]));
  const wanted = ids ? [...new Set(ids)] : [...entries.keys(), ...deleted.keys()];
  return wanted.flatMap((id): DiaryRecord[] => {
    const entry = entries.get(id);
    if (entry) return [{ id, updatedAt: entry.updatedAt ?? new Date(0).toISOString(), entry }];
    const tombstone = deleted.get(id);
    return tombstone ? [{ id, updatedAt: tombstone.deletedAt, entry: null }] : [];
  });
}

/** Wie viele Datensätze höchstens in einer Anfrage hochgeladen werden (der Server nimmt bis zu 5000). */
export const UPLOAD_CHUNK = 2000;
const MAX_ROUNDS = 100;

/** Der Server meldet mitten im Abgleich noch einmal eine andere Datenbank (oder `reset` ohne Kennung) – später noch einmal. */
export class SyncResetError extends Error {
  constructor() {
    super("sync_reset");
  }
}

/** Quellen aus der Antwort bzw. Marke: nur kurze Texte; keine Liste = der Server nennt keine (ältere Fassung). */
function readSources(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 40).slice(0, 50);
}

/** Was der Server annimmt: die Quellen, die er nennt, und immer die, die jeder Server kennt. */
const acceptedBy = (sources: readonly string[] | undefined) => new Set<string>([...BASE_SOURCES, ...(sources ?? [])]);
/** Löschmarken nimmt jeder Server an; Einträge nur mit einer Quelle, die er kennt. */
const sendable = (record: DiaryRecord, accepted: ReadonlySet<string>) => record.entry === null || accepted.has(record.entry.source);
/** Ein Server lehnt die Anfrage als ungültig ab (400 „invalid_request“) – etwa eine ältere Fassung wegen Wasser. */
const isRejection = (error: unknown) => typeof error === "object" && error !== null && (error as { code?: unknown }).code === "invalid_request";

/**
 * Offene Änderungen: was beim nächsten Abgleich hochgeht (`send`) und was wartet, weil der Server die Quelle laut
 * seiner letzten Antwort nicht annimmt (`waiting`, z. B. Wasser bei einem älteren Server). Nur `send` stößt einen
 * Abgleich an – sonst finge er immer wieder an.
 */
export function pendingUploads(state: DiaryState): { send: string[]; waiting: string[] } {
  const accepted = acceptedBy(state.sync?.sources);
  const entries = new Map(state.entries.map((e) => [e.id, e]));
  const send: string[] = [];
  const waiting: string[] = [];
  for (const id of state.pending) {
    const entry = entries.get(id);
    (entry && !accepted.has(entry.source) ? waiting : send).push(id);
  }
  return { send, waiting };
}

/**
 * Einträge, die der Server laut seiner letzten Antwort für diesen Besitzer nicht annimmt – für die Hinweise im Profil:
 * Wasser bei einem älteren Server (V5.5 Teil 3), das Gewicht ohne Konto bzw. ohne Einwilligung in Fassung 2 (V5.6);
 * `source` zählt nur Einträge dieser Quelle. Vor der ersten Antwort für diesen Besitzer (erster Abgleich, An- oder
 * Abmelden) weiß die App das noch nicht: dann 0, auch wenn Einträge bis zur Antwort warten.
 */
export function heldBackByServer(state: DiaryState, owner: string, source?: DiarySource): number {
  if (state.sync?.owner !== owner) return 0;
  const waiting = pendingUploads(state).waiting;
  if (!source) return waiting.length;
  const ofSource = new Set(state.entries.filter((e) => e.source === source).map((e) => e.id));
  return waiting.filter((id) => ofSource.has(id)).length;
}

/**
 * Gleicht das Tagebuch mit dem Server ab: lädt Neues, Geändertes und Gelöschtes hoch und holt, was die App noch nicht
 * kennt. Ist der Besitzer neu (erster Abgleich, An- oder Abmelden), geht alles hoch und alles kommt zurück – so landet
 * die Historie im Konto und kommt auf einem neuen Gerät zurück. Genauso, wenn der Server eine andere Datenbank hat als
 * beim letzten Abgleich (umgezogen, andere Adresse – er sagt dann `reset`) oder die Marke noch ohne Kennung der
 * Datenbank ist. Liefert eine Funktion, die das Ergebnis in den dann aktuellen Stand einarbeitet (in der Zwischenzeit
 * Geändertes bleibt erhalten und wird beim nächsten Mal geschickt).
 *
 * Wasser (V5.5) geht nur an einen Server, der es laut seiner Antwort annimmt (`sources`): Ohne Wissen darüber (erster
 * Abgleich, von vorn) geht es nach der ersten Antwort hinterher; ein älterer Server bekommt es nicht, es bleibt offen.
 * Lehnt ein Server Wasser ab, obwohl die Marke es ihm zutraute (wieder eine ältere Fassung), gleicht die App einmal ohne
 * ab.
 */
export async function syncDiary(
  state: DiaryState,
  owner: string,
  call: (request: DiarySyncRequest) => Promise<DiarySyncResponse>,
  now = () => new Date(),
): Promise<(current: DiaryState) => DiaryState> {
  let fresh = state.sync?.owner !== owner || state.sync.db === undefined;
  let since = fresh ? 0 : (state.sync?.rev ?? 0);
  /** Quellen, die der Server annimmt – von vorn erst nach seiner ersten Antwort bekannt. */
  let sources = fresh ? undefined : state.sync?.sources;
  let accepted = acceptedBy(sources);
  let queue = fresh ? recordsFor(state) : recordsFor(state, state.pending);
  /** Was dieser Server (noch) nicht annimmt; geht mit, sobald er es nennt, sonst bleibt es offen. */
  let held: DiaryRecord[] = [];
  const sortOut = () => {
    const all = [...queue, ...held];
    queue = all.filter((r) => sendable(r, accepted));
    held = all.filter((r) => !sendable(r, accepted));
  };
  sortOut();
  /** Datenbank, zu der `since` gehört (null: unbekannt bzw. ein Server ohne Kennung) – der Server prüft sie. */
  let database = fresh ? null : (state.sync?.db ?? null);
  const sent: DiaryRecord[] = [];
  const received: DiaryRecord[] = [];
  let serverOwner = owner;
  let reset = false;
  let refused = false;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const chunk = queue.splice(0, UPLOAD_CHUNK);
    let response: DiarySyncResponse;
    try {
      response = await call({ ...(database ? { database } : {}), since, changes: chunk });
    } catch (e) {
      // Ein Server, der eine Quelle doch nicht annimmt (wieder eine ältere Fassung): einmal ohne sie.
      const unknown = chunk.filter((r) => !sendable(r, acceptedBy(undefined)));
      if (refused || unknown.length === 0 || !isRejection(e)) throw e;
      refused = true;
      sources = undefined;
      accepted = acceptedBy(sources);
      queue = [...chunk, ...queue];
      sortOut();
      continue;
    }
    if (response.reset === true) {
      // Andere Datenbank: Der Server hat nichts übernommen – von vorn, alles hoch und alles zurück (nur einmal).
      if (reset || typeof response.database !== "string" || !response.database) throw new SyncResetError();
      reset = true;
      fresh = true;
      since = 0;
      database = response.database;
      sources = readSources(response.sources);
      accepted = acceptedBy(sources);
      queue = recordsFor(state);
      held = [];
      sortOut();
      sent.length = 0;
      received.length = 0;
      continue;
    }
    database = typeof response.database === "string" && response.database ? response.database : null;
    // Was der Server annimmt, sagt jede Antwort neu: Kennt er Wasser, geht es gleich mit; sonst wartet es.
    sources = readSources(response.sources);
    accepted = acceptedBy(sources);
    sortOut();
    sent.push(...chunk);
    received.push(...response.changes.map(normalizeRecord).filter((r): r is DiaryRecord => r !== null));
    if (typeof response.rev === "number" && Number.isInteger(response.rev) && response.rev >= 0) since = response.rev;
    if (typeof response.owner === "string" && response.owner) serverOwner = response.owner;
    if (queue.length === 0 && !response.more) break;
  }
  const complete = queue.length === 0;
  const waiting = held.map((r) => r.id);
  return (current) => {
    const merged = mergeRecords(current, received, { fromServer: true }).state;
    // Hochgeladenes ist erledigt, sofern es seitdem nicht noch einmal geändert wurde.
    const latest = new Map(recordsFor(merged, sent.map((r) => r.id)).map((r) => [r.id, r.updatedAt]));
    const done = new Set(sent.filter((r) => latest.get(r.id) === r.updatedAt).map((r) => r.id));
    const known = new Set([...merged.entries.map((e) => e.id), ...merged.deleted.map((d) => d.id)]);
    // Was dieser Server nicht angenommen hat, bleibt offen – auch nach einem Abgleich von vorn, bei dem es nicht offen war.
    const pending = [...new Set([...merged.pending.filter((id) => !done.has(id)), ...waiting])].filter((id) => known.has(id));
    const mark: DiarySyncMark = { owner: serverOwner, rev: since, at: now().toISOString(), db: database };
    if (sources) mark.sources = sources;
    return {
      ...merged,
      pending,
      // Nicht alles hochgeladen (sehr viele Einträge): beim nächsten Mal mit dem Rest weitermachen.
      sync: complete || !fresh ? mark : current.sync,
    };
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Speicher: ein Schlüssel mit Löschmarken und Abgleich, dazu ein Schlüssel pro Jahr mit den Einträgen in Kurzform.
// ---------------------------------------------------------------------------------------------------------------

/** Was AsyncStorage (in der App) bzw. localStorage (im Browser) bietet. */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const DIARY_KEY = "foodtracker/diary/v1";
const yearKey = (year: string) => `${DIARY_KEY}/${year}`;

interface DiaryMeta {
  version: 1;
  years: string[];
  deleted: DiaryTombstone[];
  pending: string[];
  sync: DiarySyncMark | null;
}

/**
 * Eintrag in Kurzform (etwa halb so lang wie als Objekt); ein Glas Wasser hat am Ende seine Menge in ml, ein Wiegen sein
 * Gewicht in kg (V5.6) – Mahlzeiten haben dort nichts.
 */
type Row = [string, string, string, string, number, number, number, number, string, string] | [string, string, string, string, number, number, number, number, string, string, number];

const round1 = (n: number) => Math.round(n * 10) / 10;
const toRow = (e: DiaryEntry): Row => {
  const row: Row = [
    e.id,
    e.date,
    e.time,
    e.title,
    round1(e.nutrients.kcal),
    round1(e.nutrients.protein),
    round1(e.nutrients.carbs),
    round1(e.nutrients.fat),
    e.source,
    e.updatedAt ?? "",
  ];
  if (e.source === "wasser" && e.water !== undefined) return [...row, e.water];
  if (e.source === "gewicht" && e.weight !== undefined) return [...row, e.weight];
  return row;
};
const fromRow = (row: unknown): DiaryEntry | null => {
  if (!Array.isArray(row)) return null;
  // Das elfte Feld ist die Menge eines Glases bzw. das Gewicht – normalizeEntry nimmt, was zur Quelle passt.
  const [id, date, time, title, kcal, protein, carbs, fat, source, updatedAt, amount] = row as unknown[];
  return normalizeEntry({ id, date, time, title, nutrients: { kcal, protein, carbs, fat }, source, updatedAt, water: amount, weight: amount });
};

/** Alle Schlüssel mit ihrem Inhalt; Jahre ohne Einträge bekommen einen leeren Teil, damit nichts Altes stehen bleibt. */
export function diaryParts(state: DiaryState, knownYears: Iterable<string> = []): Map<string, string> {
  const byYear = new Map<string, Row[]>();
  for (const year of knownYears) byYear.set(year, []);
  for (const entry of state.entries) {
    const year = entry.date.slice(0, 4);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year)!.push(toRow(entry));
  }
  const parts = new Map<string, string>();
  const years = [...byYear.keys()].sort();
  for (const year of years) parts.set(yearKey(year), JSON.stringify(byYear.get(year)));
  const meta: DiaryMeta = { version: 1, years, deleted: state.deleted, pending: state.pending, sync: state.sync };
  parts.set(DIARY_KEY, JSON.stringify(meta));
  return parts;
}

/**
 * Speichert, was sich seit dem letzten Mal geändert hat (`written` merkt sich das Geschriebene). Erst die Jahre, dann
 * der Schlüssel mit der Übersicht. Wirft bei einem Fehler (z. B. Speicher voll) – die App zeigt dann einen Hinweis.
 */
export async function saveDiary(storage: KeyValueStorage, state: DiaryState, written: Map<string, string>): Promise<void> {
  const knownYears = [...written.keys()].filter((k) => k.startsWith(`${DIARY_KEY}/`)).map((k) => k.slice(DIARY_KEY.length + 1));
  const parts = diaryParts(state, knownYears);
  const order = [...parts.keys()].sort((a, b) => (a === DIARY_KEY ? 1 : b === DIARY_KEY ? -1 : a.localeCompare(b)));
  for (const key of order) {
    const value = parts.get(key)!;
    if (written.get(key) === value) continue;
    await storage.setItem(key, value);
    written.set(key, value);
  }
}

/**
 * Abgleich-Marke aus dem Speicher; null, wenn sie unbrauchbar ist. `db` bleibt nur als Text oder null – fehlt sie bzw.
 * ist sie unlesbar, gleicht die App beim nächsten Mal von vorn ab.
 */
export function readSyncMark(raw: unknown): DiarySyncMark | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (typeof m.owner !== "string" || !Number.isInteger(m.rev) || (m.rev as number) < 0) return null;
  const mark: DiarySyncMark = { owner: m.owner, rev: m.rev as number, at: typeof m.at === "string" ? m.at : "" };
  if (typeof m.db === "string" || m.db === null) mark.db = m.db;
  const sources = readSources(m.sources);
  if (sources) mark.sources = sources;
  return mark;
}

export interface LoadedDiary {
  state: DiaryState;
  /** Was gerade im Speicher steht (für `saveDiary`). */
  written: Map<string, string>;
  /** Etwas aus dem alten Speicherort ist dazugekommen: gleich speichern, bevor der alte Zustand überschrieben wird. */
  migrated: boolean;
  /** Unlesbare Teile; ihr Inhalt wurde vorher unter „…/kaputt-<Zeit>“ gesichert. */
  corrupt: string[];
}

/**
 * Lädt das Tagebuch. `legacy`: Einträge vom alten Speicherort (im übrigen Zustand der App); sie kommen dazu, ohne
 * etwas zu überschreiben. Wirft nur, wenn der Speicher selbst nicht lesbar ist – dann darf die App nichts speichern.
 */
export async function loadDiary(storage: KeyValueStorage, legacy: unknown, now = new Date()): Promise<LoadedDiary> {
  const written = new Map<string, string>();
  const corrupt: string[] = [];
  const backup = async (key: string, raw: string) => {
    corrupt.push(key);
    await storage.setItem(`${key}/kaputt-${now.getTime()}`, raw).catch(() => {});
  };
  let meta: Partial<DiaryMeta> = {};
  const rawMeta = await storage.getItem(DIARY_KEY);
  if (rawMeta !== null) {
    try {
      meta = JSON.parse(rawMeta) as DiaryMeta;
      written.set(DIARY_KEY, rawMeta);
    } catch {
      await backup(DIARY_KEY, rawMeta);
    }
  }
  // Auch das laufende und das letzte Jahr ansehen – falls zuletzt nur der Teil eines Jahres gespeichert wurde. Ist die
  // Übersicht kaputt, alle Jahre seit 2020 (vorher gab es FoodTracker nicht).
  const thisYear = now.getFullYear();
  const probe = rawMeta !== null && corrupt.length > 0 ? Array.from({ length: thisYear - 2019 + 1 }, (_, i) => String(2020 + i)) : [String(thisYear - 1), String(thisYear)];
  const years = [...new Set([...(Array.isArray(meta.years) ? meta.years.filter((y) => /^\d{4}$/.test(y)) : []), ...probe])].sort();
  const entries = new Map<string, DiaryEntry>();
  for (const year of years) {
    const raw = await storage.getItem(yearKey(year));
    if (raw === null) continue;
    try {
      const rows = JSON.parse(raw) as unknown;
      if (!Array.isArray(rows)) throw new Error("keine Liste");
      for (const row of rows) {
        const entry = fromRow(row);
        if (entry) entries.set(entry.id, entry);
      }
      written.set(yearKey(year), raw);
    } catch {
      await backup(yearKey(year), raw);
    }
  }
  const deleted = (Array.isArray(meta.deleted) ? meta.deleted : []).flatMap((d): DiaryTombstone[] => {
    const deletedAt = isoTime((d as DiaryTombstone)?.deletedAt);
    return typeof d?.id === "string" && deletedAt ? [{ id: d.id, deletedAt }] : [];
  });
  const sync = readSyncMark(meta.sync);
  let state: DiaryState = {
    entries: [...entries.values()].sort(byDateTime),
    deleted,
    pending: Array.isArray(meta.pending) ? meta.pending.filter((p): p is string => typeof p === "string") : [],
    sync,
  };
  // Alter Speicherort: Einträge übernehmen, die hier noch fehlen (bzw. neuer sind) – nie etwas löschen.
  const old = (Array.isArray(legacy) ? legacy : []).map(normalizeEntry).filter((e): e is DiaryEntry => e !== null);
  const merged = mergeRecords(state, old.map((entry) => ({ id: entry.id, updatedAt: entry.updatedAt!, entry })), { fromServer: false });
  state = merged.state;
  return { state, written, migrated: merged.added + merged.updated > 0, corrupt };
}
