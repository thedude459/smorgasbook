import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../../../core/accounts/secrets";
import { BackLink } from "../../../../../ui/back-link";
import { PrintButton } from "../../../../../ui/print-button";
import { DishPicture } from "../../../../cookbooks/dish-picture";
import { Originals } from "../../../../cookbooks/originals";
import { RecipeArticle } from "../../../../cookbooks/recipe-article";
import { forPage } from "../../../../visitor";
import { withSite } from "../../../../with-site";

export const metadata: Metadata = { title: "Shared with you" };

export default async function SharedRecipePage({
  params,
}: PageProps<"/shared/[secret]/recipes/[recipeId]">) {
  const { secret, recipeId } = await params;
  // Before opening the site, which would wake the database.
  if (!looksLikeSecret(secret)) notFound();
  return withSite(async ({ sharing }) => {
    const recipe = await forPage(() => sharing.openRecipe(secret, recipeId));
    const path = `/shared/${secret}/recipes/${recipeId}`;
    return (
      <>
        <BackLink href={`/shared/${secret}`}>Back to the recipes</BackLink>
        <PrintButton>Print this recipe</PrintButton>
        <RecipeArticle
          content={recipe.content}
          picture={<DishPicture path={path} recipe={recipe} />}
        >
          <Originals path={path} scans={recipe.scans} />
        </RecipeArticle>
      </>
    );
  });
}
