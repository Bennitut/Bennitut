import type { YoutubeVideo } from "../recipeVideos.js";

/**
 * Französischsprachige Kochvideos (français) zu den Katalogrezepten, Schlüssel ist die Rezept-ID (siehe recipeVideos.ts),
 * sortiert wie der Katalog. Kandidaten über die Websuche, Verfügbarkeit, Originaltitel und Kanal per YouTube-oEmbed
 * geprüft (zuletzt am 09.12.2026); der Titel ist französisch und zeigt dasselbe Gericht.
 */
export const VIDEOS_FR: Record<string, YoutubeVideo> = {
  porridge_beeren: { youtubeId: "Vq26MEY2yfY", title: "Recette Porridge aux fruits rouges", channel: "TEL UN CHEF" },
  porridge_banane: { youtubeId: "jOLDe4_fkGQ", title: "RECETTE PORRIDGE BEURRE DE CACAHUETES", channel: "EMMA FITNESSGOAL" },
  overnight_oats: { youtubeId: "bV3M5ZzzYmI", title: "Overnight Oats myrtilles chocolat blanc 🫐  #ideerecette #recettefacile", channel: "Lilouu Cookies" },
  bircher_muesli: { youtubeId: "erfo8MMCX1k", title: "Bircher muesli, le meilleur petit-déjeuner est suisse 🇨🇭", channel: "Sainplement Healthy" },
  pancakes: { youtubeId: "wRHmGERJRow", title: "PANCAKES healthy à l'AVOINE et à la BANANE : une recette  FACILE, RAPIDE et DÉLICIEUSE !", channel: "Marmiton" },
  avocado_brot: { youtubeId: "SEVHmQ8juX8", title: "Tartine avocat et oeuf mollet", channel: "Mes Gourmands Disent" },
  ruehrei_brot: { youtubeId: "2ARfNRaObf4", title: "Épinards oeufs brouillés ♡", channel: "Passion Maman Cuisine" },
  tofu_scramble: { youtubeId: "TpwFjvTheKU", title: "Tofu brouille\u0301 : parfaits pour un brunch végé! 🍳", channel: "Mordu" },
  omelett_gemuese: { youtubeId: "MkQaoCtRXpA", title: "Recette d'une délicieuse omelette aux légumes composée de champignons, poivron, oignon et tomates", channel: "Casa Bena Cuisine" },
  chia_pudding: { youtubeId: "XZG_IOCXND8", title: "Crème de Chia Coco, un pudding sans cuisson, rapide et healthy┃Recette du Chef Cyril Prévost", channel: "Cyril Prévost (Rouquet) MasterChef" },
  bratkartoffeln_ei: { youtubeId: "2yWrCfH-EyI", title: "Pommes de Terre sautée aux œufs Oignons et Poivron Recette Facile", channel: "Poivre Blanc" },
  linsen_dal: { youtubeId: "YIhgtMdJ3Ik", title: "Dhal de lentilles corail : la recette indienne végétarienne aux épices", channel: "750g" },
  kichererbsen_curry: { youtubeId: "if_vuK1_MhQ", title: "CURRY COCO POIS CHICHES & ÉPINARDS 💛 #recettefacile #cuisinefacile #recette #recettehealthy", channel: "Salutcestclaire" },
  nudeln_tomate: { youtubeId: "ZPciGBXeRP0", title: "Spaghettis courgettes tomates au cookeo", channel: "SPORT ET VIE PRATIQUE" },
  haehnchen_reis: { youtubeId: "imSvDnhaVSE", title: "Poulet, riz et brocolis express en 6 minutes! au Cookeo 😊", channel: "Anne Maman Gâteaux" },
  haehnchen_paprika: { youtubeId: "bHZbqSdxDVs", title: "Recette : Mijoté de Poulet Poivrons Pommes de Terre", channel: "Tata Gateau" },
  ofenhaehnchen_suesskartoffel: { youtubeId: "ltLsKyMvfAs", title: "Poulet rôti aux patates douce", channel: "Cuisine de Thonia" },
  wraps_haehnchen: { youtubeId: "yW0PRm51rt4", title: "Faire des wraps au poulet - Recette wrap mexicain", channel: "utileTV" },
  lachs_kartoffeln: { youtubeId: "2Q3ltUTlYWI", title: "Ma recette de pommes de terre et saumon au four", channel: "Dans Ma Cuisine" },
  lachs_spinatreis: { youtubeId: "yDw2EtOycOY", title: "Risotto épinards saumon 😋😋😋", channel: "les Recettes de Touria" },
  kabeljau_ofen: { youtubeId: "xGrs13XS-ts", title: "Recette 168 : Filet de Cabillaud & ses Pommes de Terre au Four BOMMMMMMBE / Cod & Potatoes Oven Bake", channel: "Tissem" },
  thunfisch_salat: { youtubeId: "MuzD6ELDh-o", title: "Salade de Haricots au Thon", channel: "Lili Cuisine" },
};
