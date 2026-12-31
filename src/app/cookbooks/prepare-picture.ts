/** Large enough to read handwriting, and for the AI models that will. */
const SCAN_SIDE = 2576;

/** Large enough for a photo as wide as a recipe. */
const PHOTO_SIDE = 1600;

/** For lists, also on a sharp screen. */
const SMALL_SIDE = 320;

const CANNOT_OPEN =
  "This photo cannot be opened here. Try another browser, or save it as a JPEG first.";

/**
 * Makes a photo ready to send: smaller, the right way up, and without notes
 * such as where it was taken. A PDF stays as it is.
 *
 * @returns the file to send, or what is wrong with this one
 */
export async function prepareScan(
  file: File,
  maxBytes: number,
): Promise<Blob | string> {
  const scan =
    file.type === "application/pdf" ? file : await shrink(file, SCAN_SIDE);
  if (!scan) return CANNOT_OPEN;
  if (scan.size > maxBytes) {
    return "This file is too large. It can have 4 MB at most.";
  }
  return scan;
}

/**
 * Makes a photo of a card ready to be read.
 *
 * @returns the file to send, or what is wrong with this one
 */
export async function preparePage(
  file: File,
  maxBytes: number,
): Promise<Blob | string> {
  if (file.type === "application/pdf") {
    return "Only photos can be read here for now. You can add a PDF to a recipe that is saved.";
  }
  return prepareScan(file, maxBytes);
}

/**
 * Makes a photo of a dish ready to send, with a small copy.
 *
 * @returns both, or what is wrong with this photo
 */
export async function preparePhoto(
  file: Blob,
): Promise<{ photo: Blob; small: Blob } | string> {
  const [photo, small] = [
    await shrink(file, PHOTO_SIDE),
    await shrink(file, SMALL_SIDE),
  ];
  return photo && small ? { photo, small } : CANNOT_OPEN;
}

async function shrink(photo: Blob, longestSide: number): Promise<Blob | null> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(photo);
  } catch {
    // Not a photo, or of a kind that this browser does not know.
    return null;
  }
  const { width, height } = picture;
  const scale = Math.min(1, longestSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  // A JPEG cannot be see-through, and would turn black there.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}
