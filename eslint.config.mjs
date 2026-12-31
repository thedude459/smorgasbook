import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import jsdoc from "eslint-plugin-jsdoc";
import tsdoc from "eslint-plugin-tsdoc";

/**
 * Which folder may use which (docs/spec/3-development.md, "Repository
 * layout"). Dependencies point inward, toward `core/`.
 */
function mayNotUse(folder, others, packages = []) {
  return {
    files: [`src/${folder}/**`],
    ignores: ["**/*.test.*"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: `(^|/)(${others.join("|")})(/|$)`,
              message: `src/${folder}/ may not use this folder.`,
            },
            ...packages,
          ],
        },
      ],
    },
  };
}

const config = [
  {
    ignores: [
      ".next/**",
      "coverage/**",
      "next-env.d.ts",
      "public/libraries/**",
      // Playwright deletes and makes it again while it runs.
      "test-results/**",
      "website/.astro/**",
      "website/dist/**",
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  mayNotUse(
    "core",
    ["adapters", "config", "app", "ui"],
    [
      {
        regex: "^(?!zod$|node:crypto$|\\.)",
        message: "src/core/ may use only itself, Zod and node:crypto.",
      },
    ],
  ),
  mayNotUse("ui", ["adapters", "config", "app"]),
  mayNotUse("adapters", ["config", "app", "ui"]),
  mayNotUse("config", ["app", "ui"]),
  mayNotUse("app", ["adapters"]),
  {
    files: ["src/**/*.{ts,tsx}", "tests/**/*.ts", "scripts/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // Small enough to read in one go
      complexity: ["error", 15],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
      eqeqeq: ["error", "always", { null: "ignore" }],
      // A forgotten "await" hides failures, and can skip an access check.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "BinaryExpression[operator='instanceof'][right.name='AppError']",
          message: "Use isAppError(), which also knows copies of AppError.",
        },
      ],
    },
  },
  {
    files: ["src/**/*.ts", "src/**/*.tsx"],
    plugins: { tsdoc },
    rules: { "tsdoc/syntax": "error" },
  },
  {
    files: ["src/core/**/*.ts"],
    ignores: ["**/*.test.ts"],
    plugins: { jsdoc },
    rules: {
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: true,
          require: { ClassDeclaration: true, FunctionDeclaration: true },
          contexts: [
            "TSInterfaceDeclaration",
            "TSTypeAliasDeclaration",
            "ExportNamedDeclaration > VariableDeclaration",
          ],
        },
      ],
    },
  },
];

export default config;
