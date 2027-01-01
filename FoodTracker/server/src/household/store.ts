import { createHash, randomInt, randomUUID } from "node:crypto";
import type { Db, Queryable } from "../storage/db.js";

// Haushalt teilen (Backlog V5.8; Tabellen aus Migration 11). Ein Konto legt einen Haushalt an und ist dessen Verwaltung
// („owner“); weitere Konten kommen mit einem Einladungscode dazu („member“). Ein Konto ist höchstens in einem Haushalt.
// Rechte: Alle Mitglieder sehen, wer dazugehört (Anzeigename, Rolle, seit wann – keine E-Mail-Adressen), und können gehen.
// Nur die Verwaltung lädt ein, sieht und zieht offene Einladungen zurück, entfernt Mitglieder und übergibt die Verwaltung.
// Geht die Verwaltung, übernimmt das Mitglied, das am längsten dabei ist; geht das letzte Mitglied, ist der Haushalt weg.
// Einladungscodes: 10 Zeichen ohne I, O, 0 und 1 (rund 50 Bit Zufall), gezeigt als „ABCDE-FGHJK“, nur einmal – der
// Server speichert nur die SHA-256-Prüfsumme. 7 Tage gültig, einmal verwendbar, höchstens 5 offen je Haushalt; das
// Durchprobieren bremst app.ts je Konto und Adresse. Was Mitglieder teilen (Plan mit Einkaufsliste, Vorrat, „Zusätzlich“),
// liegt über den Abgleich beim Haushalt (V5.8 Teil 2, sync/userData.ts). Was beim Anlegen, Beitreten, Entfernen und
// Gehen mit diesen Daten geschieht, erledigt HouseholdData (sync/household.ts) in derselben Transaktion wie die
// Mitgliedschaft: Beides wechselt nur zusammen.

export const HOUSEHOLD_MAX_MEMBERS = 10;
export const HOUSEHOLD_MAX_INVITES = 5;
export const INVITE_DAYS = 7;
const DAY_MS = 86_400_000;
/** Zeichen der Codes: ohne I, O, 0 und 1, damit beim Abtippen nichts zu verwechseln ist. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;
const CODE = /^[A-HJ-NP-Z2-9]{10}$/;

export type HouseholdRole = "owner" | "member";
/**
 * Was beim Beitreten mit den eigenen Planungsdaten geschieht (Plan, Einkaufsliste, Vorrat): „bring“ nimmt sie in den
 * Haushalt mit (zusammengeführt: der neuere Plan gilt, Vorrat kommt dazu – sync/household.ts), „replace“ ersetzt sie
 * durch die des Haushalts. Beim Konto bleiben sie so oder so nicht liegen.
 */
export const JOIN_MODES = ["bring", "replace"] as const;
export type JoinMode = (typeof JOIN_MODES)[number];

export interface HouseholdMember {
  id: string;
  name: string;
  role: HouseholdRole;
  joinedAt: string;
}

export interface HouseholdInvite {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export interface Household {
  id: string;
  createdAt: string;
  /** Rolle des Kontos, das fragt. */
  role: HouseholdRole;
  /** Wer am längsten dabei ist, zuerst. */
  members: HouseholdMember[];
  /** Offene Einladungen, älteste zuerst – nur für die Verwaltung. */
  invites?: HouseholdInvite[];
}

export type HouseholdErrorCode = "exists" | "not_found" | "invalid_code" | "full" | "invites_full" | "forbidden" | "member_not_found";

/** app.ts antwortet mit `household_<code>`. */
export class HouseholdError extends Error {
  constructor(readonly code: HouseholdErrorCode) {
    super(code);
  }
}

/** Einladungscode so, wie er gespeichert wird (ohne Bindestrich, in Großbuchstaben); null, wenn es keiner sein kann. */
export function normalizeInviteCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]+/g, "");
  return CODE.test(code) ? code : null;
}

const formatCode = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`;
const hash = (code: string) => createHash("sha256").update(code).digest("hex");

function newCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

interface MemberRow {
  user_id: string;
  household_id: string;
  role: string;
  joined_at: string;
}

const toRole = (role: string): HouseholdRole => (role === "owner" ? "owner" : "member");

const membership = (q: Queryable, userId: string) =>
  q.get<MemberRow>("SELECT user_id, household_id, role, joined_at FROM household_members WHERE user_id = ?", [userId]);

/**
 * Sperrt den Haushalt bis zum Ende der Transaktion (bei Postgres warten andere, die ihn ändern wollen; SQLite schreibt
 * ohnehin nur in einer Transaktion gleichzeitig) – z. B. damit zwei, die gleichzeitig beitreten, nicht beide den letzten
 * Platz bekommen.
 */
const lock = (q: Queryable, householdId: string) => q.run("UPDATE households SET created_at = created_at WHERE id = ?", [householdId]);

async function countOf(q: Queryable, sql: string, params: (string | number)[]): Promise<number> {
  return Number((await q.get<{ n: number | string }>(sql, params))?.n ?? 0);
}

/**
 * Was mit den geteilten Daten geschieht, wenn sich die Mitgliedschaft ändert (V5.8 Teil 2, sync/household.ts) – jeweils
 * in der Transaktion des Haushalts, nach der Änderung der Mitgliedschaft. Wirft es, bleibt alles, wie es war.
 */
export interface HouseholdData {
  /** Neuer Haushalt: Die Planungsdaten des Kontos kommen hinein; `at`: jetzt (ISO). */
  created(tx: Queryable, userId: string, householdId: string, at: string): Promise<void>;
  /** Beigetreten: mitnehmen oder ersetzen (JoinMode); `at`: jetzt (ISO), wie beim neuen Mitglied. */
  joined(tx: Queryable, userId: string, householdId: string, mode: JoinMode, at: string): Promise<void>;
  /**
   * Gegangen bzw. entfernt: mit `copy` bekommt das Konto eine Kopie des Stands (nicht beim Widerruf der Einwilligung und
   * nicht beim Löschen des Kontos); `last`: Es war das letzte Mitglied, der Haushalt ist weg – seine Daten auch.
   */
  left(tx: Queryable, userId: string, householdId: string, options: { copy: boolean; last: boolean }): Promise<void>;
}

/** Nur die Mitgliedschaft, ohne geteilte Daten (z. B. in Tests). */
const NO_SHARED_DATA: HouseholdData = {
  created: async () => undefined,
  joined: async () => undefined,
  left: async () => undefined,
};

export class HouseholdStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now,
    private readonly data: HouseholdData = NO_SHARED_DATA,
  ) {}

  /** ID des Haushalts, in dem das Konto ist – null ohne (beim Abgleich: wohin Plan, Vorrat und „Zusätzlich“ gehören). */
  async idOf(userId: string): Promise<string | null> {
    return (await membership(this.db, userId))?.household_id ?? null;
  }

  /** Der Haushalt des Kontos – für die Verwaltung mit den offenen Einladungen; null ohne Haushalt. */
  of(userId: string): Promise<Household | null> {
    return this.read(this.db, userId);
  }

  /** Neuer Haushalt mit dem Konto als Verwaltung. */
  create(userId: string): Promise<Household> {
    return this.db.transaction(async (tx) => {
      if (await membership(tx, userId)) throw new HouseholdError("exists");
      const id = randomUUID();
      const now = this.iso();
      await tx.run("INSERT INTO households (id, created_at) VALUES (?, ?)", [id, now]);
      // Zweimal gleichzeitig angelegt: Die zweite Mitgliedschaft gibt es dann schon, ihr Haushalt fällt mit weg.
      const added = await tx.run("INSERT INTO household_members (user_id, household_id, role, joined_at) VALUES (?, ?, 'owner', ?) ON CONFLICT DO NOTHING", [
        userId,
        id,
        now,
      ]);
      if (added === 0) throw new HouseholdError("exists");
      await this.data.created(tx, userId, id, now);
      return (await this.read(tx, userId))!;
    });
  }

  /** Neue Einladung (nur die Verwaltung); der Code steht nur in dieser Antwort. */
  invite(userId: string): Promise<{ code: string; invite: HouseholdInvite }> {
    return this.db.transaction(async (tx) => {
      const mine = await this.owner(tx, userId);
      const now = this.iso();
      await tx.run("DELETE FROM household_invites WHERE household_id = ? AND expires_at <= ?", [mine.household_id, now]);
      const open = await countOf(tx, "SELECT COUNT(*) AS n FROM household_invites WHERE household_id = ?", [mine.household_id]);
      if (open >= HOUSEHOLD_MAX_INVITES) throw new HouseholdError("invites_full");
      const invite: HouseholdInvite = { id: randomUUID(), createdAt: now, expiresAt: this.iso(INVITE_DAYS * DAY_MS) };
      // Derselbe Code schon vergeben (bei rund 50 Bit Zufall kaum denkbar): ein neuer.
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = newCode();
        const added = await tx.run(
          "INSERT INTO household_invites (id, household_id, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
          [invite.id, mine.household_id, hash(code), invite.createdAt, invite.expiresAt],
        );
        if (added > 0) return { code: formatCode(code), invite };
      }
      throw new Error("Kein freier Einladungscode");
    });
  }

  /** Einladung zurückziehen (nur die Verwaltung); eine unbekannte bzw. schon benutzte ändert nichts. */
  async revokeInvite(userId: string, inviteId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const mine = await this.owner(tx, userId);
      await tx.run("DELETE FROM household_invites WHERE id = ? AND household_id = ?", [inviteId, mine.household_id]);
    });
  }

  /**
   * Mit einem Einladungscode beitreten; `mode`: die eigenen Planungsdaten mitnehmen oder ersetzen (JoinMode). Die
   * Einladung ist danach verbraucht – außer das Beitreten scheitert (schon in einem Haushalt, Haushalt voll, zu viele
   * Einträge zusammen: SyncFullError): Dann bleibt alles, wie es war, und der Code gilt weiter. Was an der Mitgliedschaft
   * scheitern kann, wird vor dem ersten Schreiben geprüft; sonst hilft das Zurückrollen der Transaktion.
   */
  join(userId: string, input: string, mode: JoinMode = "replace"): Promise<Household> {
    const code = normalizeInviteCode(input);
    if (!code) return Promise.reject(new HouseholdError("invalid_code"));
    return this.db.transaction(async (tx) => {
      const now = this.iso();
      const invite = await tx.get<{ id: string; household_id: string }>("SELECT id, household_id FROM household_invites WHERE code_hash = ? AND expires_at > ?", [
        hash(code),
        now,
      ]);
      if (!invite) throw new HouseholdError("invalid_code");
      if (await membership(tx, userId)) throw new HouseholdError("exists");
      await lock(tx, invite.household_id);
      const members = await countOf(tx, "SELECT COUNT(*) AS n FROM household_members WHERE household_id = ?", [invite.household_id]);
      if (members >= HOUSEHOLD_MAX_MEMBERS) throw new HouseholdError("full");
      // Einmal verwendbar: Wer gleichzeitig mit demselben Code kommt, findet die Einladung danach nicht mehr.
      if ((await tx.run("DELETE FROM household_invites WHERE id = ?", [invite.id])) === 0) throw new HouseholdError("invalid_code");
      const added = await tx.run("INSERT INTO household_members (user_id, household_id, role, joined_at) VALUES (?, ?, 'member', ?) ON CONFLICT DO NOTHING", [
        userId,
        invite.household_id,
        now,
      ]);
      if (added === 0) throw new HouseholdError("exists");
      await this.data.joined(tx, userId, invite.household_id, mode, now);
      return (await this.read(tx, userId))!;
    });
  }

  /**
   * Ein anderes Mitglied entfernen (nur die Verwaltung; sich selbst nicht – dafür gibt es `leave`). Alle offenen
   * Einladungen des Haushalts gelten danach nicht mehr: Wer entfernt wurde, kennt vielleicht einen Code (aus der Zeit
   * als Verwaltung oder aus dem Familienchat) und käme sonst gleich wieder herein. Wer entfernt wird, bekommt eine Kopie
   * des Stands ins Konto.
   */
  async remove(userId: string, memberId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const mine = await this.owner(tx, userId);
      if (memberId === userId) throw new HouseholdError("member_not_found");
      const removed = await tx.run("DELETE FROM household_members WHERE user_id = ? AND household_id = ?", [memberId, mine.household_id]);
      if (removed === 0) throw new HouseholdError("member_not_found");
      await tx.run("DELETE FROM household_invites WHERE household_id = ?", [mine.household_id]);
      await this.data.left(tx, memberId, mine.household_id, { copy: true, last: false });
    });
  }

  /** Die Verwaltung an ein anderes Mitglied übergeben; das Konto, das übergibt, ist danach Mitglied. */
  async handOver(userId: string, memberId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const mine = await this.owner(tx, userId);
      const target = memberId === userId ? undefined : await membership(tx, memberId);
      if (target?.household_id !== mine.household_id) throw new HouseholdError("member_not_found");
      await tx.run("UPDATE household_members SET role = 'member' WHERE user_id = ?", [userId]);
      await tx.run("UPDATE household_members SET role = 'owner' WHERE user_id = ?", [memberId]);
    });
  }

  /**
   * Den Haushalt verlassen – auch beim Löschen des Kontos und beim Widerruf der Einwilligung in den Abgleich (app.ts).
   * Geht die Verwaltung, übernimmt das Mitglied, das am längsten dabei ist; geht das letzte, ist der Haushalt samt
   * Einladungen und geteilten Daten weg (`deleted`). `copy`: Das Konto bekommt eine Kopie des Stands – nur wenn jemand
   * selbst geht, nicht beim Widerruf und nicht beim Löschen des Kontos (daher ohne Angabe nicht). Ohne Haushalt null.
   */
  leave(userId: string, options: { copy?: boolean } = {}): Promise<{ householdId: string; deleted: boolean } | null> {
    return this.db.transaction(async (tx) => {
      const mine = await this.locked(tx, userId);
      if (!mine) return null;
      const householdId = mine.household_id;
      await tx.run("DELETE FROM household_members WHERE user_id = ?", [userId]);
      const rest = await tx.all<{ user_id: string; role: string }>("SELECT user_id, role FROM household_members WHERE household_id = ? ORDER BY joined_at, user_id", [
        householdId,
      ]);
      await this.data.left(tx, userId, householdId, { copy: options.copy === true, last: rest.length === 0 });
      if (rest.length === 0) {
        await tx.run("DELETE FROM household_invites WHERE household_id = ?", [householdId]);
        await tx.run("DELETE FROM households WHERE id = ?", [householdId]);
        return { householdId, deleted: true };
      }
      if (!rest.some((m) => m.role === "owner")) await tx.run("UPDATE household_members SET role = 'owner' WHERE user_id = ?", [rest[0]!.user_id]);
      return { householdId, deleted: false };
    });
  }

  /** Für „Meine Daten exportieren“: die eigene Mitgliedschaft und wie viele dazugehören (ohne die anderen Konten). */
  async exportFor(userId: string): Promise<{ id: string; createdAt: string; role: HouseholdRole; joinedAt: string; members: number } | null> {
    const mine = await membership(this.db, userId);
    if (!mine) return null;
    const home = await this.db.get<{ created_at: string }>("SELECT created_at FROM households WHERE id = ?", [mine.household_id]);
    if (!home) return null;
    const members = await countOf(this.db, "SELECT COUNT(*) AS n FROM household_members WHERE household_id = ?", [mine.household_id]);
    return { id: mine.household_id, createdAt: home.created_at, role: toRole(mine.role), joinedAt: mine.joined_at, members };
  }

  private iso(offsetMs = 0): string {
    return new Date(this.now() + offsetMs).toISOString();
  }

  /**
   * Mitgliedschaft mit gesperrtem Haushalt: erst nachsehen, dann sperren, dann noch einmal nachsehen – was bis zur Sperre
   * geschah (gegangen, Verwaltung übergeben), gilt. Ohne Haushalt undefined.
   */
  private async locked(tx: Queryable, userId: string): Promise<MemberRow | undefined> {
    const first = await membership(tx, userId);
    if (!first) return undefined;
    await lock(tx, first.household_id);
    const now = await membership(tx, userId);
    return now?.household_id === first.household_id ? now : undefined;
  }

  /** Die eigene Mitgliedschaft als Verwaltung (Haushalt gesperrt) – sonst not_found bzw. forbidden. */
  private async owner(tx: Queryable, userId: string): Promise<MemberRow> {
    const mine = await this.locked(tx, userId);
    if (!mine) throw new HouseholdError("not_found");
    if (mine.role !== "owner") throw new HouseholdError("forbidden");
    return mine;
  }

  private async read(q: Queryable, userId: string): Promise<Household | null> {
    const mine = await membership(q, userId);
    if (!mine) return null;
    const home = await q.get<{ id: string; created_at: string }>("SELECT id, created_at FROM households WHERE id = ?", [mine.household_id]);
    if (!home) return null;
    const rows = await q.all<MemberRow & { name: string }>(
      `SELECT m.user_id, m.household_id, m.role, m.joined_at, u.name FROM household_members m JOIN users u ON u.id = m.user_id
       WHERE m.household_id = ? ORDER BY m.joined_at, m.user_id`,
      [home.id],
    );
    const household: Household = {
      id: home.id,
      createdAt: home.created_at,
      role: toRole(mine.role),
      members: rows.map((r) => ({ id: r.user_id, name: r.name, role: toRole(r.role), joinedAt: r.joined_at })),
    };
    if (household.role === "owner") {
      const invites = await q.all<{ id: string; created_at: string; expires_at: string }>(
        "SELECT id, created_at, expires_at FROM household_invites WHERE household_id = ? AND expires_at > ? ORDER BY created_at, id",
        [home.id, this.iso()],
      );
      household.invites = invites.map((r) => ({ id: r.id, createdAt: r.created_at, expiresAt: r.expires_at }));
    }
    return household;
  }
}
