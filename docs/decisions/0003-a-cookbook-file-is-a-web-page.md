# 3. A downloaded cookbook is a web page

Date: 2026-12-26

## Situation

A family must be able to take its cookbook out, read it without this app, and put it back on any site (BOOK-8, BOOK-9). The recipes must be in the schema.org Recipe format. Scans join them in 0.3.0.

## Decision

The download is one `.html` file. Any browser shows it, on a phone too, without explanation. The same recipes are inside it as schema.org data, which is how recipe websites publish theirs, so other recipe apps have a chance of reading it.

- Restoring reads only that data, never the visible page. It keeps to the same limits as the recipe form, because anyone can edit a file.
- The data carries a format number. The app refuses a newer number than it knows, and must always read every older one.
- Times and servings stay as written. Schema.org prefers a form such as `PT1H`, but "until golden" has no such form, and the family's words come first. Strict apps may skip them.
- The file holds the names written in recipes, but not who added or changed them. A file cannot prove that, so restored recipes are credited to the person who restores them.
- Restoring only adds. A recipe that says exactly the same is skipped, and one that differs is added beside it.
- The look of the app is written into the page, with the font for its titles, which takes about 28 KB. Nothing is loaded from anywhere else, and no script can run. If the app cannot read the font, the download still works, with titles in another font.

We considered a zip file with one data file for each recipe. It needs a library, protection against harmful archives, and an explanation for people who have never unpacked one.

## Consequences

- A file to restore can be at most 4 MB, because Vercel accepts little more. That is well over a thousand ordinary recipes. A larger cookbook comes in parts that each stay under it; see [decision 7](0007-scans-in-a-zip-file.md).
- Scans do not fit in this file. Since 0.3.0 they go beside it in a zip file; see [decision 7](0007-scans-in-a-zip-file.md).
- Saving the page again from another program may drop the data. The original file has to be kept.
