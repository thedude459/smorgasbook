/** Large enough to read handwriting, and for the AI models that will. */
const LONGEST_SIDE = 2576;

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
  const scan = file.type === "application/pdf" ? file : await shrink(file);
  if (!scan) {
    return "This photo cannot be opened here. Try another browser, or save it as a JPEG first.";
  }
  if (scan.size > maxBytes) {
    return "This file is too large. It can have 4 MB at most.";
  }
  return scan;
}

async function shrink(photo: File): Promise<Blob | null> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(photo);
  } catch {
    // Not a photo, or of a kind that this browser does not know.
    return null;
  }
  const { width, height } = picture;
  const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height));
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
