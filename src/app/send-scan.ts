import { notFound } from "next/navigation";
import { openSite, type Site } from "../config/site";
import type { OpenScan } from "../core/recipes/scan-files";
import { forPage } from "./visitor";
import { explainProblem } from "./with-site";

interface SiteWithScans {
  scans: NonNullable<Site["scans"]>;
  imports: NonNullable<Site["imports"]>;
}

/**
 * Sends the file of a scan. The browser keeps a copy but asks each time, so
 * that a scan is gone as soon as someone may no longer see it.
 *
 * @param open - asks the access rule, before anything is sent
 */
export async function sendScan(
  request: Request,
  scanId: string,
  open: (site: SiteWithScans) => Promise<OpenScan>,
): Promise<Response> {
  try {
    const { scans, imports } = await openSite();
    if (!scans || !imports) notFound();
    const scan = await forPage(() => open({ scans, imports }));
    return await respond(request, scanId, scan);
  } catch (error) {
    // Throws "not found" and bugs again, which Next.js handles.
    return new Response(explainProblem(error), { status: 503 });
  }
}

async function respond(
  request: Request,
  scanId: string,
  { type, read }: OpenScan,
): Promise<Response> {
  // A scan never changes, so its id is enough to recognise it.
  const tag = `"${scanId}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: tag };
  if (request.headers.get("if-none-match")?.includes(tag)) {
    return new Response(null, { status: 304, headers });
  }
  const file = await forPage(read);
  return new Response(Buffer.from(file), {
    headers: {
      ...headers,
      // A PDF can hold scripts and links, so it never opens as part of the site.
      "Content-Disposition":
        type === "image/jpeg"
          ? "inline"
          : 'attachment; filename="original-recipe.pdf"',
      "Content-Type": type,
    },
  });
}
