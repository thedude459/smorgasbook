import type { Metadata } from "next";
import { toRecipeForm } from "../../../../../../core/recipes/recipe-form";
import { BackLink } from "../../../../../../ui/back-link";
import { HiddenField } from "../../../../../../ui/field";
import { Form } from "../../../../../../ui/form";
import { editRecipe } from "../../../../../actions";
import { RecipeFields } from "../../../../recipe-fields";
import { findRecipe } from "../find-recipe";

export const metadata: Metadata = { title: "Edit recipe" };

export default async function EditRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/edit">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  const { content, version } = recipe;
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}/recipes/${recipeId}`}>
        Back to the recipe
      </BackLink>
      <h1>Edit recipe</h1>
      <Form action={editRecipe} submit="Save changes">
        <input type="hidden" name="cookbookId" value={cookbookId} />
        <input type="hidden" name="recipeId" value={recipeId} />
        <HiddenField name="version" value={String(version)} />
        <RecipeFields recipe={toRecipeForm(content)} />
      </Form>
      <p>
        <a
          href={`/cookbooks/${cookbookId}/recipes/${recipeId}`}
          target="_blank"
        >
          Open the saved recipe in a new tab
        </a>
      </p>
    </>
  );
}
