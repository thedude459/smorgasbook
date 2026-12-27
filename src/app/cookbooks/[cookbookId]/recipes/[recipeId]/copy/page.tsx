import type { Metadata } from "next";
import { openSite } from "../../../../../../config/site";
import { Select } from "../../../../../../ui/field";
import { Form } from "../../../../../../ui/form";
import { copyRecipe } from "../../../../../actions";
import { getSignedIn } from "../../../../../visitor";
import { AboutRecipe } from "../about-recipe";
import { findRecipe } from "../find-recipe";

export const metadata: Metadata = { title: "Copy to another cookbook" };

export default async function CopyRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/copy">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  const { cookbooks } = await openSite();
  const all = await cookbooks.list(await getSignedIn());
  const others = all.filter(({ id }) => id !== cookbookId);
  return (
    <>
      <AboutRecipe heading="Copy to another cookbook" recipe={recipe} />
      {others.length === 0 ? (
        <p>You have no other cookbook yet. Each family you are in has one.</p>
      ) : (
        <>
          <p>
            Later changes to one do not change the other. In a family’s
            cookbook, everyone in the family can read and edit the copy.
          </p>
          <Form action={copyRecipe} submit="Copy recipe">
            <input type="hidden" name="cookbookId" value={cookbookId} />
            <input type="hidden" name="recipeId" value={recipeId} />
            <Select label="Copy it to" name="toCookbookId">
              {others.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Form>
        </>
      )}
    </>
  );
}
