# Movie Night — Final Build Plan

Short-film publishing and viewing platform. Web (Next.js, React) + mobile (Expo, React Native),
Supabase backend.

**Status:** Phases 0–7 complete. The Bunny provider and production launch configuration are present;
the live domain, Vercel, Supabase Auth, EAS and store accounts still need their account-side setup.
Monorepo and CI, database with proven
RLS, the shared Zod types plus the typed data client, the web viewer, the web admin panel, the
Expo mobile viewer, Phase 6's favorites, related films, continue-watching bounds and
server-enforced view counting, and Phase 7's hardening: database-side rate limiting, the
`service_role` grants, offline and error states on both platforms, the Lighthouse pass and the
`README`. Bunny credentials are present in the local ignored `.env.local`; they must also be set in
Vercel and validated with a production upload/webhook/playback before launch.

**How to use this document.** Each phase below is a self-contained brief: goal, spec, acceptance
criteria, and the commit it ends with. Work one phase per session, in order. Every phase ends with
`pnpm typecheck && pnpm lint && pnpm test` green and exactly one conventional commit. Section 8
lists the places where I am deliberately deviating from the phase briefs and why — read it, because
each deviation is yours to veto.

---

## 1. Locked decisions

| Decision         | Choice                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Name / scope     | Public brand and domain: 8kino at `8kino.live`. Internal npm scope `@movienight/*`, Expo bundle `com.movienight.app`, deep-link scheme `movienight://`                                                             |
| Auth             | Anonymous users browse **and watch**. Email + password, Google, Facebook and phone OTP unlock resume-playback and favorites; phone accounts remain separate. No public admin signup — admins use the service role. |
| Video            | HLS behind a `VideoProvider` interface. Stub for fixtures; Bunny Stream for production. UI never imports a provider directly.                                                                                      |
| Access tiers     | Free today. `films.access_level` (`free` \| `members` \| `paid`, default `free`) exists from Phase 1 and all visibility funnels through `public.film_is_visible()`, so gating later is one function body.          |
| Pagination       | **Offset** (`.range()`) with a stable `id` tiebreaker on every sort. Justified in §8.4.                                                                                                                            |
| Design direction | Dark cinematic, poster-forward, generous spacing, one accent colour. Expanded in §6.3.                                                                                                                             |
| UI language      | Web viewer and admin: Mongolian (`mn`). Mobile UI remains unchanged. No language selector or locale routing; `films.language` describes the film's audio, not the interface.                                       |
| Hosting          | Supabase Cloud; local dev via Supabase CLI + Docker. Web → Vercel, mobile → EAS.                                                                                                                                   |

Standing assumptions — flag now if any is wrong, they get expensive after Phase 3:

- No offline downloads on mobile.
- No i18n routing or language selector (see above).
- Category artwork lives in the `posters` bucket under a `categories/` prefix rather than in a third
  bucket (§8.2).

---

## 2. Version matrix

Resolved against the registry on 2026-08-25, not from memory. Two entries deviate from "latest" on
purpose — see the notes.

| Package                 | Pinned      | Note                                                                                                                                            |
| ----------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `next`                  | **15.5.23** | Latest is **16.3.2**. Your brief fixed Next.js 15, so I am holding at the 15 line rather than substituting. Say the word and I will move to 16. |
| `typescript`            | **5.9.3**   | Latest is **7.0.2** (the native port). Holding at 5.9 for `typescript-eslint` / Next / Expo toolchain stability. Revisit at Phase 7.            |
| `react` / `react-dom`   | 19.2.8      |                                                                                                                                                 |
| `expo`                  | 57.0.16     | `expo-video` 57.0.2, `expo-secure-store` 57.0.1                                                                                                 |
| `turbo`                 | 2.10.11     |                                                                                                                                                 |
| `zod`                   | 4.4.3       | v4 — `@hookform/resolvers` 5.9.1 is the Zod-4-compatible line                                                                                   |
| `@tanstack/react-query` | 5.102.3     |                                                                                                                                                 |
| `tailwindcss`           | 4.3.3       | v4; shadcn/ui v4 support verified during Phase 0                                                                                                |
| `nativewind`            | 4.2.6       |                                                                                                                                                 |
| `@supabase/supabase-js` | 2.112.4     | `@supabase/ssr` 0.12.5 for web                                                                                                                  |
| `react-hook-form`       | 7.86.0      |                                                                                                                                                 |
| `@shopify/flash-list`   | 2.3.2       |                                                                                                                                                 |
| `vitest`                | 4.1.11      |                                                                                                                                                 |
| `playwright`            | 1.62.1      |                                                                                                                                                 |

Exact lockfile versions land in Phase 0 and this table gets updated to match.

---

## 3. Architecture

### Data flow

```text
                    ┌──────────────────────────────┐
                    │      packages/types          │
                    │  Zod schemas → inferred TS   │
                    └──────────────┬───────────────┘
                                   │ (only dependency)
                    ┌──────────────▼───────────────┐
                    │       packages/api           │
                    │  createApiClient(supabase)   │
                    │  queryKeys · query fns       │
                    │  TanStack Query hooks        │
                    │  VideoProvider interface     │
                    └───────┬──────────────┬───────┘
                            │              │
              ┌─────────────▼───┐     ┌────▼──────────────┐
              │    apps/web     │     │   apps/mobile     │
              │ Next.js RSC     │     │ Expo + expo-router│
              │ + TanStack      │     │ + TanStack        │
              └─────────┬───────┘     └────┬──────────────┘
                        │  anon key + RLS  │
                        └────────┬─────────┘
                                 ▼
                     ┌───────────────────────┐
                     │       Supabase        │
                     │ Postgres · Auth ·     │
                     │ Storage · RLS         │
                     └───────────────────────┘
```

### The one rule that keeps `packages/api` portable

`packages/api` **never constructs a Supabase client and never imports `next/*` or `react-native`.**
`createApiClient(supabase)` takes a caller-configured client and returns the bound query and
mutation functions; hooks read the same client from a `MovieNightProvider` context. Web injects a
cookie-backed server client (RSC) or a browser client, mobile injects an
`expo-secure-store`-backed one.

This is what makes "zero type duplication" survive contact with Phase 5. The moment `next/headers`
leaks into a shared package, Metro breaks and forking the data layer starts looking reasonable.
An eslint `no-restricted-imports` rule enforces it.

### Web rendering strategy

| Surface                                                 | Strategy                                                                            |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Home, `/categories`, `/category/[slug]`, `/film/[slug]` | React Server Components, tag-based revalidation, anon client. Public and indexable. |
| Continue-watching, favorites, player, search input      | Client Components + TanStack Query, user session.                                   |
| `/admin/*`                                              | Server-guarded layout + middleware; client-rendered tables and forms.               |
| Secrets (video direct-upload, webhooks)                 | Route handlers only, `import 'server-only'`.                                        |

### Video abstraction

```ts
interface VideoProvider {
  createDirectUpload(input: CreateUploadInput): Promise<{ uploadUrl: string; assetId: string }>;
  getAsset(assetId: string): Promise<VideoAsset>; // status, duration, playbackId
  getPlaybackUrl(playbackId: string): string; // HLS .m3u8
  getThumbnailUrl(playbackId: string, atSeconds: number): string;
  verifyWebhook(rawBody: string, headers: Headers): WebhookEvent | null;
  deleteAsset(assetId: string): Promise<void>;
}
```

`films.video_provider` records which implementation produced the ids, so a provider swap is
per-film and incremental rather than a big-bang migration. Video bytes never pass through the
Next.js server — the browser uploads straight to the provider's direct-upload URL.

---

## 4. Folder tree

```text
movie-night/
├── .github/workflows/ci.yml
├── .npmrc                          # node-linker=hoisted  <- required for Expo + pnpm
├── package.json · pnpm-workspace.yaml · turbo.json
├── CLAUDE.md
├── README.md                       # Phase 7
├── docs/
│   ├── PLAN.md
│   └── decisions/                  # short ADRs as choices change
├── apps/
│   ├── web/
│   │   ├── src/app/
│   │   │   ├── (viewer)/
│   │   │   │   ├── page.tsx                    # home
│   │   │   │   ├── categories/page.tsx         # grid of active categories
│   │   │   │   ├── category/[slug]/page.tsx
│   │   │   │   ├── film/[slug]/page.tsx
│   │   │   │   ├── search/page.tsx
│   │   │   │   ├── error.tsx · loading.tsx
│   │   │   ├── (auth)/login/page.tsx · signup/page.tsx
│   │   │   ├── admin/
│   │   │   │   ├── layout.tsx                  # server-side admin guard
│   │   │   │   ├── page.tsx                    # dashboard
│   │   │   │   ├── films/page.tsx · films/new/ · films/[id]/edit/
│   │   │   │   ├── categories/page.tsx         # CRUD + drag-to-reorder
│   │   │   │   └── categories/[id]/page.tsx    # reorder films within category
│   │   │   └── api/video/{upload,webhook}/route.ts
│   │   ├── src/components/{ui,layout,film,category,home,player,search,auth,admin}/
│   │   ├── src/lib/supabase/{server.ts,browser.ts,middleware.ts}
│   │   ├── e2e/                                # Playwright
│   │   └── vitest.config.ts
│   └── mobile/
│       ├── app/
│       │   ├── (tabs)/{index,categories,search,profile}.tsx
│       │   ├── category/[slug].tsx
│       │   ├── film/[slug].tsx
│       │   ├── player/[id].tsx
│       │   └── _layout.tsx
│       ├── components/ · lib/supabase.ts
│       └── jest.config.js
├── packages/
│   ├── types/src/
│   │   ├── enums.ts                # role · status · video_status · access_level · FilmSort
│   │   ├── category.ts · film.ts · profile.ts · progress.ts · view.ts
│   │   ├── env.ts                  # clientEnv / serverEnv schemas
│   │   └── index.ts
│   ├── api/src/
│   │   ├── client.ts               # createApiClient(supabase), ApiError
│   │   ├── keys.ts                 # queryKeys
│   │   ├── films.ts · categories.ts · progress.ts · favorites.ts · views.ts · admin.ts
│   │   ├── hooks/
│   │   └── video/{provider.ts,stub.ts,mux.ts}
│   └── config/
│       ├── tsconfig/{base,next,expo,library}.json
│       ├── eslint/ · prettier/
├── supabase/
│   ├── migrations/                 # numbered SQL, checked in — no dashboard-only changes
│   ├── seed.sql
│   ├── tests/                      # pgTAP RLS proofs
│   └── config.toml
└── scripts/
    ├── fixture-server.mjs          # PostgREST + GoTrue + Storage over PGlite (§8.10)
    ├── verify-rls.mjs · inspect-db.mjs
    └── lib/{local-db.mjs,fixture-sql.mjs}
```

There is no `apps/admin` — admin is web-only by spec, so it lives at `apps/web/src/app/admin`.

---

## 5. Database schema

### Changes from the original starting point

| Change                                                                                         | Reason                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `poster_url` → `poster_path`, `backdrop_url` → `backdrop_path`, `artwork_url` → `artwork_path` | Store the Storage object path, not a fully-qualified URL. Baking the project URL into rows breaks on project migration or CDN change. `packages/api` derives public URLs. |
| Added `films.access_level`                                                                     | Free now, room to gate later.                                                                                                                                             |
| Added `films.video_provider`, `video_asset_id`, `trailer_asset_id`                             | `playback_id` alone cannot correlate a provider webhook back to a row, and cannot survive a provider swap.                                                                |
| Added `films.search_vector` (generated tsvector) + GIN index                                   | Phase 6 search with no mid-project schema change.                                                                                                                         |
| `text` + `CHECK` instead of Postgres `ENUM`                                                    | Enum values cannot be removed or reordered without a table rewrite. CHECK lists mirror the Zod enums, and a test asserts they stay in sync.                               |
| `film_categories` composite PK `(film_id, category_id)`, `position` **not** unique             | A unique `(category_id, position)` makes any two-row swap fail mid-transaction. Reordering goes through one atomic RPC.                                                   |
| `watch_progress` PK `(user_id, film_id)` + index `(user_id, updated_at DESC)`                  | Upsert-friendly; "continue watching" is a single indexed scan.                                                                                                            |
| `film_views` gains `session_id` + index `(film_id, created_at DESC)`                           | Session-scoped view counting (Phase 6). Grows unbounded — rollup is a Phase 7+ item.                                                                                      |
| `films.view_count` is trigger-maintained                                                       | A client-incremented counter is a free vandalism vector.                                                                                                                  |
| `is_admin()` as `SECURITY DEFINER STABLE`                                                      | A policy on `profiles` that selects from `profiles` recurses infinitely. Standard escape hatch.                                                                           |
| `profiles.role` immutable to its owner                                                         | Otherwise any viewer self-promotes to admin with one PATCH.                                                                                                               |

`cast_members` stays `text[]`. A normalized `people` table is real work for no near-term payoff;
if credits ever need their own pages that is a `people` + `film_credits` migration, not an
incremental widening.

### Tables

```sql
-- helpers ------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $fn$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$fn$;

create or replace function public.film_is_visible(f films)
returns boolean language sql stable as $fn$
  select f.status = 'published' and f.access_level = 'free';  -- extend here for tiers
$fn$;

-- profiles -----------------------------------------------------------------
create table profiles (
  id            uuid primary key references auth.users on delete cascade,
  display_name  text,
  avatar_path   text,
  role          text not null default 'viewer' check (role in ('viewer','admin')),
  created_at    timestamptz not null default now()
);

-- categories ---------------------------------------------------------------
create table categories (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  slug          text not null unique,
  description   text,
  artwork_path  text,
  sort_order    int  not null default 0,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index categories_active_order_idx on categories (is_active, sort_order);

-- films --------------------------------------------------------------------
create table films (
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
  video_provider      text not null default 'stub' check (video_provider in ('stub','mux')),
  video_asset_id      text,
  playback_id         text,
  trailer_asset_id    text,
  trailer_playback_id text,
  video_status        text not null default 'processing'
                        check (video_status in ('processing','ready','errored')),
  status              text not null default 'draft' check (status in ('draft','published')),
  access_level        text not null default 'free'
                        check (access_level in ('free','members','paid')),
  is_featured         boolean not null default false,
  published_at        timestamptz,
  view_count          bigint not null default 0,
  created_by          uuid references profiles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  search_vector       tsvector generated always as (
                        setweight(to_tsvector('english', coalesce(title,'')), 'A') ||
                        setweight(to_tsvector('english', coalesce(director,'')), 'B') ||
                        setweight(to_tsvector('english',
                          coalesce(array_to_string(cast_members, ' '),'')), 'B') ||
                        setweight(to_tsvector('english', coalesce(synopsis,'')), 'C')
                      ) stored
);
create index films_search_idx     on films using gin (search_vector);
create index films_status_pub_idx on films (status, published_at desc);
create index films_featured_idx   on films (is_featured) where status = 'published';
-- films.slug is indexed by its UNIQUE constraint; categories.slug likewise.

-- join + user data ---------------------------------------------------------
create table film_categories (
  film_id     uuid not null references films(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  position    int  not null default 0,
  primary key (film_id, category_id)
);
create index film_categories_cat_pos_idx on film_categories (category_id, position);

create table watch_progress (
  user_id          uuid not null references profiles(id) on delete cascade,
  film_id          uuid not null references films(id) on delete cascade,
  position_seconds int  not null default 0 check (position_seconds >= 0),
  completed        boolean not null default false,
  updated_at       timestamptz not null default now(),
  primary key (user_id, film_id)
);
create index watch_progress_recent_idx on watch_progress (user_id, updated_at desc);

create table favorites (
  user_id    uuid not null references profiles(id) on delete cascade,
  film_id    uuid not null references films(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, film_id)
);

create table film_views (
  id              uuid primary key default gen_random_uuid(),
  film_id         uuid not null references films(id) on delete cascade,
  user_id         uuid references profiles(id) on delete set null,
  session_id      text,
  watched_seconds int not null default 0,
  created_at      timestamptz not null default now()
);
create index film_views_film_time_idx on film_views (film_id, created_at desc);
```

### Signup trigger

```sql
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.profiles (id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)), 'viewer')
  on conflict (id) do nothing;
  return new;
end;
$fn$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();
```

Role is hard-coded `'viewer'`. It never reads from `raw_user_meta_data`, because that field is
attacker-controlled at signup — reading a role from it is a one-request admin escalation.

### RLS policy matrix

RLS is enabled on **every** table in `public`.

| Table             | anon                                                     | authenticated (owner)                   | admin                         |
| ----------------- | -------------------------------------------------------- | --------------------------------------- | ----------------------------- |
| `films`           | SELECT where `film_is_visible(films)`                    | same                                    | ALL                           |
| `categories`      | SELECT where `is_active`                                 | same                                    | ALL                           |
| `film_categories` | SELECT where parent film visible **and** category active | same                                    | ALL                           |
| `profiles`        | —                                                        | SELECT/UPDATE own row, `role` immutable | SELECT all; UPDATE role       |
| `watch_progress`  | —                                                        | ALL where `user_id = auth.uid()`        | no special access (user data) |
| `favorites`       | —                                                        | ALL where `user_id = auth.uid()`        | no special access             |
| `film_views`      | INSERT only, via RPC                                     | INSERT only                             | SELECT aggregates             |

### Storage buckets

| Bucket      | Access                   | Contents                                            |
| ----------- | ------------------------ | --------------------------------------------------- |
| `posters`   | public read, admin write | Film posters + category artwork under `categories/` |
| `backdrops` | public read, admin write | Film backdrops                                      |

No video bucket: video goes direct to the `VideoProvider`, never through Supabase Storage or the
Next.js server.

---

## 6. Phases

### Phase 0 — Monorepo, tooling, CI

**Goal:** a cold clone can `pnpm install && pnpm build` and CI is green, with zero feature code.

- `git init`; corepack-pinned pnpm via `packageManager`
- `pnpm-workspace.yaml`, `turbo.json`, `.npmrc` with `node-linker=hoisted`, `.gitignore`
- `packages/config`: shared tsconfig (base/next/expo/library), eslint (incl. the
  `no-restricted-imports` rule protecting `packages/api`), prettier
- Empty-but-building `apps/web` (Next 15 App Router, Tailwind, shadcn init) and `apps/mobile`
  (Expo, expo-router, NativeWind)
- Empty `packages/types` and `packages/api` that typecheck
- `.github/workflows/ci.yml`: typecheck, lint, test, build on PR

**Acceptance:** `pnpm build` green from a cold clone; CI green on first push.
**Commit:** `chore: scaffold monorepo, tooling and CI`

---

### Phase 1 — Supabase schema, RLS, seed

**Goal:** the whole database exists as checked-in SQL, and RLS is proven, not assumed.

1. `supabase init` / `supabase start`. All SQL lives in `supabase/migrations/` — **no
   dashboard-only changes, ever.**
2. Every table from §5, with indexes on `films.slug`, `films (status, published_at)`,
   `categories.slug`, `film_categories (category_id, position)`.
3. RLS enabled on every table, policies exactly per the matrix in §5.
4. Storage buckets `posters` and `backdrops`, public read, admin write.
5. `handle_new_user` trigger creating a `profiles` row with role `'viewer'` on signup.
6. Triggers: `updated_at` maintenance, `published_at` set on draft→published, `view_count`
   maintained from `film_views`.
7. Reorder RPCs: `reorder_categories(uuid[])`, `reorder_films_in_category(uuid, uuid[])` — both
   rewrite the whole ordered list in one transaction.
8. `seed.sql`: 6 categories (Drama, Comedy, Documentary, Animation, Thriller, Experimental),
   **14 films — 12 published, 2 draft** — spread across categories, plus one admin user.
9. `pnpm db:reset` = reset + migrate + seed.

**Acceptance — must be shown as real SQL output, not asserted:**

- (a) `set role anon; select count(*) from films;` → **12**, while the service role sees **14**
- (b) `set role authenticated` as a non-admin viewer, `insert into films …` → error **42501**

Plus the pgTAP suite in `supabase/tests/`:

1. anon SELECT on a draft film returns **0 rows** — not an error. Silent filtering is the failure
   mode people forget to test.
2. anon INSERT/UPDATE/DELETE on `films` raises `42501`
3. authenticated non-admin cannot UPDATE `films`
4. a user cannot SELECT another user's `watch_progress` or `favorites`
5. a user cannot `update profiles set role='admin'` on their own row
6. admin **can** read draft films — proving the policy is not just "deny everything"
7. `film_categories` rows for a draft film are invisible to anon — the sneaky leak, where an active
   category exposes an unpublished film's id

**Commit:** `feat(db): schema, RLS policies and seed data`

---

### Phase 2 — `packages/types` + `packages/api`

**`packages/types`**

- Zod schemas: `Category`, `Film`, `FilmSummary` (list-card shape), `FilmDetail`, `WatchProgress`,
  `Profile`. TS types **inferred** via `z.infer`, never hand-written.
- `FilmSort` union: `'newest' | 'oldest' | 'title_asc' | 'most_viewed' | 'curated'`
  (curated = `film_categories.position`).
- Enum parity test: the Zod enum members must equal the SQL CHECK lists.
- `env.ts`: separate `clientEnv` / `serverEnv` schemas.

**`packages/api`**

- `createApiClient(supabase)` factory — web and mobile each pass their own configured client.
- Queries: `listCategories`, `getCategoryBySlug`,
  `listFilms({ categorySlug?, sort, search?, page, pageSize })`, `getFilmBySlug`,
  `getFeaturedFilms`, `getContinueWatching(userId)`, `saveWatchProgress`, `toggleFavorite`.
- Admin mutations: `createFilm`, `updateFilm`, `deleteFilm`, `setFilmCategories`,
  `reorderFilmsInCategory`, `createCategory`, `updateCategory`, `reorderCategories`.
- One TanStack Query hook per function, keys from a central `queryKeys` object — never an inline
  array literal.
- Every response parsed through its Zod schema; failures throw a typed `ApiError`
  (`{ code, message, cause }`), so a shape drift surfaces at the boundary rather than as
  `undefined` three components deep.
- **Offset pagination**, consistently, with a stable `id` tiebreaker (justification in §8.4).

**Acceptance:** unit tests for `listFilms` sorting and filtering run against the seeded local DB —
all five sorts, category filter, search filter, and page 2 correctness.
**Commit:** `feat(packages): shared zod types and typed data client`

---

### Phase 3 — Web viewer

`apps/web` only. No admin features.

#### Routes

| Route               | Contents                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| `/`                 | Hero featured film, "Continue watching" (signed in only), one horizontal rail per category with "See all" |
| `/categories`       | Grid of all active categories                                                                             |
| `/category/[slug]`  | Film grid + sort dropdown (newest / title / most viewed / curated) + pagination                           |
| `/film/[slug]`      | Poster, title, year, runtime, director, cast, synopsis, category chips linking back, player               |
| `/search?q=`        | Title + synopsis search, debounced                                                                        |
| `/login`, `/signup` | Auth                                                                                                      |

#### Viewer requirements

- Server Components for data fetching wherever possible; Client Components only for interactivity.
  The service role key never reaches the client.
- `generateMetadata` on film and category pages — title, description, OG image = poster.
- Player: HLS through the `VideoProvider` abstraction. Play/pause, seek, volume, fullscreen,
  captions when a track exists. Watch progress saved every 10s and on unmount, debounced.
- Skeleton loading states, a real empty state per list, an error boundary per route group.
- Responsive: 1 column mobile → 2 tablet → 4/5 desktop. Verified at 375 / 768 / 1440px.

#### Design direction — dark cinematic, poster-forward, crimson and gold accents

Use a near-black ground (`#0B0B10`) and charcoal surfaces (`#16161E`, `#20202B`) inspired by
8kino's Mongolian short-series catalogue reference, Aikino. Keep the poster-led layout and
horizontal catalogue rails, with crimson (`#FF4757`) for actions, focus, and active states and
gold (`#FFC53D`) for episode and premium badges. Series cards should make their format and episode
count easy to scan. Large editorial type, generous synopsis line-height, and visible rail overflow
keep the catalogue cinematic and easy to browse. Exact tokens live in `apps/web/src/app/globals.css`
and are mirrored in CLAUDE.md.

**Acceptance:** Playwright — home → category → film → press play. Axe clean on three pages.
**Commit:** `feat(web): viewer browse, detail and playback`

**Done.** All six routes ship, plus `/login` and `/signup`. 42 web unit tests and 18 Playwright
specs: the acceptance path with genuine HLS playback, axe clean on home, category and film, the
1 / 2 / 5 column grid at 375 / 768 / 1440px with no sideways scroll at any of them, and a signed-in
round trip that watches a film, navigates away and finds the position again on return. The specs
run against `scripts/fixture-server.mjs` (§8.10) — real migrations, real seed, live RLS, no Docker.
Deviations taken along the way: §8.10 through §8.13.

---

### Phase 4 — Web admin

Route group `/admin`, guarded **server-side** by `profiles.role = 'admin'`. Non-admins are
redirected to `/`. Hiding UI is never the guard.

#### Pages

| Route                                        | Contents                                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`                                     | Dashboard: film count by status, top 5 by views, recent uploads                                                                  |
| `/admin/films`                               | Table — poster thumb, title, categories, status, views, updated. Filter by status + category, search by title, sortable columns. |
| `/admin/films/new`, `/admin/films/[id]/edit` | Film form                                                                                                                        |
| `/admin/categories`                          | CRUD + drag-to-reorder (`sort_order`)                                                                                            |
| `/admin/categories/[id]`                     | Drag-to-reorder films within that category (`film_categories.position`)                                                          |

#### Film form

- `react-hook-form` + `zodResolver` on the shared schema. Inline field errors.
- Slug auto-generated from title, editable, uniqueness checked before save.
- Poster upload to Supabase Storage: client-side preview, size/type validation, progress bar.
- Video upload via the provider's direct-upload URL; poll asset status, show processing → ready.
  **The video file never passes through the Next.js server.**
- Multi-select for categories.
- "Save as draft" and "Publish" as distinct actions. Confirmation dialog for delete.
- Optimistic updates with rollback on error, plus success/failure toasts.

**Acceptance:** a non-admin session hitting `/admin/films` is redirected to `/`.
**Commit:** `feat(web): admin panel for films and categories`

---

### Phase 5 — Mobile

`apps/mobile`, Expo + expo-router. Viewer features only, no admin.

**Tabs:** Home · Categories · Search · Profile

| Screen               | Contents                                                            |
| -------------------- | ------------------------------------------------------------------- |
| Home                 | Featured carousel, Continue watching, horizontal rails per category |
| Categories → detail  | 2-column grid with the same sort options as web                     |
| Film detail → player | Pushed screen, then the player screen                               |
| Search               | Debounced input + recent searches                                   |
| Profile              | Sign in/out, favorites, watch history                               |

#### Mobile requirements

- Reuses `packages/api` and `packages/types`. No re-implemented types or fetch logic — this is the
  phase where that rule pays for itself.
- Player: `expo-video` with HLS, fullscreen + landscape lock, background audio off, the same
  watch-progress saving as web.
- FlashList for every list. Cached images with placeholders.
- Offline/error states, pull-to-refresh, safe-area handling on notched devices.
- Deep links: `movienight://film/[slug]` plus universal links to the web domain.
- Tokens in `expo-secure-store`.

**Run commands** (documented in README at Phase 7):

```bash
pnpm --filter mobile start          # Metro
pnpm --filter mobile ios            # iOS simulator
pnpm --filter mobile android        # Android emulator
```

**Acceptance:** runs on both iOS simulator and Android emulator; zero types declared outside
`packages/types`.
**Commit:** `feat(mobile): expo viewer app`

---

### Phase 6 — Search, continue watching, favorites, view counting

- Postgres full-text search across title, synopsis, director, `cast_members`, replacing the naive
  ILIKE search from Phase 3. Weighted `tsvector` + GIN index, ranked results. (See §8.1 — I use a
  generated column rather than a trigger.)
- "Continue watching" rail on both platforms: progress between **5% and 95%**, most recent first,
  progress bar on the card.
- Favorites/watchlist end to end on both platforms.
- `view_count` incremented **once per session after 30 seconds of playback** — not on page load.
  Enforced server-side in the RPC using `session_id`, since a client-side guard is trivially
  bypassed.
- Related films on the detail page: same category, excluding the current film.
- Every sort option verified correct at page 2+ with a stable `id` tiebreaker.
- `MuxVideoProvider`: direct upload + webhook → `video_status`, swapped in behind the interface.

**Acceptance:** Playwright — watch 30s → leave → return → resumes. Page-2 correctness test per sort.
**Commit:** `feat: search, resume playback and mux provider`

---

### Phase 7 — Hardening and deploy

- Audit every list and detail view for loading / empty / error / offline states; fix the gaps.
- Env validation with Zod at startup — fail loudly with a readable message naming the missing var.
- Rate-limit admin mutations and the search endpoint.
- Web performance: correct image sizing, rails below the fold lazy-loaded. Report Lighthouse
  before/after. Target **LCP < 2.5s** on home.
- Accessibility: keyboard traversal of the player, alt text everywhere, contrast ≥ 4.5:1.
- `README.md`: setup from clone, env var table, `pnpm db:reset`, running web and mobile, creating
  the first admin user, deploy steps (web → Vercel, mobile → EAS).
- GitHub Actions: typecheck, lint, test, build on PR.

**Acceptance:** Lighthouse ≥ 90 on the three public pages; deployed staging URL.
**Commit:** `chore: hardening, states and deploy pipelines`

**Delivered.** Where it landed and what it cost:

- **States.** `ErrorState` on mobile and every mutation path on the web now speak through one
  shared `describeError`, so both apps say the same sentence about the same failure and neither
  shows a viewer an `ApiError` message naming a query and a column. Offline is a first-class
  case: `isOfflineError` recognises the bare `TypeError` each engine throws for a request that
  never left the device, the web adds a banner driven by `navigator.onLine`, and a Playwright
  spec takes the connection away for real rather than stubbing a route.
- **Env validation** was already Zod-at-first-use in both apps, through one schema. Left alone;
  the lazy resolution is load-bearing (see the note in `apps/web/src/lib/env.ts`).
- **Rate limiting** went into the database, and search moved behind an RPC to make it possible at
  all — §8.14 and §8.15 have the reasoning and the consequences.
- **Performance.** Lighthouse against a production build on the fixture: home 92 / 100 / 100 / 91,
  category 99 / 98 / 100 / 100, film 95 / 100 / 100 / 100 (performance / accessibility /
  best-practices / SEO). Every category clears 90 on all three pages. Two real fixes came out of
  it: the home page's first rail poster is inside the phone viewport and was `loading="lazy"`, so
  it now takes `priority`, and each rail streams in its own Suspense boundary instead of all six
  waiting on the slowest query. Home LCP went 3103ms → ~2950ms against a 2500ms target and is
  **not** met locally; §9 item 8 explains why that number cannot be trusted until the storage
  buckets hold real art. `pnpm perf` reports it as a warning and fails only on the score floors.
- **Accessibility.** The axe sweep already covered three public pages and all four admin surfaces.
  Added: a spec that drives the player from the keyboard alone — the pre-roll overlay is focusable,
  leaves the tree once playback starts, and the native control bar answers the space bar.
- **CI** already ran typecheck, lint, test and build on every PR, plus pgTAP and Playwright.
  Unchanged; `pnpm db:verify` grew six assertions and the pgTAP suite six, 22 → 28.
- **Not done: the deployed staging URL.** Deploying needs a Supabase project and a Vercel account
  that only you can create. `README.md` carries the steps end to end, and the migrations are the
  only thing that has to run before the first deploy.

---

## 7. Commands

```bash
pnpm install
pnpm dev                  # all apps (turbo)
pnpm dev:web
pnpm build · pnpm typecheck · pnpm lint · pnpm test
pnpm dev:fixture          # local Supabase stand-in on :54329 — PGlite, no Docker (§8.10)
pnpm test:e2e             # Playwright + axe; starts the fixture and a prod build (stop `pnpm dev` first)
pnpm db:start             # supabase start (needs Docker)
pnpm db:reset             # reset + migrate + seed
pnpm db:test              # pgTAP RLS suite
pnpm db:types             # regenerate Supabase types
```

---

## 8. Deviations from the phase briefs

Each of these departs from the letter of a phase brief. Reasons given; all are yours to veto.

**8.1 — Phase 6 asks for a tsvector column "with a trigger to keep it updated". I am using a
`GENERATED ALWAYS AS … STORED` column instead**, created back in Phase 1. Postgres maintains it as
part of the row write, so it cannot drift and needs no backfill.

**Correction, found while building Phase 1:** I claimed `array_to_string` was immutable. It is
not — it is only `STABLE`, because for an arbitrary element type the output function is not
guaranteed immutable, and Postgres rejects it in a generated column. The fix is
`public.immutable_join(text[], text)`, a wrapper restricted to `text[]`, where the result really
does depend solely on its inputs. That is a genuine immutability claim, not a volatility fib.
`to_tsvector` with a literal config was immutable as stated.

**8.2 — Phase 1 specifies buckets `posters` and `backdrops` only, but `categories.artwork_path`
needs a home.** Rather than add a third bucket I put category artwork in `posters` under a
`categories/` prefix. Say the word if you would rather have a dedicated `artwork` bucket.

**8.3 — Phase 1's seed says "12 published films + 2 drafts"; the acceptance test says anon sees 12,
not 14.** Those agree, so the seed is 14 rows total. Noting it because my earlier draft said 12
films total, which would have made the acceptance test unprovable.

**8.4 — Phase 2 says "cursor or offset, pick one and justify".** I pick **offset** (`.range()`):

- Five sort modes, two of them on mutable keys (`view_count` changes constantly, `position` changes
  on every admin reorder). Cursor encoding over a mutable sort key either skips or duplicates rows.
- Admin tables need jump-to-page and a total count; cursor pagination gives neither cheaply.
- Deep-offset cost is a non-issue at short-film-catalogue scale — it hurts in the tens of thousands
  of rows, not the hundreds.
- Every ordering gets `id` appended as a tiebreaker so pages are stable rather than depending on
  Postgres row order for ties.

If the catalogue ever reaches a scale where offset hurts, infinite-scroll surfaces can move to
keyset independently, since pagination is confined to `listFilms`.

**8.5 — Phase 3 ships simple `title`/`synopsis` search; Phase 6 upgrades it.** The `search_vector`
column exists from Phase 1 regardless, so Phase 6 is a query change with no migration. This matches
the brief's "replace the naive ILIKE search" while avoiding a mid-project schema change.

**8.6 — Next.js is pinned to 15.5.23 though 16.3.2 is current, and TypeScript to 5.9.3 though 7.0.2
is current.** Your stack list fixed Next 15 and said not to substitute; TS 7 is the native port and
I do not want the toolchain compatibility risk on day one. Both are one-line changes if you'd
rather be current.

**8.7 — Search uses the `search_vector` column from day one, rather than shipping the naive
`ILIKE` of §8.5 and replacing it in Phase 6.** The generated column and its GIN index already exist
(Phase 1), so `listFilms({ search })` runs `to_tsquery` against it today. This is less work, not
more: the Phase 6 "replace the naive search" task disappears, weighting comes free from the column
(title A, director and cast B, synopsis C), and the last term is given a `:*` prefix so
search-as-you-type finds "The Last Tram" from "tra". §8.5 stands otherwise — no migration was
needed, which was its whole point.

**8.8 — Phase 2's acceptance asks for `listFilms` tests "against the seeded local DB". Docker is
still absent (§9.2), so they run against PGlite through a PostgREST-shaped test client**
(`packages/api/test/pglite-client.ts`). The real query functions, the real migrations and the real
seed are all used unmodified; RLS is live, so "anon sees twelve films" is a policy result rather
than a fixture. What it does not exercise is PostgREST's URL grammar and its embedded-resource
selects — which is why `listFilms` resolves a category's film ids in a separate query instead of
using an embedded join. That two-step form is also what makes the curated sort work at all, since
it orders by a column on the join table rather than on `films`.

**8.9 — `packages/api` takes an untyped `SupabaseClient`, not `SupabaseClient<Database>`.**
Generated database types need `supabase gen types`, which needs a running database. Zod is the type
boundary instead: every row is parsed before it leaves a query function, so a wrong column name
fails loudly with the query named in the message. Run `pnpm db:types` once Docker or a hosted
branch exists and the alias in `packages/api/src/supabase.ts` can take the generic.

**8.10 — Phase 3 needs a database on a machine that has no Docker (§9.2), so local development
and end-to-end runs go through `scripts/fixture-server.mjs`.** It speaks the three protocols the
app actually uses — PostgREST, GoTrue and public Storage — over the same PGlite database the Phase 1
proofs use: the unmodified migrations, the unmodified seed, the three client roles and live RLS.

The point is that it replaces the _server_, never the client. `apps/web` talks to it through an
ordinary `supabase-js` client pointed at `http://127.0.0.1:54329`, so there is no fixture switch
anywhere in the app — swap `NEXT_PUBLIC_SUPABASE_URL` for a hosted project and nothing changes.
It also closes the gap §8.8 left open: every filter, sort and page the app builds is parsed back
out of a real query string, so PostgREST's URL grammar is exercised rather than assumed.

What it is not: no realtime, no email, no storage writes, and tokens signed with a constant that is
in the repo. It is a development fixture. The pgTAP suite remains canonical and CI still runs it
against real Supabase.

**8.11 — the player uses the browser's native `<video controls>` rather than a hand-built control
bar.** The brief asks for play/pause, seek, volume, fullscreen and captions. The platform supplies
all five, already keyboard-operable, already localised, already labelled for a screen reader, and
already wired to picture-in-picture and the captions menu. A custom bar would re-implement each and
get at least one wrong — and `prefers-reduced-motion`, high-contrast mode and mobile Safari's
fullscreen behaviour come free with the native one. `FilmPlayer` owns the parts the browser has no
opinion about: HLS attachment through the `VideoProvider` abstraction, the poster-and-play
affordance before first play, and watch progress. Say the word if you want the custom bar and I
will build it in Phase 7 alongside the rest of the polish.

**8.12 — the `(viewer)` route group has no `loading.tsx`.** A segment-level loading file makes
every page under it flush its shell immediately, which means a `notFound()` raised afterwards
cannot set the status code any more: `/film/no-such-film` answers 200 with 404-looking content.
A real 404 on a missing film is worth more than a skeleton, so the home page streams through its own
`<Suspense>` boundaries instead and `loading.tsx` lives only in `categories/`, which cannot 404.
A Playwright spec asserts the status code, so this cannot regress quietly.

**8.13 — CI gained a Playwright job, and the existing jobs gained two placeholder environment
variables.** Phase 3's acceptance is a Playwright run and an axe sweep; without a job they were
criteria nobody would check twice. The new job starts the fixture server and a production build of
the web app, so it needs neither Docker nor a hosted project. Separately, Next inlines
`NEXT_PUBLIC_*` at build time, so `pnpm build` now needs both Supabase variables to exist — CI
supplies obvious placeholders pointed at `placeholder.supabase.co`. No secret is ever a build input.

**8.14 — Phase 7 asks to "rate-limit admin mutations and the search endpoint". There is no
endpoint to rate-limit, so the limiter went into the database.** Clients reach PostgREST directly
— that is the whole architecture — so a counter in `packages/api` would be bypassed by anyone who
opened devtools, exactly as a client-side admin check would be. `public.enforce_rate_limit()` is a
fixed-window counter in a table no client role holds a grant on; admin writes are charged through
a **statement-level** trigger on `films`, `categories` and `film_categories`, and `record_film_view`
charges itself.

Search needed one structural change to be meterable at all. It was a `textSearch` filter on a
SELECT, and PostgREST runs a GET inside a read-only transaction, which cannot write a counter. So
search now resolves through `public.search_film_ids(text, int)` — a POSTed RPC that meters itself,
ranks by `ts_rank_cd` and returns `uuid[]` — and `listFilms` narrows by those ids, which is the
same two-step shape a category filter already used. Consequences worth knowing: search results are
capped at 500 matches (ranked before truncation, so it is the best 500), and the RPC is
`SECURITY INVOKER`, so RLS still hides drafts from an anonymous search.

**8.15 — the web app forwards the visitor's `x-forwarded-for` to Supabase.** Search is
server-rendered, so without it every anonymous visitor reaches PostgREST wearing the Next server's
address and shares one rate-limit bucket — the first busy minute would limit the whole site.
Forwarding restores per-visitor accounting. It is not an identity claim; see §9 item 9.

---

## 9. Risks on the record

1. **Expo + pnpm workspaces** requires `node-linker=hoisted` in `.npmrc`. Without it Metro cannot
   resolve symlinked workspace packages. Set in Phase 0, not discovered in Phase 5.
2. **Windows dev host — Docker was absent for Phases 1–3; it is installed and working as of Phase 4.**
   `supabase start` therefore cannot run on this machine. Phase 1 migrations are written and
   proven instead against PGlite (real Postgres compiled to WASM) via `pnpm db:verify`, which
   applies the unmodified migrations and seed and asserts all Phase 1 acceptance criteria. The
   pgTAP suite in `supabase/tests/` remains canonical and runs in CI against real Supabase.
   Installing Docker Desktop, or pointing at a hosted Supabase branch, closes this gap.
   **Phase 3 update:** `scripts/fixture-server.mjs` (§8.10) now serves that same PGlite database
   over PostgREST, GoTrue and public Storage, so the web app and the Playwright suite have a real
   database to talk to without Docker. **Phase 4 update:** Docker Desktop now runs here, so
   `pnpm db:start`, `db:reset`, `db:test` and `db:types` all work against the real local stack, and the
   pgTAP suite passes 18/18. The fixture stays as the no-Docker path and is what the Playwright
   suite runs against, so both routes are exercised rather than one being left to rot.
3. **Tailwind 4 + shadcn/ui + Next 15** and **Expo 57 + NativeWind 4 + React 19.2** are the two
   compatibility seams most likely to cost a day. Both are verified in Phase 0, before any feature
   code depends on them.
4. **`film_views` grows unbounded.** Fine at launch scale; needs a daily rollup before it isn't.
5. **Anonymous view counts are spoofable** by design, since anon must be able to insert. The
   30-second + session-id rule and the Phase 7 rate limiting reduce it to noise; it will never be
   an analytics-grade number. **Phase 7 update:** `record_film_view` now charges itself against
   thirty reports a minute per caller, on top of the once-per-session unique index. The limiter
   buckets an anonymous caller by the leftmost `x-forwarded-for` entry, which anyone calling
   PostgREST directly can set to whatever they like — so the limits stop a loop rather than prove
   an identity. Per-identity enforcement belongs at the edge (a WAF), not in the database.
6. **Production video credentials and content are host-side requirements.** `BunnyVideoProvider`
   is implemented; this workstation's `.env.local` selects it and contains its credentials. Vercel
   does not read that ignored file. Set its production environment variables, configure the Bunny
   webhook for `https://8kino.live/api/video/webhook`, then prove one real upload, ready event and
   playback before launch. The mobile app plays HLS but the production player still needs a physical
   device check.
7. ~~**`service_role` holds no DML or SELECT grant on any `public` table.**~~ **Closed in
   Phase 7.** The migrations granted to `anon` and `authenticated` only, and Supabase no longer
   auto-exposes new tables to the Data API roles, so promoting an admin "with the service role"
   worked through `psql` and returned 42501 through PostgREST.
   `20260826130000_hardening.sql` grants SELECT/INSERT/UPDATE/DELETE on every `public` table plus
   matching default privileges, so a future migration cannot silently reopen it, and
   `pnpm db:verify` asserts the grants exist. The README's first-admin instructions use the
   PostgREST form, which is what needed them.
8. ~~**The storage buckets hold no image bytes.**~~ **Closed after Phase 7.** `posters` and `backdrops` exist and are public, but
   the seed only writes `poster_path` values, so every seeded poster 404s against real Supabase. The
   admin film form's poster upload is what starts filling them. The PGlite fixture draws SVG
   placeholders for any requested path, which is why Phases 1–3 looked complete without noticing.
   **Phase 7 update:** this now blocks a measurement as well as a screenshot. Chrome excludes
   low-entropy images from LCP candidacy, so against the fixture the largest paint on the home
   page is a paragraph of the hero synopsis and no image is a candidate at all. The reported home
   LCP is therefore a number about placeholders. Real art has to exist before that figure means
   anything.
   **Resolved:** `scripts/seed-artwork.mjs` generates a title card per film and category and
   uploads it to the paths the rows already name — deterministic per slug, rasterised through
   sharp because a public bucket serving SVG is a stored-XSS surface. Separately, `Poster` became
   a Client Component so a _missing_ object degrades to the initials fallback instead of a broken
   image icon, which is what the empty buckets had been hiding for six phases.
9. **Rate limiting is best-effort against volume, not identity** (§8.14, §8.15). A signed-in
   caller is bucketed by `auth.uid()`, which is real; an anonymous one by a header a direct
   PostgREST caller controls. The limits are sized so a person never meets them and a script does.
10. **`api_rate_limits` grows with traffic.** `enforce_rate_limit` sweeps stale windows on
    roughly one call in two hundred, which keeps it bounded without a cron job — but that sweep
    runs inside somebody's request, so a sudden burst is counted before it is cleaned up.
