import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
import { next } from "@movienight/config/eslint/next";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

// Next's config comes first so our shared parser and rules win where they overlap.
const config = [
  ...compat.extends("next/core-web-vitals"),
  ...next,
  { ignores: [".next/**", "next-env.d.ts", "e2e/**"] },
];

export default config;
