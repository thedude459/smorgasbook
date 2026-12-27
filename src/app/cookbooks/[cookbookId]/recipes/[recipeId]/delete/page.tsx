import type { Metadata } from "next";
import { Form } from "../../../../../../ui/form";
import { deleteRecipe } from "../../../../../actions";
import { AboutRecipe } from "../about-recipe";
import { findRecipe } from "../find-recipe";

export const metadata: Metadata = { title: "Delete this recipe" };

export default async function DeleteRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/delete">) {
  const { cookbookId, recipeId } = await params;
  const { recipe, credits } = await findRecipe(cookbookId, recipeId);
  return (
    <>
      <AboutRecipe heading="Delete this recipe" recipe={recipe} />
      <p>
        {credits && "It disappears for everyone in the family. "}
        You can restore it for 30 days.
      </p>
      <Form action={deleteRecipe} submit="Delete recipe" danger>
        <input type="hidden" name="cookbookId" value={cookbookId} />
        <input type="hidden" name="recipeId" value={recipeId} />
      </Form>
    </>
  );
}
