import js from "@eslint/js";
import ts from "typescript-eslint";
import globals from "globals";
export default [
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      ".cache/**",
      ".data/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ["client/src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
];
