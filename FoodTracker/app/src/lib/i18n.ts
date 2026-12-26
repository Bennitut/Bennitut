import { useMemo } from "react";
import { contentLocale, formatNumber, formatPrice, regionalize, translate, type TKey } from "../i18n";
import { errorKeys, errorParams, resetDate } from "./account";
import { ApiError } from "./api";
import { localizeRecipe } from "./recipeText";
import { useStore } from "./store";
import type { Ingredient, MealType, Recipe } from "./types";

type Unit = Ingredient["unit"];

export function useI18n() {
  const { settings, ingredients } = useStore();
  const { language, region } = settings;

  return useMemo(() => {
    const t = (key: TKey, params?: Record<string, string | number>) => regionalize(translate(language, key, params), language, region);
    const locale = contentLocale(language, region);
    const ingredientName = (id: string) => {
      const ingredient = ingredients.get(id);
      if (!ingredient) return id;
      const names = ingredient.name as Record<string, string | undefined>;
      return regionalize(names[locale] ?? names[language] ?? names.en ?? ingredient.name.de, language, region);
    };
    const unit = (u: Unit) => t(`units.${u}`);
    const amount = (value: number, u: Unit) => `${formatNumber(value, language)} ${unit(u)}`;
    return {
      t,
      language,
      region,
      ingredientName,
      unit,
      amount,
      mealType: (m: MealType) => t(`mealTypes.${m}`),
      price: (eur: number) => formatPrice(eur, language, region),
      number: (value: number) => formatNumber(value, language),
      recipe: (recipe: Recipe) => {
        const text = localizeRecipe(recipe, language);
        return {
          name: regionalize(text.name, language, region),
          steps: text.steps.map((s) => regionalize(s, language, region)),
          otherIngredients: text.otherIngredients.map((s) => regionalize(s, language, region)),
        };
      },
      /**
       * Fehlermeldung zu einem Fehler aus der API (mit Wartezeit, Mindestlänge bzw. dem Tag, ab dem es wieder geht, wo
       * der Text sie nennt) – mit eigenem Text je Bereich, falls es einen gibt (errorKeys).
       */
      error: (e: unknown) => {
        const code = e instanceof ApiError ? e.code : "internal";
        const details = e instanceof ApiError ? e.details : {};
        const params = { ...errorParams(details), date: resetDate(details, language) };
        for (const key of errorKeys(code, details)) {
          const text = translate(language, key as TKey, params);
          if (text !== key) return regionalize(text, language, region);
        }
        return regionalize(translate(language, "errors.internal"), language, region);
      },
    };
  }, [language, region, ingredients]);
}

export type I18n = ReturnType<typeof useI18n>;
