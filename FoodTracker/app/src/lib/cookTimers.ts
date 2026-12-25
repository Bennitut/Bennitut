// Timer des Kochmodus für die ganze App (Backlog V5.1 Teil 3): je Rezept eine Liste. Sie laufen weiter, wenn man den
// Kochmodus verlässt (etwa zurück ins Rezept), sind beim Zurückkommen wieder da und klingeln, solange die App offen ist –
// auch auf anderen Bildschirmen. Ohne React und ohne native Module, damit es in Node testbar ist (test/cookTimers.test.ts);
// die Uhr und das Klingeln hängt lib/useCookTimers.ts an.
import { dueTimers, markRang, timerState, type CookTimer } from "./cooking";

/** Ein abgelaufener Timer klingelt sofort, dann alle 10 Sekunden wieder, bis man ihn beendet oder verlängert … */
export const RING_EVERY_MS = 10_000;
/** … aber höchstens eine Minute lang – ist niemand in der Küche, klingelt das Handy nicht endlos weiter. */
export const RING_FOR_MS = 60_000;

const NONE: CookTimer[] = [];

/**
 * Ob jetzt geklingelt wird: sofort, wenn ein Timer neu abgelaufen ist; sonst wieder RING_EVERY_MS nach dem letzten
 * Klingeln, solange ein abgelaufener Timer weniger als RING_FOR_MS vorbei ist. War die App länger im Hintergrund,
 * klingelt ein dabei abgelaufener Timer beim Zurückkommen einmal.
 */
function shouldRing(timers: CookTimer[], now: number, lastRing: number | null): boolean {
  if (dueTimers(timers, now).length > 0) return true;
  if (lastRing === null || now - lastRing < RING_EVERY_MS) return false;
  return timers.some((t) => t.endsAt !== null && timerState(t, now) === "done" && now - t.endsAt < RING_FOR_MS);
}

export class CookTimers {
  private lists = new Map<string, CookTimer[]>();
  private lastRing: number | null = null;
  private listeners = new Set<() => void>();
  /** Zeit der letzten Änderung bzw. des letzten Ticks der Uhr – für die Anzeige der Restzeit. */
  now = 0;
  /** Zählt jede Änderung und jeden Tick (für `useSyncExternalStore`). */
  version = 0;

  /** Die Timer eines Rezepts, in der Reihenfolge, in der sie gestartet wurden. */
  list(recipeId: string): CookTimer[] {
    return this.lists.get(recipeId) ?? NONE;
  }

  /** Ob es Timer gibt (laufende, angehaltene oder abgelaufene) – nur dann braucht es die Uhr. */
  get active(): boolean {
    return this.lists.size > 0;
  }

  /** Ändert die Timer eines Rezepts, z. B. `change(id, Date.now(), (t, now) => tapTimer(t, angabe, now))`. */
  change(recipeId: string, now: number, update: (timers: CookTimer[], now: number) => CookTimer[]): void {
    const next = update(this.list(recipeId), now);
    if (next.length > 0) this.lists.set(recipeId, next);
    else this.lists.delete(recipeId);
    this.now = now;
    this.notify();
  }

  /** Ein Tick der Uhr (alle halbe Sekunde): neue Zeit für die Anzeige; `true`, wenn jetzt geklingelt wird. */
  tick(now: number): boolean {
    this.now = now;
    const ring = shouldRing([...this.lists.values()].flat(), now, this.lastRing);
    if (ring) {
      this.lastRing = now;
      for (const [recipeId, timers] of this.lists) {
        const due = dueTimers(timers, now);
        if (due.length > 0) this.lists.set(recipeId, markRang(timers, due.map((t) => t.id)));
      }
    }
    this.notify();
    return ring;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private notify() {
    this.version++;
    for (const listener of [...this.listeners]) listener();
  }
}

/** Die Timer der App – eine Liste je Rezept, solange die App läuft (nicht über einen Neustart hinweg). */
export const cookTimers = new CookTimers();
