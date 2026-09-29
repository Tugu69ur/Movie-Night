/**
 * Copies the catalogue into a hosted Supabase project, and creates the first admin.
 *
 * `supabase db push` sends **migrations, not the seed**, so a freshly linked project comes up
 * with a perfect empty schema and nothing to look at. And `supabase/seed.sql` must never be
 * pushed as-is: it carries two accounts with the password `movienight-dev`, and this repository
 * is public — that would be a public admin login on a public URL.
 *
 * So this mirrors the *catalogue* — categories, films, and the join rows that order them — from
 * a source database to a target one, and creates exactly one admin from credentials you supply
 * at run time. Nothing it writes is in the repository.
 *
 * Mirroring rather than re-declaring the rows keeps `supabase/seed.sql` the single source of
 * truth for what the demo catalogue *is*. A second copy in JavaScript would drift the first time
 * anyone edited one of them.
 *
 * Usage:
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=<service_role key> \
 *   ADMIN_EMAIL=you@example.com \
 *   ADMIN_PASSWORD='<something only you know>' \
 *   pnpm seed:remote
 *
 * Then the art, which lives in Storage rather than in a table:
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… pnpm seed:artwork
 *
 * The source defaults to the local Docker stack, so `pnpm db:reset` is what decides the content.
 */

import { createClient } from "@supabase/supabase-js";

const ansi = {
  green: "[32m",
  red: "[31m",
  yellow: "[33m",
  dim: "[2m",
  bold: "[1m",
  reset: "[0m",
};

const LOCAL_URL = "http://127.0.0.1:54329";
const LOCAL_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  "eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0." +
  "EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

function fail(message) {
  console.error(`${ansi.red}${message}${ansi.reset}\n`);
  process.exit(1);
}

const targetUrl = process.env.SUPABASE_URL;
const targetKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

if (targetUrl === undefined || targetKey === undefined) {
  fail(
    "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.\n" +
      "  Supabase dashboard → Project Settings → API.",
  );
}

// The whole point of this script is that the target is somewhere else. Writing to the local
// stack would be `pnpm db:reset`, and doing it by accident would look like the mirror worked.
if (targetUrl.includes("127.0.0.1") || targetUrl.includes("localhost")) {
  fail("SUPABASE_URL points at the local stack. Use `pnpm db:reset` for that.");
}

if (adminEmail === undefined || adminPassword === undefined) {
  fail(
    "ADMIN_EMAIL and ADMIN_PASSWORD are required.\n" +
      "  Pick a password only you know — the seed's `movienight-dev` is published in this repo.",
  );
}

if (adminPassword.length < 12) {
  fail("ADMIN_PASSWORD is under 12 characters. This account can delete the whole catalogue.");
}

const sourceUrl = process.env.SOURCE_SUPABASE_URL ?? LOCAL_URL;
// Host comparison, not string equality — `127.0.0.1:54329` and `localhost:54329` are the same
// server, and the second form would otherwise be read as a hosted project and demand a key that
// does not exist. See the same helper in `seed-artwork.mjs` and `bulk-upload-videos.mjs`.
const isLocalSource = (() => {
  try {
    const host = new URL(sourceUrl).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  } catch {
    return false;
  }
})();
const sourceKey =
  process.env.SOURCE_SERVICE_ROLE_KEY ?? (isLocalSource ? LOCAL_SERVICE_KEY : undefined);

if (sourceKey === undefined) fail("SOURCE_SERVICE_ROLE_KEY is required for a non-local source.");

const source = createClient(sourceUrl, sourceKey, { auth: { persistSession: false } });
const target = createClient(targetUrl, targetKey, { auth: { persistSession: false } });

async function readAll(client, table, columns, order) {
  const { data, error } = await client.from(table).select(columns).order(order);
  if (error !== null) fail(`could not read ${table} from the source: ${error.message}`);
  return data ?? [];
}

async function copy(table, rows, conflictColumn) {
  if (rows.length === 0) {
    console.log(
      `  ${ansi.dim}skip${ansi.reset}   ${table} ${ansi.dim}(nothing to copy)${ansi.reset}`,
    );
    return;
  }

  const { error } = await target.from(table).upsert(rows, { onConflict: conflictColumn });
  if (error !== null) fail(`could not write ${table}: ${error.message}`);
  console.log(`  ${ansi.green}wrote${ansi.reset}  ${rows.length} × ${table}`);
}

/**
 * Creates the admin, or promotes them if the account already exists.
 *
 * `email_confirm: true` because there is no inbox to click through on a demo, and an unconfirmed
 * account cannot sign in. The promotion is a separate UPDATE for the reason CLAUDE.md gives:
 * `handle_new_user` hard-codes the role `viewer` and must never read one out of user metadata,
 * since that field is attacker-controlled at signup.
 */
async function ensureAdmin() {
  const created = await target.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
  });

  let userId = created.data.user?.id ?? null;

  if (created.error !== null) {
    // Already registered: find them and reset the password to the one just supplied, so a
    // re-run is a way to recover access rather than an error.
    const listed = await target.auth.admin.listUsers({ perPage: 200 });
    if (listed.error !== null) fail(`could not create or find the admin: ${created.error.message}`);

    const existing = (listed.data.users ?? []).find(
      (user) => user.email?.toLowerCase() === adminEmail.toLowerCase(),
    );
    if (existing === undefined) fail(`could not create the admin: ${created.error.message}`);

    const updated = await target.auth.admin.updateUserById(existing.id, {
      password: adminPassword,
      email_confirm: true,
    });
    if (updated.error !== null)
      fail(`could not reset the admin password: ${updated.error.message}`);

    userId = existing.id;
    console.log(
      `  ${ansi.yellow}reset${ansi.reset}  ${adminEmail} ${ansi.dim}(already existed)${ansi.reset}`,
    );
  } else {
    console.log(`  ${ansi.green}made${ansi.reset}   ${adminEmail}`);
  }

  const promoted = await target.from("profiles").update({ role: "admin" }).eq("id", userId);
  if (promoted.error !== null) fail(`could not promote the admin: ${promoted.error.message}`);
  console.log(`  ${ansi.green}admin${ansi.reset}  role granted`);
}

async function main() {
  console.log(
    `\n${ansi.bold}Catalogue${ansi.reset} ${ansi.dim}${sourceUrl} → ${targetUrl}${ansi.reset}\n`,
  );

  const categories = await readAll(
    source,
    "categories",
    "id,name,slug,description,sort_order,is_active,artwork_path",
    "sort_order",
  );

  // `created_by` is dropped: it points at a user id that exists only in the source database, and
  // the column is a foreign key. The admin created below becomes the owner of nothing in
  // particular, which is honest — nobody on the target uploaded these.
  const films = (
    await readAll(
      source,
      "films",
      "id,title,slug,synopsis,runtime_seconds,release_year,director,cast_members,language," +
        "poster_path,backdrop_path,video_provider,video_asset_id,playback_id,trailer_asset_id," +
        "trailer_playback_id,video_status,status,access_level,is_featured,published_at",
      "slug",
    )
  ).map((film) => ({ ...film, view_count: 0 }));

  const joins = await readAll(source, "film_categories", "film_id,category_id,position", "film_id");

  await copy("categories", categories, "id");
  await copy("films", films, "id");
  await copy("film_categories", joins, "film_id,category_id");

  console.log("");
  await ensureAdmin();

  console.log(
    `\n  ${ansi.bold}Done.${ansi.reset} Next: upload the art, which lives in Storage, not in a table —\n` +
      `  ${ansi.dim}SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… pnpm seed:artwork${ansi.reset}\n`,
  );
}

main().catch((error) => {
  console.error(`${ansi.red}mirroring failed${ansi.reset}`, error);
  process.exitCode = 1;
});
