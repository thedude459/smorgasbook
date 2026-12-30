import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { openSite } from "../../../../../../config/site";
import { Form } from "../../../../../../ui/form";
import { removePhoto } from "../../../../../actions";
import { DishPicture } from "../../../../dish-picture";
import { AboutRecipe } from "../about-recipe";
import { findRecipe } from "../find-recipe";
import { PhotoForm } from "./photo-form";

export const metadata: Metadata = { title: "Photo of the dish" };

export default async function PhotoPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/photo">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  if (!(await openSite()).scans) notFound();
  const path = `/cookbooks/${cookbookId}/recipes/${recipeId}`;
  const fields = (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <input type="hidden" name="recipeId" value={recipeId} />
    </>
  );
  return (
    <>
      <AboutRecipe heading="Photo of the dish" recipe={recipe} />
      <p>
        It shows on the recipe and in the cookbook. Unlike the original, guests
        with a link see it too.
      </p>
      <DishPicture path={path} recipe={recipe} />
      <PhotoForm submit={recipe.photo ? "Use this one instead" : "Add"}>
        {fields}
      </PhotoForm>
      {recipe.photo && (
        <details>
          <summary>Remove the photo</summary>
          <p>This cannot be undone. Copies of the recipe keep it.</p>
          <Form action={removePhoto} submit="Remove this photo" danger>
            {fields}
          </Form>
        </details>
      )}
    </>
  );
}
