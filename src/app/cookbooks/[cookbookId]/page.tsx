import type { Metadata } from "next";
import { openSite } from "../../../config/site";
import { forPage, getSignedIn } from "../../visitor";
import { RecipeList } from "../recipe-list";

export const metadata: Metadata = { title: "Cookbook" };

export default async function CookbookPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks } = await openSite();
  const open = await forPage(() => cookbooks.open(person, cookbookId));
  return <RecipeList {...open} />;
}
