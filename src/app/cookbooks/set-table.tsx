import Link from "next/link";
import {
  groupByPerson,
  type PersonWithRecipes,
} from "../../core/recipes/people";
import type { Recipe } from "../../core/recipes/recipe";
import { BackLink } from "../../ui/back-link";
import { Plate } from "../../ui/plate";
import { JarLabel, Table } from "../../ui/table";
import { Recipes, type ListedRecipe } from "./recipes";

/** How many plates fit on the table: two rows on a phone. */
const MOST_PLATES = 6;

/** Asks for the plates of all people, in place of the id of a recipe. */
const EVERYONE = "everyone";

/** The name of a cookbook on a table, with a place for those who fill it. */
export function SetTable({
  name,
  recipes,
  path,
  from,
  note = "",
}: {
  name: string;
  recipes: Pick<Recipe, "id" | "content">[];
  /** The address of the cookbook. */
  path: string;
  /** What its address asks for. */
  from?: string;
  /** Goes on after the number of recipes. */
  note?: string;
}) {
  const people = groupByPerson(recipes);
  const names =
    people.length > 0
      ? ` from ${count(people.length, "person", "people")}`
      : "";
  const shown = from === EVERYONE ? people : people.slice(0, MOST_PLATES);
  return (
    <Table>
      <JarLabel title={name}>
        {recipes.length > 0
          ? `${countRecipes(recipes)}${names}${note}`
          : "There are no recipes here yet"}
      </JarLabel>
      {recipes.length === 0 && (
        <div className="places" aria-hidden="true">
          <span className="plate free" />
          <span className="plate free" />
          <span className="plate free" />
        </div>
      )}
      {people.length > 0 && (
        <ul role="list" className="places" aria-label="People">
          {shown.map((person) => (
            <li key={person.name}>
              <Link
                href={`${path}?from=${person.recipes[0]!.id}`}
                prefetch={false}
              >
                <Plate name={person.name} />
                {person.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shown.length < people.length && (
        <Link
          href={`${path}?from=${EVERYONE}`}
          className="button soft"
          prefetch={false}
        >
          Show all {people.length} people
        </Link>
      )}
    </Table>
  );
}

/** The recipes of one person in a cookbook (BOOK-18). */
export function PersonRecipes({
  person: { name, recipes },
  cookbook,
  path,
}: {
  person: PersonWithRecipes<ListedRecipe>;
  /** What the cookbook is called. */
  cookbook: string;
  path: string;
}) {
  return (
    <>
      <BackLink href={path}>All recipes</BackLink>
      <Table>
        <Plate name={name} />
        <JarLabel title={name}>
          {countRecipes(recipes)} in {cookbook}
        </JarLabel>
      </Table>
      <Recipes path={path} recipes={recipes} />
    </>
  );
}

function countRecipes({ length }: unknown[]): string {
  return count(length, "recipe", "recipes");
}

function count(number: number, one: string, many: string): string {
  return `${number} ${number === 1 ? one : many}`;
}
