import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../core/accounts/secrets";
import { PrintButton } from "../../../ui/print-button";
import { DishPicture } from "../../cookbooks/dish-picture";
import { Originals } from "../../cookbooks/originals";
import { RecipeArticle } from "../../cookbooks/recipe-article";
import { Recipes, SetTable } from "../../cookbooks/recipe-list";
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
      const { recipe } = shared;
      const path = `/shared/${secret}/recipes/${recipe.id}`;
      return (
        <>
          <PrintButton>Print this recipe</PrintButton>
          <RecipeArticle
            content={recipe.content}
            picture={<DishPicture path={path} recipe={recipe} />}
          >
            <Originals path={path} scans={recipe.scans} />
          </RecipeArticle>
        </>
      );
    }
    const { name, recipes } = shared;
    return (
      <>
        <SetTable
          name={name}
          recipes={recipes}
          note=", shared with you to read"
        />
        <Recipes path={`/shared/${secret}`} recipes={recipes} />
      </>
    );
  });
}
