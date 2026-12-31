import type * as PdfLibrary from "pdfjs-dist";

const FOLDER = "/libraries/pdf";

const CANNOT_OPEN =
  "This PDF cannot be opened. If it has a password, save a copy without one.";

/**
 * Turns each page of a PDF into a picture. The library for that is large, and
 * fetched only now.
 *
 * @param side - of each picture, its longest one
 * @returns the pictures, or what is wrong with this PDF
 */
export async function drawPdf(
  file: Blob,
  maxPages: number,
  side: number,
): Promise<Blob[] | string> {
  // Not bundled, so that it always fits the worker beside it
  const address: string = `${FOLDER}/pdf.min.mjs`;
  const library = (await import(
    /* turbopackIgnore: true */ address
  )) as typeof PdfLibrary;
  const port = new Worker(`${FOLDER}/pdf.worker.min.mjs`, { type: "module" });
  const worker = library.PDFWorker.create({ port });
  // Otherwise it would wait for one that never starts.
  const failure = new Promise<never>((_, reject) => {
    port.addEventListener("error", () => reject(new Error("No worker")));
  });
  const draw = async () => {
    const pdf = await library.getDocument({
      data: await file.arrayBuffer(),
      worker,
      cMapUrl: `${FOLDER}/cmaps/`,
      iccUrl: `${FOLDER}/iccs/`,
      standardFontDataUrl: `${FOLDER}/standard_fonts/`,
      wasmUrl: `${FOLDER}/wasm/`,
      // Letters are drawn, and never given to the browser as a font.
      disableFontFace: true,
    }).promise;
    if (pdf.numPages > maxPages) return describeTooMany(pdf.numPages, maxPages);
    const pictures: Blob[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const picture = await drawPage(await pdf.getPage(number), side);
      if (!picture) return CANNOT_OPEN;
      pictures.push(picture);
    }
    return pictures;
  };
  try {
    return await Promise.race([draw(), failure]);
  } catch {
    // Broken, or it has a password
    return CANNOT_OPEN;
  } finally {
    worker.destroy();
    port.terminate();
  }
}

async function drawPage(
  page: PdfLibrary.PDFPageProxy,
  side: number,
): Promise<Blob | null> {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: side / Math.max(width, height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}

function describeTooMany(count: number, room: number): string {
  const fits = room === 1 ? "one more fits" : `${room} fit`;
  return room > 0
    ? `This PDF has ${count} pages, and only ${fits} here. Save the pages with the recipe as a PDF of their own, and choose that.`
    : "There is no room for more pages.";
}
