import { sendScan } from "../../../../../../send-scan";
import { getSignedIn } from "../../../../../../visitor";

/** Sends a photo of an import, only to the person who added it (IMP-7). */
export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/cookbooks/[cookbookId]/imports/[importId]/scans/[scanId]">,
): Promise<Response> {
  const person = await getSignedIn();
  const { cookbookId, importId, scanId } = await params;
  return sendScan(request, scanId, ({ imports }) =>
    imports.openPage(person, { cookbookId, id: importId }, scanId),
  );
}
