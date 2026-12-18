// „Bewertung zurücknehmen“ für Rezepte und Fotos (Backlog V0.1 Teil 2b; Benjamins Antwort 3 vom 10.12.2026: Sterne
// bleiben, bis man sie oder das Konto löscht). Ohne native Module, damit es in test/ läuft.
import type { ServerHealth } from "./serverStatus";

/** Ob der Server eigene Sterne zurücknehmen kann (`ratings.remove` in /api/health); ältere Server nicht – dann kein Knopf. */
export function serverRemovesRatings(health: ServerHealth | null | undefined): boolean {
  return !!health?.ok && health.ratings?.remove === true;
}

/** Ob „Bewertung zurücknehmen“ erscheint: nur mit eigenen Sternen und bei einem Server, der es kann (`removable`). */
export function canRemoveRating(removable: boolean, mine: number | null | undefined): boolean {
  return removable && typeof mine === "number" && mine > 0;
}
