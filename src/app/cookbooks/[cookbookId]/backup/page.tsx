import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
import { MAX_FILE_BYTES } from "../../../../core/recipes/cookbook-file";
import { MAX_SCAN_BYTES } from "../../../../core/recipes/scan";
import { BackLink } from "../../../../ui/back-link";
import { forPage, getSignedIn } from "../../../visitor";
import { RestoreForm } from "./restore-form";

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
          " If there are photos or PDFs of the originals, it is a zip file with those beside it."}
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
      <RestoreForm
        cookbookId={cookbookId}
        maxPageBytes={MAX_FILE_BYTES}
        maxScanBytes={MAX_SCAN_BYTES}
      />
    </>
  );
}
