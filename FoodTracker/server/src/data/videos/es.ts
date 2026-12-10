import type { YoutubeVideo } from "../recipeVideos.js";

/**
 * Spanischsprachige Kochvideos (español) zu den Katalogrezepten, Schlüssel ist die Rezept-ID (siehe recipeVideos.ts),
 * sortiert wie der Katalog. Kandidaten über die Websuche, Verfügbarkeit, Originaltitel und Kanal per YouTube-oEmbed
 * geprüft (zuletzt am 05.12.2026); der Titel ist spanisch und zeigt dasselbe Gericht.
 */
export const VIDEOS_ES: Record<string, YoutubeVideo> = {
  porridge_beeren: { youtubeId: "wTcelONeUIQ", title: "Porridge de avena con frutos rojos - ¡Sano, fácil y delicioso!", channel: "Canal Borges" },
  porridge_banane: { youtubeId: "rOVM5l6xXZI", title: "Avena Caliente con Leche, Mantequilla de Cacahuete y Plátano | Desayunos Saludables", channel: "Ideas Caseras" },
  joghurt_bowl: { youtubeId: "QWkxsw2FxGU", title: "Cómo hacer postres individuales y saludables en 3 minutos de yogurt con avena y manzana", channel: "Recetas Tradicionales de Cocina" },
  overnight_oats: { youtubeId: "u6rS9V3H46g", title: "OVERNIGHT OATS CON MERMELADA DE ARÁNDANOS | Desayuno saludable | Avena remojada", channel: "Simple Blending" },
  bircher_muesli: { youtubeId: "U7qTaaCOA5c", title: "Bircher Muesli Suizo - Receta Original versión vegana", channel: "Loli Alliati" },
  pancakes: { youtubeId: "6IEzkCbkxdI", title: "Desayuno saludable: TORTITAS de avena y plátano en 5 minutos 🥞", channel: "Golosolandia" },
  avocado_brot: { youtubeId: "gfGpaymcMUg", title: "Tostada con aguacate y huevo escalfado", channel: "Aceite La Masia" },
  ruehrei_brot: { youtubeId: "FniokUlCT4U", title: "Huevos revueltos con espinaca. Fácil de hacer y sale riquísimo. 😋😋", channel: "MIL Y UNA MANERA DE HACER UN HUEVO" },
  tofu_scramble: { youtubeId: "pO5SPVZ_nhs", title: "TOFU REVUELTO | DESAYUNOS VEGANOS", channel: "Cocina Vegano" },
  omelett_gemuese: { youtubeId: "MVfL8vD-Pa4", title: "TORTILLA de Verduras ¡Super JUGOSA! 🥕", channel: "LA COCINA DE LILA" },
  chia_pudding: { youtubeId: "BI4-PzDSop0", title: "Pudín de chía con leche de coco por Julia Goncalves | #RECETASROOTS", channel: "LAMARCAWELL" },
  bratkartoffeln_ei: { youtubeId: "gUfKmAAg9qk", title: "Huevos con patatas a lo pobre. Platazo por poco dinero", channel: "Anna recetasfaciles" },
  linsen_dal: { youtubeId: "DP_oKdZJ07I", title: "Dhal de lentejas rojas (receta vegana) platillo indio", channel: "Cooking for a Change" },
  kichererbsen_curry: { youtubeId: "oCNYy7ZYQJQ", title: "Cómo hacer curry de garbanzos vegano | Receta de Batch Cooking", channel: "Amanda Ortiga" },
  nudeln_tomate: { youtubeId: "3oRrTzEn794", title: "PASTA CON CALABACIN Y TOMATE. Muy fácil", channel: "LAS RECETAS DE MAMA ROSARIO" },
  haehnchen_reis: { youtubeId: "J311qZlmC8k", title: "Arroz con pollo y  brócoli (cena completa en menos de una hora) | Cocinando con Ros Emely", channel: "Cocinando con Ros Emely" },
  haehnchen_paprika: { youtubeId: "UgmuQkTBcl8", title: "PECHUGA DE POLLO CON PIMIENTOS Y PAPA, super fácil de hacer y riquísimo 😋", channel: "Cocina con Hilda Alejandra " },
  ofenhaehnchen_suesskartoffel: { youtubeId: "x0HhVt8FPII", title: "Muslos de POLLO ASADO al HORNO con BONIATO y PIMIENTO Verde | Receta al Estilo Cubano", channel: "Raisa Zequeira" },
  wraps_haehnchen: { youtubeId: "w3LHhEKgQhM", title: "Receta fácil y rápida: Wraps de pollo con verduras", channel: "EROSKI" },
  lachs_kartoffeln: { youtubeId: "a7nwfDSmg60", title: "Salmón al horno con patatas y verduras", channel: "Recetas de rechupete" },
  lachs_spinatreis: { youtubeId: "VVE_EI9usoY", title: "Salmón con espinacas a la crema", channel: "COCIMEL" },
  kabeljau_ofen: { youtubeId: "0uEtwZTHNwU", title: "Bacalao con tomate y patatas PERFECTO!!", channel: "Rosa cocinera y madre" },
  thunfisch_salat: { youtubeId: "nibDMWfbIHY", title: "Ensalada de ALUBIAS blancas de bote y ATÚN", channel: "El Mundo En Recetas" },
  thai_curry_garnelen: { youtubeId: "vMTycW_RBIo", title: "Receta de curry rojo de langostinos l celestedelabanda", channel: "celestedelabanda" },
  spaghetti_bolognese: { youtubeId: "R7PXRMJk7XM", title: "Cómo hacer espaguetis a la boloñesa perfectos con 3 trucos fáciles y caseros", channel: "La Cocina de la Abuela" },
  linsen_bolognese: { youtubeId: "RyG9h6u4oPQ", title: "Boloñesa vegana de lentejas", channel: "Cocina al Natural" },
  chili_sin_carne: { youtubeId: "WQGGR2dVbec", title: "CHILI VEGANO RECETA PASO A PASO", channel: "LA COCINA DE LILA" },
  chili_con_carne: { youtubeId: "CiGDo4GrqJE", title: "Cómo hacer Chili con Carne fácil (La mejor receta Tex-Mex)", channel: "DAP" },
  tofu_gemuese: { youtubeId: "LDggqXHtfIQ", title: "Wok de Tofu con Arroz y Verduras 🥦 🍆 🌽", channel: "Supermercados Froiz, cuenta oficial " },
  gebratener_reis: { youtubeId: "B9NcA_IlDFY", title: "ARROZ FRITO DE HUEVO, RECETA FÁCIL", channel: "La Cocina De Mayri y Más" },
  quinoa_bowl: { youtubeId: "BT5jXsujJNA", title: "😉 BUDDHA BOWL VEGANO de GARBANZOS y QUINOA en 10 min - 👉 Ensaladas Veganas Proteicas #028", channel: "Recetas Veganas TV" },
  couscous_salat: { youtubeId: "RgASMyf0q84", title: "# ENSALADA# DE CUSCÚS# Y QUESO FETA #", channel: "Caña de Azucar en tu cocina Vlogs" },
  ofengemuese_feta: { youtubeId: "_QS8YWdZ4fg", title: "Verduras con feta al Horno #shorts @CastanFit", channel: "Cocina Con CastanFit" },
  pesto_nudeln: { youtubeId: "tnfrWJgvFOI", title: "RECETA PASTA AL PESTO CON TOMATES CHERRY!! FÁCIL, RÁPIDO Y SALUDABLE - COCUISINE", channel: "Cocuisine By Marta" },
  w_camarones_diabla: { youtubeId: "VcciYKH8hAM", title: "Verdaderos Camarones A LA DIABLA | La Capital", channel: "La Capital" },
};
