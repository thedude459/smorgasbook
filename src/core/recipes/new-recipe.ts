import { randomUUID } from "node:crypto";
import type { Person } from "../accounts/person";
import { AppError } from "../errors";
import type { DataStore } from "../ports/data-store";
import { MAX_RECIPES } from "./cookbook-file";
import type { Recipe, RecipeContent } from "./recipe";

/** Makes a recipe that someone adds now, with nothing beside its text. */
export function newRecipe(
  person: Person,
  cookbookId: string,
  content: RecipeContent,
  now: Date,
): Recipe {
  return {
    id: randomUUID(),
    cookbookId,
    content,
    scans: [],
    photo: null,
    addedBy: person.id,
    addedAt: now,
    changedBy: person.id,
    changedAt: now,
    version: 1,
    deletedAt: null,
    copiedFrom: null,
  };
}

/**
 * Requires room for more recipes in a cookbook (BOOK-16). Two requests at the
 * same moment can end up slightly over the limit, which does no harm.
 *
 * @throws AppError of the kind `limit-reached`
 */
export async function requireRoom(
  store: DataStore,
  cookbookId: string,
  count: number,
): Promise<void> {
  if ((await store.countRecipes(cookbookId)) + count > MAX_RECIPES) {
    throw new AppError(
      "limit-reached",
      `Nothing was added, because this cookbook would be too full. It can hold ${MAX_RECIPES.toLocaleString("en")} recipes, counting deleted ones that can still be restored.`,
    );
  }
}
