import Link from "next/link";
import type { Cookbook } from "../../core/recipes/cookbook";
import type { OpenCookbook } from "../../core/recipes/cookbooks";
import type { Import } from "../../core/recipes/import";
import { findPersonOf } from "../../core/recipes/people";
import { Menu } from "../../ui/menu";
import { FirstRecipe } from "./first-recipe";
import { Recipes } from "./recipes";
import { PersonRecipes, SetTable } from "./set-table";
import { WaitingImports } from "./waiting-imports";

/**
 * What someone sees when they open a cookbook.
 *
 * @param all - every cookbook they can open, to switch between
 * @param from - what the address asks for: the id of a recipe, to see all from
 *   the same person, or nothing in particular
 */
export function RecipeList({
  cookbook,
  recipes,
  isOwner,
  all,
  keepsScans,
  waiting,
  from,
}: OpenCookbook & {
  all: Cookbook[];
  keepsScans: boolean;
  /** Cards that this person has not finished. */
  waiting: Import[];
  from?: string;
}) {
  const path = `/cookbooks/${cookbook.id}`;
  const person = from ? findPersonOf(recipes, from) : undefined;
  if (person) {
    return (
      <div className="wide">
        <PersonRecipes {...{ person, path }} cookbook={cookbook.name} />
      </div>
    );
  }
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
      <SetTable name={cookbook.name} {...{ recipes, path, from }} />
      <div className="actions toolbar">
        <Link href={`${path}/new`} className="button">
          Add a recipe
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
      <WaitingImports {...{ path, waiting }} />
      {recipes.length > 0 ? (
        <Recipes path={path} recipes={recipes} />
      ) : (
        <FirstRecipe {...{ path, keepsScans }} isAlone={all.length === 1} />
      )}
    </div>
  );
}
