import libheif from "./libheif-bundle.mjs";

/**
 * Opens a HEIC photo, apart from the page. It is not bundled, so that the
 * library beside it stays a file of its own (docs/decisions/0010).
 *
 * It is sent the photo as an ArrayBuffer, and sends back an ImageBitmap, or
 * `null` if it cannot open it.
 */
self.onmessage = async (event) => {
  // Browsers leave it empty for the page that started this worker, which is
  // the only one that can reach it.
  if (event.origin !== "" && event.origin !== self.location.origin) return;
  self.postMessage(await open(event.data).catch(() => null));
};

/** @param {ArrayBuffer} photo */
async function open(photo) {
  const library = await libheif();
  const [picture] = new library.HeifDecoder().decode(new Uint8Array(photo));
  if (!picture) return null;
  const pixels = new ImageData(picture.get_width(), picture.get_height());
  const isDrawn = await new Promise((resolve) =>
    picture.display(pixels, (drawn) => resolve(drawn !== null)),
  );
  return isDrawn ? createImageBitmap(pixels) : null;
}
