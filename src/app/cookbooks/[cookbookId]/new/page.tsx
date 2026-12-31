import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../config/site";
import { suggestFrom } from "../../../../core/recipes/suggestions";
import { BackLink } from "../../../../ui/back-link";
import { Form } from "../../../../ui/form";
import { addRecipe } from "../../../actions";
import { forPage, getSignedIn } from "../../../visitor";
import { RecipeFields } from "../../recipe-fields";

export const metadata: Metadata = { title: "Add a recipe" };

export default async function NewRecipePage({
  params,
  searchParams,
}: PageProps<"/cookbooks/[cookbookId]/new">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const isTradition = (await searchParams).start === "tradition";
  const { cookbooks, imports } = await openSite();
  const { cookbook, recipes } = await forPage(() =>
    cookbooks.open(person, cookbookId),
  );
  const suggestions = suggestFrom(recipes.map(({ content }) => content));
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Add a recipe</h1>
      <p>
        It goes in “{cookbook.name}”. Only the name is needed. The rest can
        wait.
        {cookbook.owner.kind === "family" &&
          " Everyone in the family can read and edit it."}
      </p>
      {imports && (
        <p className="panel">
          <strong>Have the old card?</strong>{" "}
          <Link href={`/cookbooks/${cookbookId}/import`} prefetch={false}>
            {imports.canRead
              ? "Take a photo of it, and we write it down for you"
              : "Take a photo of it first, and write with it beside you"}
          </Link>
          .
        </p>
      )}
      <Form action={addRecipe} submit="Save recipe">
        <input type="hidden" name="cookbookId" value={cookbook.id} />
        <RecipeFields suggestions={suggestions} isTradition={isTradition} />
      </Form>
    </>
  );
}
