import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../../config/site";
import { Form } from "../../../../../ui/form";
import { copyRecipe, deleteRecipe } from "../../../../actions";
import { getSignedIn } from "../../../../visitor";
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
  const { cookbooks } = await openSite();
  const others = (await cookbooks.list(await getSignedIn())).filter(
    (each) => each.id !== cookbookId,
  );
  const facts = [
    ["Servings", content.servings],
    ["Preparation", content.prepTime],
    ["Cooking", content.cookTime],
  ].filter(([, value]) => value);
  const thisRecipe = (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      <input type="hidden" name="recipeId" value={recipeId} />
    </>
  );
  const written = { lang: content.language || undefined };
  return (
    <>
      <article className="recipe">
        <h1 {...written}>{content.title}</h1>
        {content.fromPerson && <p>From {content.fromPerson}</p>}
        {content.description && (
          <p className="written" {...written}>
            {content.description}
          </p>
        )}
        {facts.length > 0 && (
          <dl>
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd {...written}>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {content.ingredients.length > 0 && (
          <>
            <h2>Ingredients</h2>
            <ul {...written}>
              {content.ingredients.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </>
        )}
        {content.steps.length > 0 && (
          <>
            <h2>Steps</h2>
            <ol {...written}>
              {content.steps.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ol>
          </>
        )}
        {content.notes && (
          <>
            <h2>Notes</h2>
            <p className="written" {...written}>
              {content.notes}
            </p>
          </>
        )}
        {credits && (
          <p className="note">
            Added by {credits.addedBy ?? "someone who has left"} on{" "}
            {day.format(recipe.addedAt)}.
            {recipe.version > 1 &&
              ` Last changed by ${credits.changedBy ?? "someone who has left"} on ${day.format(recipe.changedAt)}.`}
          </p>
        )}
      </article>
      <p>
        <Link
          href={`/cookbooks/${cookbookId}/recipes/${recipeId}/edit`}
          className="button"
        >
          Edit recipe
        </Link>
      </p>
      {others.length > 0 && (
        <details>
          <summary>Copy to another cookbook…</summary>
          <p>
            Later changes to one do not change the other. In a family’s
            cookbook, everyone in the family can read and edit the copy.
          </p>
          <Form action={copyRecipe} submit="Copy recipe">
            {thisRecipe}
            <label className="field">
              <span>Copy it to</span>
              <select name="toCookbookId">
                {others.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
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
      <p>
        <Link href={`/cookbooks/${cookbookId}`}>Back to the cookbook</Link>
      </p>
    </>
  );
}
