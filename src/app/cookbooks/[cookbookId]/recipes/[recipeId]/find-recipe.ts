import { cache } from "react";
import { openSite } from "../../../../../config/site";
import { forPage, getSignedIn } from "../../../../visitor";

/** Finds the recipe a page is about, once for both its title and its text. */
export const findRecipe = cache(async (cookbookId: string, id: string) => {
  const person = await getSignedIn();
  const { cookbooks } = await openSite();
  return forPage(() => cookbooks.findRecipe(person, cookbookId, id));
});
