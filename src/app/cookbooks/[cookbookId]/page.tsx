import type { Metadata } from "next";
import { openSite } from "../../../config/site";
import { cleanScansAfterwards } from "../../clean-scans";
import { forPage, getSignedIn } from "../../visitor";
import { RecipeList } from "../recipe-list";

export const metadata: Metadata = { title: "Cookbook" };

export default async function CookbookPage({
  params,
  searchParams,
}: PageProps<"/cookbooks/[cookbookId]">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { from } = await searchParams;
  const { cookbooks, imports } = await openSite();
  const [open, all, waiting] = await Promise.all([
    forPage(() => cookbooks.open(person, cookbookId)),
    cookbooks.list(person),
    forPage(() => imports?.listWaiting(person, cookbookId) ?? []),
  ]);
  // Its deleted recipes may just have been cleared, after 30 days.
  cleanScansAfterwards();
  return (
    <RecipeList
      {...open}
      all={all}
      keepsScans={imports !== null}
      waiting={waiting}
      from={typeof from === "string" ? from : undefined}
    />
  );
}
