import type { Recipe } from "../../../../../core/recipes/recipe";
import { BackLink } from "../../../../../ui/back-link";

/** The top of a page that does one thing with a recipe. */
export function AboutRecipe({
  heading,
  recipe: { id, cookbookId, content },
}: {
  heading: string;
  recipe: Recipe;
}) {
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}/recipes/${id}`}>
        Back to the recipe
      </BackLink>
      <h1>{heading}</h1>
      <h2 lang={content.language || undefined}>{content.title}</h2>
    </>
  );
}
