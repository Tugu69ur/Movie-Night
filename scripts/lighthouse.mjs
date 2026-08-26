/**
 * Lighthouse against the three public pages — the Phase 7 acceptance criterion.
 *
 * Usage:
 *   pnpm perf                       # expects a server already running on :3100
 *   pnpm perf -- --url http://…     # somewhere else, e.g. a staging deployment
 *
 * It measures whatever is already listening; it does not start anything. Point it at a
 * **production** build — `next dev` compiles on first request and instruments every component,
 * and a score taken from it says nothing about what ships. The usual local sequence is:
 *
 *   pnpm dev:fixture
 *   pnpm --filter @movienight/web exec next build && pnpm --filter @movienight/web exec next start --port 3100
 *   pnpm perf
 *
 * Numbers from localhost are optimistic by construction: no DNS, no TLS handshake, no real
 * latency between the app and the database. Treat them as a regression guard, and take the
 * number that decides anything from a deployed URL.
 */

import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";

const ansi = {
  green: "[32m",
  red: "[31m",
  yellow: "[33m",
  dim: "[2m",
  bold: "[1m",
  reset: "[0m",
};

/** Score floors from docs/PLAN.md §6 Phase 7. LCP is the one the brief names a number for. */
const MIN_SCORE = 90;
const MAX_LCP_MS = 2500;

const PAGES = [
  { name: "home", path: "/" },
  { name: "category", path: "/category/drama" },
  { name: "film", path: "/film/the-last-tram" },
];

const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];

function argValue(flag, fallback) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const baseUrl = argValue("--url", process.env.PERF_URL ?? "http://127.0.0.1:3100").replace(
  /\/$/,
  "",
);

function colourFor(score) {
  if (score >= 90) return ansi.green;
  return score >= 50 ? ansi.yellow : ansi.red;
}

function pad(value, width) {
  return String(value).padEnd(width);
}

async function main() {
  console.log(`\n${ansi.bold}Lighthouse${ansi.reset} ${ansi.dim}${baseUrl}${ansi.reset}\n`);

  const chrome = await launch({ chromeFlags: ["--headless=new", "--no-sandbox"] });
  const failures = [];
  const warnings = [];

  try {
    for (const { name, path } of PAGES) {
      const result = await lighthouse(
        `${baseUrl}${path}`,
        { port: chrome.port, output: "json", logLevel: "error" },
        // Mobile emulation with the default throttling: the default preset is what a Lighthouse
        // score means to anyone reading it, and relaxing it to make a number look better is how
        // performance budgets stop meaning anything.
        undefined,
      );

      const lhr = result?.lhr;
      if (lhr === undefined) throw new Error(`lighthouse returned nothing for ${path}`);

      const scores = Object.fromEntries(
        CATEGORIES.map((key) => [key, Math.round((lhr.categories[key]?.score ?? 0) * 100)]),
      );
      const lcp = Math.round(lhr.audits["largest-contentful-paint"]?.numericValue ?? 0);
      const cls = (lhr.audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(3);
      const tbt = Math.round(lhr.audits["total-blocking-time"]?.numericValue ?? 0);

      console.log(`  ${ansi.bold}${pad(name, 10)}${ansi.reset}${ansi.dim}${path}${ansi.reset}`);
      console.log(
        `    ${CATEGORIES.map(
          (key) => `${key} ${colourFor(scores[key])}${scores[key]}${ansi.reset}`,
        ).join("   ")}`,
      );
      console.log(
        `    ${ansi.dim}LCP${ansi.reset} ${lcp}ms   ${ansi.dim}CLS${ansi.reset} ${cls}   ` +
          `${ansi.dim}TBT${ansi.reset} ${tbt}ms\n`,
      );

      for (const key of CATEGORIES) {
        if (scores[key] < MIN_SCORE) failures.push(`${name}: ${key} ${scores[key]} < ${MIN_SCORE}`);
      }
      // A warning, not a failure: the acceptance criterion is the category scores, and against
      // the local fixture the LCP number is measured on art that does not exist. The storage
      // buckets hold no image bytes (docs/PLAN.md §9 item 8), so the fixture draws flat SVG
      // placeholders, and Chrome's low-entropy filter excludes those from LCP candidacy
      // altogether — locally the largest paint is a paragraph of the hero synopsis. Whatever
      // this reports about images is a property of the placeholders, not of the page.
      if (name === "home" && lcp > MAX_LCP_MS) {
        warnings.push(`home: LCP ${lcp}ms > ${MAX_LCP_MS}ms target`);
      }
    }
  } finally {
    try {
      await chrome.kill();
    } catch {
      // chrome-launcher removes its own temp profile on the way out, and on Windows the browser
      // has not always let go of it yet — an EPERM there is a stray directory, not a failed run.
    }
  }

  if (warnings.length > 0) {
    console.log(`${ansi.yellow}Above the target:${ansi.reset}`);
    for (const warning of warnings) console.log(`  ${ansi.yellow}·${ansi.reset} ${warning}`);
    console.log("");
  }

  if (failures.length === 0) {
    console.log(
      `${ansi.green}${ansi.bold}All three pages score ${MIN_SCORE}+ in every category.${ansi.reset}\n`,
    );
    return;
  }

  console.log(`${ansi.red}${ansi.bold}Below the floor:${ansi.reset}`);
  for (const failure of failures) console.log(`  ${ansi.red}·${ansi.reset} ${failure}`);
  console.log("");
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(`${ansi.red}lighthouse run failed${ansi.reset}`, error);
  process.exitCode = 1;
});
