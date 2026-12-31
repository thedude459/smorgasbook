import Link from "next/link";
import type {
  FoundRecipe,
  Import,
  ImportProgress,
} from "../../../../../core/recipes/import";
import { Form } from "../../../../../ui/form";
import { Plate } from "../../../../../ui/plate";
import { joinImported } from "../../../../import-actions";
import { countInWords } from "../../../count-in-words";
import { describeProblem } from "./describe-problem";
import { ImportFields } from "./import-fields";

type Read = Extract<ImportProgress, { kind: "read" }>;

/** Several recipes from the same photos, to check one by one (IMP-4). */
export function FoundRecipes({
  found,
  progress,
}: {
  found: Import;
  progress: Read;
}) {
  const { recipes } = progress;
  const path = `/cookbooks/${found.cookbookId}`;
  const waiting = recipes.filter(({ isSaved }) => !isSaved);
  const addressOf = ({ id, isSaved }: FoundRecipe) =>
    isSaved
      ? `${path}/recipes/${id}`
      : `${path}/imports/${found.id}/recipes/${id}`;
  return (
    <>
      <h1>We found {countInWords(recipes.length).toLowerCase()} recipes</h1>
      <p>Please check each one against its card before you save it.</p>
      <ul role="list" className="recipes">
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <Link href={addressOf(recipe)} prefetch={false}>
              <Plate name={recipe.content.fromPerson} />
              <span>
                <strong lang={recipe.content.language || undefined}>
                  {nameOf(recipe, found)}
                </strong>
                <small>{describeState(recipe, progress)}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {waiting[0] && (
        <p>
          <Link
            href={addressOf(waiting[0])}
            className="button"
            prefetch={false}
          >
            Check the next one
          </Link>
        </p>
      )}
      {waiting.length > 1 && (
        <details>
          <summary>Do some of them belong together?</summary>
          <Form action={joinImported} submit="Put them in one recipe" quiet>
            <ImportFields found={found} />
            <fieldset className="options">
              <legend>Which ones are really one recipe?</legend>
              {waiting.map((recipe) => (
                <label key={recipe.id}>
                  <input type="checkbox" name="recipeId" value={recipe.id} />
                  <span>{nameOf(recipe, found)}</span>
                </label>
              ))}
            </fieldset>
          </Form>
        </details>
      )}
    </>
  );
}

function nameOf({ content, scanIds }: FoundRecipe, { pages }: Import): string {
  if (content.title) return content.title;
  const place = pages.findIndex(({ id }) => id === scanIds[0]);
  return `Without a name, on photo ${place + 1}`;
}

function describeState(recipe: FoundRecipe, progress: Read): string {
  if (recipe.isSaved) return "Saved";
  const problem = describeProblem(progress, recipe.scanIds[0]);
  if (problem) return `${problem}. Write it yourself, or leave it out`;
  const count = recipe.content.unsure.length;
  if (count === 0) return "Ready to check";
  return `${countInWords(count)} ${count === 1 ? "thing was" : "things were"} hard to read`;
}
