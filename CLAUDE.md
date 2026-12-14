# Movie Night

A platform for publishing and watching short films. Viewers browse categories and watch on web and
mobile; admins manage the catalog on web only.

The full phase-by-phase brief lives in [`docs/PLAN.md`](docs/PLAN.md). Keep this file current as
decisions change — it is the contract, not a snapshot.

## Stack

| Layer             | Choice                                                                              | Pinned                                          |
| ----------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| Monorepo          | pnpm workspaces + Turborepo                                                         | turbo 2.10.11                                   |
| `apps/web`        | Next.js App Router, TS strict, Tailwind, shadcn/ui                                  | next 15.5.23, react 19.2.3, tailwind 4.3.3      |
| `apps/mobile`     | Expo + expo-router, TS strict, NativeWind                                           | expo 57.0.16, nativewind 4.2.6, tailwind 3.4.19 |
| `packages/types`  | Zod schemas — single source of truth, types **inferred**                            | zod 4.4.3                                       |
| `packages/api`    | Typed data client + TanStack Query hooks, shared                                    | @tanstack/react-query 5.102.3                   |
| `packages/format` | Display formatting shared by both apps — no React, no host runtime                  | —                                               |
| `packages/config` | Shared tsconfig, eslint, prettier                                                   | typescript 5.9.3                                |
| Backend           | Supabase — Postgres, Auth, Storage, RLS                                             | supabase-js 2.112.4, ssr 0.12.5                 |
| Video             | HLS behind `VideoProvider`. Stub default; Bunny Stream when `VIDEO_PROVIDER=bunny`. | —                                               |
| Tests             | Vitest + RTL (web), Jest + RNTL (mobile), Playwright, pgTAP                         | vitest 4.1.11, playwright 1.62.1                |

Three pins deliberately trail "latest". **Next 15.5.23** — latest is 16.3.2, but the brief fixed
Next 15. **TypeScript 5.9.3** — latest is 7.0.2, the native port, held back for toolchain
stability. **eslint 9.39.5** — latest is 10.x, but `eslint-config-next` peers at `^9`.

**Tailwind is intentionally split by app:** web on 4.3.3, mobile on 3.4.19. NativeWind 4 is built
on Tailwind 3's engine and its `tailwind.config.js`; pairing it with Tailwind 4 is the known-bad
combination. They unify only when NativeWind 5 ships stable.

React is pinned to **19.2.3** in both apps — the version Expo 57 bundles — so the hoisted
`node_modules` cannot end up serving two Reacts.

Do not substitute anything in this table without asking.

## Product decisions

- **Name/scope:** public brand/domain `8kino` at `8kino.live`, npm scope `@movienight/*`, Expo bundle `com.movienight.app`, deep-link scheme `movienight://`.
- **Auth:** anonymous users browse **and watch**. An account (email + password) unlocks resume-playback and favorites. No public admin signup — admins are promoted with the service role.
- **Access tiers:** everything is free today. `films.access_level` exists (`free` | `members` | `paid`) and all visibility funnels through `public.film_is_visible()`, so gating later is one function body.
- **Pagination: offset** (`.range()`), everywhere, with a stable `id` tiebreaker on every sort. Reasoning in `docs/PLAN.md` §8.4 — five sort modes, two on mutable keys, plus admin needs jump-to-page.
- **Single UI language (English).** `films.language` describes the film's audio, not the interface. No i18n routing.
- **Design: dark cinematic, poster-forward, generous spacing, one accent colour.** Near-black ground, separation by spacing and luminance rather than borders. Poster art is the only saturated colour; chrome stays neutral. One warm accent for focus rings, play affordance, active states. Tokens were fixed in the Phase 3 design pass and live in `apps/web/src/app/globals.css`:

  | Token                    | Value                          | Use                                                     |
  | ------------------------ | ------------------------------ | ------------------------------------------------------- |
  | `--color-ground`         | `#0B0B10`                      | page                                                    |
  | `--color-surface`        | `#16161E`                      | panels, empty states                                    |
  | `--color-surface-raised` | `#20202B`                      | cards, controls, poster placeholders                    |
  | `--color-surface-hover`  | `#282833`                      | hover on a raised surface                               |
  | `--color-ink`            | `#F4F4F5`                      | primary text                                            |
  | `--color-ink-muted`      | `#A3A3B2`                      | secondary text, synopsis                                |
  | `--color-ink-faint`      | `#9B9BAD`                      | meta lines, placeholders — **AA floor, do not darken**  |
  | `--color-accent`         | `#FF4757`                      | focus, play affordance, active page                     |
  | `--color-accent-strong`  | `#FF6975`                      | accent hover                                            |
  | `--color-accent-ink`     | `#0B0B10`                      | text on accent                                          |
  | `--color-gold`           | `#FFC53D`                      | episode and premium badges                              |
  | `--color-border`         | `#2C2C3A`                      | hairlines that carry meaning, never a box around a card |
  | `--color-danger`         | `#F87171`                      | form errors                                             |
  | `--text-hero`            | `clamp(2.75rem, 8vw, 4.5rem)`  | hero title, tracking `-0.04em`                          |
  | `--text-title`           | `clamp(1.75rem, 4.5vw, 2.25rem)` | page `h1`, tracking `-0.03em`                         |
  | `--text-section`         | `1.25rem`                      | rail and section headings                               |
  | `--text-prose`           | `1.0625rem` / `1.7`            | synopsis and body copy                                  |
  | `--radius-card`          | `0.75rem`                      | posters, panels, inputs                                 |
  | `--radius-pill`          | `999px`                        | buttons, chips, pagination                              |

  `#9B9BAD` clears 4.5:1 against the current raised surface — any new grey has to clear 4.5:1 against `--color-surface-raised`, the darkest thing text sits on.

## Routes

| Web viewer                               | Web admin                                      | Mobile                                            |
| ---------------------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| `/` · `/categories` · `/category/[slug]` | `/admin` · `/admin/films`                      | tabs: Home, Categories, Search, Profile           |
| `/film/[slug]` · `/search?q=`            | `/admin/films/new` · `/admin/films/[id]/edit`  | `category/[slug]` · `film/[slug]` · `player/[id]` |
| `/login` · `/signup`                     | `/admin/categories` · `/admin/categories/[id]` | deep link `movienight://film/[slug]`              |

Singular `/category/` and `/film/`, plural `/categories`. Auth is `/login` and `/signup`.

## Commands

```bash
pnpm install              # corepack enable first; pnpm pinned via packageManager
pnpm dev                  # all apps (turbo)
pnpm dev:web
pnpm build · pnpm typecheck · pnpm lint · pnpm test
pnpm dev:fixture          # local Supabase stand-in on :54329 - PGlite, no Docker
pnpm test:e2e             # playwright + axe; starts the fixture and a prod build itself
pnpm perf                 # lighthouse on the three public pages (needs a prod build already up)
pnpm db:start             # supabase start (needs Docker)
pnpm db:reset             # reset + migrate + seed
pnpm db:test              # pgTAP RLS suite (needs Docker)
pnpm db:verify            # same proofs against PGlite - no Docker required
pnpm db:inspect           # show tables, RLS, indexes, and what each role sees
pnpm seed:artwork         # generate key art into the posters/backdrops buckets
pnpm seed:remote          # mirror the catalogue into a hosted project + make an admin
pnpm db:types             # regenerate Supabase types -> packages/types/src/database.ts
pnpm --filter mobile ios | android | start
```

## Non-negotiable engineering rules

1. **TypeScript strict everywhere.** No `any`. No `@ts-ignore`/`@ts-expect-error` without a one-line justification on the same line.
2. **Zod validates every boundary** — API responses, forms, env vars. Types are inferred with `z.infer`, never hand-written a second time.
3. **Zero type duplication between web and mobile.** Shared types live in `packages/types`. If you are about to redeclare a shape in an app, it belongs in the package.
4. **`packages/api` is runtime-agnostic.** It never constructs a Supabase client and never imports `next/*` or `react-native`. `createApiClient(supabase)` takes a caller-configured client; hooks read one from context. An eslint `no-restricted-imports` rule enforces this — if it fires, fix the design, not the rule.
5. **Secrets are server-side only.** The service role key never leaves a route handler or migration. Clients use the anon key and rely on RLS. Server-only modules start with `import 'server-only'`.
6. **Video bytes never pass through our servers.** Uploads go browser → provider direct-upload URL; playback is provider HLS.
7. **Every phase ends green** — `pnpm typecheck && pnpm lint && pnpm test` — then exactly **one** conventional commit, e.g. `feat(web): category browse page`.
8. **Accessibility is part of done.** Keyboard-navigable web UI, labelled controls, visible focus states. Not a Phase 7 cleanup item.
9. **Ambiguity gets a question, not a guess.** Do not silently expand scope.

## Conventions

### Database

- All schema changes are numbered migrations in `supabase/migrations/`. **No dashboard-only changes, ever.** Never edit a migration applied anywhere but locally.
- Enums are `text` + `CHECK`, never Postgres `ENUM` types (values can't be removed or reordered without a table rewrite). CHECK lists mirror the Zod enums in `packages/types/src/enums.ts`; a test asserts they stay in sync.
- Image columns store **Storage object paths** (`poster_path`, not `poster_url`). Public URLs are derived in `packages/api`, so the project URL is never baked into a row.
- Buckets: `posters` (public read; category artwork under a `categories/` prefix) and `backdrops` (public read). No video bucket.
- Admin checks go through `public.is_admin()` (`SECURITY DEFINER`, `STABLE`, fixed `search_path`). A policy on `profiles` that selects from `profiles` recurses infinitely — this is the escape hatch.
- `handle_new_user` hard-codes role `'viewer'`. It must never read a role from `raw_user_meta_data` — that field is attacker-controlled at signup.
- Ordering columns (`categories.sort_order`, `film_categories.position`) carry no unique constraint. Reordering goes through an atomic RPC that rewrites the whole list; a unique constraint makes any two-row swap fail mid-transaction.
- `films.view_count` is trigger-maintained from `film_views`. Clients never write it. Views count once per session after 30s of playback, enforced server-side.
- `films.search_vector` is a `GENERATED ALWAYS AS … STORED` column, not a trigger — it cannot drift and needs no backfill.
- **Search goes through `public.search_film_ids(text, int)`, never a `textSearch` filter.** PostgREST runs a GET in a read-only transaction, so a SELECT cannot write a rate-limit counter; a POSTed RPC can. It ranks by `ts_rank_cd`, caps at 500 ids, and is `SECURITY INVOKER` so RLS still hides drafts.
- **Rate limits live in the database**, in `public.enforce_rate_limit()` against `api_rate_limits` — a table no client role holds a grant on. Admin writes are charged by a **statement-level** trigger (a reorder rewrites every row in one statement and must cost one hit, not thirty). The limits are SQL functions, so the tests read the same numbers the migration does. A refusal is SQLSTATE `MN429` → `ApiError { code: "rate_limited" }`.
- Seed: 6 categories (Drama, Comedy, Documentary, Animation, Thriller, Experimental), 14 films — 12 published, 2 draft — plus one admin.

### Code

- Query keys come from the central `queryKeys` object in `packages/api/src/keys.ts` — never inline an array literal.
- Every response is parsed through its Zod schema; failures throw a typed `ApiError`.
- **Never show a viewer an `ApiError` message.** It names a query and sometimes a column — right in a log, unreadable in a toast. `describeError(cause, fallback)` from `packages/api` picks the sentence from the code, and both apps use the same map so they cannot drift apart.
- Web: RSC by default for catalog pages; `'use client'` only where interactivity or session state demands it.
- Mobile: files in `app/` are routes only; logic lives in `components/` or shared hooks. FlashList for every list.
- Components are named exports; files are `kebab-case.tsx`.
- **Every internal href comes from `apps/web/src/lib/routes.ts`.** `typedRoutes` cannot check a path assembled with a query string at runtime, so exactly one file asserts `as Route` and a renamed route breaks four functions instead of thirty call sites. `safeNext()` there is the only thing allowed to decide a `?next=` is safe to follow.
- **Query strings are parsed with Zod and always `.catch()`.** `?page=banana` is a bad link, not an exceptional condition; `apps/web/src/lib/search-params.ts` answers it with page 1. Loud rejection is for data we produced.
- **`apps/web/src/lib/video.ts` is the only client module that may name a `VideoProvider` implementation**, and `apps/web/src/lib/video.server.ts` the only server-side one. Pages, the player and the upload form ask for the interface. Both resolve a row's provider from `films.video_provider`, so a film uploaded through Bunny plays from Bunny and a stub film still plays the test stream — the swap is per-film and neither app's UI knows which is which.
- The session is server-rendered into `Providers` and then kept in client state. Signing in is a client-side navigation and Next reuses shared layouts across those, so the account area and the home rails read `useViewer()` rather than a server prop.
- Commits are conventional, scoped by workspace: `feat(web):`, `feat(mobile):`, `feat(db):`, `chore:`.

### Known gotchas

- **The hoisted node-linker lives in `pnpm-workspace.yaml` as `nodeLinker: hoisted`, not in `.npmrc`.** pnpm 11 does not read `node-linker` from `.npmrc` — `pnpm config get node-linker` returns `undefined` — so the `.npmrc` line is inert and kept only as a signpost. Without the workspace setting the install is symlinked, Metro follows a package to its real path under `.pnpm/` and cannot see that package's own dependencies, and the bundle dies on a deep import such as `@expo/log-box/src/LogBox` from inside `@expo/metro-runtime`. Phase 5 was the first thing to actually run Metro, which is why it went unnoticed for five phases. Do not remove either line.
- **Mobile jest is pinned to the 29 line.** jest-expo 57 depends on `^29.2.1` throughout; under jest 30 the runtime calls `moduleMocker.clearMocksOnScope`, which only exists in jest-mock 30, and every suite dies before the first test. `apps/mobile/jest.config.js` also rewrites `transformIgnorePatterns` to tolerate pnpm's `.pnpm/` store paths — the stock pattern assumes a flat `node_modules` and leaves every React Native source file untransformed.
- **NativeWind only rewrites `className` on components it knows.** A third-party native view — `expo-image`'s `Image` is the one that bit — silently drops the class names, so the element resolves to zero width and height and renders as empty space while the data behind it is perfectly fine. Wrap it once with `cssInterop(Component, { className: "style" })`. It looks like a broken image URL or an unsupported format, and it is neither: `expo-image` renders SVG on both platforms.
- **In RNTL 14, `render`, `renderHook` and `fireEvent` are all async.** An un-awaited `render` leaves `screen` unbound and throws `notImplemented`; an un-awaited `renderHook` destructures a promise and hands you an undefined `result`; a bare `act` produces overlapping act scopes under React 19. Each failure reads like broken application code rather than a broken test.
- The Supabase CLI needs Docker Desktop (WSL2 on this Windows host). **Not installed on this machine** — see `docs/PLAN.md` §9.2.
- pnpm 11 approves native build scripts via `allowBuilds:` in `pnpm-workspace.yaml`, not `onlyBuiltDependencies`. Unapproved builds make `pnpm install` exit 1, which fails CI.
- `corepack enable` needs admin rights here (it writes to `C:Program Files
odejs`). pnpm is installed with `npm i -g pnpm@11` into the user prefix instead.
- Inside a `SECURITY DEFINER` function, `current_user` is the function's **owner**, not the caller. A guard that checks `current_user` there silently never fires. `prevent_role_self_escalation` is `SECURITY INVOKER` for exactly this reason.
- `array_to_string` is `STABLE`, not immutable, so it cannot appear in a generated column. Use `public.immutable_join(text[], text)`.
- PGlite's parser needs named dollar-quoting (`$fn$`), not bare `$$`, so every function body uses named tags.
- Prettier has no SQL parser: `supabase/**/*.sql` is intentionally outside the format globs.
- `cast_members` is `text[]` deliberately. If credits ever need their own pages, that is a `people` + `film_credits` migration — not an incremental widening of the array.
- **A `loading.tsx` in a route group turns every `notFound()` under it into a soft 404.** The segment flushes its shell immediately, so the status code is already sent by the time the page bails. `(viewer)` therefore has no group-level loading file: the home page streams through its own `<Suspense>` boundaries, and `loading.tsx` lives only in `categories/`, which cannot 404.
- `createSupabaseServerClient()` awaits `cookies()` **before** validating the environment. The other order throws during `next build`'s prerender attempt on a machine with no `.env.local`, instead of bailing out to dynamic rendering.
- Never fire `router.refresh()` alongside a `router.replace()`. The refresh aborts the navigation's RSC request and strands the viewer on the page they were leaving — this is why signing in only navigates, and only signing out refreshes.
- Next inlines `NEXT_PUBLIC_*` at build time, so `next build` needs both Supabase vars to exist. CI supplies obvious placeholders; real values belong to the deployment environment.
- `pnpm test:e2e` runs a production build, so **stop `pnpm dev` first**. Two Next processes writing into one `.next` fail with "cannot find module for page", which reads exactly like an application bug. It is a production build rather than `next dev` because a cold dev server compiles each route on first request, which turns parallel workers into parallel thirty-second stalls.
- **`scripts/fixture-server.mjs` must answer CORS preflights with `access-control-allow-methods`.** Without
  that header a preflight only ever clears GET, HEAD and POST — those are CORS-safelisted methods,
  which the Fetch spec lets through when the header is absent. PATCH and DELETE are not, so every
  browser-side update and delete failed as an opaque `TypeError: Failed to fetch`. Nothing before the
  admin panel issued either from the client, which is why Phases 1–3 never hit it.
- **The fixture answers HEAD as well as GET.** supabase-js sends an HTTP HEAD for
  `select(..., { count: "exact", head: true })`, and the count comes back in `content-range` with no
  body. The admin dashboard's three film counts are the only caller; before that they fell through
  to the write switch and surfaced as `unsupported method: HEAD`.
- **`apps/web/e2e/admin.spec.ts` is `mode: "serial"`.** Its specs assert exact counts (14 films, 2
  drafts) _and_ create rows, so in parallel they race each other and the failure reads like a
  counting bug in the dashboard. Anything those specs create is left out of every category, never
  featured, and — for categories — created inactive, so it stays invisible to the viewer and
  accessibility specs running against the same database in other workers.
- **The Bunny webhook body must be read as `request.text()` and verified before any parsing.** Bunny
  signs the exact bytes it sent, so `await request.json()` followed by a re-serialisation changes
  whitespace and key order and every signature stops matching — the handler then 401s on a delivery
  Bunny considers successful. Most framework examples of this route get it wrong.
- **`VideoProvider.verifyWebhook` is synchronous, and that is why `sha256.ts` exists.** Changing it to
  `async` would redesign an interface that is not up for redesign, and the only built-in that is
  both sync and available is none: `globalThis.crypto.subtle` is promise-based. So HMAC-SHA256 is
  hand-rolled in `packages/api/src/video/sha256.ts` and checked against RFC 4231 vectors. In it, the
  round constants are written into a buffer by hand rather than read from a `Uint32Array` — a typed
  array stores each value in the platform's byte order while the algorithm specifies big-endian, so
  `getUint32(0, false)` over `new Uint32Array([0x428a2f98])` returns `0x982f8a42` and every digest
  is wrong in a way that looks like an arithmetic bug rather than an endianness one.
- **Bunny authenticates with an `AccessKey` header, not `Authorization: Bearer`.** Its `204` responses
  carry no body, so `response.json()` on them throws `SyntaxError: Unexpected end of JSON input` —
  `deleteAsset` treats a 204 as success without reading it.
- **The TUS signature is only needed to _create_ the upload, and it expires (one hour by default).**
  `/api/video/upload` returns it already signed and the browser replays it on the creation POST; the
  many PATCHes that follow need only `Tus-Resumable` and `Upload-Offset`. An upload that starts within
  the window is fine however long it runs, but a `location` from an expired signature 403s on the
  first PATCH with a message that says nothing about expiry.
- **`films.video_provider` is per-film, not per-deployment.** A `bunny` film and a `stub` film coexist
  in one catalogue; both apps read the column per row. The `('stub','mux')` CHECK became
  `('stub','bunny')` in `20260827120000_video_provider_bunny.sql`, which drops and recreates the
  constraint rather than editing the original migration, and `packages/types/src/enums.test.ts` proves
  the two lists still agree.

## Current state

**Phases 0–7 complete, with Bunny Stream as the real provider.** Monorepo, tooling and CI scaffolded. Schema, RLS,
triggers, RPCs, storage buckets and seed are checked in as migrations; the pgTAP suite passes
28/28 against real Postgres and `pnpm db:verify` proves the same properties (25 assertions)
against PGlite. `packages/types` holds every Zod schema; `packages/api` holds `createApiClient`,
the query and mutation functions, `queryKeys`, the TanStack hooks, `MovieNightProvider`, the
error vocabulary (`ApiError`, `describeError`, `isOfflineError`) and the `VideoProvider`
interface with its stub.

`apps/web` is the finished viewer — home (hero, continue watching, a rail per category),
`/categories`, `/category/[slug]` with sort and pagination, `/film/[slug]` with the HLS player and
watch-progress write-back, `/search`, and `/login` · `/signup` — plus the admin panel: `/admin`
dashboard, `/admin/films` with filters, sortable columns and pagination, the `react-hook-form` film
form at `/admin/films/new` and `/admin/films/[id]/edit`, `/admin/categories` CRUD with
drag-and-keyboard reorder, and `/admin/categories/[id]` for curated order within a category.

`apps/mobile` is the Expo viewer: four tabs (Home · Categories · Search · Profile), category
detail as a two-column FlashList grid with the web's sorts and offset paging, debounced search
over `search_vector`, film detail with a favourite toggle and resume-aware play, the
`expo-video` player behind the same `VideoProvider` interface, dedicated Favourites and Watch
history screens, a sign-in modal, and `movienight://` deep links. Tokens live in
`expo-secure-store`. Verified on an Android emulator; iOS is unverifiable on this Windows host.

Phase 6 added favourites end to end on both platforms, related films on both detail screens,
the 5–95% continue-watching bounds as shared tested rules, and view counting enforced in the
database.

Phase 7 hardened it: rate limiting in the database (`enforce_rate_limit`, a statement trigger on
every admin write, and search moved behind `search_film_ids` so a POSTed RPC can meter itself),
the `service_role` DML grants that make promoting the first admin through PostgREST work, one
shared `describeError` so no viewer ever reads an `ApiError` message, offline as a first-class
state on both platforms, per-rail streaming and an eager LCP poster on the home page, and
`README.md` covering setup, env vars, the first admin, Vercel and EAS.

164 unit tests pass (82 api, 7 types, 10 format, 55 web, 10 mobile), 38 Playwright specs,
and 25/25 `pnpm db:verify` proofs — the viewer acceptance path, axe on three public pages **and
all four admin surfaces**, the player driven by keyboard alone, the three responsive widths, the
signed-in resume round trip, the non-admin redirect, the film and category write paths, favourites
end to end, thirty seconds of real playback registering exactly one view, and the offline states
with the connection genuinely cut.

Lighthouse (`pnpm perf`, production build on the fixture): home 92/100/100/91, category
99/98/100/100, film 95/100/100/100. Every category clears 90 on all three pages. Home LCP sits at
~2.95s against a 2.5s target and cannot be measured honestly until the storage buckets hold real
art — Chrome excludes the fixture's low-entropy SVG placeholders from LCP candidacy, so locally
the largest paint is a paragraph of text (`docs/PLAN.md` §9 item 8).

**`BunnyVideoProvider` is built and wired; whether it is _enabled_ is an env decision.** With
`VIDEO_PROVIDER` unset — the default, and what CI and every `.env.example` ship — `StubVideoProvider`
stays selected and every film plays the same public test stream. Set `VIDEO_PROVIDER=bunny` with the
four `BUNNY_*` values and uploads go browser → Bunny over TUS with the admin route only minting the
signature, and the Bunny webhook is what moves a film from `processing` to `ready` once the form is
closed. `pnpm seed:video` is the bulk path for a folder of files.

**Everything the plan called for is delivered except the deployed staging URL**, which needs a
Supabase project and a Vercel account only you can create. `README.md` has the steps.

Things to know before touching this:

- **Search already uses `films.search_vector`** through `search_film_ids`, not `ILIKE` and no
  longer a `textSearch` filter (`docs/PLAN.md` §8.14).
- **`packages/api` holds an untyped `SupabaseClient`** (§8.9). `pnpm db:types` runs and
  `packages/types/src/database.ts` exists, but nothing consumes it yet — taking the generic is a
  deliberate separate change. Zod is the boundary; do not hand-write row types to compensate.
- **The player uses native `<video controls>`** behind the `VideoProvider` abstraction (§8.11).
  Mobile gets `expo-video` behind the same interface; the interface is not up for redesign.
- **Every admin mutation is unguarded in `packages/api` on purpose.** The check belongs to the
  database — `is_admin()` in a policy — and a client-side copy would be decoration, since an
  attacker calls PostgREST directly. A non-admin caller gets 42501 back as
  `ApiError { code: "forbidden" }`. The same reasoning is why the rate limiter is in SQL.
- **The rate limiter is best-effort against volume, not identity** (§9 item 9). An anonymous
  caller is bucketed by a header a direct PostgREST caller controls. Do not build anything that
  trusts it for more than that.
- **Key art is generated, not photographic** (§9 item 8, now closed). `pnpm seed:artwork` draws a
  deterministic title card per film and category — one hue per slug — and uploads it to the exact
  paths the rows name. Re-run it after `pnpm db:reset`; the buckets survive a reset but a new film
  will not have art until it does.
- **`Poster` is a Client Component**, and the reason is not interactivity. `poster_path` being set
  is a claim, not a guarantee, so a missing object has to degrade to the initials fallback via
  `onError` — the browser is the only place that can notice. Every image in the catalogue,
  including the hero backdrop and the admin table thumbnails, goes through it.
