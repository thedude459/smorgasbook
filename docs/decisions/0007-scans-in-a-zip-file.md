# 7. A cookbook with scans is downloaded as a zip file

Date: 2026-12-29

## Situation

The download must hold the scans too (BOOK-8, BOOK-9). A cookbook can have thousands, of up to 4 MB each. Vercel accepts only about 4 MB in one request, gives a function 300 seconds, and has little memory.

## Decision

**A cookbook with scans is a zip file:** the page of [decision 3](0003-a-cookbook-file-is-a-web-page.md) and a folder `scans` beside it. The page shows the photos and links to the PDFs. Its data names them as schema.org `associatedMedia`. The photo of a dish goes in a folder `photos`, and is the recipe's `image`. Without scans the download stays a single page, which is easier to open.

- **The server writes the zip while sending it,** one scan at a time. If a scan cannot be read, the download breaks off, because half a cookbook must not pass for a whole one. One that the storage no longer has is left out.
- **The browser takes the zip apart when restoring.** It sends the page first, and then each scan like a new one. So the size of the zip does not matter, and the server never opens an archive. A harmful one can only trouble the browser of whoever chose it.
- **Every scan goes through the same check and limits** as one added by hand, and the same access rule.
- **A scan has a hash of its file,** so the same one is not added to a recipe twice. That makes it safe to restore again after it broke off.
- **Restoring reads scans only from the zip,** by the names in the page's data. Names never reach the disk of the server.

The library is **zip.js** (`@zip.js/zip.js`), used in the browser and on the server. It has no dependencies, a BSD license, and has been maintained by the same person for over ten years. It reads a file from disk piece by piece, writes to a stream, and can find damaged files. We use the build that leaves compression to the browser, because our security policy allows neither WebAssembly nor workers made on the spot.

What else we looked at:

- **fflate** is smaller, but reads a zip into memory as a whole, or as a stream that cannot jump to one file.
- **yauzl** and **yazl** are for Node.js only, so the browser would need another library.
- **One page with the scans written into it** needs no zip, but no phone opens a page of several hundred megabytes.
- **Sending the zip to the storage first** and opening it on the server needs a way around the app for each storage, and protection against harmful archives.

## Consequences

- Restoring scans needs scripts in the browser. The page alone still restores without them, and so does every file from an earlier release.
- A download must finish in 300 seconds on Vercel. Docker has no such limit.
- So a large cookbook comes in parts: at most 200 scans and photos in each, and a page that is small enough to restore. Each part is a whole file of its own, for a range of recipe ids. The link to a part says which range, so a recipe that is added or edited between two downloads cannot push another one out of both. A very slow connection can still take too long.
- The person must keep the page open while scans are restored.
