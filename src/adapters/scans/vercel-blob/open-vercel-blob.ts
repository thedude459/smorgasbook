import { del, get, put } from "@vercel/blob";
import type { ScanStore } from "../../../core/ports/scan-store";
import { guardScans } from "../guard-scans";

/**
 * How to get in: with the identity that Vercel gives to the project, or with
 * a token that does not expire.
 */
type BlobOptions = { storeId: string } | { token: string };

/**
 * Keeps scans in Vercel Blob. The store must be made as private, which cannot
 * be changed later. Every request here asks for private access.
 */
export function openVercelBlob(options: BlobOptions): ScanStore {
  const nameOf = (id: string) => `scans/${id}`;
  const request = () => ({
    ...options,
    abortSignal: AbortSignal.timeout(20_000),
  });

  return guardScans({
    async save(id, file) {
      await put(nameOf(id), Buffer.from(file), {
        ...request(),
        access: "private",
        allowOverwrite: true,
        contentType: "application/octet-stream",
      });
    },

    async read(id) {
      // Not from Vercel's cache, which would still have a deleted scan.
      const found = await get(nameOf(id), {
        ...request(),
        access: "private",
        useCache: false,
      });
      if (!found?.stream) return null;
      return new Uint8Array(await new Response(found.stream).arrayBuffer());
    },

    async delete(ids) {
      if (ids.length > 0) await del(ids.map(nameOf), request());
    },
  });
}
