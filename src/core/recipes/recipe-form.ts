import { z } from "zod";
import type { RecipeContent } from "./recipe";

/**
 * The languages offered for a recipe (LANG-1), as language tags. An empty one
 * stands for any other language, or not knowing.
 */
export const recipeLanguages = [
  "en",
  "sv",
  "fr",
  "ga",
  "da",
  "nl",
  "fi",
  "de",
  "el",
  "it",
  "no",
  "pl",
  "pt",
  "es",
  "uk",
  "",
] as const;

/**
 * What someone fills in to write or edit a recipe. Only blank lines and the
 * spaces around a text are removed. The words stay as they were written.
 */
export const recipeFormSchema = z.object({
  title: line("title").min(1, "Please give the recipe a title."),
  fromPerson: line("name of whose recipe it is"),
  description: text("story"),
  servings: line("servings"),
  prepTime: line("preparation time"),
  cookTime: line("cooking time"),
  ingredients: lines("ingredients"),
  steps: lines("steps"),
  notes: text("notes"),
  language: z.enum(recipeLanguages, "Please choose a language from the list."),
});

/** What the form sends. Ingredients and steps have one on each line. */
export type RecipeForm = Record<keyof typeof recipeFormSchema.shape, string>;

/** Fills the form with what a recipe holds now. */
export function toRecipeForm(content: RecipeContent): RecipeForm {
  return {
    title: content.title,
    fromPerson: content.fromPerson,
    description: content.description,
    servings: content.servings,
    prepTime: content.prepTime,
    cookTime: content.cookTime,
    notes: content.notes,
    language: content.language,
    ingredients: content.ingredients.join("\n"),
    steps: content.steps.join("\n"),
  };
}

function line(name: string) {
  return z.string().trim().max(200, tooLong(name, 200));
}

function text(name: string) {
  return z
    .string()
    .max(20_000, tooLong(name, 20_000))
    .transform((value) => value.replace(/\r\n?/g, "\n").trim());
}

function lines(name: string) {
  return text(name).transform((value) =>
    value
      .split("\n")
      .map((each) => each.trim())
      .filter((each) => each !== ""),
  );
}

function tooLong(name: string, limit: number): string {
  return `The ${name} can have at most ${limit.toLocaleString("en")} characters.`;
}
