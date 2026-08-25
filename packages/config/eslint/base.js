import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

/** Shared flat config for every workspace. */
export const base = tseslint.config(
  { ignores: ["**/dist/**", "**/.next/**", "**/.expo/**", "**/node_modules/**", "**/coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,js,jsx,mjs,cjs}"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          // A suppression is allowed only with a one-line justification, per CLAUDE.md.
          "ts-ignore": true,
          "ts-expect-error": "allow-with-description",
          minimumDescriptionLength: 10,
        },
      ],
      // consistent-type-imports is deliberately absent: `verbatimModuleSyntax: true` in
      // tsconfig/base.json already enforces type-only imports at compile time, and the eslint
      // rule requires typed linting, which costs more here than it returns.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      eqeqeq: ["error", "always"],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  prettier,
);

/**
 * Guards the portability rule from CLAUDE.md: packages/api and packages/types must never
 * reach into a host runtime, or Metro breaks and the data layer gets forked.
 */
export const runtimeAgnostic = tseslint.config({
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: ["next", "next/*", "server-only", "client-only"],
            message:
              "Shared packages must stay runtime-agnostic. Inject the client instead of importing Next.",
          },
          {
            group: ["react-native", "react-native/*", "expo", "expo-*", "@expo/*"],
            message:
              "Shared packages must stay runtime-agnostic. Inject the client instead of importing Expo.",
          },
        ],
      },
    ],
  },
});

export default base;
