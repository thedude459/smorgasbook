import type { Doubt } from "./doubt";
import type { FoundRecipe } from "./import";
import type { RecipeContent } from "./recipe";

/** The parts that hold one thing, such as a name. */
const SINGLE = [
  "title",
  "fromPerson",
  "servings",
  "prepTime",
  "cookTime",
] as const;

/**
 * Puts two recipes together that are really one, such as both sides of a card.
 * Every word of both is kept. What only one place can hold, such as a second
 * title, goes to the notes. What is in doubt stays so.
 */
export function joinFound(a: FoundRecipe, b: FoundRecipe): FoundRecipe {
  const [first, second] = [a.content, b.content];
  const spare = SINGLE.filter(
    (field) => first[field] && second[field] && first[field] !== second[field],
  ).map((field) => second[field]);
  const joined: RecipeContent = {
    ...first,
    ...Object.fromEntries(
      SINGLE.map((field) => [field, first[field] || second[field]]),
    ),
    description: joinTexts(first.description, second.description),
    ingredients: [...first.ingredients, ...second.ingredients],
    steps: [...first.steps, ...second.steps],
    notes: joinTexts(first.notes, ...spare, second.notes),
    language: first.language || second.language,
  };
  const unsure = [...first.unsure, ...second.unsure].map((doubt) =>
    followDoubt(doubt, joined),
  );
  return {
    ...a,
    scanIds: [...new Set([...a.scanIds, ...b.scanIds])],
    content: { ...joined, unsure },
  };
}

/** Finds the words of a doubt again, which can now be in a longer text. */
function followDoubt(doubt: Doubt, joined: RecipeContent): Doubt {
  const { field, text } = doubt;
  if (field === "ingredients" || field === "steps") return doubt;
  const target = joined[field].includes(text) ? field : "notes";
  const whole = joined[target];
  return {
    ...doubt,
    field: target,
    text: whole,
    otherReadings: doubt.otherReadings.map((other) =>
      whole.replace(text, () => other),
    ),
  };
}

function joinTexts(...texts: string[]): string {
  return [...new Set(texts)].filter(Boolean).join("\n\n");
}
