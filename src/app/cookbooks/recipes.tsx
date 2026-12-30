import Link from "next/link";
import type { Recipe } from "../../core/recipes/recipe";
import { shortenStory } from "../../core/recipes/story";
import { Plate } from "../../ui/plate";

/** What a list shows of a recipe. */
export type ListedRecipe = Pick<Recipe, "id" | "content" | "photo">;

/** The recipes in a cookbook, each a link to its page under `path`. */
export function Recipes({
  path,
  recipes,
}: {
  path: string;
  recipes: ListedRecipe[];
}) {
  return (
    <ul className="recipes many">
      {recipes.map(({ id, content, photo }) => {
        const story = shortenStory(content.description);
        const written = { lang: content.language || undefined };
        return (
          <li key={id}>
            <Link href={`${path}/recipes/${id}`} prefetch={false}>
              <Plate name={content.fromPerson} />
              <span>
                <strong {...written}>{content.title}</strong>
                {story && (
                  <span className="story" {...written}>
                    {story}
                  </span>
                )}
                {content.fromPerson && <small>{content.fromPerson}</small>}
              </span>
              {photo && (
                // Next.js would keep a copy that anyone can ask for.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`${path}/recipes/${id}/scans/${photo.smallId}`}
                  alt=""
                  loading="lazy"
                />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
