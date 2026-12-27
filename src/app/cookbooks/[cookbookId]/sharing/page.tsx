import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../config/site";
import { BackLink } from "../../../../ui/back-link";
import { forPage, getSignedIn } from "../../../visitor";
import { ShareLinkForm } from "../../share-link-form";

export const metadata: Metadata = { title: "Share by link" };

export default async function SharingPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/sharing">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { sharing } = await openSite();
  const { cookbook, isOwner, isWholeShared, secret, recipes } = await forPage(
    () => sharing.list(person, cookbookId),
  );
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Share by link</h1>
      <h2>The whole of {cookbook.name}</h2>
      {isOwner ? (
        <ShareLinkForm
          cookbookId={cookbookId}
          recipeId={null}
          secret={secret}
        />
      ) : (
        <p>
          {isWholeShared
            ? "An owner has shared the whole cookbook by link. Only an owner can turn that off."
            : "The whole cookbook is not shared. Only an owner of the family can do that."}
        </p>
      )}
      <h2>Single recipes</h2>
      {recipes.length === 0 ? (
        <p>None are shared. To share one, open it and press Share.</p>
      ) : (
        <>
          <p>Choose a recipe to copy its link, or to turn it off.</p>
          <ul className="links">
            {recipes.map(({ id, content }) => (
              <li key={id}>
                <Link
                  href={`/cookbooks/${cookbookId}/recipes/${id}/sharing`}
                  prefetch={false}
                  lang={content.language || undefined}
                >
                  {content.title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
