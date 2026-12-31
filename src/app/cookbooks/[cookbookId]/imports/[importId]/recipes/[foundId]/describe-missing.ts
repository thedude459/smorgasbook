import type { RecipeContent } from "../../../../../../../core/recipes/recipe";

/** Lists what a cook would miss. Nothing is filled in for them (IMP-5). */
export function describeMissing(content: RecipeContent): string {
  const { title, fromPerson, ingredients, steps, servings, cookTime } = content;
  const missing = [
    !title && "what it is called",
    !fromPerson && "whose recipe it is",
    ingredients.length === 0 && "what goes in",
    steps.length === 0 && "how to make it",
    !servings && "how many it serves",
    !cookTime && "how long it cooks",
  ].filter((each) => typeof each === "string");
  const last = missing.pop();
  if (!last) return "";
  return missing.length > 0 ? `${missing.join(", ")} and ${last}` : last;
}
