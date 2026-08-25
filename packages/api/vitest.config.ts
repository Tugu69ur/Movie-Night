import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Booting PGlite and replaying every migration takes tens of seconds on a cold run; the
    // default five-second hook timeout would fail the suite before the database exists.
    hookTimeout: 180_000,
    testTimeout: 30_000,
  },
});
