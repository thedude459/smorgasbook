import { z } from "zod";
import type { RecipeContent } from "./recipe";

/** The parts of a recipe that can hold a doubtful reading. */
export const doubtFields = [
  "title",
  "fromPerson",
  "description",
  "servings",
  "prepTime",
  "cookTime",
  "ingredients",
  "steps",
  "notes",
] as const;

/**
 * Checks a doubt as it is stored with a recipe.
 *
 * It names the words and not their place in a list, so that it stays with
 * them when lines move, and ends by itself when a person changes them.
 */
export const doubtSchema = z.object({
  field: z.enum(doubtFields),
  /** The whole line or text, as it was read. */
  text: z.string(),
  /** The same, read in other ways. */
  otherReadings: z.array(z.string()),
  /** Where it is on the original, if that is known. */
  place: z
    .object({
      scanId: z.string(),
      /** Percent of the picture's height, from its top. */
      top: z.number(),
      bottom: z.number(),
      /** Percent of its width, from its left. All of it if that is not known. */
      left: z.number().default(0),
      right: z.number().default(100),
    })
    .nullable(),
});

/** Something that was hard to read, until a person checks it (IMP-6). */
export type Doubt = z.infer<typeof doubtSchema>;

/**
 * What a person said about each doubt, by its place in the list: "right", the
 * place of another reading, or anything else for "I will write it myself".
 */
export type DoubtAnswers = Readonly<Record<number, string>>;

/**
 * Ends the doubts that a person checked, and those whose words are gone. The
 * others stay.
 *
 * @param content - as the person saves it
 * @param doubts - as they were when the person began
 */
export function settleDoubts(
  content: RecipeContent,
  doubts: readonly Doubt[],
  answers: DoubtAnswers,
): RecipeContent {
  let settled = content;
  const unsure: Doubt[] = [];
  doubts.forEach((doubt, index) => {
    if (!holds(settled, doubt)) return;
    const answer = answers[index];
    if (answer === "right") return;
    const other = doubt.otherReadings[Number(answer || NaN)];
    if (other === undefined) unsure.push(doubt);
    // Our page writes it in the form. This is for browsers without scripts.
    else settled = replace(settled, doubt, other);
  });
  return { ...settled, unsure };
}

function holds(content: RecipeContent, { field, text }: Doubt): boolean {
  const value = content[field];
  return typeof value === "string" ? value === text : value.includes(text);
}

function replace(
  content: RecipeContent,
  { field, text }: Doubt,
  other: string,
): RecipeContent {
  const value = content[field];
  if (typeof value === "string") return { ...content, [field]: other };
  return { ...content, [field]: value.with(value.indexOf(text), other) };
}
