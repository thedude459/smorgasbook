import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../../../../../core/accounts/secrets";
import { sendScan } from "../../../../../../send-scan";

/** Sends the photo of a dish to a guest, or a scan if the link shows them. */
export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/shared/[secret]/recipes/[recipeId]/scans/[scanId]">,
): Promise<Response> {
  const { secret, recipeId, scanId } = await params;
  // Before opening the site, which would wake the database.
  if (!looksLikeSecret(secret)) notFound();
  return sendScan(request, scanId, ({ scans }) =>
    scans.openShared(secret, recipeId, scanId),
  );
}
