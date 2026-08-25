import { base } from "./base.js";

export const expo = [
  ...base,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      globals: { __DEV__: "readonly", fetch: "readonly", console: "readonly" },
    },
  },
  {
    // Metro, Babel and Tailwind configs are loaded by Node as CommonJS, not by the bundler.
    files: ["*.config.js", "metro.config.js", "babel.config.js", "tailwind.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        module: "writable",
        require: "readonly",
        __dirname: "readonly",
        process: "readonly",
      },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];

export default expo;
