import { useMemo } from "react";
import { today } from "./pantry";
import { pantryRecipes, splitStock, type PantryRecipe } from "./pantryRecipes";
import { planOptions } from "./profile";
import { useStore } from "./store";

/**
 * „Was kann ich damit kochen?“ mit den Daten der App (Backlog V5.2): nur mit dem, was der Plan nicht mehr braucht,
 * passend zu den Essgewohnheiten, für die Personen aus dem Fragebogen (lib/pantryRecipes.ts). Für die Karte im Vorrat
 * und den eigenen Bildschirm. `empty`: Im Vorrat liegt gar nichts (dann zeigt der Bildschirm den Weg zum Hinzufügen).
 */
export function usePantryRecipes(): { list: PantryRecipe[]; empty: boolean } {
  const { pantry, plan, eatenMeals, recipes, ingredients, settings } = useStore();
  return useMemo(() => {
    const empty = !pantry.some((s) => s.amount > 0 && ingredients.has(s.ingredientId));
    if (empty) return { list: [], empty };
    const { free, reserved } = splitStock(pantry, plan, { today: today(), eaten: eatenMeals, recipe: (id) => recipes.get(id), ingredients });
    const list = pantryRecipes({ free, reserved, recipes: recipes.values(), ingredients, preferences: planOptions(settings), portions: settings.people });
    return { list, empty };
  }, [pantry, plan, eatenMeals, recipes, ingredients, settings]);
}
