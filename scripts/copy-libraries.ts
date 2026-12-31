import { cpSync, rmSync } from "node:fs";

/**
 * Puts the libraries that open PDFs and HEIC photos where browsers can fetch
 * them, each as a file of its own (docs/decisions/0010).
 */

const from = "node_modules";
const to = "public/libraries";

const files = {
  "pdfjs-dist/legacy/build/pdf.min.mjs": "pdf/pdf.min.mjs",
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs": "pdf/pdf.worker.min.mjs",
  // What some PDFs need: pictures from scanners, letters and colours
  "pdfjs-dist/wasm": "pdf/wasm",
  "pdfjs-dist/standard_fonts": "pdf/standard_fonts",
  "pdfjs-dist/cmaps": "pdf/cmaps",
  "pdfjs-dist/iccs": "pdf/iccs",
  "pdfjs-dist/LICENSE": "pdf/LICENSE",
  "libheif-js/libheif-wasm/libheif-bundle.mjs": "heic/libheif-bundle.mjs",
  "libheif-js/libheif-wasm/LICENSE": "heic/LICENSE",
};

rmSync(to, { recursive: true, force: true });
for (const [source, target] of Object.entries(files)) {
  cpSync(`${from}/${source}`, `${to}/${target}`, { recursive: true });
}
cpSync("src/app/cookbooks/heic.worker.js", `${to}/heic/heic.worker.js`);
