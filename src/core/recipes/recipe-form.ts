import { z } from "zod";
import { cleanText } from "../clean-text.ts";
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

/** The most ingredients, and the most steps, in one recipe (BOOK-16). */
export const MAX_ROWS = 300;

/** Checks a new recipe. See {@link recipeFormFor}. */
export const recipeFormSchema = recipeFormFor(null);

/**
 * Checks what someone fills in to write or edit a recipe. Only blank lines,
 * the spaces around a text and invisible characters are removed. The words
 * stay as they were written.
 *
 * @param before - the recipe being edited, or `null` for a new one. One that
 * was longer than the limit may stay as long as it is.
 */
export function recipeFormFor(before: RecipeContent | null) {
  return z.object({
    title: line("title").refine(
      (title) => /[^\p{C}\p{Z}]/u.test(title),
      "Please give the recipe a title.",
    ),
    fromPerson: line("name of whose recipe it is"),
    description: text("story"),
    servings: line("servings"),
    prepTime: line("preparation time"),
    cookTime: line("cooking time"),
    ingredients: lines("ingredients", before?.ingredients),
    steps: lines("steps", before?.steps),
    notes: text("notes"),
    language: z.enum(
      recipeLanguages,
      "Please choose a language from the list.",
    ),
  });
}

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

/** One line of text, without what a reader cannot see. */
export function line(name: string) {
  return z
    .string()
    .transform((value) => cleanText(value).replaceAll("\n", " ").trim())
    .pipe(z.string().max(200, tooLong(name, 200)));
}

/** Text that can have several lines, without what a reader cannot see. */
export function text(name: string) {
  return z
    .string()
    .transform((value) => cleanText(value).trim())
    .pipe(z.string().max(20_000, tooLong(name, 20_000)));
}

function lines(name: string, before: string[] = []) {
  const most = Math.max(MAX_ROWS, before.length);
  return text(name)
    .transform((value) =>
      value
        .split("\n")
        .map((each) => each.trim())
        .filter((each) => each !== ""),
    )
    .refine(
      ({ length }) => length <= most,
      `A recipe can have at most ${most} ${name}.`,
    );
}

function tooLong(name: string, limit: number): string {
  return `The ${name} can have at most ${limit.toLocaleString("en")} characters.`;
}
