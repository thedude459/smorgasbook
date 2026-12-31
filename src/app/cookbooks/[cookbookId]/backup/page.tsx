import type { Metadata } from "next";
import { openSite } from "../../../../config/site";
import { MAX_FILE_BYTES } from "../../../../core/recipes/cookbook-file";
import type { DownloadPart } from "../../../../core/recipes/download-parts";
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
  const { name, parts } = await forPage(() =>
    cookbooks.planDownload(person, cookbookId, scans !== null),
  );
  const download = `/cookbooks/${cookbookId}/download`;
  return (
    <>
      <BackLink href={`/cookbooks/${cookbookId}`}>
        Back to the cookbook
      </BackLink>
      <h1>Download or restore</h1>
      <h2>Download {name}</h2>
      <p>
        {parts.length === 1
          ? "You get one file with every recipe. It opens"
          : `This cookbook is large, so it comes in ${parts.length} parts. Each is a file with some of the recipes, so download them all, and wait for each to finish. They open`}{" "}
        in any browser, also without this site. Download the cookbook again now
        and then, and keep it somewhere safe. Anyone who has a file can read the
        recipes in it.
        {scans &&
          " If any recipe has photos or PDFs, you get a zip file with those beside it."}
      </p>
      <p className="actions">
        {parts.map((part) => (
          <a
            key={part.number}
            href={
              parts.length === 1 ? download : `${download}?${toQuery(part)}`
            }
            className="button"
          >
            {parts.length === 1
              ? "Download the cookbook"
              : `Download part ${part.number}`}
          </a>
        ))}
      </p>
      <h2>Restore from a file</h2>
      <p>
        This adds the recipes from a downloaded file to {name}. Recipes that are
        here now stay as they are, and one that says exactly the same is not
        added twice. If the cookbook came in parts, do this with each of them.
      </p>
      <RestoreForm
        cookbookId={cookbookId}
        maxPageBytes={MAX_FILE_BYTES}
        maxScanBytes={MAX_SCAN_BYTES}
      />
    </>
  );
}

function toQuery({ number, count, from, to }: DownloadPart): string {
  return new URLSearchParams({
    number: String(number),
    count: String(count),
    from,
    ...(to === null ? {} : { to }),
  }).toString();
}
