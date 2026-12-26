import { describe, expect, it } from "vitest";
import { cleanText } from "./clean-text";

describe("removing invisible characters (BOOK-15)", () => {
  it.each([
    ["a control character", "2\u0000 cups\u0007 flour\u009f", "2 cups flour"],
    [
      "text turned around",
      "\u202e002\u202c g \u2066sugar\u2069",
      "002 g sugar",
    ],
    ["what takes no space", "1\u200b0\ufeff eggs\u2060\u00ad", "10 eggs"],
    ["hidden letters", "salt\u{E0061}\u{E0062}", "salt"],
    ["half a character", "salt \ud83c", "salt \ufffd"],
  ])("removes %s", (_, value, clean) => {
    expect(cleanText(value)).toBe(clean);
  });

  it("keeps lines, however they end", () => {
    expect(cleanText("a\r\nb\rc\u2028d\n\n\te")).toBe("a\nb\nc\nd\n\n e");
  });

  it.each([
    "köttbullar, crème brûlée, brúitín",
    "борщ, 餃子, κουλουράκια, חלה",
    "می\u200cخواهم",
    "½ cup 👩‍🍳 🇨🇦 🇸🇪 ❤️",
    "🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F} shortbread",
  ])("keeps %s", (value) => {
    expect(cleanText(value)).toBe(value);
  });
});
