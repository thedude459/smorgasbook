/** The token that the stand-in accepts. Its store is named "teststore". */
export const standInToken = "vercel_blob_rw_teststore_madeup";

const API = "https://vercel.com/api/blob";

/**
 * Takes the place of `fetch`, and answers as Vercel Blob does, which has no
 * version to run on one's own computer. It is stricter: whatever our adapter
 * should never ask for, such as a public file, is an error.
 *
 * This shows that we use Vercel's library correctly, not that Vercel still
 * works this way. That is checked by hand before each release.
 *
 * @param access - how the store was made
 * @param files - what is in it, by name
 */
export function makeVercelBlobStandIn(
  access: "private" | "public" = "private",
  files = new Map<string, Uint8Array>(),
): typeof fetch {
  const store = `https://teststore.${access}.blob.vercel-storage.com`;
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (request.headers.get("authorization") !== `Bearer ${standInToken}`) {
      return refuse(403, "forbidden");
    }

    if (url.origin === store && request.method === "GET") {
      if (url.searchParams.get("cache") !== "0") {
        return refuse(400, "bad_request");
      }
      const file = files.get(url.pathname.slice(1));
      return file ? new Response(Buffer.from(file)) : refuse(404, "not_found");
    }

    if (!url.href.startsWith(API)) return refuse(400, "bad_request");
    if (request.method === "GET") return list(files, url.searchParams);
    if (request.method === "PUT") {
      const { headers } = request;
      if (headers.get("x-vercel-blob-access") !== "private") {
        return refuse(400, "bad_request");
      }
      const pathname = url.searchParams.get("pathname")!;
      if (files.has(pathname) && headers.get("x-allow-overwrite") !== "1") {
        return refuse(400, "bad_request");
      }
      files.set(pathname, new Uint8Array(await request.arrayBuffer()));
      return Response.json({ url: `${store}/${pathname}`, pathname });
    }
    if (request.method === "POST" && url.pathname.endsWith("/delete")) {
      const { urls } = (await request.json()) as { urls: string[] };
      for (const pathname of urls) files.delete(pathname);
      return Response.json(null);
    }
    return refuse(400, "bad_request");
  };
}

function refuse(status: number, code: string): Response {
  return Response.json({ error: { code, message: code } }, { status });
}

/** Two at a time, so that a list of any length needs several requests. */
function list(files: Map<string, unknown>, asked: URLSearchParams): Response {
  const start = Number(asked.get("cursor") ?? 0);
  const prefix = asked.get("prefix")!;
  const names = [...files.keys()].filter((name) => name.startsWith(prefix));
  return Response.json({
    blobs: names.slice(start, start + 2).map((pathname) => ({ pathname })),
    hasMore: start + 2 < names.length,
    cursor: String(start + 2),
  });
}
