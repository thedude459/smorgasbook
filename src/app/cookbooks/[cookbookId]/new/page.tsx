import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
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
  const { cookbooks } = await openSite();
  const { cookbook } = await forPage(() => cookbooks.open(person, cookbookId));
  return (
    <>
      <h1>Write a recipe</h1>
      <p>
        It goes in “{cookbook.name}”. Only the title is needed. You can add the
        rest later.
        {cookbook.owner.kind === "family" &&
          " Everyone in the family can read and edit it."}
      </p>
      <Form action={addRecipe} submit="Save recipe">
        <input type="hidden" name="cookbookId" value={cookbook.id} />
        <RecipeFields />
      </Form>
    </>
  );
}
