import type { Metadata } from "next";
import { openSite } from "../../../../../../config/site";
import { toRecipeForm } from "../../../../../../core/recipes/recipe-form";
import { suggestFrom } from "../../../../../../core/recipes/suggestions";
import { BackLink } from "../../../../../../ui/back-link";
import { HiddenField } from "../../../../../../ui/field";
import { Form } from "../../../../../../ui/form";
import { editRecipe } from "../../../../../actions";
import { getSignedIn } from "../../../../../visitor";
import { Doubts } from "../../../../doubts";
import { Originals } from "../../../../originals";
import { RecipeFields } from "../../../../recipe-fields";
import { findRecipe } from "../find-recipe";

export const metadata: Metadata = { title: "Edit recipe" };

export default async function EditRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/edit">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  const { content, version } = recipe;
  const path = `/cookbooks/${cookbookId}/recipes/${recipeId}`;
  const { cookbooks, scans } = await openSite();
  const { recipes } = await cookbooks.open(await getSignedIn(), cookbookId);
  const suggestions = suggestFrom(recipes.map((each) => each.content));
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}/recipes/${recipeId}`}>
        Back to the recipe
      </BackLink>
      <h1>Edit recipe</h1>
      {scans && <Originals path={path} scans={recipe.scans} beside />}
      <Form action={editRecipe} submit="Save changes">
        <input type="hidden" name="cookbookId" value={cookbookId} />
        <input type="hidden" name="recipeId" value={recipeId} />
        <HiddenField name="version" value={String(version)} />
        <Doubts doubts={content.unsure} path={path}>
          <RecipeFields
            recipe={toRecipeForm(content)}
            suggestions={suggestions}
          />
        </Doubts>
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
