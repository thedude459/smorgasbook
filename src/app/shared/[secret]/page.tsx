import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../core/accounts/secrets";
import { findPersonOf } from "../../../core/recipes/people";
import { PrintButton } from "../../../ui/print-button";
import { DishPicture } from "../../cookbooks/dish-picture";
import { Originals } from "../../cookbooks/originals";
import { RecipeArticle } from "../../cookbooks/recipe-article";
import { Recipes } from "../../cookbooks/recipes";
import { PersonRecipes, SetTable } from "../../cookbooks/set-table";
import { forPage } from "../../visitor";
import { withSite } from "../../with-site";

export const metadata: Metadata = { title: "Shared with you" };

export default async function SharedPage({
  params,
  searchParams,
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
    const path = `/shared/${secret}`;
    const asked = (await searchParams).from;
    const from = typeof asked === "string" ? asked : "";
    const person = findPersonOf(recipes, from);
    if (person) return <PersonRecipes {...{ person, path }} cookbook={name} />;
    return (
      <>
        <SetTable
          {...{ name, recipes, path, from }}
          note=", shared with you to read"
        />
        <Recipes path={path} recipes={recipes} />
      </>
    );
  });
}
