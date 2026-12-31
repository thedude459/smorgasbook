# 10. PDFs and HEIC photos are opened in the browser

Date: 2026-12-31

## Situation

Recipes also come as PDFs, and iPhones keep photos as HEIC. Many AI models take only JPEG, and most browsers cannot open HEIC. Our security policy allowed no workers and no WebAssembly, which libraries for both need.

## Decision

**The browser turns them into JPEG,** as it already does with photos (IMP-1, IMP-2). The server never opens such a file, so a harmful one can reach only the browser of the person who chose it.

- **`pdfjs-dist`** draws the pages of a PDF. Mozilla maintains it, for Firefox too. License: Apache 2.0. We use its build for older browsers.
- **`libheif-js`** opens HEIC where the browser cannot. It is libheif, the usual library for this, built for browsers. License: LGPL 3.0.

**Both are files of their own** in `public/libraries`, copied from the packages by `scripts/copy-libraries.ts` before each build. They are fetched only when someone chooses such a file.

**They work in workers with a stricter policy.** `next.config.ts` gives these files a policy that allows WebAssembly and requests to this site, and nothing else. Pages may start workers from this site, and still may not run WebAssembly.

What we did not take:

- **`heic-to`** wraps the same library with functions we do not need.
- **Converting on the server** would let files from strangers reach it, and Vercel takes only 4 MB at a time.

## What the LGPL asks

It lets an MIT project use the library, if people can see its license, get its source and replace it. So `libheif-bundle.mjs` is served unchanged and apart from our code, with its license beside it. The source is at [catdad-experiments/libheif-js](https://github.com/catdad-experiments/libheif-js), with links to libheif and libde265. A host can replace the file in `public/libraries/heic`. Do not bundle or change it.

## Consequences

- The policy for workers is the same on every page. A browser keeps the policy of the first page while someone looks around, so one for a single page would not work.
- In an import, the pages of a PDF are kept and the PDF is not, so that each recipe has only its own pages. With a saved recipe, a PDF of up to 4 MB is kept unchanged, and its pages show too.
- Tests cover letters that a PDF does not carry and a HEIC made on a computer. Photos from a real iPhone need a try by hand.
