import Link from "next/link";
import type { Cookbook } from "../../core/recipes/cookbook";
import type { OpenCookbook } from "../../core/recipes/cookbooks";
import type { Recipe } from "../../core/recipes/recipe";
import { Menu } from "../../ui/menu";
import { Plate } from "../../ui/plate";

/**
 * What someone sees when they open a cookbook.
 *
 * @param all - every cookbook they can open, to switch between
 */
export function RecipeList({
  cookbook,
  recipes,
  isOwner,
  all,
}: OpenCookbook & { all: Cookbook[] }) {
  const path = `/cookbooks/${cookbook.id}`;
  return (
    <div className="wide">
      {all.length > 1 && (
        <nav className="tabs" aria-label="Cookbooks">
          {all.map(({ id, name, owner }) => (
            <Link
              key={id}
              href={owner.kind === "person" ? "/" : `/cookbooks/${id}`}
              prefetch={false}
              aria-current={id === cookbook.id ? "page" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      <h1>{cookbook.name}</h1>
      {recipes.length === 0 ? (
        <p>
          There are no recipes here yet. What does your family ask for most?
        </p>
      ) : (
        <p className="note">{countRecipes(recipes)}</p>
      )}
      <div className="actions toolbar">
        <Link href={`${path}/new`} className="button">
          Write a recipe
        </Link>
        <Link
          href={`${path}/sharing`}
          className="button quiet"
          prefetch={false}
        >
          Share
        </Link>
        <Menu>
          {cookbook.owner.kind === "family" && (
            <li>
              <Link
                href={`/families/${cookbook.owner.familyId}`}
                prefetch={false}
              >
                Who is in this family
              </Link>
            </li>
          )}
          <li>
            <Link href={`${path}/deleted`} prefetch={false}>
              Deleted recipes
            </Link>
          </li>
          {isOwner && (
            <li>
              <Link href={`${path}/backup`} prefetch={false}>
                Download or restore
              </Link>
            </li>
          )}
        </Menu>
      </div>
      {recipes.length > 0 && <Recipes path={path} recipes={recipes} />}
    </div>
  );
}

/** The recipes in a cookbook, each a link to its page under `path`. */
export function Recipes({
  path,
  recipes,
}: {
  path: string;
  recipes: Pick<Recipe, "id" | "content" | "photo">[];
}) {
  return (
    <ul className="recipes many">
      {recipes.map(({ id, content, photo }) => (
        <li key={id}>
          <Link href={`${path}/recipes/${id}`} prefetch={false}>
            <Plate name={content.fromPerson} />
            <span>
              <strong lang={content.language || undefined}>
                {content.title}
              </strong>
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
      ))}
    </ul>
  );
}

/** Says how many there are. */
export function countRecipes({ length }: unknown[]): string {
  return length === 1 ? "1 recipe" : `${length} recipes`;
}
