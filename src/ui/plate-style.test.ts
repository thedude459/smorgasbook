import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PLATE_COLOURS, stylePlate } from "./plate-style";

test("someone has the same plate however their name is typed", () => {
  const plate = stylePlate("Mémère Test");
  expect(plate.letter).toBe("M");
  expect(stylePlate(" mémère test ")).toEqual(plate);
  expect(stylePlate("Mémère Test".normalize("NFD"))).toEqual(plate);
});

test("a plate shows the first letter, in any alphabet, or nothing", () => {
  expect(stylePlate("“Åsa”").letter).toBe("Å");
  expect(stylePlate("奶奶").letter).toBe("奶");
  expect(stylePlate("").letter).toBe("");
  expect(stylePlate("♥").letter).toBe("");
});

test("every colour is used, and has a style", () => {
  const styles = readFileSync("src/app/globals.css", "utf8");
  const used = new Set<number>();
  for (let i = 0; i < 200; i++) used.add(stylePlate(`Aunt ${i}`).colour);
  expect(used.size).toBe(PLATE_COLOURS);
  for (const colour of used) expect(styles).toContain(`.plate-${colour} {`);
});
