import { describe, expect, it } from "vitest";
import { groupRows, readRow, writeRow } from "./rows";

describe("headings among ingredients and steps (BOOK-12)", () => {
  it.each([
    ["# For the sauce", "For the sauce", true],
    ["#10 can of tomatoes", "#10 can of tomatoes", false],
    ["#", "#", false],
    ["butter", "butter", false],
  ])("reads and writes %j", (line, text, isHeading) => {
    expect(readRow(line)).toEqual({ text, isHeading });
    expect(writeRow({ text, isHeading })).toBe(line);
  });

  it("leaves out a heading without words", () => {
    expect(writeRow({ text: " ", isHeading: true })).toBe("");
  });

  it("groups lines, and goes on counting", () => {
    expect(groupRows(["beef", "crumbs", "# Sauce", "cream", "# Last"])).toEqual(
      [
        { heading: "", lines: ["beef", "crumbs"], start: 1 },
        { heading: "Sauce", lines: ["cream"], start: 3 },
        { heading: "Last", lines: [], start: 4 },
      ],
    );
    expect(groupRows([])).toEqual([]);
  });
});
