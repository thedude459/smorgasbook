import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../../config/site";
import { BackLink } from "../../../../../ui/back-link";
import { Menu } from "../../../../../ui/menu";
import { PrintButton } from "../../../../../ui/print-button";
import { forPage, getSignedIn } from "../../../../visitor";
import { DishPicture } from "../../../dish-picture";
import { Originals } from "../../../originals";
import { RecipeArticle } from "../../../recipe-article";
import { findRecipe } from "./find-recipe";

const day = new Intl.DateTimeFormat("en", { dateStyle: "long" });

type Props = PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { cookbookId, recipeId } = await params;
  const { recipe } = await findRecipe(cookbookId, recipeId);
  return { title: recipe.content.title };
}

export default async function RecipePage({ params }: Props) {
  const { cookbookId, recipeId } = await params;
  const { recipe, credits } = await findRecipe(cookbookId, recipeId);
  const { content } = recipe;
  const person = await getSignedIn();
  const { cookbooks, sharing, scans } = await openSite();
  const [all, link] = await Promise.all([
    cookbooks.list(person),
    forPage(() => sharing.findLink(person, cookbookId, recipeId)),
  ]);
  const path = `/cookbooks/${cookbookId}/recipes/${recipeId}`;
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <RecipeArticle
        content={content}
        picture={scans && <DishPicture path={path} recipe={recipe} />}
        actions={
          <div className="actions toolbar">
            <Link
              href={`${path}/sharing`}
              className="button soft"
              prefetch={false}
            >
              {link ? "Shared" : "Share"}
            </Link>
            <PrintButton>Print</PrintButton>
            <Link href={`${path}/edit`} className="button soft">
              Edit
            </Link>
            <Menu>
              {scans && (
                <li>
                  <Link href={`${path}/photo`} prefetch={false}>
                    {recipe.photo
                      ? "Change or remove the photo"
                      : "Add a photo of the dish"}
                  </Link>
                </li>
              )}
              {scans && (
                <li>
                  <Link href={`${path}/scans`} prefetch={false}>
                    {recipe.scans.length > 0
                      ? "Add or remove scans"
                      : "Add the original"}
                  </Link>
                </li>
              )}
              {all.length > 1 && (
                <li>
                  <Link href={`${path}/copy`} prefetch={false}>
                    Copy to another cookbook
                  </Link>
                </li>
              )}
              <li>
                <Link href={`${path}/delete`} prefetch={false}>
                  Delete this recipe
                </Link>
              </li>
            </Menu>
          </div>
        }
      >
        {scans && <Originals path={path} scans={recipe.scans} />}
        {credits && (
          <p className="note panel">
            Added by {credits.addedBy ?? "someone who has left"} on{" "}
            {day.format(recipe.addedAt)}.
            {recipe.version > 1 &&
              ` Last changed by ${credits.changedBy ?? "someone who has left"} on ${day.format(recipe.changedAt)}.`}
          </p>
        )}
      </RecipeArticle>
    </>
  );
}
