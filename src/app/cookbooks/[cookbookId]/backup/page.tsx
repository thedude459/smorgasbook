import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
import { MAX_FILE_BYTES } from "../../../../core/recipes/cookbook-file";
import { BackLink } from "../../../../ui/back-link";
import { FileField } from "../../../../ui/file-field";
import { Form } from "../../../../ui/form";
import { restoreCookbook } from "../../../actions";
import { forPage, getSignedIn } from "../../../visitor";

export const metadata: Metadata = { title: "Download or restore" };

export default async function BackupPage({
  params,
}: PageProps<"/cookbooks/[cookbookId]/backup">) {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks, scans } = await openSite();
  const { name } = await forPage(() =>
    cookbooks.openAsOwner(person, cookbookId),
  );
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Download or restore</h1>
      <h2>Download {name}</h2>
      <p>
        You get one file with every recipe. It opens in any browser, also
        without this site. Download a new one now and then, and keep it
        somewhere safe. Anyone who has the file can read the recipes.
        {scans &&
          " Photos and PDFs of the originals are not in it yet, so keep those too."}
      </p>
      <p>
        <a href={`/cookbooks/${cookbookId}/download`} className="button">
          Download the cookbook
        </a>
      </p>
      <h2>Restore from a file</h2>
      <p>
        This adds the recipes from a downloaded file to {name}. Recipes that are
        here now stay as they are, and one that says exactly the same is not
        added twice.
      </p>
      <Form action={restoreCookbook} submit="Restore from this file">
        <input type="hidden" name="cookbookId" value={cookbookId} />
        <FileField
          label="The downloaded file"
          name="file"
          accept=".html,text/html"
          maxBytes={MAX_FILE_BYTES}
        />
      </Form>
    </>
  );
}
