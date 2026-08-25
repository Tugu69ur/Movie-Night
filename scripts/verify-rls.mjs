/**
 * RLS acceptance proof — runs the real migrations and seed against a real Postgres.
 *
 * Docker is not installed on this machine, so `supabase start` cannot run here. PGlite is
 * genuine Postgres compiled to WASM, which is enough to prove policy behaviour: roles,
 * SET ROLE, RLS, triggers and SECURITY DEFINER all behave exactly as they do on the server.
 *
 * What this harness supplies that Supabase would otherwise provide:
 *   - the `auth` schema, `auth.users`, and `auth.uid()` reading request.jwt.claims
 *   - the `anon` / `authenticated` / `service_role` roles
 *   - a minimal `storage` schema so the storage migration applies unchanged
 * Nothing in supabase/migrations or supabase/seed.sql is modified or skipped.
 *
 * The canonical suite is supabase/tests/rls.test.sql (pgTAP), which CI runs against a real
 * Supabase instance. This harness asserts the same seven properties plus the two acceptance
 * criteria from the Phase 1 brief.
 *
 * Usage: pnpm db:verify
 */

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS_DIR = "supabase/migrations";
const SEED_FILE = "supabase/seed.sql";

const ADMIN_ID = "a0000000-0000-4000-8000-000000000001";
const VIEWER_ID = "a0000000-0000-4000-8000-000000000002";
const OTHER_ID = "a0000000-0000-4000-8000-000000000009";

const GREEN = "[32m";
const RED = "[31m";
const DIM = "[2m";
const BOLD = "[1m";
const RESET = "[0m";

/** Emulates what Supabase's GoTrue + PostgREST put in place before a request runs. */
const SUPABASE_SHIM = `
create extension if not exists pgcrypto;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema if not exists auth;
create schema if not exists storage;

create table auth.users (
  instance_id        uuid,
  id                 uuid primary key,
  aud                text,
  role               text,
  email              text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data  jsonb,
  raw_user_meta_data jsonb,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $shim$
  -- The empty-string guard matters: an unset GUC reads back as '' and ''::json throws.
  -- Supabase's real auth.uid() guards it the same way.
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub', '')::uuid;
$shim$;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  created_at timestamptz not null default now()
);

create table storage.objects (
  id bigserial primary key,
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now()
);

alter table storage.objects enable row level security;

grant usage on schema auth, storage to anon, authenticated, service_role;
grant select on storage.objects to anon, authenticated;
grant insert, update, delete on storage.objects to authenticated;
`;

/** Runs `fn` with the connection acting as `role`, optionally as a specific signed-in user. */
async function as(db, role, userId, fn) {
  await db.exec("begin");
  try {
    const claims = userId
      ? JSON.stringify({ sub: userId, role })
      : JSON.stringify({ role: "anon" });
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await db.exec(`set local role ${role}`);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
  const mark = passed ? `${GREEN}PASS${RESET}` : `${RED}FAIL${RESET}`;
  console.log(`  ${mark}  ${name}`);
  if (detail) console.log(`        ${DIM}${detail}${RESET}`);
}

/** Asserts that `fn` is rejected, and that the SQLSTATE matches `expectedCode`. */
async function expectDenied(name, expectedCode, fn) {
  try {
    await fn();
    record(name, false, "expected the statement to be rejected, but it succeeded");
  } catch (error) {
    const code = error?.cause?.code ?? error?.code ?? "unknown";
    const message = String(error?.message ?? error).split("\n")[0];
    record(name, code === expectedCode, `SQLSTATE ${code} — ${message}`);
  }
}

async function main() {
  const db = await PGlite.create({ extensions: { pgcrypto } });

  console.log(`\n${BOLD}Setting up${RESET}`);
  await db.exec(SUPABASE_SHIM);
  console.log(`  ${DIM}supabase shim applied (auth, storage, roles)${RESET}`);

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(join(MIGRATIONS_DIR, file), "utf8"));
    console.log(`  ${DIM}applied ${file}${RESET}`);
  }

  await db.exec(await readFile(SEED_FILE, "utf8"));
  console.log(`  ${DIM}applied seed.sql${RESET}`);

  // ---------------------------------------------------------------- acceptance (a)
  console.log(`\n${BOLD}Acceptance (a) — anon sees published films only${RESET}`);

  const serviceCount = await db.query("select count(*)::int as n from public.films");
  const publishedCount = await db.query(
    "select count(*)::int as n from public.films where status = 'published'",
  );
  const anonCount = await as(db, "anon", null, () =>
    db.query("select count(*)::int as n from public.films"),
  );

  console.log(`\n  ${DIM}select count(*) from films${RESET}`);
  console.log(`    service_role (bypasses RLS) : ${BOLD}${serviceCount.rows[0].n}${RESET}`);
  console.log(`    anon         (RLS enforced) : ${BOLD}${anonCount.rows[0].n}${RESET}`);
  console.log(`    of which published          : ${publishedCount.rows[0].n}\n`);

  record(
    "anon sees 12 films, service_role sees 14",
    anonCount.rows[0].n === 12 && serviceCount.rows[0].n === 14,
    `anon=${anonCount.rows[0].n}, service_role=${serviceCount.rows[0].n}`,
  );

  const anonDrafts = await as(db, "anon", null, () =>
    db.query("select id, title from public.films where status = 'draft'"),
  );
  record(
    "anon selecting drafts returns 0 rows, not an error",
    anonDrafts.rows.length === 0,
    `returned ${anonDrafts.rows.length} rows — silent filtering is the failure mode people miss`,
  );

  // ---------------------------------------------------------------- acceptance (b)
  console.log(`\n${BOLD}Acceptance (b) — a viewer cannot insert into films${RESET}\n`);

  await expectDenied("viewer INSERT into films is rejected", "42501", () =>
    as(db, "authenticated", VIEWER_ID, () =>
      db.query(
        "insert into public.films (title, slug, status) values ('Trojan Horse', 'trojan-horse', 'published')",
      ),
    ),
  );

  await expectDenied("anon INSERT into films is rejected", "42501", () =>
    as(db, "anon", null, () =>
      db.query("insert into public.films (title, slug) values ('Anon Upload', 'anon-upload')"),
    ),
  );

  // ---------------------------------------------------------------- policy suite
  console.log(`\n${BOLD}Policy suite${RESET}\n`);

  const viewerUpdate = await as(db, "authenticated", VIEWER_ID, () =>
    db.query("update public.films set title = 'Hijacked' where slug = 'salt-flats'"),
  );
  record(
    "viewer UPDATE on films affects 0 rows",
    viewerUpdate.affectedRows === 0,
    `affected ${viewerUpdate.affectedRows} rows — the policy filters the row out of the update`,
  );

  const adminDrafts = await as(db, "authenticated", ADMIN_ID, () =>
    db.query("select count(*)::int as n from public.films where status = 'draft'"),
  );
  record(
    "admin CAN read draft films",
    adminDrafts.rows[0].n === 2,
    `admin sees ${adminDrafts.rows[0].n} drafts — proves the policy is not simply deny-all`,
  );

  // The sneaky leak: an active category must not expose a draft film's id.
  const anonJoin = await as(db, "anon", null, () =>
    db.query(`
      select count(*)::int as n
        from public.film_categories fc
        join public.films f on f.id = fc.film_id
       where f.status = 'draft'
    `),
  );
  const anonJoinTotal = await as(db, "anon", null, () =>
    db.query("select count(*)::int as n from public.film_categories"),
  );
  record(
    "film_categories does not leak draft film ids to anon",
    anonJoin.rows[0].n === 0 && anonJoinTotal.rows[0].n === 16,
    `anon sees ${anonJoinTotal.rows[0].n} of 18 assignments, 0 of them draft`,
  );

  const otherProgress = await as(db, "authenticated", OTHER_ID, () =>
    db.query("select count(*)::int as n from public.watch_progress"),
  );
  record(
    "a user cannot read another user's watch_progress",
    otherProgress.rows[0].n === 0,
    `saw ${otherProgress.rows[0].n} rows of 3 seeded for the other user`,
  );

  await expectDenied("a viewer cannot promote themselves to admin", "42501", () =>
    as(db, "authenticated", VIEWER_ID, () =>
      db.query("update public.profiles set role = 'admin' where id = $1", [VIEWER_ID]),
    ),
  );

  await expectDenied("a non-admin cannot call reorder_categories", "42501", () =>
    as(db, "authenticated", VIEWER_ID, () =>
      db.query("select public.reorder_categories(array[]::uuid[])"),
    ),
  );

  await expectDenied("record_film_view refuses a draft film", "42501", () =>
    as(db, "anon", null, () =>
      db.query(
        `select public.record_film_view(
           (select id from public.films where slug = 'unfinished-business'), 'sess-1', 45)`,
      ),
    ),
  );

  // ---------------------------------------------------------------- triggers
  console.log(`\n${BOLD}Trigger behaviour${RESET}\n`);

  const before = await db.query(
    "select view_count::int as n from public.films where slug = 'the-last-tram'",
  );
  await db.query(
    `select public.record_film_view(
       (select id from public.films where slug = 'the-last-tram'), 'sess-2', 90)`,
  );
  const after = await db.query(
    "select view_count::int as n from public.films where slug = 'the-last-tram'",
  );
  record(
    "record_film_view increments films.view_count via trigger",
    after.rows[0].n === before.rows[0].n + 1,
    `${before.rows[0].n} -> ${after.rows[0].n}`,
  );

  const profiles = await db.query(
    "select count(*)::int as n from public.profiles where role = 'viewer'",
  );
  record(
    "handle_new_user created a viewer profile per signup",
    profiles.rows[0].n === 1,
    `1 admin (promoted out of band) + ${profiles.rows[0].n} viewer`,
  );

  const publishedAt = await db.query(
    "select count(*)::int as n from public.films where status = 'published' and published_at is not null",
  );
  record(
    "published_at is stamped on every published film",
    publishedAt.rows[0].n === 12,
    `${publishedAt.rows[0].n} of 12 stamped`,
  );

  const searchHit = await db.query(`
    select title from public.films
     where search_vector @@ websearch_to_tsquery('english', 'projectionist')
  `);
  record(
    "generated search_vector is populated and queryable",
    searchHit.rows.length === 1 && searchHit.rows[0].title === "Thirteen Frames",
    `matched: ${searchHit.rows.map((r) => r.title).join(", ") || "nothing"}`,
  );

  // ---------------------------------------------------------------- summary
  const failed = results.filter((r) => !r.passed);
  console.log(
    `\n${BOLD}${results.length - failed.length}/${results.length} assertions passed${RESET}\n`,
  );

  await db.close();
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`${RED}harness failed${RESET}`, error);
  process.exitCode = 1;
});
