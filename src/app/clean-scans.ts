import { after } from "next/server";
import { openSite } from "../config/site";

/**
 * Deletes the files of scans that nobody uses any more, once the page has been
 * sent. A failure is only logged, because the next time tries again.
 */
export function cleanScansAfterwards(): void {
  after(async () => {
    try {
      const { scans } = await openSite();
      await scans?.clean();
    } catch (error) {
      const details = error instanceof Error ? error.stack : typeof error;
      console.error("clean-scans: failed", details);
    }
  });
}
