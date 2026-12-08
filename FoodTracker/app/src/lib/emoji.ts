import type { Ingredient } from "./types";

type Category = Ingredient["category"];

/**
 * Emoji je Zutatenkategorie, z. B. für Einkaufsliste und Vorrat. Die Farben dazu (hell und dunkel) stehen in
 * components/colors.ts (`CATEGORY_COLORS`), in Komponenten über `useAppTheme().categories`.
 */
export const CATEGORY_EMOJI: Record<Category, string> = {
  gemuese: "🥦",
  obst: "🍎",
  milch_ei: "🧀",
  fleisch: "🥩",
  fisch: "🐟",
  pflanzlich: "🌱",
  getreide: "🌾",
  huelsenfruechte: "🫘",
  nuesse_samen: "🥜",
  vorrat: "🫙",
};

/** Reihenfolge wie im Supermarkt: frisch zuerst, Vorratsschrank zuletzt. */
export const CATEGORY_ORDER: Category[] = [
  "gemuese",
  "obst",
  "milch_ei",
  "fleisch",
  "fisch",
  "pflanzlich",
  "getreide",
  "huelsenfruechte",
  "nuesse_samen",
  "vorrat",
];

const INGREDIENT_EMOJI: Record<string, string> = {
  haferflocken: "🥣", nudeln: "🍝", spaghetti: "🍝", reis: "🍚", vollkornreis: "🍚", quinoa: "🌾", couscous: "🌾",
  bulgur: "🌾", polenta: "🌽", mehl: "🌾", vollkornbrot: "🍞", broetchen: "🥖", tortilla: "🫓", gnocchi: "🥟",
  semmelbroesel: "🍞", spaetzle: "🍝", lasagneplatten: "🍝", risottoreis: "🍚", reisnudeln: "🍜",
  kartoffeln: "🥔", suesskartoffel: "🍠", erbsen_tk: "🫛", zwiebel: "🧅", knoblauch: "🧄", paprika: "🫑",
  zucchini: "🥒", brokkoli: "🥦", blumenkohl: "🥦", spinat: "🥬", spinat_tk: "🥬", karotten: "🥕", tomaten: "🍅",
  kirschtomaten: "🍅", gurke: "🥒", salat: "🥬", feldsalat: "🥬", rucola: "🥬", champignons: "🍄", aubergine: "🍆",
  lauch: "🥬", kuerbis: "🎃", gruene_bohnen: "🫛", rote_bete: "🟣", avocado: "🥑", ingwer: "🫚",
  fruehlingszwiebeln: "🧅", petersilie: "🌿", mais: "🌽", sauerkraut: "🥬", rotkohl: "🥬", weisskohl: "🥬",
  linsen: "🫘", berglinsen: "🫘", kichererbsen: "🫘", kidneybohnen: "🫘", weisse_bohnen: "🫘", schwarze_bohnen: "🫘",
  tofu: "🧊", raeuchertofu: "🧊", tempeh: "🟫", sojadrink: "🥛", haferdrink: "🥛",
  milch: "🥛", joghurt: "🥣", skyr: "🥣", quark: "🥣", huettenkaese: "🧀", sahne: "🥛", creme_fraiche: "🥣",
  butter: "🧈", feta: "🧀", mozzarella: "🧀", gouda: "🧀", parmesan: "🧀", halloumi: "🧀", eier: "🥚",
  bergkaese: "🧀", ricotta: "🧀", saure_sahne: "🥣",
  haehnchen: "🍗", putenbrust: "🍗", hackfleisch: "🥩", schweinefilet: "🥩", schinken: "🥓", speck: "🥓",
  rindergulasch: "🥩", hackfleisch_gemischt: "🥩", schweineschnitzel: "🥩", kalbfleisch: "🥩", bratwurst: "🌭",
  lachs: "🐟", thunfisch: "🐟", kabeljau: "🐟", garnelen: "🦐",
  zitrone: "🍋", banane: "🍌", apfel: "🍎", birne: "🍐", orange: "🍊", beeren: "🍓", heidelbeeren: "🫐", erdbeeren: "🍓",
  tomaten_dose: "🥫", passata: "🥫", tomatenmark: "🥫", olivenoel: "🫒", rapsoel: "🛢️", kokosmilch: "🥥",
  gemuesebruehe: "🍲", sojasauce: "🍶", currypaste: "🌶️", pesto: "🌿", honig: "🍯", zucker: "🍬", rosinen: "🍇",
  apfelmus: "🍏", marmelade: "🍓", hefe: "🍞",
  erdnussbutter: "🥜", mandeln: "🌰", walnuesse: "🌰", cashews: "🥜", chiasamen: "🌱", sonnenblumenkerne: "🌻", sesam: "🌱",
};

export function ingredientEmoji(ingredient: Ingredient | undefined): string {
  if (!ingredient) return "🛒";
  return INGREDIENT_EMOJI[ingredient.id] ?? CATEGORY_EMOJI[ingredient.category];
}
