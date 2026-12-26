import { describe, expect, it } from "vitest";
import { complete } from "./complete";

describe("finishing a word (BOOK-13)", () => {
  const words = ["butter", "buttermilk", "brown sugar", "sugar", "Skyr"];
  const offers = (typed: string) =>
    complete(typed, words).map(({ word }) => word);

  it.each([
    ["2 tablespoons but", ["butter", "buttermilk"]],
    ["1 cup brown su", ["brown sugar"]],
    ["1 cup white su", ["sugar"]],
    ["butter", ["buttermilk"]],
    ["sk", ["Skyr"]],
    ["b", []],
    ["but ", []],
    ["2", []],
    ["", []],
  ])("after %j", (typed, expected) => {
    expect(offers(typed)).toEqual(expected);
  });

  it("keeps the letters that were typed", () => {
    expect(complete("But", words)[0]).toEqual({ word: "butter", rest: "ter" });
  });
});
