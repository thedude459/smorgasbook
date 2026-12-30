import type { Recipe } from "./recipe";

/** Someone the family has recipes from, and which. */
export interface PersonWithRecipes<R> {
  /** As it is written on the first of the recipes. */
  name: string;
  recipes: R[];
}

/**
 * Finds everyone the recipes come from, those with the most recipes first.
 * Names that differ only in capitals are one person.
 */
export function groupByPerson<R extends Pick<Recipe, "content">>(
  recipes: R[],
): PersonWithRecipes<R>[] {
  const people = new Map<string, PersonWithRecipes<R>>();
  for (const recipe of recipes) {
    const name = recipe.content.fromPerson.trim();
    if (!name) continue;
    const key = name.normalize("NFC").toLowerCase();
    const person = people.get(key);
    if (person) person.recipes.push(recipe);
    else people.set(key, { name, recipes: [recipe] });
  }
  return [...people.values()].sort(
    (a, b) => b.recipes.length - a.recipes.length,
  );
}

/**
 * Finds who one of the recipes comes from (BOOK-18). An address names a recipe
 * instead of the person, because addresses end up in logs.
 *
 * @returns undefined if no recipe here has this id, or it names nobody
 */
export function findPersonOf<R extends Pick<Recipe, "id" | "content">>(
  recipes: R[],
  recipeId: string,
): PersonWithRecipes<R> | undefined {
  return groupByPerson(recipes).find((person) =>
    person.recipes.some(({ id }) => id === recipeId),
  );
}
