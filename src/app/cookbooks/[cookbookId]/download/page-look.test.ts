import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PLATE_COLOURS } from "../../../../ui/plate-style";
import { getPageLook, PAGE_STYLE } from "./page-look";

const app = readFileSync("src/app/globals.css", "utf8");

test("a downloaded cookbook has the colours of the app (BOOK-8)", () => {
  const colours = [
    ...PAGE_STYLE.matchAll(/^ {2}(--[a-z]+: light-dark.*;)$/gm),
  ].map(([, colour]) => colour);
  expect(colours.length).toBeGreaterThan(5);
  for (const colour of colours) expect(app).toContain(`  ${colour}\n`);

  const plates = [...PAGE_STYLE.matchAll(/\.(plate-\d) \{ (.*) \}/g)];
  expect(plates).toHaveLength(PLATE_COLOURS);
  for (const [, plate, colour] of plates) {
    expect(app).toContain(`.${plate} {\n  ${colour};\n}`);
  }
});

test("it holds its own font, so it needs no internet (BOOK-8)", async () => {
  const { style } = await getPageLook();
  const addresses = [...style.matchAll(/url\((.{20})/g)].map(([, url]) => url);
  expect(addresses).toEqual([expect.stringMatching(/^data:font\/woff2;/)]);
});
