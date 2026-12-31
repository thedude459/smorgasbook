import { z } from "zod";
import { doubtSchema } from "./doubt.ts";
import type { Scan } from "./scan";

/**
 * What a recipe says, kept in their own words.
 *
 * Only the title is required. An empty text or list means "not written down".
 * New fields need a default, so that recipes stored earlier can still be read.
 */
export const recipeContentSchema = z.object({
  title: z.string(),
  /** Whose recipe it is, such as "Grandma Rose". */
  fromPerson: z.string().default(""),
  /** The story behind it. */
  description: z.string().default(""),
  /** As written, such as "4 to 6". */
  servings: z.string().default(""),
  /** As written, such as "about an hour". */
  prepTime: z.string().default(""),
  /** As written, such as "until golden". */
  cookTime: z.string().default(""),
  /** One entry for each line. Headings are lines too, see `rows.ts`. */
  ingredients: z.array(z.string()).default([]),
  /** One entry for each step or heading. */
  steps: z.array(z.string()).default([]),
  notes: z.string().default(""),
  tags: z.array(z.string()).default([]),
  /** A language tag such as "en", "sv" or "fr-CA". Empty when unknown. */
  language: z.string().default(""),
  /** What nobody has checked since an AI model read it (IMP-6). */
  unsure: z.array(doubtSchema).default([]),
});

/** What a recipe says. */
export type RecipeContent = z.infer<typeof recipeContentSchema>;

/** A photo of the dish (BOOK-11), always a JPEG. */
export interface DishPhoto {
  /** Of its file in the scan store. */
  id: string;
  /** The same for a small copy, for lists. */
  smallId: string;
}

/** A recipe in a cookbook. */
export interface Recipe {
  id: string;
  cookbookId: string;
  content: RecipeContent;
  /** Photos and PDFs of the original, in the order they were added. */
  scans: Scan[];
  /** `null` if there is none, which is just as good. */
  photo: DishPhoto | null;
  /** A person's id. That person may since have deleted their account. */
  addedBy: string;
  addedAt: Date;
  /** A person's id. That person may since have deleted their account. */
  changedBy: string;
  changedAt: Date;
  /** Starts at 1 and goes up with every edit, to notice when two collide. */
  version: number;
  /** When it was deleted, or `null` if it was not. */
  deletedAt: Date | null;
  /** The id of the recipe it was copied from, or `null`. */
  copiedFrom: string | null;
}
