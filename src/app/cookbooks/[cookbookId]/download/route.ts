import { openSite } from "../../../../config/site";
import { isAppError } from "../../../../core/errors";
import { forPage, getSignedIn } from "../../../visitor";
import { writeZip } from "./write-zip";

/** Sends the whole cookbook as one file, a zip if it has scans (BOOK-8). */
export async function GET(
  _: Request,
  { params }: RouteContext<"/cookbooks/[cookbookId]/download">,
): Promise<Response> {
  const person = await getSignedIn();
  const { cookbookId } = await params;
  const { cookbooks, scans: keeper } = await openSite();
  const { name, file, scans } = await forPage(() =>
    cookbooks.download(person, cookbookId, keeper !== null),
  );
  const today = new Date().toISOString().slice(0, 10);
  // Only letters and digits, which are safe in a header and a file name.
  const plainName = `${name.replace(/[^\p{L}\p{N}]+/gu, "-")}-${today}`;
  if (!keeper || scans.length === 0) {
    return send(file, plainName, today, "html");
  }

  // Asks the access rule for each one. Someone may remove one meanwhile.
  const readScan = async (recipeId: string, scanId: string) => {
    try {
      const recipe = { cookbookId, id: recipeId };
      return await (await keeper.open(person, recipe, scanId)).read();
    } catch (error) {
      if (isAppError(error) && error.kind === "not-found") return null;
      throw error;
    }
  };
  const files = [
    { path: `${plainName}.html`, read: async () => file },
    ...scans.map(({ path, recipeId, scanId }) => ({
      path,
      read: () => readScan(recipeId, scanId),
    })),
  ];
  return send(writeZip(files), plainName, today, "zip");
}

function send(
  body: BodyInit,
  plainName: string,
  today: string,
  kind: "html" | "zip",
): Response {
  const fileName = encodeURIComponent(`${plainName}.${kind}`);
  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="cookbook-${today}.${kind}"; filename*=UTF-8''${fileName}`,
      "Content-Type":
        kind === "html" ? "text/html; charset=utf-8" : "application/zip",
    },
  });
}
