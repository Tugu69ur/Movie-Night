/**
 * jest-expo, adjusted for pnpm.
 *
 * `transformIgnorePatterns` normally reads `node_modules/(?!react-native|...)`, which assumes a
 * flat layout where a package sits directly under `node_modules/`. pnpm stores the real files at
 * `node_modules/.pnpm/<name>@<version>/node_modules/<name>/`, so the segment right after the
 * first `node_modules/` is `.pnpm` — it matches no allow-listed package, every React Native
 * source file is left untransformed, and the run dies on the first `import` statement inside
 * `@react-native/jest-preset`. The optional any-prefix group below lets the lookahead skip the
 * store path and match the real package name.
 *
 * jest itself is pinned to the 29 line: jest-expo 57 depends on `^29.2.1` throughout, and under
 * jest 30 the runtime calls `moduleMocker.clearMocksOnScope`, which only exists in jest-mock 30.
 */
const PASS_THROUGH = [
  "(jest-)?react-native",
  "@react-native(-community)?",
  "expo(nent)?",
  "@expo(nent)?/.*",
  "@expo-google-fonts/.*",
  "react-navigation",
  "@react-navigation/.*",
  "@unimodules/.*",
  "unimodules",
  "sentry-expo",
  "native-base",
  "react-native-svg",
  "nativewind",
  "react-native-css-interop",
  "@movienight/.*",
].join("|");

const STORE_PREFIX = "(.*/)?";

module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: [],
  transformIgnorePatterns: [`node_modules/(?!${STORE_PREFIX}(${PASS_THROUGH}))`],
  testMatch: ["**/*.test.{ts,tsx}"],
};
