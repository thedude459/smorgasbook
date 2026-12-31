import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { openSite } from "../../../../../../../config/site";
import type { FoundRecipe } from "../../../../../../../core/recipes/import";
import { toRecipeForm } from "../../../../../../../core/recipes/recipe-form";
import { suggestFrom } from "../../../../../../../core/recipes/suggestions";
import { BackLink } from "../../../../../../../ui/back-link";
import { Form } from "../../../../../../../ui/form";
import {
  leaveOutImported,
  saveImported,
} from "../../../../../../import-actions";
import { getSignedIn } from "../../../../../../visitor";
import { Doubts } from "../../../../../doubts";
import { Originals } from "../../../../../originals";
import { RecipeFields } from "../../../../../recipe-fields";
import { describeProblem } from "../../describe-problem";
import { findImport } from "../../find-import";
import { ImportFields } from "../../import-fields";
import { describeMissing } from "./describe-missing";

export const metadata: Metadata = { title: "Check a recipe" };

/** Compares what was read with the card, before it is saved (IMP-7). */
export default async function CheckPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/imports/[importId]/recipes/[foundId]">) {
  const { cookbookId, importId, foundId } = await params;
  const { cookbook, found } = await findImport(cookbookId, importId);
  const { progress, pages } = found;
  if (progress.kind !== "read") {
    redirect(`/cookbooks/${cookbookId}/imports/${importId}`);
  }
  const recipe = progress.recipes.find(({ id }) => id === foundId);
  if (!recipe) notFound();
  if (recipe.isSaved) redirect(`/cookbooks/${cookbookId}/recipes/${foundId}`);

  const { cookbooks } = await openSite();
  const { recipes } = await cookbooks.open(await getSignedIn(), cookbookId);
  const suggestions = suggestFrom(recipes.map(({ content }) => content));
  const path = `/cookbooks/${cookbookId}/imports/${importId}`;
  const isAlone = progress.recipes.length === 1;
  const wasRead = hasWords(recipe);
  const missing = wasRead ? describeMissing(recipe.content) : "";
  const problems = pages
    .map(({ id }, index) => ({
      name: `Photo ${index + 1}`,
      problem: recipe.scanIds.includes(id) && describeProblem(progress, id),
    }))
    .filter(({ problem }) => problem);
  const fields = (
    <>
      <ImportFields found={found} />
      <input type="hidden" name="recipeId" value={foundId} />
    </>
  );
  return (
    <>
      <BackLink href={isAlone ? `/cookbooks/${cookbookId}` : path}>
        {isAlone ? `Back to ${cookbook.name}` : "Back to all of them"}
      </BackLink>
      <h1>{wasRead ? "Is this what the card says?" : "Write it down"}</h1>
      <p>
        {wasRead
          ? "We wrote it down word for word. Please compare it before you save."
          : "The card is here beside you. Only the name is needed. The rest can wait."}
      </p>
      {problems.map(({ name, problem }) => (
        <p key={name} className="error">
          {name}: {problem}.
        </p>
      ))}
      <Originals
        path={path}
        scans={pages.filter(({ id }) => recipe.scanIds.includes(id))}
        beside
      />
      <Form action={saveImported} submit="Save recipe">
        {fields}
        <Doubts doubts={recipe.content.unsure} path={path}>
          <RecipeFields
            recipe={toRecipeForm(recipe.content)}
            suggestions={suggestions}
          />
        </Doubts>
        {missing && (
          <p className="panel">
            <strong>Not on the card:</strong> {missing}. Do you know, or can you
            ask someone?
          </p>
        )}
      </Form>
      <p className="note">
        Not now? The photos and what we read stay here for you, and nobody else
        sees them. What you change is kept once you save.
      </p>
      <details>
        <summary>Leave this one out</summary>
        <p>
          It will not go in the cookbook. This cannot be undone, but you can add
          the photos again.
        </p>
        <Form action={leaveOutImported} submit="Leave it out" danger>
          {fields}
        </Form>
      </details>
    </>
  );
}

function hasWords({ content }: FoundRecipe): boolean {
  const { title, ingredients, steps, notes, description } = content;
  return [title, ingredients, steps, notes, description].some(
    ({ length }) => length > 0,
  );
}
