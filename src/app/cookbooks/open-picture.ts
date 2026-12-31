/** How long a large photo may take on a slow phone. */
const TIME_LIMIT_MS = 60_000;

/**
 * Opens a photo, also a HEIC from an iPhone in a browser that does not know
 * it. The library for that is large, and fetched only then.
 *
 * @returns `null` if it is not a photo that can be opened
 */
export async function openPicture(photo: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(photo);
  } catch {
    // Not a photo, or of a kind that this browser does not know.
    return (await isHeic(photo)) ? openHeic(photo) : null;
  }
}

/** Looks at the file itself, because Windows often names no kind for these. */
async function isHeic(file: Blob): Promise<boolean> {
  const start = await file.slice(4, 12).text();
  return /^ftyp(hei[cmsx]|hev[cmsx]|mif1|msf1)/.test(start);
}

async function openHeic(photo: Blob): Promise<ImageBitmap | null> {
  const data = await photo.arrayBuffer();
  const worker = new Worker("/libraries/heic/heic.worker.js", {
    type: "module",
  });
  try {
    return await new Promise<ImageBitmap | null>((resolve) => {
      worker.onmessage = (event: MessageEvent<ImageBitmap | null>) =>
        resolve(event.data);
      worker.onerror = () => resolve(null);
      setTimeout(() => resolve(null), TIME_LIMIT_MS);
      worker.postMessage(data, [data]);
    });
  } finally {
    worker.terminate();
  }
}
