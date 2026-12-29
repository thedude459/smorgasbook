import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
import { suggestFrom } from "../../../../core/recipes/suggestions";
import { BackLink } from "../../../../ui/back-link";
import { Form } from "../../../../ui/form";
import { addRecipe } from "../../../actions";
import { forPage, getSignedIn } from "../../../visitor";
import { RecipeFields } from "../../recipe-fields";

export const metadata: Metadata = { title: "Write a recipe" };

export default async function NewRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/new">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks, scans } = await openSite();
  const { cookbook, recipes } = await forPage(() =>
    cookbooks.open(person, cookbookId),
  );
  const suggestions = suggestFrom(recipes.map(({ content }) => content));
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Write a recipe</h1>
      <p>
        It goes in “{cookbook.name}”. Only the title is needed. You can add the
        rest later.
        {cookbook.owner.kind === "family" &&
          " Everyone in the family can read and edit it."}
      </p>
      {scans && (
        <p className="note">
          Have the original card? Save the title first. Then add a photo of it,
          and write the rest with the photo in front of you.
        </p>
      )}
      <Form action={addRecipe} submit="Save recipe">
        <input type="hidden" name="cookbookId" value={cookbook.id} />
        <RecipeFields suggestions={suggestions} />
      </Form>
    </>
  );
}
