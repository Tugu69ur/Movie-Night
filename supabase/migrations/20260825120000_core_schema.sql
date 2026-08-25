-- Movie Night · core schema
-- Phase 1. Every column choice is justified in docs/PLAN.md §5.
--
-- Conventions enforced here:
--   * enums are text + CHECK, never Postgres ENUM types (values cannot be removed or
--     reordered without a table rewrite)
--   * image columns store Storage object PATHS, never fully-qualified URLs
--   * ordering columns carry no unique constraint (a swap would fail mid-transaction)

-- Immutability helper -----------------------------------------------------------
-- array_to_string(anyarray, text) is only STABLE: for an arbitrary element type the output
-- function is not guaranteed immutable, so Postgres refuses it inside a generated column.
-- Restricted to text[] the result depends solely on its inputs, so this typed wrapper is
-- genuinely immutable rather than a volatility fib. It lives here, not in the functions
-- migration, because films.search_vector depends on it at CREATE TABLE time.
create or replace function public.immutable_join(parts text[], separator text)
returns text
language sql
immutable
parallel safe
as $fn$
  select array_to_string(parts, separator);
$fn$;

-- profiles -------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_path  text,
  role         text not null default 'viewer' check (role in ('viewer', 'admin')),
  created_at   timestamptz not null default now()
);

comment on column public.profiles.role is
  'Set to admin only by the service role. Never derived from signup metadata.';

-- categories -----------------------------------------------------------------
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text not null unique,
  description  text,
  artwork_path text,
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index categories_active_order_idx on public.categories (is_active, sort_order);

-- films ----------------------------------------------------------------------
create table public.films (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null,
  slug                text not null unique,
  synopsis            text,
  runtime_seconds     int check (runtime_seconds > 0),
  release_year        int check (release_year between 1888 and 2100),
  director            text,
  cast_members        text[] not null default '{}',
  language            text,
  poster_path         text,
  backdrop_path       text,
  video_provider      text not null default 'stub' check (video_provider in ('stub', 'mux')),
  video_asset_id      text,
  playback_id         text,
  trailer_asset_id    text,
  trailer_playback_id text,
  video_status        text not null default 'processing'
                        check (video_status in ('processing', 'ready', 'errored')),
  status              text not null default 'draft' check (status in ('draft', 'published')),
  access_level        text not null default 'free'
                        check (access_level in ('free', 'members', 'paid')),
  is_featured         boolean not null default false,
  published_at        timestamptz,
  view_count          bigint not null default 0,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Generated, not trigger-maintained: Postgres keeps it correct as part of the row write,
  -- so it cannot drift and needs no backfill. See docs/PLAN.md §8.1.
  search_vector       tsvector generated always as (
                        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                        setweight(to_tsvector('english', coalesce(director, '')), 'B') ||
                        setweight(to_tsvector('english',
                          coalesce(public.immutable_join(cast_members, ' '), '')), 'B') ||
                        setweight(to_tsvector('english', coalesce(synopsis, '')), 'C')
                      ) stored
);

-- films.slug is already indexed by its UNIQUE constraint.
create index films_search_idx      on public.films using gin (search_vector);
create index films_status_pub_idx  on public.films (status, published_at desc);
create index films_featured_idx    on public.films (is_featured) where status = 'published';

comment on column public.films.view_count is
  'Trigger-maintained from film_views. Never writable by a client.';

-- film_categories ------------------------------------------------------------
create table public.film_categories (
  film_id     uuid not null references public.films (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  position    int not null default 0,
  primary key (film_id, category_id)
);

create index film_categories_cat_pos_idx on public.film_categories (category_id, position);

-- watch_progress -------------------------------------------------------------
create table public.watch_progress (
  user_id          uuid not null references public.profiles (id) on delete cascade,
  film_id          uuid not null references public.films (id) on delete cascade,
  position_seconds int not null default 0 check (position_seconds >= 0),
  completed        boolean not null default false,
  updated_at       timestamptz not null default now(),
  primary key (user_id, film_id)
);

create index watch_progress_recent_idx on public.watch_progress (user_id, updated_at desc);

-- favorites ------------------------------------------------------------------
create table public.favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  film_id    uuid not null references public.films (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, film_id)
);

-- film_views -----------------------------------------------------------------
create table public.film_views (
  id              uuid primary key default gen_random_uuid(),
  film_id         uuid not null references public.films (id) on delete cascade,
  user_id         uuid references public.profiles (id) on delete set null,
  session_id      text,
  watched_seconds int not null default 0,
  created_at      timestamptz not null default now()
);

create index film_views_film_time_idx on public.film_views (film_id, created_at desc);
