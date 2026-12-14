#!/usr/bin/env node

const target = process.env.PRODUCTION_URL ?? process.argv[2];
if (!target) {
  console.error("Usage: pnpm smoke:production https://8kino.live (or set PRODUCTION_URL)");
  process.exit(2);
}

const base = new URL(target);
if (base.protocol !== "https:") {
  console.error("Production smoke checks require an HTTPS URL.");
  process.exit(2);
}

const paths = ["/", "/api/health", "/robots.txt", "/sitemap.xml", "/privacy", "/terms", "/contact"];
let failed = false;

for (const path of paths) {
  try {
    const response = await fetch(new URL(path, base), {
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    const ok = response.status >= 200 && response.status < 300;
    console.log(`${ok ? "PASS" : "FAIL"} ${response.status} ${path}`);
    if (!ok) failed = true;
  } catch (error) {
    console.log(`FAIL ${path}: ${error instanceof Error ? error.message : String(error)}`);
    failed = true;
  }
}

if (failed) process.exit(1);
