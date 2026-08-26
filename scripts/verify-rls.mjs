/**
 * RLS acceptance proof — runs the real migrations and seed against a real Postgres.
 *
 * Docker is not installed on this machine, so `supabase start` cannot run here. PGlite is
 * genuine Postgres compiled to WASM, which is enough to prove policy behaviour: roles,
 * SET ROLE, RLS, triggers and SECURITY DEFINER all behave exactly as they do on the server.
 * See scripts/lib/local-db.mjs for what the harness supplies.
 *
 * The canonical suite is supabase/tests/rls.test.sql (pgTAP), which CI runs against a real
 * Supabase instance. This script asserts the same properties plus the two acceptance criteria
 * from the Phase 1 brief, and runs on every PR because it needs no container runtime.
 *
 * Usage: pnpm db:verify
 */

import { createSeededDb, as, ansi, ADMIN_ID, VIEWER_ID, STRANGER_ID } from "./lib/local-db.mjs";

const { green, red, dim, bold, reset } = ansi;

const results = [];

function record(name, passed, detail) {
  results.push({ name, passed, detail });
  console.log(`  ${passed ? `${green}PASS${reset}` : `${red}FAIL${reset}`}  ${name}`);
  if (detail) console.log(`        ${dim}${detail}${reset}`);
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
  console.log(`\n${bold}Setting up${reset}`);
  const db = await createSeededDb((message) => console.log(`  ${dim}${message}${reset}`));

  // ---------------------------------------------------------------- acceptance (a)
  console.log(`\n${bold}Acceptance (a) — anon sees published films only${reset}`);

  const serviceCount = await db.query("select count(*)::int as n from public.films");
  const publishedCount = await db.query(
    "select count(*)::int as n from public.films where status = 'published'",
  );
  const anonCount = await as(db, "anon", null, () =>
    db.query("select count(*)::int as n from public.films"),
  );

  console.log(`\n  ${dim}select count(*) from films${reset}`);
  console.log(`    service_role (bypasses RLS) : ${bold}${serviceCount.rows[0].n}${reset}`);
  console.log(`    anon         (RLS enforced) : ${bold}${anonCount.rows[0].n}${reset}`);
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
  console.log(`\n${bold}Acceptance (b) — a viewer cannot insert into films${reset}\n`);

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
  console.log(`\n${bold}Policy suite${reset}\n`);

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

  const otherProgress = await as(db, "authenticated", STRANGER_ID, () =>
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
  console.log(`\n${bold}Trigger behaviour${reset}\n`);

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

  // The Phase 6 rules. Both are enforced in the database because a client-side guard is one
  // devtools call away from being bypassed, and view_count is what the catalogue sorts by.
  const countOf = async () =>
    (await db.query("select view_count::int as n from public.films where slug = 'the-last-tram'"))
      .rows[0].n;

  const beforeShort = await countOf();
  await db.query(
    `select public.record_film_view(
       (select id from public.films where slug = 'the-last-tram'), 'sess-short', 29)`,
  );
  record(
    "a watch under 30 seconds does not count as a view",
    (await countOf()) === beforeShort,
    `29s watched, count stayed at ${beforeShort}`,
  );

  const beforeRepeat = await countOf();
  await db.query(
    `select public.record_film_view(
       (select id from public.films where slug = 'the-last-tram'), 'sess-2', 120)`,
  );
  record(
    "a second report from the same session does not count twice",
    (await countOf()) === beforeRepeat,
    `sess-2 already counted, count stayed at ${beforeRepeat}`,
  );

  const longest = await db.query(
    `select watched_seconds::int as n from public.film_views
      where session_id = 'sess-2'
        and film_id = (select id from public.films where slug = 'the-last-tram')`,
  );
  record(
    "the repeat report keeps the longer watch time",
    longest.rows.length === 1 && longest.rows[0].n === 120,
    `one row, watched_seconds now ${longest.rows[0]?.n}`,
  );

  const beforeOther = await countOf();
  await db.query(
    `select public.record_film_view(
       (select id from public.films where slug = 'the-last-tram'), 'sess-3', 45)`,
  );
  record(
    "a different session does count again",
    (await countOf()) === beforeOther + 1,
    `${beforeOther} -> ${await countOf()}`,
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

  // ---------------------------------------------------------------- Phase 7 hardening
  console.log(`\n${bold}Hardening — rate limits, search RPC, service_role grants${reset}\n`);

  const searchIds = await as(db, "anon", null, () =>
    db.query("select public.search_film_ids('projection:*') as ids"),
  );
  record(
    "search_film_ids returns ranked matches to anon",
    Array.isArray(searchIds.rows[0].ids) && searchIds.rows[0].ids.length >= 1,
    `${searchIds.rows[0].ids?.length ?? 0} id(s) for 'projection:*'`,
  );

  // The draft films are the ones RLS has to keep out of a search. `search_film_ids` is
  // SECURITY INVOKER precisely so this holds without a status filter in the function body.
  const draftTitles = await db.query(
    "select title from public.films where status = 'draft' order by title",
  );
  const draftTerm = draftTitles.rows[0].title.split(/\s+/)[0].toLowerCase();
  const anonDraftSearch = await as(db, "anon", null, () =>
    db.query("select public.search_film_ids($1) as ids", [`${draftTerm}:*`]),
  );
  const adminDraftSearch = await as(db, "authenticated", ADMIN_ID, () =>
    db.query("select public.search_film_ids($1) as ids", [`${draftTerm}:*`]),
  );
  record(
    "search_film_ids hides drafts from anon and shows them to an admin",
    anonDraftSearch.rows[0].ids.length < adminDraftSearch.rows[0].ids.length,
    `anon ${anonDraftSearch.rows[0].ids.length}, admin ${adminDraftSearch.rows[0].ids.length} for '${draftTerm}:*'`,
  );

  const emptySearch = await db.query("select public.search_film_ids('   ') as ids");
  record(
    "a blank query is an empty array, not an error",
    Array.isArray(emptySearch.rows[0].ids) && emptySearch.rows[0].ids.length === 0,
    "to_tsquery('') would otherwise raise a syntax error",
  );

  // Burn a small bucket to its limit and check the next call is refused. Deliberately not the
  // real 90/minute limit: the point is that the counter fires, not that it fires at 90.
  await db.query("delete from public.api_rate_limits where bucket = 'proof'");
  for (let i = 0; i < 3; i += 1) {
    await db.query("select public.enforce_rate_limit('proof', 3, 60)");
  }
  await expectDenied("enforce_rate_limit raises MN429 once the window is full", "MN429", () =>
    db.query("select public.enforce_rate_limit('proof', 3, 60)"),
  );

  await expectDenied("no client role may write to api_rate_limits", "42501", () =>
    as(db, "authenticated", ADMIN_ID, () =>
      db.query("delete from public.api_rate_limits where bucket = 'proof'"),
    ),
  );

  const grants = await db.query(`
    select count(*)::int as n
      from information_schema.role_table_grants
     where grantee = 'service_role'
       and table_schema = 'public'
       and privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
       and table_name in ('profiles', 'films', 'categories')
  `);
  record(
    "service_role holds DML on public tables (§9 item 7)",
    grants.rows[0].n === 12,
    `${grants.rows[0].n} of 12 grants — promoting the first admin through PostgREST needs these`,
  );

  // ---------------------------------------------------------------- summary
  const failed = results.filter((r) => !r.passed);
  console.log(
    `\n${bold}${results.length - failed.length}/${results.length} assertions passed${reset}\n`,
  );

  await db.close();
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`${red}harness failed${reset}`, error);
  process.exitCode = 1;
});
