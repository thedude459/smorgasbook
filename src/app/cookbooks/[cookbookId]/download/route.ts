import { openSite } from "../../../../config/site";
import { forPage, getSignedIn } from "../../../visitor";

/** Sends the whole cookbook as one file (BOOK-8). */
export async function GET(
  _: Request,
  { params }: RouteContext<"/cookbooks/[cookbookId]/download">,
): Promise<Response> {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks } = await openSite();
  const { name, file } = await forPage(() =>
    cookbooks.download(person, cookbookId),
  );
  const today = new Date().toISOString().slice(0, 10);
  // Only letters and digits, which are safe in a header and a file name.
  const plainName = name.replace(/[^\p{L}\p{N}]+/gu, "-");
  const fileName = encodeURIComponent(`${plainName}-${today}.html`);
  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="cookbook-${today}.html"; filename*=UTF-8''${fileName}`,
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}
