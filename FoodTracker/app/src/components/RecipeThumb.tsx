import { Image, Text, View } from "react-native";
import { photoSource } from "../lib/recipePhotos";
import { useAppTheme } from "./ui";

const thumb = { width: 64, height: 36, borderRadius: 8 } as const;

/**
 * Vorschaubild eines Rezepts in Listen (Entdecken, Plan, Heute, Tauschen). Ohne Foto steht ein 🍽️-Platzhalter in
 * derselben Größe da, damit Namen und Zeilen bündig bleiben. Katalogfotos kommen aus der eigenen Datei (`file`).
 */
export function RecipeThumb({ image }: { image?: { uri: string; file?: number } }) {
  const { colors } = useAppTheme();
  if (image?.uri) return <Image source={photoSource(image)} style={thumb} />;
  return (
    <View aria-hidden style={[thumb, { backgroundColor: colors.border, alignItems: "center", justifyContent: "center" }]}>
      <Text>🍽️</Text>
    </View>
  );
}
