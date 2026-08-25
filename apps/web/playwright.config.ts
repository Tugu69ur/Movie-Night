import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const FIXTURE_PORT = Number(process.env.E2E_FIXTURE_PORT ?? 54329);
const baseURL = `http://127.0.0.1:${PORT}`;
const supabaseUrl = `http://127.0.0.1:${FIXTURE_PORT}`;

/**
 * End-to-end against the no-Docker local stack (docs/PLAN.md §9.2).
 *
 * Playwright brings up both halves: the fixture Supabase — real migrations, real seed, live RLS
 * over PGlite — and the web app pointed at it. Nothing is mocked in the browser, so what these
 * specs exercise is the same client, the same PostgREST query strings and the same policies that
 * a hosted project would serve.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  retries: process.env.CI !== undefined ? 2 : 0,
  workers: process.env.CI !== undefined ? 1 : undefined,
  reporter:
    process.env.CI !== undefined
      ? [["github"], ["html", { open: "never" }]]
      : [["list"], ["html", { open: "never" }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },

  use: {
    baseURL,
    trace: "on-first-retry",
    // The design is dark and desktop-first; the responsive assertions set their own viewports.
    colorScheme: "dark",
  },

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],

  webServer: [
    {
      command: `node ../../scripts/fixture-server.mjs --port ${FIXTURE_PORT}`,
      url: `${supabaseUrl}/health`,
      reuseExistingServer: process.env.CI === undefined,
      timeout: 120_000,
    },
    {
      // A production build, not `next dev`: a cold dev server compiles each route on first
      // request, which turns parallel workers into parallel thirty-second stalls and makes the
      // suite flaky for reasons that have nothing to do with the app. It is also what ships.
      command: `pnpm exec next build && pnpm exec next start --port ${PORT}`,
      url: baseURL,
      reuseExistingServer: process.env.CI === undefined,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-fixture-anon-key-not-a-secret",
      },
    },
  ],
});
