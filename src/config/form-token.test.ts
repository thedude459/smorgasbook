import { expect, it } from "vitest";
import { isFormToken, makeFormToken, newFormKey } from "./form-token";

const key = newFormKey();

it("accepts a token made with the same key, new each time", () => {
  const first = makeFormToken(key);
  const second = makeFormToken(key);
  expect(first).not.toBe(second);
  expect(isFormToken(key, first)).toBe(true);
  expect(isFormToken(key, second)).toBe(true);
});

it("refuses anything else", () => {
  const token = makeFormToken(key);
  const [salt, signature] = token.split(".");
  const other = makeFormToken(newFormKey());
  for (const wrong of [
    "",
    ".",
    salt!,
    `${salt}.`,
    `.${signature}`,
    `${token}.more`,
    `x${token}`,
    `${salt}.${signature!.slice(1)}`,
    other,
  ]) {
    expect(isFormToken(key, wrong)).toBe(false);
  }
  expect(isFormToken(undefined, token)).toBe(false);
  expect(isFormToken("", token)).toBe(false);
});
