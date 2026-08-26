-- Phase 7: hardening.
--
-- Two things the earlier phases logged rather than fixed (docs/PLAN.md §9 items 5 and 7) plus the
-- rate limiting the Phase 7 brief asks for. All of it lives in the database for the same reason
-- every admin check does: clients talk to PostgREST directly, so anything enforced in TypeScript
-- is decoration.

-- == 1 - service_role DML grants (§9 item 7) ===================================
--
-- Supabase stopped auto-granting new tables to the Data API roles, and the Phase 1 migration
-- grants only to `anon` and `authenticated`. The service role therefore bypasses RLS but holds
-- no privilege to bypass it *with*: "promote an admin with the service role" worked through
-- `psql` and returned 42501 through PostgREST. The README's first-admin instructions use the
-- latter, so the grant has to exist.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Future tables too, so the next migration cannot silently reopen the same hole.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
alter default privileges in schema public
  grant execute on functions to service_role;

-- == 2 - rate limiting =========================================================
--
-- A fixed-window counter. Not a token bucket and not sliding: the window boundary lets a caller
-- burst up to 2x the limit across two adjacent windows, which for "stop a script hammering the
-- admin API" is noise, and a fixed window costs one upsert instead of a row per request.

create table if not exists public.api_rate_limits (
  bucket       text        not null,
  actor        text        not null,
  window_start timestamptz not null,
  hits         int         not null default 0,
  primary key (bucket, actor, window_start)
);

comment on table public.api_rate_limits is
  'Fixed-window request counters. Written only by public.enforce_rate_limit(); no client role '
  'holds a grant on it, because a client that could delete from this table would have no rate '
  'limit.';

alter table public.api_rate_limits enable row level security;

-- No policies and no client grants, deliberately. Every write goes through the SECURITY DEFINER
-- function below, which runs as the owner and so is unaffected by both.

-- Rows age out; nothing reads a window once it has passed.
create index if not exists api_rate_limits_window_idx
  on public.api_rate_limits (window_start);

-- Who is being limited.
--
-- A signed-in caller is their user id. An anonymous one is their client address, which PostgREST
-- exposes through the `request.headers` GUC -- `inet_client_addr()` is the connection pooler
-- here, so every anonymous visitor would otherwise share one bucket. Where neither is available
-- (the PGlite fixture, psql, a migration) the actor is a single shared 'local' bucket, which is
-- honest: there is no request to attribute.
create or replace function public.rate_limit_actor()
returns text
language plpgsql
stable
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_headers text;
  v_forwarded text;
begin
  if v_uid is not null then
    return 'user:' || v_uid::text;
  end if;

  v_headers := current_setting('request.headers', true);
  if v_headers is null or v_headers = '' then
    return 'local';
  end if;

  -- The leftmost entry is the client; the rest are proxies that appended themselves.
  v_forwarded := btrim(split_part(coalesce(v_headers::json ->> 'x-forwarded-for', ''), ',', 1));
  if v_forwarded = '' then
    return 'local';
  end if;

  return 'ip:' || v_forwarded;
exception
  when others then
    -- A malformed header is not a reason to fail the request it arrived on.
    return 'local';
end;
$fn$;

-- Counts one request against a bucket and raises when the window is full.
--
-- SQLSTATE 'MN429' is a custom code -- Postgres reserves no class for "too many requests" -- and
-- `packages/api` maps it to `ApiError { code: "rate_limited" }`. Raising rather than returning
-- false is what makes this safe to bolt onto a trigger: an unhandled exception aborts the
-- statement, so a limited write never half-applies.
create or replace function public.enforce_rate_limit(
  p_bucket text,
  p_max_hits int,
  p_window_seconds int
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_actor text := public.rate_limit_actor();
  v_window timestamptz := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );
  v_hits int;
begin
  insert into public.api_rate_limits as l (bucket, actor, window_start, hits)
  values (p_bucket, v_actor, v_window, 1)
  on conflict (bucket, actor, window_start)
  do update set hits = l.hits + 1
  returning l.hits into v_hits;

  if v_hits > p_max_hits then
    raise exception 'rate limit exceeded for %', p_bucket
      using errcode = 'MN429',
            hint = format('at most %s requests per %s seconds', p_max_hits, p_window_seconds);
  end if;

  -- Opportunistic sweep, roughly one statement in two hundred, so the table cannot grow without
  -- a cron job. It only ever removes windows that are several windows stale, so nothing a live
  -- request is still counting into is touched.
  if random() < 0.005 then
    delete from public.api_rate_limits
    where window_start < clock_timestamp() - make_interval(secs => p_window_seconds * 4);
  end if;
end;
$fn$;

-- The limits, named in SQL so the pgTAP suite and the PGlite proofs read the same numbers.
--
-- Sized against what a person can produce, not against what feels tidy. A debounced search box
-- coalesces a burst of typing into a handful of requests, so 180 a minute is several times a
-- fast typist and a small fraction of a loop; two admin writes a second is more than a form can
-- submit and less than a script wants; and a player that reports once per mount cannot reach
-- thirty view reports a minute without something being wrong.
create or replace function public.rate_limit_admin_writes_per_minute()
returns int language sql immutable set search_path = public as $fn$ select 120; $fn$;

create or replace function public.rate_limit_searches_per_minute()
returns int language sql immutable set search_path = public as $fn$ select 180; $fn$;

create or replace function public.rate_limit_views_per_minute()
returns int language sql immutable set search_path = public as $fn$ select 30; $fn$;

-- The trigger that limits admin mutations.
--
-- Statement-level, not row-level: reordering a category rewrites every row in it through one
-- RPC, and charging that thirty hits would rate-limit a single legitimate drag.
create or replace function public.rate_limit_admin_write()
returns trigger
language plpgsql
security invoker
set search_path = public
as $fn$
begin
  perform public.enforce_rate_limit(
    'admin_write',
    public.rate_limit_admin_writes_per_minute(),
    60
  );
  return null;
end;
$fn$;

drop trigger if exists films_rate_limit on public.films;
create trigger films_rate_limit
  before insert or update or delete on public.films
  for each statement execute function public.rate_limit_admin_write();

drop trigger if exists categories_rate_limit on public.categories;
create trigger categories_rate_limit
  before insert or update or delete on public.categories
  for each statement execute function public.rate_limit_admin_write();

drop trigger if exists film_categories_rate_limit on public.film_categories;
create trigger film_categories_rate_limit
  before insert or update or delete on public.film_categories
  for each statement execute function public.rate_limit_admin_write();

-- == 3 - search behind a rate-limited function =================================
--
-- Search was a plain `textSearch` filter on a SELECT, and a SELECT is not something this
-- database can meter: PostgREST runs GETs in a read-only transaction, so no counter can be
-- written from inside one. Returning the matching ids from a POSTed RPC -- the same shape
-- `listFilms` already uses for a category -- is what gives the search path somewhere to stand.
--
-- `uuid[]`, not `setof uuid`, so the whole answer is one scalar value: it keeps the round trip
-- to a single row and matches what the PGlite fixture can serve.

-- The ids matching a full-text query, best match first, capped.
--
-- Ranked by `ts_rank_cd` over the weighted `search_vector` (title A, cast and director B,
-- synopsis C) with `id` breaking ties, so the cap takes the best `p_limit` rather than an
-- arbitrary slice and two identical calls return the same list.
--
-- SECURITY INVOKER: RLS still applies, so an anonymous caller never gets a draft film's id back.
create or replace function public.search_film_ids(
  p_query text,
  p_limit int default 500
)
returns uuid[]
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_ids uuid[];
begin
  if p_query is null or btrim(p_query) = '' then
    return array[]::uuid[];
  end if;

  perform public.enforce_rate_limit('search', public.rate_limit_searches_per_minute(), 60);

  select array_agg(matches.id order by matches.rank desc, matches.id asc)
    into v_ids
  from (
    select f.id as id,
           ts_rank_cd(f.search_vector, to_tsquery('english', p_query)) as rank
    from public.films f
    where f.search_vector @@ to_tsquery('english', p_query)
    order by rank desc, f.id asc
    limit greatest(coalesce(p_limit, 500), 1)
  ) as matches;

  return coalesce(v_ids, array[]::uuid[]);
end;
$fn$;

grant execute on function public.rate_limit_actor() to anon, authenticated;
grant execute on function public.enforce_rate_limit(text, int, int) to anon, authenticated;
grant execute on function public.search_film_ids(text, int) to anon, authenticated;
grant execute on function public.rate_limit_admin_writes_per_minute() to anon, authenticated;
grant execute on function public.rate_limit_searches_per_minute() to anon, authenticated;
grant execute on function public.rate_limit_views_per_minute() to anon, authenticated;

-- == 4 - view reporting is metered too (§9 item 5) =============================
--
-- The once-per-session unique index already caps how much a session can inflate a counter, but
-- nothing capped how often it could try. Thirty reports a minute is far above what a player
-- mounting and unmounting can produce, and far below what a script can.
create or replace function public.record_film_view(
  p_film_id uuid,
  p_session_id text,
  p_watched_seconds int default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_watched int := greatest(coalesce(p_watched_seconds, 0), 0);
begin
  perform public.enforce_rate_limit('record_view', public.rate_limit_views_per_minute(), 60);

  if not public.film_is_visible_by_id(p_film_id) then
    raise exception 'film is not available' using errcode = '42501';
  end if;

  -- Below the threshold is not an error. The player reports on the way out of every film,
  -- including one the viewer opened and abandoned after four seconds; returning quietly is the
  -- honest answer to "that did not count".
  if v_watched < public.view_threshold_seconds() then
    return;
  end if;

  insert into public.film_views (film_id, user_id, session_id, watched_seconds)
  values (p_film_id, auth.uid(), p_session_id, v_watched)
  -- Same session, same film, second report: keep the longest watch and count no second view.
  on conflict (film_id, session_id) where session_id is not null
  do update set watched_seconds = greatest(film_views.watched_seconds, excluded.watched_seconds);
end;
$fn$;
