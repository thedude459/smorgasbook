import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../../config/site";
import type { RecipeContent } from "../../../../../core/recipes/recipe";
import { BackLink } from "../../../../../ui/back-link";
import { Form } from "../../../../../ui/form";
import { copyRecipe, deleteRecipe } from "../../../../actions";
import { getSignedIn } from "../../../../visitor";
import { Plate } from "../../../../../ui/plate";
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
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <article className="recipe wide">
        <h1 {...written}>{content.title}</h1>
        {content.fromPerson && (
          <p className="from">
            <Plate name={content.fromPerson} />
            <span>From {content.fromPerson}</span>
          </p>
        )}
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
        <Cooking content={content} />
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
      <p className="actions">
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
    </>
  );
}

/** What someone follows while cooking. Ticks are not kept. */
function Cooking({
  content: { ingredients, steps, language },
}: {
  content: RecipeContent;
}) {
  const written = { lang: language || undefined };
  return (
    <div className="cooking">
      {ingredients.length > 0 && (
        <section>
          <h2>Ingredients</h2>
          {/* Safari does not read out a list without dots, unless told to. */}
          <ul role="list" {...written}>
            {ingredients.map((line, index) => (
              <li key={index}>
                <label>
                  <input type="checkbox" />
                  <span>{line}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}
      {steps.length > 0 && (
        <section>
          <h2>Steps</h2>
          <ol role="list" {...written}>
            {steps.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
