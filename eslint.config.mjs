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
  { ignores: [".next/**", "coverage/**", "next-env.d.ts"] },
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
