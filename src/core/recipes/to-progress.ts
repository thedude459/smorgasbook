import { randomUUID } from "node:crypto";
import type { Doubt } from "./doubt";
import type { FoundRecipe, ImportProgress } from "./import";
import type { Reading } from "./read-recipes";
import { recipeContentSchema } from "./recipe";

type ReadRecipe = Reading["recipes"][number];

/** The parts that can have several lines. */
const LONG = ["description", "notes"];

/**
 * Prepares what was read for a person to check.
 *
 * No photo may get lost. One that no recipe is on goes with the recipe if
 * there is only one, because it is likely its other side. Otherwise it waits
 * as a recipe of its own, to write by hand or leave out.
 *
 * @param scanIds - of the pages, in the order they were read
 */
export function toProgress(
  reading: Reading,
  scanIds: readonly string[],
): ImportProgress {
  const recipes = reading.recipes.map((recipe) => toFound(recipe, scanIds));
  const [first, ...others] = recipes;
  const used = new Set(recipes.flatMap((recipe) => recipe.scanIds));
  const left = scanIds.filter((id) => !used.has(id));
  if (first && others.length === 0) first.scanIds = [...scanIds];
  if (others.length > 0) {
    const content = recipeContentSchema.parse({
      title: "",
      language: first!.content.language,
    });
    for (const id of left) {
      recipes.push({
        id: randomUUID(),
        content,
        scanIds: [id],
        isSaved: false,
      });
    }
  }
  const problems = new Map(
    reading.unreadable.map(({ page, problem }) => [scanIds[page], problem]),
  );
  return {
    kind: "read",
    recipes,
    unreadable: left.map((scanId) => ({
      scanId,
      problem: problems.get(scanId) ?? "other",
    })),
  };
}

function toFound(
  { content, pages, doubts }: ReadRecipe,
  scanIds: readonly string[],
): FoundRecipe {
  const unsure = doubts.map(({ field, text, otherReadings, place }): Doubt => {
    const isLong = LONG.includes(field);
    return {
      field,
      text,
      otherReadings: isLong
        ? otherReadings
        : otherReadings.map((other) => other.replaceAll("\n", " ")),
      place: place && {
        scanId: scanIds[place.page]!,
        top: place.top,
        bottom: place.bottom,
        left: place.left,
        right: place.right,
      },
    };
  });
  return {
    id: randomUUID(),
    content: { ...content, unsure },
    scanIds: pages.map((page) => scanIds[page]!),
    isSaved: false,
  };
}
