import { sendScan } from "../../../../../../send-scan";
import { getSignedIn } from "../../../../../../visitor";

/** Sends one scan of a recipe (BOOK-6), or the photo of the dish (BOOK-11). */
export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/cookbooks/[cookbookId]/recipes/[recipeId]/scans/[scanId]">,
): Promise<Response> {
  const person = await getSignedIn();
  const { cookbookId, recipeId, scanId } = await params;
  return sendScan(request, scanId, ({ scans }) =>
    scans.open(person, { cookbookId, id: recipeId }, scanId),
  );
}
