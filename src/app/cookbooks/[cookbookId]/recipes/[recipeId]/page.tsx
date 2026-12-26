import type { Metadata } from "next";
import Link from "next/link";
import { findRecipe } from "./find-recipe";

type Props = PageProps<"/cookbooks/[cookbookId]/recipes/[recipeId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { cookbookId, recipeId } = await params;
  const { content } = await findRecipe(cookbookId, recipeId);
  return { title: content.title };
}

export default async function RecipePage({ params }: Props) {
  const { cookbookId, recipeId } = await params;
  const { content } = await findRecipe(cookbookId, recipeId);
  const facts = [
    ["Servings", content.servings],
    ["Preparation", content.prepTime],
    ["Cooking", content.cookTime],
  ].filter(([, value]) => value);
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
      </article>
      <p>
        <Link
          href={`/cookbooks/${cookbookId}/recipes/${recipeId}/edit`}
          className="button"
        >
          Edit recipe
        </Link>
      </p>
      <p>
        <Link href={`/cookbooks/${cookbookId}`}>Back to the cookbook</Link>
      </p>
    </>
  );
}
