import { del, get, list, put } from "@vercel/blob";
import { AppError } from "../../../core/errors.ts";
import type { ScanStore } from "../../../core/ports/scan-store";
import { guardScans } from "../guard-scans.ts";

/**
 * How to get in: with the identity that Vercel gives to the project, or with
 * a token that does not expire.
 */
type BlobOptions = { storeId: string } | { token: string };

/**
 * Keeps scans in Vercel Blob. The store must be made as private, which cannot
 * be changed later. Every request here asks for private access, which Vercel
 * says a public store refuses. In case it does not, a file that ends up with a
 * public address is deleted at once.
 */
export function openVercelBlob(options: BlobOptions): ScanStore {
  const prefix = "scans/";
  const nameOf = (id: string) => `${prefix}${id}`;
  const request = () => ({
    ...options,
    abortSignal: AbortSignal.timeout(20_000),
  });

  return guardScans({
    async save(id, file) {
      const { url } = await put(nameOf(id), Buffer.from(file), {
        ...request(),
        access: "private",
        allowOverwrite: true,
        contentType: "application/octet-stream",
      }).catch((error: unknown) => {
        throw saysPublic(error) ? storeIsPublic(error) : error;
      });
      if (isPrivate(url)) return;
      await del(nameOf(id), request());
      throw storeIsPublic();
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

    async list() {
      const ids: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({ ...request(), prefix, cursor });
        ids.push(...page.blobs.map((b) => b.pathname.slice(prefix.length)));
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return ids;
    },
  });
}

/** Any address that is not plainly private counts as public. */
function isPrivate(url: string): boolean {
  return new URL(url).hostname.endsWith(".private.blob.vercel-storage.com");
}

/** Vercel has no code for this, only words, which it may change. */
function saysPublic(error: unknown): boolean {
  return error instanceof Error && /public (store|access)/i.test(error.message);
}

function storeIsPublic(cause?: unknown): AppError {
  return new AppError(
    "service-unavailable",
    "This was not saved, because anyone could open files in this site's Blob store. The person who runs the site has to connect one with private access.",
    { cause },
  );
}
