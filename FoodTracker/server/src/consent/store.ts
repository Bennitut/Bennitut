import { batches, type Db, type Queryable } from "../storage/db.js";

// Einwilligungen nachweisen (Backlog V0.2, Aufgabe 18 b; Art. 7 Abs. 1 DSGVO): Beruht eine Verarbeitung auf einer
// Einwilligung, muss der Verantwortliche sie belegen können – und auch den Widerruf. Der Server speichert dafür je
// Besitzer (Konto „user:<id>“, ohne Konto „device:<Geräte-Kennung>“) und Art jedes Zustimmen und jeden Widerruf mit der
// Fassung des Texts, dem zugestimmt wurde, und dem Zeitpunkt – keine Inhalte, keine IP-Adressen (Tabelle
// consent_events, Migration 8). Es gilt das neueste Ereignis je Art. Die Arten (Datenschutzerklärung Teil B):
//  - diary: Sicherung des Tagebuchs auf dem Server (B5) – mit und ohne Konto.
//  - sync:  Abgleich von Fragebogen (mit Unverträglichkeiten und Körperdaten), Plan, Vorrat, Rezepten und Fotos mit dem
//           Konto (B6) – nur mit Konto.
//  - ai:    KI-Funktionen (B3) – die App fragt auf dem Gerät (app/src/lib/aiConsent.ts) und nennt die Fassung bei jeder
//           KI-Anfrage (ai/consent.ts); hier steht sie zum Nachweis.
//  - directory: Eintrag im Nutzerverzeichnis (B2) – nur mit Konto. /api/users zeigt nur Konten, für die sie gilt; ein
//           Widerruf nimmt das Konto sofort heraus.
// Was ein Widerruf außerdem auslöst (die Sicherung bzw. den Abgleich auf dem Server löschen), macht app.ts.

export const CONSENT_KINDS = ["diary", "sync", "ai", "directory"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];
export type ConsentAction = "given" | "withdrawn";
/** Arten, die es nur mit Konto gibt – ohne Konto antwortet der Server mit 401. */
export const ACCOUNT_ONLY_CONSENTS: readonly ConsentKind[] = ["sync", "directory"];

/** Ein Zustimmen oder ein Widerruf. Beim Widerruf ist `version` die Fassung, der bis dahin zugestimmt war. */
export interface ConsentEvent {
  kind: ConsentKind;
  action: ConsentAction;
  version: number;
  /** ISO-Zeitpunkt mit Millisekunden – je Besitzer und Art streng steigend. */
  at: string;
}

/** Was je Art gilt: das neueste Ereignis. Fehlt eine Art, gab es dazu nie eine Einwilligung. */
export type ConsentState = Partial<Record<ConsentKind, ConsentEvent>>;

/** So viele Ereignisse je Besitzer und Art bleiben höchstens (die neuesten) – gegen endloses Ein- und Ausschalten. */
export const MAX_CONSENT_EVENTS = 50;

interface EventRow {
  kind: string;
  action: string;
  version: number | string;
  at: string;
}
const toEvent = (r: EventRow): ConsentEvent => ({ kind: r.kind as ConsentKind, action: r.action as ConsentAction, version: Number(r.version), at: r.at });

async function latest(tx: Queryable, owner: string, kind: ConsentKind): Promise<ConsentEvent | undefined> {
  const row = await tx.get<EventRow>("SELECT kind, action, version, at FROM consent_events WHERE owner = ? AND kind = ? ORDER BY at DESC LIMIT 1", [owner, kind]);
  return row ? toEvent(row) : undefined;
}

/** Nur die neuesten `max` Ereignisse dieser Art behalten. */
async function trim(tx: Queryable, owner: string, kind: string, max: number): Promise<void> {
  const oldestKept = await tx.get<{ at: string }>("SELECT at FROM consent_events WHERE owner = ? AND kind = ? ORDER BY at DESC LIMIT 1 OFFSET ?", [owner, kind, max - 1]);
  if (oldestKept) await tx.run("DELETE FROM consent_events WHERE owner = ? AND kind = ? AND at < ?", [owner, kind, oldestKept.at]);
}

export class ConsentStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now,
    private readonly maxEvents = MAX_CONSENT_EVENTS,
  ) {}

  /** Alle Ereignisse eines Besitzers, älteste zuerst – für „Meine Daten exportieren“. */
  async history(owner: string): Promise<ConsentEvent[]> {
    return (await this.db.all<EventRow>("SELECT kind, action, version, at FROM consent_events WHERE owner = ? ORDER BY at, kind", [owner])).map(toEvent);
  }

  /** Was je Art gilt. */
  async current(owner: string): Promise<ConsentState> {
    const state: ConsentState = {};
    for (const event of await this.history(owner)) state[event.kind] = event;
    return state;
  }

  /** Alle Besitzer, für die eine Einwilligung der Art `kind` gilt (ihr neuestes Ereignis ist ein Zustimmen). */
  async consenting(kind: ConsentKind): Promise<Set<string>> {
    // Je Besitzer sind die Zeitpunkte streng steigend – die letzte Zeile eines Besitzers ist sein neuestes Ereignis.
    const rows = await this.db.all<{ owner: string; action: string }>("SELECT owner, action FROM consent_events WHERE kind = ? ORDER BY at", [kind]);
    const latestAction = new Map(rows.map((r) => [r.owner, r.action] as const));
    return new Set([...latestAction].filter(([, action]) => action === "given").map(([owner]) => owner));
  }

  /**
   * Zustimmung zur Fassung `version`. Gilt schon eine Zustimmung zu dieser oder einer neueren Fassung, ändert sich
   * nichts (`changed: false`) – so schreibt eine App, die bei jedem Start nachfragt, nicht jedes Mal ein Ereignis.
   */
  give(owner: string, kind: ConsentKind, version: number): Promise<{ changed: boolean; consent: ConsentEvent }> {
    return this.db.transaction(async (tx) => {
      const before = await latest(tx, owner, kind);
      if (before?.action === "given" && before.version >= version) return { changed: false, consent: before };
      return { changed: true, consent: await this.append(tx, owner, kind, "given", version, before) };
    });
  }

  /** Widerruf. Ohne geltende Zustimmung ändert sich nichts (`consent` ist dann der letzte Widerruf bzw. null). */
  withdraw(owner: string, kind: ConsentKind): Promise<{ changed: boolean; consent: ConsentEvent | null }> {
    return this.db.transaction(async (tx) => {
      const before = await latest(tx, owner, kind);
      if (before?.action !== "given") return { changed: false, consent: before ?? null };
      return { changed: true, consent: await this.append(tx, owner, kind, "withdrawn", before.version, before) };
    });
  }

  /**
   * Nach der Anmeldung: Die Einwilligungen des Geräts (`from`, „device:<id>“) gehören danach dem Konto (`to`) – wie die
   * Sicherung des Tagebuchs, die dabei mitkommt. Beide Verläufe bleiben; je Art gilt das neueste Ereignis, ein späterer
   * Widerruf im Konto also auch gegen eine frühere Zustimmung auf dem Gerät. Danach hat `from` keine mehr.
   */
  async transfer(from: string, to: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const rows = await tx.all<EventRow>("SELECT kind, action, version, at FROM consent_events WHERE owner = ?", [from]);
      for (const batch of batches(rows)) {
        await tx.run(
          `INSERT INTO consent_events (owner, kind, at, action, version) VALUES ${batch.map(() => "(?, ?, ?, ?, ?)").join(", ")} ON CONFLICT (owner, kind, at) DO NOTHING`,
          batch.flatMap((r) => [to, r.kind, r.at, r.action, Number(r.version)]),
        );
      }
      await tx.run("DELETE FROM consent_events WHERE owner = ?", [from]);
      for (const kind of new Set(rows.map((r) => r.kind))) await trim(tx, to, kind, this.maxEvents);
    });
  }

  /**
   * Was nach `transfer(from, to)` im Konto gälte, ohne etwas zu ändern: je Art das neueste Ereignis aus beiden (bei
   * gleichem Zeitpunkt das von `to`, wie beim Übernehmen). Die Anmeldung entscheidet damit, ob die Sicherung des
   * Tagebuchs mitkommt, bevor sie etwas verschiebt.
   */
  async merged(from: string, to: string): Promise<ConsentState> {
    const state = await this.current(to);
    for (const event of Object.values(await this.current(from))) {
      const theirs = state[event.kind];
      if (!theirs || event.at > theirs.at) state[event.kind] = event;
    }
    return state;
  }

  /**
   * Führt `run` nur aus, wenn für `owner` eine Einwilligung der Art `kind` gilt (gleich welcher Fassung – welche
   * Fassung sie braucht, weiß die App; `run` bekommt die geltende, etwa fürs Gewicht im Tagebuch). Danach ein zweiter
   * Blick: Kam währenddessen ein Widerruf (etwa von einem anderen
   * Gerät des Kontos), hat der gelöscht, was es gab – `run` kann danach aber noch geschrieben haben. Dann läuft `undo`,
   * und das Ergebnis gilt nicht. Ohne Einwilligung: `allowed: false` mit dem letzten Ereignis (null, wenn es keins gibt).
   * Wirft `run`, geht der Fehler weiter – außer nach einem Widerruf: `run` kann vor dem Fehler schon geschrieben haben
   * (der Abgleich mit dem Konto speichert Art für Art, bevor eine spätere zu voll ist), deshalb auch dann `undo`.
   */
  async whileConsented<T>(
    owner: string,
    kind: ConsentKind,
    run: (consent: ConsentEvent) => Promise<T>,
    undo: () => Promise<void>,
  ): Promise<{ allowed: true; value: T } | { allowed: false; consent: ConsentEvent | null }> {
    const before = await latest(this.db, owner, kind);
    if (before?.action !== "given") return { allowed: false, consent: before ?? null };
    /** Zweiter Blick: `null`, wenn die Einwilligung noch gilt, sonst das Ergebnis nach dem Rückgängigmachen. */
    const withdrawnMeanwhile = async () => {
      const after = await latest(this.db, owner, kind);
      if (after?.action === "given") return null;
      await undo();
      return { allowed: false as const, consent: after ?? null };
    };
    let value: T;
    try {
      value = await run(before);
    } catch (e) {
      const refused = await withdrawnMeanwhile();
      if (refused) return refused;
      throw e;
    }
    return (await withdrawnMeanwhile()) ?? { allowed: true, value };
  }

  /** Alle Ereignisse eines Besitzers löschen – mit dem Konto bzw. nach der Speicherfrist des Geräts. */
  async remove(owner: string): Promise<void> {
    await this.db.run("DELETE FROM consent_events WHERE owner = ?", [owner]);
  }

  /** Neues Ereignis, mindestens eine Millisekunde nach dem vorigen dieser Art (auch wenn die Uhr zurückgeht). */
  private async append(tx: Queryable, owner: string, kind: ConsentKind, action: ConsentAction, version: number, before: ConsentEvent | undefined): Promise<ConsentEvent> {
    const at = new Date(Math.max(this.now(), before ? Date.parse(before.at) + 1 : Number.NEGATIVE_INFINITY)).toISOString();
    await tx.run("INSERT INTO consent_events (owner, kind, at, action, version) VALUES (?, ?, ?, ?, ?)", [owner, kind, at, action, version]);
    await trim(tx, owner, kind, this.maxEvents);
    return { kind, action, version, at };
  }
}
