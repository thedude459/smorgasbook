import Link from "next/link";
import { openSite } from "../../config/site";
import { CopyLink } from "../../ui/copy-link";
import { Form } from "../../ui/form";
import type { ShareLink } from "../../core/sharing/share-link";
import { shareByLink, showScansToGuests, stopSharing } from "../actions";

/** Makes, shows or turns off the link to a recipe or a whole cookbook. */
export async function ShareLinkForm({
  cookbookId,
  recipeId,
  link,
}: {
  cookbookId: string;
  /** `null` for the whole cookbook. */
  recipeId: string | null;
  /** `null` if it is not shared. */
  link: ShareLink | null;
}) {
  const { settings, scans } = await openSite();
  const what = recipeId ? "this recipe" : "every recipe in this cookbook";
  const qrCode =
    `/cookbooks/${cookbookId}/sharing/qr-code` +
    (recipeId === null ? "" : `?recipe=${recipeId}`);
  const fields = (
    <>
      <input type="hidden" name="cookbookId" value={cookbookId} />
      {recipeId === null ? (
        <input type="hidden" name="whole" value="yes" />
      ) : (
        <input type="hidden" name="recipeId" value={recipeId} />
      )}
    </>
  );
  if (!link) {
    return (
      <>
        <p>
          Anyone who has the link can read {what}, without an account. They
          cannot change anything. You can turn the link off at any time.
        </p>
        <Form key="share" action={shareByLink} submit="Make a link">
          {fields}
        </Form>
      </>
    );
  }
  return (
    <>
      <p>
        Anyone who has this link can read {what}, also if someone passes it on.
      </p>
      <CopyLink link={`${settings.siteUrl}/shared/${link.secret}`} />
      <p>
        <Link href={qrCode} prefetch={false}>
          Show it as a QR code to print
        </Link>
      </p>
      {scans && (
        <Form
          key={link.showsScans ? "hide" : "show"}
          action={showScansToGuests}
          submit={
            link.showsScans ? "Hide the originals" : "Show the originals too"
          }
          quiet
        >
          <p>
            {link.showsScans
              ? "Whoever has the link also sees photos and PDFs of the original."
              : "Photos and PDFs of the original stay hidden from whoever has the link. Old cards can carry names and addresses, and a PDF who made it, so look at them first."}
          </p>
          {fields}
          <input
            type="hidden"
            name="shows"
            value={link.showsScans ? "no" : "yes"}
          />
        </Form>
      )}
      <p>
        Turning it off stops it at once, for everyone. A new link will be a
        different one.
      </p>
      <Form key="stop" action={stopSharing} submit="Turn off the link" danger>
        {fields}
      </Form>
    </>
  );
}
