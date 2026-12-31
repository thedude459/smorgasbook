import type { ImportProgress } from "../../../../../core/recipes/import";

const problems = {
  "too-dark": "Too dark to read",
  blurry: "Too blurry to read",
  "cut-off": "Part of it is cut off",
  other: "No recipe was found on it",
};

/** Says why a photo could not be read, or nothing. */
export function describeProblem(
  progress: ImportProgress,
  scanId: string | undefined,
): string {
  if (progress.kind !== "read") return "";
  const found = progress.unreadable.find((each) => each.scanId === scanId);
  return found ? problems[found.problem] : "";
}
