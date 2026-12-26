import { useSyncExternalStore } from "react";
import type { CookTimer } from "./cooking";
import { cookTimers } from "./cookTimers";
import { ringAlarm } from "./timerAlarm";

// Die Uhr der Timer im Kochmodus (Backlog V5.1 Teil 3): Sie läuft, solange es Timer gibt – jede halbe Sekunde neue Zeit
// für die Anzeige und, wenn fällig, Ton und Vibration (lib/cookTimers.ts entscheidet). Sie hängt an der App, nicht am
// Bildschirm: Timer klingeln auch, wenn man den Kochmodus verlassen hat, solange die App offen ist.
const TICK_MS = 500;
let clock: ReturnType<typeof setInterval> | null = null;

function syncClock() {
  if (cookTimers.active && clock === null) {
    clock = setInterval(() => {
      if (cookTimers.tick(Date.now())) ringAlarm();
    }, TICK_MS);
  } else if (!cookTimers.active && clock !== null) {
    clearInterval(clock);
    clock = null;
  }
}
cookTimers.subscribe(syncClock);

const version = () => cookTimers.version;

/** Die Timer eines Rezepts und die Zeit für ihre Anzeige; zeichnet bei jeder Änderung und jedem Tick der Uhr neu. */
export function useCookTimers(recipeId: string): { timers: CookTimer[]; now: number } {
  useSyncExternalStore(cookTimers.subscribe, version, version);
  return { timers: cookTimers.list(recipeId), now: cookTimers.now };
}
