import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

/**
 * Lässt den Bildschirm an, solange die Komponente zu sehen ist – etwa im Kochmodus (Backlog V5.1), wo man mit nassen
 * Händen nicht ständig tippen will. Am Handy über `expo-keep-awake` (in Expo Go enthalten), im Browser über die
 * Wake-Lock-Schnittstelle, wo es sie gibt. Der Browser gibt die Sperre frei, sobald der Tab verdeckt ist; beim
 * Zurückkommen fordert der Hook sie neu an. Fehler (Browser ohne Wake Lock, Energiesparmodus) übergeht er – dann geht
 * der Bildschirm eben wie sonst aus. `tag` unterscheidet mehrere Stellen, die den Bildschirm anlassen.
 *
 * Gibt zurück, ob der Bildschirm gerade angelassen wird – nur dann sagt die App es auch.
 */
export function useKeepScreenOn(tag: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let active = true;
    const activate = () =>
      activateKeepAwakeAsync(tag).then(
        // Kommt die Sperre erst nach dem Verlassen an, gleich wieder freigeben.
        () => (active ? setOn(true) : deactivateKeepAwake(tag).catch(() => undefined)),
        () => active && setOn(false),
      );
    activate();
    const web = Platform.OS === "web" && typeof document !== "undefined";
    const onVisibility = () => {
      if (document.visibilityState === "visible") activate();
      else setOn(false);
    };
    if (web) document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      if (web) document.removeEventListener("visibilitychange", onVisibility);
      // Im Browser ohne Sperre (abgelehnt oder nie bekommen) meldet expo-keep-awake einen Fehler – nichts zu tun.
      deactivateKeepAwake(tag).catch(() => undefined);
    };
  }, [tag]);
  return on;
}
