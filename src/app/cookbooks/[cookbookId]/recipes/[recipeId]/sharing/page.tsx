import type { Metadata } from "next";
import { openSite } from "../../../../../../config/site";
import { forPage, getSignedIn } from "../../../../../visitor";
import { ShareLinkForm } from "../../../../share-link-form";
import { AboutRecipe } from "../about-recipe";
import { findRecipe } from "../find-recipe";

export const metadata: Metadata = { title: "Share by link" };

export default async function ShareRecipePage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]/sharing">) {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  const person = await getSignedIn();
  const { sharing } = await openSite();
  const secret = await forPage(() =>
    sharing.findSecret(person, cookbookId, recipeId),
  );
  return (
    <>
      <AboutRecipe heading="Share by link" recipe={recipe} />
      <ShareLinkForm
        cookbookId={cookbookId}
        recipeId={recipeId}
        secret={secret}
      />
    </>
  );
}
