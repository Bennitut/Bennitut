import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { ApiError, type ImagePayload } from "./api";

export class CameraDeniedError extends Error {}

/** Verkleinert ein Foto, damit es als data-URI im Rezept (und beim Teilen) klein bleibt. */
async function compressPhoto(uri: string): Promise<string | null> {
  const image = await ImageManipulator.manipulate(uri).resize({ width: 800 }).renderAsync();
  const saved = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
}

/** Foto aufnehmen oder auswählen (16:9 zugeschnitten) und als kleine data-URI liefern; null bei Abbruch. */
export async function pickRecipePhoto(source: "camera" | "library"): Promise<string | null> {
  if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new CameraDeniedError();
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: "images", allowsEditing: true, aspect: [16, 9], quality: 1 };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? compressPhoto(asset.uri) : null;
}

export type ScanKind = "meal" | "receipt";

/**
 * Längste Seite (Pixel) und JPEG-Qualität der Fotos für die Erkennung (V0.3 Teil 3). Eine Mahlzeit erkennt die KI auch
 * mit 1600 Pixeln; auf einem Kassenbon muss die Schrift lesbar bleiben – 2576 Pixel liest Claude ab Claude 4.7
 * höchstens, Größeres rechnet es ohnehin herunter (platform.claude.com/docs/en/build-with-claude/vision).
 */
export const SCAN_IMAGE: Record<ScanKind, { maxSide: number; compress: number }> = {
  meal: { maxSide: 1600, compress: 0.7 },
  receipt: { maxSide: 2576, compress: 0.8 },
};

/**
 * Foto für die Erkennung (Mahlzeit, Kassenbon), schon beim Laden auf höchstens `SCAN_IMAGE[kind].maxSide` Pixel
 * verkleinert (das volle Foto kommt so nie in den Speicher) und als JPEG mit Base64 – vorher ging es in voller Größe
 * hinaus, bis rund 5 MB. Kleinere Fotos behalten ihre Größe, Hochformat bleibt Hochformat. Lässt es sich nicht öffnen
 * (im Browser z. B. HEIC außerhalb von Safari), kommt ApiError „invalid_image“, und nichts geht an den Server.
 */
export async function scanPhoto(uri: string, kind: ScanKind): Promise<ImagePayload> {
  const { maxSide, compress } = SCAN_IMAGE[kind];
  const context = ImageManipulator.manipulate(uri, { maxWidth: maxSide, maxHeight: maxSide });
  try {
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress, format: SaveFormat.JPEG, base64: true });
    image.release();
    if (saved.base64) return { data: saved.base64, mediaType: "image/jpeg" };
  } catch {
    // Nicht lesbar – wie ohne Base64 unten.
  } finally {
    context.release();
  }
  throw new ApiError("invalid_image");
}
