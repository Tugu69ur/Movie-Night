-- Movie Night · RLS proof suite (pgTAP)
--
-- Run with: pnpm db:test   (supabase test db)
-- Requires the seed to have been applied: 6 categories, 14 films (12 published, 2 draft).
--
-- The seven properties below are the Phase 1 acceptance criteria from docs/PLAN.md §6.
-- scripts/verify-rls.mjs asserts the same set against PGlite for machines without Docker.

begin;

select plan(28);

-- Identities from supabase/seed.sql.
\set admin_id  '''a0000000-0000-4000-8000-000000000001'''
\set viewer_id '''a0000000-0000-4000-8000-000000000002'''
\set other_id  '''a0000000-0000-4000-8000-000000000009'''

-- ---------------------------------------------------------------------------
-- Baseline: the service role sees everything.
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from public.films)::int,
  14,
  'seed contains 14 films in total'
);

select is(
  (select count(*) from public.films where status = 'published')::int,
  12,
  'seed contains 12 published films'
);

-- ---------------------------------------------------------------------------
-- Acceptance (a): anon reads published films only.
-- ---------------------------------------------------------------------------
set local role anon;

select is(
  (select count(*) from public.films)::int,
  12,
  'anon sees 12 films, not 14'
);

-- Silent filtering, not an error, is the behaviour to pin down: a policy that raised here
-- would still "pass" a naive test while breaking every catalogue page.
select is(
  (select count(*) from public.films where status = 'draft')::int,
  0,
  'anon selecting drafts returns zero rows rather than an error'
);

select is(
  (select count(*) from public.categories)::int,
  6,
  'anon sees all six active categories'
);

-- The leak that matters: an active category must not expose a draft film's id.
select is(
  (select count(*) from public.film_categories)::int,
  16,
  'anon sees 16 of 18 category assignments; the two draft rows are hidden'
);

-- ---------------------------------------------------------------------------
-- Acceptance (b): a viewer cannot write to films.
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :viewer_id, 'role', 'authenticated')::text, true);

select throws_ok(
  $$insert into public.films (title, slug, status) values ('Trojan Horse', 'trojan-horse', 'published')$$,
  '42501',
  null,
  'a viewer cannot insert into films'
);

-- A DELETE is filtered rather than rejected, exactly like the UPDATE below: films_admin_all is
-- the only policy covering DELETE, so a non-admin matches no rows and Postgres reports DELETE 0.
-- Expecting 42501 here asserted a behaviour Postgres does not have.
select lives_ok(
  $$delete from public.films where slug = 'salt-flats'$$,
  'a viewer DELETE on films does not raise'
);

select is(
  (select count(*) from public.films where slug = 'salt-flats')::int,
  1,
  'and the film is still there'
);

-- An UPDATE is filtered rather than rejected: the policy removes the row from the update set.
select lives_ok(
  $$update public.films set title = 'Hijacked' where slug = 'salt-flats'$$,
  'a viewer UPDATE on films does not raise'
);

select is(
  (select title from public.films where slug = 'salt-flats'),
  'Salt Flats',
  'and the row is untouched'
);

select throws_ok(
  $$insert into public.categories (name, slug) values ('Bootleg', 'bootleg')$$,
  '42501',
  null,
  'a viewer cannot insert a category'
);

select throws_ok(
  format($$update public.profiles set role = 'admin' where id = %L$$, :viewer_id),
  '42501',
  null,
  'a viewer cannot promote themselves to admin'
);

select throws_ok(
  $$select public.reorder_categories(array[]::uuid[])$$,
  '42501',
  null,
  'a non-admin cannot call reorder_categories'
);

-- ---------------------------------------------------------------------------
-- User data is private to its owner.
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :other_id, 'role', 'authenticated')::text, true);

select is(
  (select count(*) from public.watch_progress)::int,
  0,
  'a user cannot read another user watch_progress'
);

select is(
  (select count(*) from public.favorites)::int,
  0,
  'a user cannot read another user favorites'
);

-- ---------------------------------------------------------------------------
-- Admins can see drafts. A deny-everything policy would pass every test above.
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :admin_id, 'role', 'authenticated')::text, true);

select is(
  (select count(*) from public.films)::int,
  14,
  'an admin sees all 14 films including drafts'
);

select is(
  (select count(*) from public.films where status = 'draft')::int,
  2,
  'an admin can read the two draft films'
);

reset role;

-- ---------------------------------------------------------------------------
-- Phase 6 view counting: 30 seconds, and once per session.
--
-- Enforced in record_film_view() rather than the player, because a client-side guard is one
-- devtools call away and view_count is what the catalogue sorts by.
-- ---------------------------------------------------------------------------
set local role anon;

select is(
  (select public.view_threshold_seconds()),
  30,
  'the view threshold is 30 seconds'
);

select public.record_film_view(
  (select id from public.films where slug = 'the-last-tram'), 'pgtap-short', 29
);

select is(
  (select count(*) from public.film_views where session_id = 'pgtap-short')::int,
  0,
  'a watch under 30 seconds records no view at all'
);

select public.record_film_view(
  (select id from public.films where slug = 'the-last-tram'), 'pgtap-session', 60
);
select public.record_film_view(
  (select id from public.films where slug = 'the-last-tram'), 'pgtap-session', 140
);

select is(
  (select count(*) from public.film_views where session_id = 'pgtap-session')::int,
  1,
  'a session counts once however many times it reports'
);

select is(
  (select watched_seconds from public.film_views where session_id = 'pgtap-session'),
  140,
  'the repeat report keeps the longer watch time'
);

reset role;

-- ---------------------------------------------------------------------------
-- Phase 7 hardening: rate limiting, the search RPC, the service_role grants.
-- ---------------------------------------------------------------------------
select ok(
  coalesce(array_length(public.search_film_ids('projection:*'), 1), 0) >= 1,
  'search_film_ids returns ranked matches'
);

select is(
  public.search_film_ids('   '),
  array[]::uuid[],
  'a blank query is an empty array rather than a to_tsquery syntax error'
);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', :viewer_id, 'role', 'authenticated')::text, true);

-- 'Unfinished Business' is one of the two seeded drafts. The RPC is SECURITY INVOKER precisely
-- so RLS keeps it out of a viewer's results without a status filter in the function body.
select is(
  coalesce(array_length(public.search_film_ids('unfinished:*'), 1), 0),
  0,
  'a viewer searching cannot reach a draft film through search_film_ids'
);

select throws_ok(
  $$delete from public.api_rate_limits$$,
  '42501',
  null,
  'no client role may clear its own rate-limit counters'
);

reset role;
select set_config('request.jwt.claims', null, true);

select is(
  coalesce(array_length(public.search_film_ids('unfinished:*'), 1), 0),
  1,
  'the same query does reach the draft when RLS is not in the way'
);

-- Burn a small bucket to its limit. Deliberately not the real 90-per-minute number: the property
-- under test is that the counter fires, not the value it fires at.
select public.enforce_rate_limit('pgtap', 2, 60);
select public.enforce_rate_limit('pgtap', 2, 60);

select throws_ok(
  $$select public.enforce_rate_limit('pgtap', 2, 60)$$,
  'MN429',
  null,
  'enforce_rate_limit raises MN429 once the window is full'
);

select * from finish();

rollback;
