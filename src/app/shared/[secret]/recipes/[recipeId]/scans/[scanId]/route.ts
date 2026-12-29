import { notFound } from "next/navigation";
import { looksLikeSecret } from "../../../../../../../core/accounts/secrets";
import { sendScan } from "../../../../../../send-scan";

/** Sends one scan to a guest, if the link shows them (SHR-8). */
export async function GET(
  request: Request,
  {
    params,
  }: RouteContext<"/shared/[secret]/recipes/[recipeId]/scans/[scanId]">,
): Promise<Response> {
  const { secret, recipeId, scanId } = await params;
  // Before opening the site, which would wake the database.
  if (!looksLikeSecret(secret)) notFound();
  return sendScan(request, scanId, (scans) =>
    scans.openShared(secret, recipeId, scanId),
  );
}
