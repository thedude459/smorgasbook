import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { PageLook } from "../../../../core/recipes/cookbook-page";
import { stylePlate } from "../../../../ui/plate-style";

const FONT =
  "node_modules/@fontsource/caprasimo/files/caprasimo-latin-400-normal.woff2";

/**
 * Gives a downloaded cookbook the look of the app (docs/spec/4-design.md). The
 * page has to work without the app and the internet, so the font for its
 * titles is written into it. That license allows it.
 */
export async function getPageLook(): Promise<PageLook> {
  return { style: (await readTitleFont()) + PAGE_STYLE, stylePlate };
}

async function readTitleFont(): Promise<string> {
  try {
    const font = await readFile(join(process.cwd(), FONT), "base64");
    return `@font-face { font-family: Caprasimo; src: url(data:font/woff2;base64,${font}) format("woff2") }\n`;
  } catch (error) {
    // A family's backup matters more than how its titles look.
    console.error("download: no font for the titles", error);
    return "";
  }
}

/** The colours are those in `globals.css`, which a test compares. */
export const PAGE_STYLE = `:root {
  color-scheme: light dark;
  --page: light-dark(#fffefa, #221318);
  --card: light-dark(#ffffff, #301b22);
  --ink: light-dark(#35141c, #f8ecee);
  --quiet: light-dark(#71515a, #c9aab1);
  --line: light-dark(#e9d9c4, #573841);
  --berry: light-dark(#a3192f, #ffa3b0);
  --cloth: light-dark(#fff8e6, #33231b);
  --check: light-dark(rgb(255 200 84 / 36%), rgb(255 200 84 / 9%));
  --display: Caprasimo, "Cooper Black", Georgia, serif;
}
* { box-sizing: border-box }
html { background: var(--page) }
body { margin: 0; color: var(--ink); font: 1.125rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere }
header {
  padding: 2rem 1.25rem;
  background:
    linear-gradient(90deg, var(--check) 50%, transparent 0) center / 2.5rem,
    linear-gradient(var(--check) 50%, transparent 0) center / 100% 2.5rem var(--cloth);
}
.label {
  width: fit-content;
  max-width: 100%;
  margin: 0 auto;
  padding: 1rem 1.375rem 0.875rem;
  border: 2px solid var(--berry);
  border-radius: 0.625rem;
  outline: 0.25rem solid var(--card);
  background: var(--card);
  box-shadow: inset 0 0 0 0.25rem var(--card), inset 0 0 0 calc(0.25rem + 1px) var(--berry);
  text-align: center;
  text-wrap: balance;
}
.label p { margin: 0.25rem 0 0; color: var(--quiet); font-size: 1rem }
main { max-width: 60rem; margin: 0 auto; padding: 1.25rem 1.25rem 4rem }
h1, h2, h3, .opening { font-family: var(--display); font-weight: 400; line-height: 1.2; letter-spacing: -0.01em }
h1 { margin: 0; font-size: clamp(1.75rem, 6vw, 2.625rem) }
h2 { margin: 0; font-size: clamp(1.75rem, 6vw, 2.375rem) }
h3 { margin: 2rem 0 0.5rem; font-size: 1.5rem }
h4 { margin: 1.25rem 0 0.25rem; font-size: 1.125rem }
a { color: var(--berry) }
:focus-visible { outline: 3px solid var(--berry); outline-offset: 3px }
.contents { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); gap: 0 2rem; margin: 0; padding: 0; list-style: none }
.contents li, .from { display: flex; align-items: center; gap: 0.75rem }
.contents li { padding: 0.625rem 0; border-bottom: 1px solid var(--line) }
.contents a { display: block; font-weight: 600 }
.contents small { color: var(--quiet); font-size: 1rem }
.plate {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.875rem;
  height: 2.875rem;
  border: 3px solid var(--plate, var(--line));
  border-radius: 50%;
  background: radial-gradient(circle closest-side, var(--plate, transparent) 68%, #ffffff calc(68% + 1px));
  color: #ffffff;
  font: 1.0625rem/1 var(--display);
}
.plate-1 { --plate: #a3192f }
.plate-2 { --plate: #1c4c9c }
.plate-3 { --plate: #3f6f3a }
.plate-4 { --plate: #8a5a00 }
.plate-5 { --plate: #74305c }
.plate-6 { --plate: #0f6470 }
.plate-7 { --plate: #9a4a1c }
.plate-8 { --plate: #4a4a8c }
article { margin-top: 3.5rem; padding-top: 2.5rem; border-top: 4px solid var(--berry); break-before: page }
article > p { max-width: 40rem }
.opening { font-size: 1.375rem }
.written { white-space: pre-line }
dl { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; margin: 1.125rem 0 0; padding: 0.75rem 0; border-block: 1px solid var(--line) }
dt { color: var(--quiet); font-size: 1rem }
dd { margin: 0 }
section ul { margin: 0; padding-left: 1.25rem }
section ol { margin: 0; padding-left: 2.25rem }
section li { padding: 0.3125rem 0 0.3125rem 0.25rem }
section li::marker { color: var(--berry) }
section ol li::marker { font-family: var(--display); font-size: 1.25rem }
img { display: block; max-width: min(100%, 40rem); margin: 1rem 0; border-radius: 0.625rem }
@media (min-width: 50rem) {
  .cooking:has(> :nth-child(2)) { display: grid; grid-template-columns: 19rem minmax(0, 1fr); gap: 3.5rem }
}
@media print {
  :root { color-scheme: light }
  header { padding: 0; background: none }
  .label { border: 0; outline: 0; box-shadow: none }
  .plate, .back { display: none }
  article { margin: 0; padding: 0; border: 0 }
  li, img { break-inside: avoid }
  h2, h3, h4 { break-after: avoid }
}`;
