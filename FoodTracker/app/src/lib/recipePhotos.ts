// Rezeptfotos selbst ausliefern (Vorrang 2, Antwort 2 vom 24.11.2026): Die frei lizenzierten Katalogfotos liegen
// verkleinert in assets/recipes und kommen mit der App bzw. der Web-Version – so geht beim Anzeigen keine Anfrage an
// Wikimedia oder Flickr. Gespeichert bleibt überall die Adresse des Originals (Katalog, Kopien, Abgleich, Teilen); erst
// beim Anzeigen tritt die eigene Datei an ihre Stelle (Tabelle in recipePhotoFiles.ts, erzeugt von
// `cd server && npm run photos:recipes`). Bildnachweis und Link zur Quelle bleiben.
// Ohne Expo- und React-Native-Abhängigkeiten, damit die Tests ohne native Module laufen.
import type { RecipeMedia } from "./types";

export type RecipeImage = NonNullable<RecipeMedia["image"]>;

/** Foto zum Anzeigen: `file` ist die eigene Datei (Metro-Asset aus assets/recipes); ohne sie gilt `uri`. */
export type ShownImage = RecipeImage & { file?: number };

/** Ersetzt ein Katalogfoto durch die eigene Datei; alle anderen Fotos bleiben, wie sie sind. */
export function withPhotoFile(image: RecipeImage | undefined, files: Readonly<Record<string, number>>): ShownImage | undefined {
  if (!image) return undefined;
  return Object.hasOwn(files, image.uri) ? { ...image, file: files[image.uri] } : image;
}

/** Bildquelle für <Image>: die eigene Datei, sonst die Adresse. */
export function photoSource(image: { uri: string; file?: number }): number | { uri: string } {
  return image.file ?? { uri: image.uri };
}
