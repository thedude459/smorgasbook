import { z } from "zod";
import { recipeContentSchema } from "./recipe.ts";
import type { Scan } from "./scan";

/** Checks how far an import is, as it is stored. */
export const importProgressSchema = z.discriminatedUnion("kind", [
  /** Its pages are being added, or wait for the person to go on. */
  z.object({ kind: z.literal("adding") }),
  z.object({
    kind: z.literal("reading"),
    /** ISO 8601. Later than this, the reading was cut short. */
    until: z.string(),
  }),
  z.object({
    kind: z.literal("failed"),
    /** What happened and what to do, for the person. */
    message: z.string(),
  }),
  z.object({
    kind: z.literal("read"),
    recipes: z.array(
      z.object({
        /** The recipe keeps it when it is saved. */
        id: z.string(),
        /** As it was read. Nobody has checked it yet (IMP-7). */
        content: recipeContentSchema,
        /** The pages it is on. */
        scanIds: z.array(z.string()),
        isSaved: z.boolean(),
      }),
    ),
    /** Pages without a recipe that could be read. */
    unreadable: z.array(
      z.object({
        scanId: z.string(),
        problem: z.enum(["too-dark", "blurry", "cut-off", "other"]),
      }),
    ),
  }),
]);

/** How far an import is. */
export type ImportProgress = z.infer<typeof importProgressSchema>;

/** A recipe that was read, and waits for a person to check it. */
export type FoundRecipe = Extract<
  ImportProgress,
  { kind: "read" }
>["recipes"][number];

/**
 * Photos on their way to becoming recipes. Only the person who added them can
 * see them, and what was read from them, until each recipe is saved (IMP-7).
 */
export interface Import {
  id: string;
  /** Where its recipes will go (IMP-10). */
  cookbookId: string;
  addedBy: string;
  addedAt: Date;
  /** In the order the person chose. */
  pages: Scan[];
  progress: ImportProgress;
  /** Starts at 1 and goes up with every change, to notice when two collide. */
  version: number;
}
