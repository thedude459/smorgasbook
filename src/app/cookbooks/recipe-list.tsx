import Link from "next/link";
import type { Cookbook } from "../../core/recipes/cookbook";
import type { OpenCookbook } from "../../core/recipes/cookbooks";
import type { Recipe } from "../../core/recipes/recipe";
import { shortenStory } from "../../core/recipes/story";
import { listPeople } from "../../core/recipes/suggestions";
import { Menu } from "../../ui/menu";
import { Plate } from "../../ui/plate";
import { JarLabel, Table } from "../../ui/table";

/** How many plates fit on the table: two rows on a phone. */
const MOST_PLATES = 6;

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
      <SetTable name={cookbook.name} recipes={recipes} />
      {recipes.length === 0 && (
        <p>
          There are no recipes here yet. What does your family ask for most?
        </p>
      )}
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
      {recipes.length > 0 && <Recipes path={path} recipes={recipes} />}
    </div>
  );
}

/** The name of a cookbook on a table, with a place for those who fill it. */
export function SetTable({
  name,
  recipes,
  note = "",
}: {
  name: string;
  recipes: Pick<Recipe, "content">[];
  /** Goes on after the number of recipes. */
  note?: string;
}) {
  const people = listPeople(recipes.map(({ content }) => content));
  const from =
    people.length > 0
      ? ` from ${count(people.length, "person", "people")}`
      : "";
  return (
    <Table>
      <JarLabel title={name}>
        {recipes.length > 0 &&
          `${count(recipes.length, "recipe", "recipes")}${from}${note}`}
      </JarLabel>
      {people.length > 0 && (
        <ul role="list" className="places" aria-label="People">
          {people.slice(0, MOST_PLATES).map((person) => (
            <li key={person}>
              <Plate name={person} />
              {person}
            </li>
          ))}
        </ul>
      )}
    </Table>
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

/** Says how many there are. */
function count(number: number, one: string, many: string): string {
  return `${number} ${number === 1 ? one : many}`;
}
