/**
 * Fills the `posters` and `backdrops` buckets with generated key art.
 *
 * Closes docs/PLAN.md §9 item 8. The seed has always written `poster_path` values without
 * uploading anything behind them, so every seeded film rendered a broken image against a real
 * Supabase project — locally, against Docker, `storage/v1/object/public/posters/films/…` returned
 * 400 for twelve of fourteen films.
 *
 * It reads the paths out of the database rather than repeating them, so a row whose art path
 * changes in the seed is followed here automatically and nothing can drift out of sync.
 *
 * Usage:
 *   pnpm seed:artwork                       # the local Docker stack
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… pnpm seed:artwork
 *   pnpm seed:artwork -- --force            # replace art that is already there
 *
 * The service role key is required and is read from the environment only — never a flag, so it
 * cannot end up in a shell history file (CLAUDE.md rule 5).
 */

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { backdropSvg, categorySvg, posterSvg } from "./lib/artwork.mjs";

const ansi = {
  green: "[32m",
  red: "[31m",
  yellow: "[33m",
  dim: "[2m",
  bold: "[1m",
  reset: "[0m",
};

/** `scripts/fixture-server.mjs`'s default port, which is what `pnpm dev:fixture` binds. */
const LOCAL_URL = "http://127.0.0.1:54329";
const LOCAL_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  "eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0." +
  "EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

/**
 * Is this the local stack?
 *
 * Host comparison, not string equality: `127.0.0.1:54329` and `localhost:54329` are one server, and
 * an equality test reads the second as a hosted project — which then demands a service-role key
 * that does not exist and fails with a message pointing at a dashboard. The fixture and the
 * Supabase CLI differ in port, so neither is the only accepted answer.
 */
function isLocal(target) {
  try {
    const host = new URL(target).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  } catch {
    return false;
  }
}

const force = process.argv.includes("--force");
const url = process.env.SUPABASE_URL ?? LOCAL_URL;
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? (isLocal(url) ? LOCAL_SERVICE_KEY : undefined);

if (serviceKey === undefined) {
  console.error(
    `${ansi.red}SUPABASE_SERVICE_ROLE_KEY is required when SUPABASE_URL is not the local stack.${ansi.reset}\n` +
      `  Supabase dashboard → Project Settings → API → service_role.\n`,
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

/**
 * Renders SVG to the format the stored path claims.
 *
 * The extension is honoured rather than normalised: `poster_path` is what the app builds its
 * public URL from, so writing a PNG to a `.jpg` path would serve a file whose bytes and name
 * disagree — which some CDNs cache badly and every developer reads as a bug.
 *
 * SVG is never uploaded. Both buckets are public, and a public bucket that serves SVG is a
 * stored-XSS surface — the same reason `next.config.ts` keeps `dangerouslyAllowSVG` off outside
 * the local fixture.
 */
async function render(svg, path) {
  const pipeline = sharp(Buffer.from(svg), { density: 200 });
  return path.toLowerCase().endsWith(".png")
    ? pipeline.png({ compressionLevel: 9 }).toBuffer()
    : pipeline.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}

async function exists(bucket, path) {
  const slash = path.lastIndexOf("/");
  const folder = slash === -1 ? "" : path.slice(0, slash);
  const name = slash === -1 ? path : path.slice(slash + 1);

  const { data, error } = await supabase.storage.from(bucket).list(folder, { search: name });
  if (error !== null) return false;
  return (data ?? []).some((entry) => entry.name === name);
}

async function upload(bucket, path, svg, label) {
  if (!force && (await exists(bucket, path))) {
    console.log(
      `  ${ansi.dim}skip${ansi.reset}   ${bucket}/${path} ${ansi.dim}(already there)${ansi.reset}`,
    );
    return "skipped";
  }

  const body = await render(svg, path);
  const contentType = path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, body, { contentType, upsert: true, cacheControl: "3600" });

  if (error !== null) {
    console.log(`  ${ansi.red}fail${ansi.reset}   ${bucket}/${path} — ${error.message}`);
    return "failed";
  }

  const kb = Math.round(body.length / 1024);
  console.log(
    `  ${ansi.green}wrote${ansi.reset}  ${bucket}/${path} ${ansi.dim}${label} · ${kb}kB${ansi.reset}`,
  );
  return "written";
}

async function main() {
  console.log(`\n${ansi.bold}Key art${ansi.reset} ${ansi.dim}${url}${ansi.reset}\n`);

  const films = await supabase
    .from("films")
    .select("slug,title,release_year,director,poster_path,backdrop_path")
    .order("slug");

  if (films.error !== null) {
    console.error(`${ansi.red}could not read films:${ansi.reset} ${films.error.message}`);
    process.exit(1);
  }

  const categories = await supabase
    .from("categories")
    .select("slug,name,artwork_path")
    .order("slug");
  if (categories.error !== null) {
    console.error(`${ansi.red}could not read categories:${ansi.reset} ${categories.error.message}`);
    process.exit(1);
  }

  const tally = { written: 0, skipped: 0, failed: 0 };
  const count = (result) => {
    tally[result] += 1;
  };

  for (const film of films.data ?? []) {
    // A null path is a film that is *meant* to have no art — `working-title-two` is the seed's
    // one deliberate case, and it is what proves the initials fallback still renders.
    // The column is `release_year`; the generator asks for `year`. Mapped explicitly rather
    // than spread, because passing the row straight through silently dropped the year from every
    // poster and nothing failed — it just quietly printed one line instead of two.
    const art = {
      slug: film.slug,
      title: film.title,
      year: film.release_year,
      director: film.director,
    };

    if (film.poster_path !== null) {
      count(await upload("posters", film.poster_path, posterSvg(art), film.title));
    }
    if (film.backdrop_path !== null) {
      count(await upload("backdrops", film.backdrop_path, backdropSvg(art), film.title));
    }
  }

  for (const category of categories.data ?? []) {
    if (category.artwork_path === null) continue;
    count(await upload("posters", category.artwork_path, categorySvg(category), category.name));
  }

  console.log(
    `\n  ${ansi.bold}${tally.written} written${ansi.reset}, ${tally.skipped} skipped, ` +
      `${tally.failed} failed${ansi.reset}\n`,
  );
  if (tally.skipped > 0 && !force) {
    console.log(`  ${ansi.dim}--force replaces what is already there.${ansi.reset}\n`);
  }
  if (tally.failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`${ansi.red}artwork seeding failed${ansi.reset}`, error);
  process.exitCode = 1;
});
