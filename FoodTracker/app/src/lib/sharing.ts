// Rezepte teilen und öffentliche Fotos nur mit Konto (Backlog V0.3 Teil 2): Löschen von jedem Gerät, Moderation und der
// Platz für Fotos (V0.3 Teil 1) hängen dann an einem Konto statt an einer frei erfindbaren Geräte-Kennung. Was ein Gerät
// früher ohne Konto geteilt hat, lässt sich weiter löschen und kommt beim Anmelden ins Konto. Ohne native Module, damit
// es in test/ läuft.

/**
 * Ob Teilen geht: "ok" mit Server und Konto; "account" ohne Konto – die App sagt dann, wofür es eins braucht; "server"
 * ohne Server – „bald verfügbar“ statt eines Knopfs, der „Keine Verbindung“ meldet.
 */
export type ShareAccess = "ok" | "account" | "server";

export function shareAccess(p: { server: boolean; signedIn: boolean }): ShareAccess {
  if (!p.server) return "server";
  return p.signedIn ? "ok" : "account";
}

/** Ob das Foto auf diesem Gerät liegt (data-URI) – mit Konto kommen Fotos anderer Geräte als Pfad im Bildspeicher. */
const onDevice = (uri: string) => /^data:image\//i.test(uri);

/** „Öffentlich machen“ für ein eigenes Foto der Galerie: nur privat, nur mit Server und Konto und nur, wo es liegt. */
export function canMakePublic(photo: { public: boolean; uri: string }, access: ShareAccess): boolean {
  return access === "ok" && !photo.public && onDevice(photo.uri);
}

/**
 * Name, den die App beim Teilen mitschickt: der Anzeigename, sonst der Name des Kontos. Der Server verlangt bei geteilten
 * Rezepten einen und nimmt mit Konto ohnehin den des Kontos.
 */
export function sharedName(displayName: string, accountName: string): string {
  return displayName.trim() || accountName;
}
