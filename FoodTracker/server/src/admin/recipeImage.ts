import { RECIPE_IMAGES } from "../data/recipeImages.js";
import { decodeDataUri } from "../storage/images.js";
import type { RecipeMedia } from "../types.js";

type RecipeImage = NonNullable<RecipeMedia["image"]>;

/** Katalogfotos nach Adresse; für jedes hat die App eine eigene Datei (app/src/lib/recipePhotoFiles.ts). */
const CATALOG_PHOTOS = new Map(Object.values(RECIPE_IMAGES).map((image) => [image.uri, image]));

/**
 * Foto in einer Admin-Änderung eines Katalogrezepts (PUT /api/admin/recipes/:id, Backlog V0.3 Teil 4). Erlaubt ist nur,
 * was die App zeigen kann, ohne dafür einen anderen Dienst zu fragen – sonst erführe dieser die IP-Adresse aller, die das
 * Rezept öffnen, und Abschnitt 4 der Datenschutzerklärung stimmte nicht mehr:
 * - ein Katalogfoto (Adresse aus recipeImages.ts, auch das eines anderen Rezepts) – immer mit dessen Bildnachweis und
 *   Quelle, damit die Lizenz erfüllt bleibt;
 * - ein eigenes Foto als data-URI mit einem JPEG, PNG oder WebP darin, so wie es der Editor der App schickt.
 * "invalid" bei einer data-URI ohne lesbares Bild, "foreign" bei allem anderen (fremde Adressen, Pfade im Bildspeicher,
 * andere Schemata). Neue Katalogfotos kommen in recipeImages.ts, danach `npm run photos:recipes`.
 */
export function adminRecipeImage(image: RecipeImage): RecipeImage | "foreign" | "invalid" {
  const catalog = CATALOG_PHOTOS.get(image.uri);
  if (catalog) return { ...catalog };
  if (!image.uri.startsWith("data:")) return "foreign";
  return decodeDataUri(image.uri) ? image : "invalid";
}
