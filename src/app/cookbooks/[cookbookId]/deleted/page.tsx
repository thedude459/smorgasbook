import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
import { BackLink } from "../../../../ui/back-link";
import { Form } from "../../../../ui/form";
import { restoreRecipe } from "../../../actions";
import { forPage, getSignedIn } from "../../../visitor";

export const metadata: Metadata = { title: "Deleted recipes" };

const day = new Intl.DateTimeFormat("en", { dateStyle: "long" });

export default async function DeletedPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/deleted">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks } = await openSite();
  const { cookbook, deleted } = await forPage(() =>
    cookbooks.listDeleted(person, cookbookId),
  );
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Deleted recipes</h1>
      <p>
        A recipe deleted from {cookbook.name} can be restored for 30 days. After
        that it is gone for good.
      </p>
      {deleted.length === 0 ? (
        <p>There are none.</p>
      ) : (
        <ul className="people">
          {deleted.map(({ recipe: { id, content }, deletedAt, goneAfter }) => (
            <li key={id}>
              <h2 lang={content.language || undefined}>{content.title}</h2>
              <p>
                Deleted on {day.format(deletedAt)}. Can be restored until{" "}
                {day.format(goneAfter)}.
              </p>
              <Form action={restoreRecipe} submit={`Restore ${content.title}`}>
                <input type="hidden" name="cookbookId" value={cookbookId} />
                <input type="hidden" name="recipeId" value={id} />
              </Form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
