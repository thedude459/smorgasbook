import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../../config/site";
import { BackLink } from "../../../../../ui/back-link";
import { Select } from "../../../../../ui/field";
import { Form } from "../../../../../ui/form";
import { PrintButton } from "../../../../../ui/print-button";
import { copyRecipe, deleteRecipe } from "../../../../actions";
import { forPage, getSignedIn } from "../../../../visitor";
import { RecipeArticle } from "../../../recipe-article";
import { ShareLinkForm } from "../../../share-link-form";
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
  const { cookbooks, sharing } = await openSite();
  const [all, secret] = await Promise.all([
    cookbooks.list(person),
    forPage(() => sharing.findSecret(person, cookbookId, recipeId)),
  ]);
  const others = all.filter((each) => each.id !== cookbookId);
  const thisRecipe = (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <input type="hidden" name="recipeId" value={recipeId} />
    </>
  );
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <RecipeArticle content={content}>
        {credits && (
          <p className="note">
            Added by {credits.addedBy ?? "someone who has left"} on{" "}
            {day.format(recipe.addedAt)}.
            {recipe.version > 1 &&
              ` Last changed by ${credits.changedBy ?? "someone who has left"} on ${day.format(recipe.changedAt)}.`}
          </p>
        )}
      </RecipeArticle>
      <p className="actions">
        <Link
          href={`/cookbooks/${cookbookId}/recipes/${recipeId}/edit`}
          className="button"
        >
          Edit recipe
        </Link>
        <PrintButton>Print recipe</PrintButton>
      </p>
      <details>
        <summary>{secret ? "Shared by link…" : "Share by link…"}</summary>
        <ShareLinkForm
          cookbookId={cookbookId}
          recipeId={recipeId}
          secret={secret}
        />
      </details>
      {others.length > 0 && (
        <details>
          <summary>Copy to another cookbook…</summary>
          <p>
            Later changes to one do not change the other. In a family’s
            cookbook, everyone in the family can read and edit the copy.
          </p>
          <Form action={copyRecipe} submit="Copy recipe">
            {thisRecipe}
            <Select label="Copy it to" name="toCookbookId">
              {others.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Form>
        </details>
      )}
      <details>
        <summary>Delete this recipe…</summary>
        <p>
          {credits && "It disappears for everyone in the family. "}
          You can restore it for 30 days.
        </p>
        <Form action={deleteRecipe} submit="Delete recipe" danger>
          {thisRecipe}
        </Form>
      </details>
    </>
  );
}
