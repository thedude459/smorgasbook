import { describe, expect, it } from "vitest";
import { emptyRow, openLines, typeIn } from "./open-rows";

/** Types in the second of three rows, and shows "|" where the cursor goes. */
function type(from: string, text: string, last = "salt") {
  const rows = [
    ...openLines("beef"),
    { ...emptyRow(), text: from },
    { ...emptyRow(), text: last },
  ];
  const [next, cursor] = typeIn(rows, 1, text);
  return next.map((row) => {
    const shown = row.isHeading ? `# ${row.text}` : row.text;
    if (row.key !== cursor?.key) return shown;
    return cursor.at === "start" ? `|${shown}` : `${shown}|`;
  });
}

describe("typing in a row (BOOK-12)", () => {
  it("changes only that row", () => {
    expect(type("egg", "eggs")).toEqual(["beef", "eggs", "salt"]);
  });

  it("begins the next row with Enter", () => {
    expect(type("eggs", "eggs\n")).toEqual(["beef", "eggs", "|", "salt"]);
    expect(type("eggs", "\neggs")).toEqual(["beef", "", "|eggs", "salt"]);
    expect(type("eggs milk", "eggs\n milk")).toEqual([
      "beef",
      "eggs",
      "|milk",
      "salt",
    ]);
  });

  it("replaces what was selected with Enter", () => {
    expect(type("eggs and milk", "eggs\n")).toEqual([
      "beef",
      "eggs",
      "|",
      "salt",
    ]);
  });

  it("goes to the next row if that is still empty", () => {
    expect(type("eggs", "eggs\n", "")).toEqual(["beef", "eggs", "|"]);
  });

  it("does not collect empty rows", () => {
    expect(type("", "\n")).toEqual(["beef", "", "salt"]);
  });

  it("makes rows of a pasted list", () => {
    expect(type("", "eggs\r\n\r\n # Sauce\n cream ")).toEqual([
      "beef",
      "eggs",
      "# Sauce",
      "cream|",
      "salt",
    ]);
    expect(type("2 ", "2 eggs\nmilk")).toEqual([
      "beef",
      "2 eggs",
      "milk|",
      "salt",
    ]);
    expect(type("", "\n\n\n")).toEqual(["beef", "|", "salt"]);
  });
});
