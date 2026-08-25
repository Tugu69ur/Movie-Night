# Movie Night

A platform for publishing and watching short films. Viewers browse categories and watch on web and
mobile; admins manage the catalog on web only.

The full phase-by-phase brief lives in [`docs/PLAN.md`](docs/PLAN.md). Keep this file current as
decisions change — it is the contract, not a snapshot.

## Stack

| Layer             | Choice                                                              | Pinned                                          |
| ----------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| Monorepo          | pnpm workspaces + Turborepo                                         | turbo 2.10.11                                   |
| `apps/web`        | Next.js App Router, TS strict, Tailwind, shadcn/ui                  | next 15.5.23, react 19.2.3, tailwind 4.3.3      |
| `apps/mobile`     | Expo + expo-router, TS strict, NativeWind                           | expo 57.0.16, nativewind 4.2.6, tailwind 3.4.19 |
| `packages/types`  | Zod schemas — single source of truth, types **inferred**            | zod 4.4.3                                       |
| `packages/api`    | Typed data client + TanStack Query hooks, shared                    | @tanstack/react-query 5.102.3                   |
| `packages/config` | Shared tsconfig, eslint, prettier                                   | typescript 5.9.3                                |
| Backend           | Supabase — Postgres, Auth, Storage, RLS                             | supabase-js 2.112.4, ssr 0.12.5                 |
| Video             | HLS behind `VideoProvider`. Stub through Phase 5, Mux from Phase 6. | —                                               |
| Tests             | Vitest + RTL (web), Jest + RNTL (mobile), Playwright, pgTAP         | vitest 4.1.11, playwright 1.62.1                |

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

- **Name/scope:** npm scope `@movienight/*`, Expo bundle `com.movienight.app`, deep-link scheme `movienight://`.
- **Auth:** anonymous users browse **and watch**. An account (email + password) unlocks resume-playback and favorites. No public admin signup — admins are promoted with the service role.
- **Access tiers:** everything is free today. `films.access_level` exists (`free` | `members` | `paid`) and all visibility funnels through `public.film_is_visible()`, so gating later is one function body.
- **Pagination: offset** (`.range()`), everywhere, with a stable `id` tiebreaker on every sort. Reasoning in `docs/PLAN.md` §8.4 — five sort modes, two on mutable keys, plus admin needs jump-to-page.
- **Single UI language (English).** `films.language` describes the film's audio, not the interface. No i18n routing.
- **Design: dark cinematic, poster-forward, generous spacing, one accent colour.** Near-black ground (`#0B0B0F`), separation by spacing and luminance rather than borders. Poster art is the only saturated colour; chrome stays neutral. One warm accent (~`#F0B429`) for focus rings, play affordance, active states. Exact tokens fixed in the Phase 3 design pass.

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
pnpm dev --filter web
pnpm build · pnpm typecheck · pnpm lint · pnpm test
pnpm test:e2e             # playwright, apps/web
pnpm db:start             # supabase start (needs Docker)
pnpm db:reset             # reset + migrate + seed
pnpm db:test              # pgTAP RLS suite (needs Docker)
pnpm db:verify            # same proofs against PGlite - no Docker required
pnpm db:inspect           # show tables, RLS, indexes, and what each role sees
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
- Seed: 6 categories (Drama, Comedy, Documentary, Animation, Thriller, Experimental), 14 films — 12 published, 2 draft — plus one admin.

### Code

- Query keys come from the central `queryKeys` object in `packages/api/src/keys.ts` — never inline an array literal.
- Every response is parsed through its Zod schema; failures throw a typed `ApiError`.
- Web: RSC by default for catalog pages; `'use client'` only where interactivity or session state demands it.
- Mobile: files in `app/` are routes only; logic lives in `components/` or shared hooks. FlashList for every list.
- Components are named exports; files are `kebab-case.tsx`.
- Commits are conventional, scoped by workspace: `feat(web):`, `feat(mobile):`, `feat(db):`, `chore:`.

### Known gotchas

- `.npmrc` sets `node-linker=hoisted`. Metro cannot resolve symlinked workspace packages without it. Do not remove it.
- The Supabase CLI needs Docker Desktop (WSL2 on this Windows host). **Not installed on this machine** — see `docs/PLAN.md` §9.2.
- pnpm 11 approves native build scripts via `allowBuilds:` in `pnpm-workspace.yaml`, not `onlyBuiltDependencies`. Unapproved builds make `pnpm install` exit 1, which fails CI.
- `corepack enable` needs admin rights here (it writes to `C:Program Files
odejs`). pnpm is installed with `npm i -g pnpm@11` into the user prefix instead.
- Inside a `SECURITY DEFINER` function, `current_user` is the function's **owner**, not the caller. A guard that checks `current_user` there silently never fires. `prevent_role_self_escalation` is `SECURITY INVOKER` for exactly this reason.
- `array_to_string` is `STABLE`, not immutable, so it cannot appear in a generated column. Use `public.immutable_join(text[], text)`.
- PGlite's parser needs named dollar-quoting (`$fn$`), not bare `$$`, so every function body uses named tags.
- Prettier has no SQL parser: `supabase/**/*.sql` is intentionally outside the format globs.
- `cast_members` is `text[]` deliberately. If credits ever need their own pages, that is a `people` + `film_credits` migration — not an incremental widening of the array.

## Current state

**Phases 0, 1 and 2 complete.** Monorepo, tooling and CI scaffolded. Schema, RLS, triggers, RPCs,
storage buckets and seed are checked in as migrations; 15/15 RLS proofs pass via `pnpm db:verify`.
`packages/types` holds every Zod schema; `packages/api` holds `createApiClient`, the query and
mutation functions, `queryKeys`, the TanStack hooks, `MovieNightProvider` and the `VideoProvider`
interface with its stub. 51 tests pass, the catalogue ones against the real migrations and seed.
**Phase 3 (web viewer) is next** — the first phase with UI.

Two things Phase 3 inherits and should not relitigate:

- **Search already uses `films.search_vector`**, not `ILIKE` (`docs/PLAN.md` §8.7). The last term
  gets a `:*` prefix, so search-as-you-type works.
- **`packages/api` holds an untyped `SupabaseClient`** until `pnpm db:types` can run (§8.9). Zod is
  the boundary; do not hand-write row types to compensate.
