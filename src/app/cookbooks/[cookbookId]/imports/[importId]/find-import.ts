import { notFound } from "next/navigation";
import { cache } from "react";
import { openSite } from "../../../../../config/site";
import type { OpenImport } from "../../../../../core/recipes/imports";
import { forPage, getSignedIn } from "../../../../visitor";

/** An import, with whether an AI model can read it. */
export type FoundImport = OpenImport & { canRead: boolean };

/** Finds the import a page is about. */
export const findImport = cache(
  async (cookbookId: string, id: string): Promise<FoundImport> => {
    const person = await getSignedIn();
    const { imports } = await openSite();
    if (!imports) notFound();
    const open = await forPage(() => imports.open(person, { cookbookId, id }));
    return { ...open, canRead: imports.canRead };
  },
);
