import { describe, expect, it } from "vitest";
import { shortenStory, splitStory } from "./story";

const long = "Every winter, when it snows. ".repeat(20).trim();

describe("the story of a recipe", () => {
  it("starts with its first line", () => {
    expect(
      splitStory(" Every winter.\r\n\r\nAlways twice.\nAnd more. "),
    ).toEqual({ opening: "Every winter.", rest: "Always twice.\nAnd more." });
    expect(splitStory("Every winter.")).toEqual({
      opening: "Every winter.",
      rest: "",
    });
  });

  it("is one text if its first line is too long to show large", () => {
    expect(splitStory(`${long}\nThe end.`)).toEqual({
      opening: "",
      rest: `${long}\nThe end.`,
    });
  });

  it("has nothing to show if nobody wrote one", () => {
    expect(splitStory(" \n ")).toEqual({ opening: "", rest: "" });
    expect(shortenStory("")).toBe("");
  });

  it("is cut between words in a list", () => {
    expect(shortenStory("Every winter.\nAlways twice.")).toBe("Every winter.");
    const short = shortenStory(long);
    expect(short.length).toBeLessThanOrEqual(201);
    expect(short).toMatch(/^Every winter.* \S+…$/);
    expect(long.startsWith(`${short.slice(0, -1)} `)).toBe(true);
    expect(shortenStory("å".repeat(300))).toBe(`${"å".repeat(200)}…`);
  });
});
