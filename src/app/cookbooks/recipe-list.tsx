import Link from "next/link";
import type { OpenCookbook } from "../../core/recipes/cookbooks";

/** What someone sees when they open a cookbook. */
export function RecipeList({ cookbook, recipes, isOwner }: OpenCookbook) {
  const path = `/cookbooks/${cookbook.id}`;
  return (
    <>
      <h1>{cookbook.name}</h1>
      {recipes.length === 0 ? (
        <p>
          There are no recipes here yet. What does your family ask for most?
        </p>
      ) : (
        <ul className="recipes">
          {recipes.map(({ id, content }) => (
            <li key={id}>
              <Link href={`${path}/recipes/${id}`} prefetch={false}>
                <span lang={content.language || undefined}>
                  {content.title}
                </span>
                {content.fromPerson && <small>{content.fromPerson}</small>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p>
        <Link href={`${path}/new`} className="button">
          Write a recipe
        </Link>
      </p>
      {cookbook.owner.kind === "family" && (
        <p>
          <Link href={`/families/${cookbook.owner.familyId}`}>
            Who is in this family
          </Link>
        </p>
      )}
      <p>
        <Link href={`${path}/deleted`} prefetch={false}>
          Deleted recipes
        </Link>
      </p>
      {isOwner && (
        <p>
          <Link href={`${path}/backup`} prefetch={false}>
            Download or restore
          </Link>
        </p>
      )}
    </>
  );
}
