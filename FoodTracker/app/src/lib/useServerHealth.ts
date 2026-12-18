import { useEffect, useState } from "react";
import { api } from "./api";
import type { ServerHealth } from "./serverStatus";
import { useStore } from "./store";

/**
 * Antwort von GET /api/health für die aktuelle Server-Adresse – z. B. ob der Server „Bewertung zurücknehmen“ kennt
 * (lib/ratings.ts). undefined, solange sie geprüft wird bzw. ohne Server; null ohne Antwort. Die Adresse lädt die App
 * erst nach dem Start – deshalb hängt das an `server.url`, und eine Antwort zu einer älteren Adresse zählt nicht.
 */
export function useServerHealth(): ServerHealth | null | undefined {
  const { server } = useStore();
  const [checked, setChecked] = useState<{ url: string; health: ServerHealth | null } | null>(null);
  useEffect(() => {
    const url = server.url;
    if (!url) return;
    let active = true;
    api.health().then(
      (health) => active && setChecked({ url, health }),
      () => active && setChecked({ url, health: null }),
    );
    return () => {
      active = false;
    };
  }, [server.url]);
  return checked && checked.url === server.url ? checked.health : undefined;
}
