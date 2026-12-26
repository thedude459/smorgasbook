import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../core/accounts/secrets";
import { PrintButton } from "../../../ui/print-button";
import { RecipeArticle } from "../../cookbooks/recipe-article";
import { countRecipes, Recipes } from "../../cookbooks/recipe-list";
import { forPage } from "../../visitor";
import { withSite } from "../../with-site";

export const metadata: Metadata = { title: "Shared with you" };

export default async function SharedPage({
  params,
}: PageProps<"/shared/[secret]">) {
  const { secret } = await params;
  // Before opening the site, which would wake the database.
  if (!looksLikeSecret(secret)) notFound();
  return withSite(async ({ sharing }) => {
    const shared = await forPage(() => sharing.open(secret));
    if (shared.kind === "recipe") {
      return (
        <>
          <PrintButton>Print this recipe</PrintButton>
          <RecipeArticle content={shared.recipe.content} />
        </>
      );
    }
    const { name, recipes } = shared;
    return (
      <>
        <h1>{name}</h1>
        <p className="note">{countRecipes(recipes)}, shared with you to read</p>
        <Recipes path={`/shared/${secret}`} recipes={recipes} />
      </>
    );
  });
}
