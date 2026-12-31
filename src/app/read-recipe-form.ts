import type { DoubtAnswers } from "../core/recipes/doubt";
import { recipeFormSchema, type RecipeForm } from "../core/recipes/recipe-form";
import { field } from "./run-form";

/** Reads the text of a recipe. */
export function readRecipeForm(form: FormData): RecipeForm {
  const names = Object.keys(recipeFormSchema.shape);
  return Object.fromEntries(
    names.map((name) => [name, field(form, name)]),
  ) as RecipeForm;
}

/** For someone whose browser runs no scripts, which would keep it. */
export function typedRecipe(form: FormData): Record<string, string> {
  // With the version they began with, so that they cannot overwrite an edit
  // that someone else saves in the meantime.
  return { ...readRecipeForm(form), version: field(form, "version") };
}

/** Reads what someone said about each doubtful reading. */
export function readAnswers(form: FormData): DoubtAnswers {
  const answers: Record<number, string> = {};
  for (const name of form.keys()) {
    const index = /^doubt-(\d{1,4})$/.exec(name)?.[1];
    if (index) answers[Number(index)] = field(form, name);
  }
  return answers;
}

/** A missing file is the same as an empty one. */
export async function readUpload(
  form: FormData,
  name: string,
): Promise<Uint8Array> {
  const file = form.get(name);
  return file instanceof File ? file.bytes() : new Uint8Array();
}
