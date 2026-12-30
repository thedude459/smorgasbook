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
  const { cookbooks, scans } = await openSite();
  const [open, all] = await Promise.all([
    forPage(() => cookbooks.open(person, cookbookId)),
    cookbooks.list(person),
  ]);
  // Its deleted recipes may just have been cleared, after 30 days.
  cleanScansAfterwards();
  return (
    <RecipeList
      {...open}
      all={all}
      keepsScans={scans !== null}
      from={typeof from === "string" ? from : undefined}
    />
  );
}
