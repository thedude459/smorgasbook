import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/contract/**/*.test.ts"],
    coverage: {
      include: ["src/core/**", "src/adapters/**", "src/config/**"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
