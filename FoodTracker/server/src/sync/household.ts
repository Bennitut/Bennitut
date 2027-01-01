import type { HouseholdData, JoinMode } from "../household/store.js";
import type { Queryable } from "../storage/db.js";
import { allRecords, clearRecords, copyRecords, lockRecords, putRecords, removeRecords, type SyncRecord } from "../storage/sync.js";
import { MAX_EXTRA_RECIPES, SHARED_KINDS, USER_DATA, householdOwner } from "./userData.js";

// Haushalt teilen, Teil 2 (Backlog V5.8): was mit Plan (samt Häkchen der Einkaufsliste), Vorrat und den Zeilen
// „Zusätzlich“ geschieht, wenn sich die Mitgliedschaft ändert – in der Transaktion des Haushalts (household/store.ts),
// damit Mitgliedschaft und Daten nur zusammen wechseln. Die Geräte merken den Wechsel am Besitzer, den ihnen der Abgleich
// nennt (sync/userData.ts, `owners`), und gleichen diese Arten dann von vorn ab.
//  - Anlegen und Beitreten mit „bring“: Die Daten des Kontos kommen in den Haushalt (bringAlong). Löschmarken bleiben
//    zurück – was man selbst gelöscht hat, betrifft nur die eigenen Daten. Der Plan: Der neuere gilt samt seinen Häkchen;
//    Häkchen des abgelösten bekommen eine Löschmarke (die App behielte sie sonst, wenn beide Pläne am selben Tag
//    beginnen). Derselbe Vorratsposten (Zutat und Tag) auf beiden Seiten sind zwei Packungen: Die Mengen zählen
//    zusammen. Dieselbe Zeile „Zusätzlich“: je Rezept die größere Menge, abgehakt nur, wenn beide es waren – es soll
//    nichts beim Einkaufen fehlen. Was dabei auf einen Eintrag des Haushalts trifft (auch eine Löschmarke), bekommt den
//    Zeitpunkt des Beitretens, damit alle Geräte des Haushalts es übernehmen; Neues behält seinen. Genau derselbe Eintrag
//    (gleicher Zeitpunkt und Inhalt, etwa die unveränderte Kopie vom Gehen) zählt nur einmal – hat man ihn seit dem
//    Gehen geändert, lässt sich das nicht mehr unterscheiden, und der Vorrat zählt ihn dazu.
//  - Beitreten mit „replace“: Der Haushalt bleibt, wie er ist.
//  - Beim Konto bleibt nach dem Anlegen bzw. Beitreten nichts davon liegen: Mitgenommenes steht im Haushalt, Ersetztes
//    wollte man nicht mehr – und der Datenexport zeigt keinen alten Stand neben dem gemeinsamen. Früheres beim Konto
//    verliert dabei seine Revisionen (Grenze wie beim Widerruf, storage/sync.ts): Ein Gerät, das noch einen Stand von vor
//    dem Beitreten kennt, gleicht von vorn ab, statt Altes zurückzubringen.
//  - Gehen und Entfernen: Das Konto bekommt eine Kopie des Stands (ohne Löschmarken), der Haushalt behält seinen. Beim
//    Widerruf der Einwilligung und beim Löschen des Kontos keine Kopie. Was jemand beigetragen hat, bleibt beim Haushalt.
//  - Das letzte Mitglied geht: Die Daten des Haushalts sind weg.

const account = (userId: string) => `user:${userId}`;
const live = (records: readonly SyncRecord[]) => records.filter((r) => r.data !== null);
const byId = (records: readonly SyncRecord[]) => new Map(records.map((r) => [r.id, r]));
const latest = (...times: string[]) => times.reduce((a, b) => (b > a ? b : a));
/** Derselbe Eintrag auf beiden Seiten – etwa die unveränderte Kopie vom Gehen, wenn man wieder beitritt. */
const same = (a: SyncRecord, b: SyncRecord | undefined) => b !== undefined && a.updatedAt === b.updatedAt && JSON.stringify(a.data) === JSON.stringify(b.data);

/** Mitgebrachter Eintrag mit neuem Inhalt; trifft er auf einen des Haushalts, ist er so neu wie das Beitreten. */
function arriving(record: SyncRecord, data: unknown, there: SyncRecord | undefined, at: string): SyncRecord {
  return { id: record.id, updatedAt: there ? latest(at, record.updatedAt, there.updatedAt) : record.updatedAt, data };
}

/** Der neuere Plan gilt samt Häkchen; die des abgelösten Plans im Haushalt bekommen eine Löschmarke. */
function bringPlan(mine: readonly SyncRecord[], theirs: readonly SyncRecord[], at: string): SyncRecord[] {
  const myPlan = mine.find((r) => r.id === "plan" && r.data !== null);
  const theirPlan = theirs.find((r) => r.id === "plan");
  if (!myPlan || (theirPlan?.data != null && theirPlan.updatedAt >= myPlan.updatedAt)) return [];
  const there = byId(theirs);
  const brought = live(mine).map((r) => arriving(r, r.data, there.get(r.id), at));
  const kept = new Set(brought.map((r) => r.id));
  const outdated = live(theirs).filter((r) => !kept.has(r.id)).map((r): SyncRecord => ({ id: r.id, updatedAt: latest(at, r.updatedAt), data: null }));
  return [...brought, ...outdated];
}

type Post = { amount: number } & Record<string, unknown>;
/** Höchstens so viel je Vorratsposten (wie beim Abgleich, sync/userData.ts). */
const MAX_AMOUNT = 1_000_000;

/** Vorratsposten dazu; derselbe Posten auf beiden Seiten: die Mengen zusammen. */
function bringPantry(mine: readonly SyncRecord[], theirs: readonly SyncRecord[], at: string): SyncRecord[] {
  const there = byId(theirs);
  return live(mine).filter((r) => !same(r, there.get(r.id))).map((r) => {
    const other = there.get(r.id);
    const own = r.data as Post;
    const data = other?.data ? { ...(other.data as Post), amount: Math.min(MAX_AMOUNT, own.amount + (other.data as Post).amount) } : own;
    return arriving(r, data, other, at);
  });
}

type Extra = { needs: Record<string, number>; checked: boolean; addedAt: string } & Record<string, unknown>;

/** Dieselbe Zeile „Zusätzlich“: je Rezept die größere Menge, abgehakt nur, wenn beide es waren, am früheren Platz. */
function mergeExtra(own: Extra, other: Extra): Extra {
  const needs = { ...other.needs };
  for (const [recipe, amount] of Object.entries(own.needs)) {
    if (recipe in needs) needs[recipe] = Math.max(needs[recipe]!, amount);
    else if (Object.keys(needs).length < MAX_EXTRA_RECIPES) needs[recipe] = amount;
  }
  // Zeilen von vor dem Abgleich haben keinen Zeitpunkt („“) – dann zählt der andere.
  const addedAt = !own.addedAt || (other.addedAt && other.addedAt <= own.addedAt) ? other.addedAt : own.addedAt;
  return { ...other, needs, checked: own.checked && other.checked, addedAt };
}

function bringExtras(mine: readonly SyncRecord[], theirs: readonly SyncRecord[], at: string): SyncRecord[] {
  const there = byId(theirs);
  return live(mine).filter((r) => !same(r, there.get(r.id))).map((r) => {
    const other = there.get(r.id);
    return arriving(r, other?.data ? mergeExtra(r.data as Extra, other.data as Extra) : r.data, other, at);
  });
}

const MERGE = { plan: bringPlan, pantry: bringPantry, extras: bringExtras } as const;

/** Das Konto bringt seine Planungsdaten in den Haushalt (SyncFullError, wenn es dort zu viele würden). */
async function bringAlong(tx: Queryable, userId: string, householdId: string, at: string) {
  const home = householdOwner(householdId);
  for (const name of SHARED_KINDS) {
    // Erst sperren, dann lesen – zuerst das Konto, dann den Haushalt (wie storage/sync.ts, transferRecords): Was ein
    // gleichzeitiger Abgleich schreibt, kommt davor oder danach, aber nicht dazwischen.
    await lockRecords(tx, account(userId), name);
    const mine = await allRecords(tx, account(userId), name);
    if (mine.length === 0) continue;
    await lockRecords(tx, home, name);
    await putRecords(tx, USER_DATA[name], home, MERGE[name](mine, await allRecords(tx, home, name), at));
  }
}

/** Die Planungsdaten des Kontos sind nicht mehr seine: weg, mit Grenze für ältere Stände der Geräte. */
async function clearAccount(tx: Queryable, userId: string) {
  for (const name of SHARED_KINDS) await clearRecords(tx, account(userId), name);
}

export const sharedPlanning: HouseholdData = {
  async created(tx: Queryable, userId: string, householdId: string, at: string) {
    await bringAlong(tx, userId, householdId, at);
    await clearAccount(tx, userId);
  },

  async joined(tx: Queryable, userId: string, householdId: string, mode: JoinMode, at: string) {
    if (mode === "bring") await bringAlong(tx, userId, householdId, at);
    await clearAccount(tx, userId);
  },

  async left(tx: Queryable, userId: string, householdId: string, { copy, last }: { copy: boolean; last: boolean }) {
    const home = householdOwner(householdId);
    if (copy) for (const name of SHARED_KINDS) await copyRecords(tx, USER_DATA[name], home, account(userId));
    if (last) await removeRecords(tx, home);
  },
};
