import type { Metadata } from "next";
import Link from "next/link";
import { openSite } from "../../../../config/site";
import { BackLink } from "../../../../ui/back-link";
import { Form } from "../../../../ui/form";
import { stopSharing } from "../../../actions";
import { forPage, getSignedIn } from "../../../visitor";
import { ShareLinkForm } from "../../share-link-form";

export const metadata: Metadata = { title: "Share by link" };

export default async function SharingPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/sharing">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { sharing } = await openSite();
  const { cookbook, isOwner, isWholeShared, link, recipes } = await forPage(
    () => sharing.list(person, cookbookId),
  );
  const open = recipes.filter(({ isDeleted }) => !isDeleted);
  const deleted = recipes.filter(({ isDeleted }) => isDeleted);
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Share by link</h1>
      <h2>The whole of {cookbook.name}</h2>
      {isOwner ? (
        <ShareLinkForm cookbookId={cookbookId} recipeId={null} link={link} />
      ) : (
        <p>
          {isWholeShared
            ? "An owner has shared the whole cookbook by link. Only an owner can turn that off."
            : "The whole cookbook is not shared. Only an owner of the family can do that."}
        </p>
      )}
      <h2>Single recipes</h2>
      {open.length === 0 ? (
        <p>None are shared. To share one, open it and press Share.</p>
      ) : (
        <>
          <p>Choose a recipe to copy its link, or to turn it off.</p>
          <ul className="links">
            {open.map(({ id, content }) => (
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
      {deleted.length > 0 && (
        <>
          <h2>Deleted recipes</h2>
          <p>
            Links to these open nothing now, but work again if someone restores
            the recipe.
          </p>
          <ul className="people">
            {deleted.map(({ id, content }) => (
              <li key={id}>
                <h3 lang={content.language || undefined}>{content.title}</h3>
                <Form
                  action={stopSharing}
                  submit={`Turn off the link to ${content.title}`}
                  danger
                >
                  <input type="hidden" name="cookbookId" value={cookbookId} />
                  <input type="hidden" name="recipeId" value={id} />
                </Form>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
