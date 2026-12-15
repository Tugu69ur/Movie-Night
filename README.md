# Movie Night

A platform for publishing and watching short films. Viewers browse categories and watch on web and
mobile; admins manage the catalogue on the web.

- **`apps/web`** — Next.js 15 App Router. The viewer (home, categories, film detail, search, auth)
  and the admin panel (films, categories, curated ordering).
- **`apps/mobile`** — Expo + expo-router. The viewer, as four tabs, with `movienight://` deep links.
- **`packages/*`** — the Zod schemas, the typed data client and its TanStack Query hooks, shared
  display formatting, and the shared tsconfig/eslint/prettier.
- **`supabase/`** — every schema change as a numbered migration, the RLS policies, the seed, and
  the pgTAP proof suite.

The engineering rules and the design tokens live in [`CLAUDE.md`](CLAUDE.md). The phase-by-phase
brief, the deviations from it and the risks on the record live in [`docs/PLAN.md`](docs/PLAN.md).

---

## Requirements

| Tool           | Version | Needed for                                                    |
| -------------- | ------- | ------------------------------------------------------------- |
| Node           | ≥ 20.19 | everything                                                    |
| pnpm           | 11.23.0 | everything — pinned in `packageManager`                       |
| Docker Desktop | any     | **optional** — only for the real local Supabase stack         |
| Android Studio | any     | **optional** — only for running the mobile app on an emulator |

Docker is optional on purpose. `pnpm dev:fixture` runs the real migrations, the real seed and live
RLS against [PGlite](https://pglite.dev) — Postgres compiled to WASM — and serves them over
PostgREST, GoTrue and public Storage shapes on `:54329`. Both apps and the whole Playwright suite
run against it. See [`docs/PLAN.md`](docs/PLAN.md) §8.10 for what that stand-in does and does not
cover.

## Setup from a clone

```bash
git clone <this repo> && cd movie-night

# pnpm 11. `corepack enable` needs admin rights on Windows; the npm install is the fallback.
corepack enable || npm i -g pnpm@11

pnpm install

cp apps/web/.env.example    apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env

# Two terminals.
pnpm dev:fixture            # the no-Docker Supabase stand-in on :54329
pnpm dev:web                # http://localhost:3000
```

Sign in as `admin@movienight.test` / `movienight-dev` to reach `/admin`, or
`viewer@movienight.test` / `movienight-dev` for the viewer's side of favourites and resume. Both
come from `supabase/seed.sql` and exist only in local databases.

### Google, Facebook and phone sign-in

The login and signup pages support Google and Facebook OAuth plus phone-number SMS codes. To enable
them on a hosted Supabase project:

1. In **Authentication → Sign In / Providers**, enable Google and Facebook and enter each
   provider's client ID and secret. In each provider console, set its OAuth callback URL to
   `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In **Authentication → URL Configuration**, set the Site URL to `https://8kino.live` and add
   `https://8kino.live/auth/callback` and `http://localhost:3000/auth/callback` to the redirect
   URL allow list. Add your actual deployment or preview URLs if they differ.
3. For phone codes, enable Phone sign-in and phone signups, then configure an SMS provider in
   Supabase. Local Supabase config permits phone signups, but the fixture does not send SMS or
   implement external OAuth providers.

Phone OTP sign-in can create a separate account. It does not merge with a user's existing email,
Google, or Facebook account, so saved films and playback progress remain separate.

## Environment variables

Both apps take exactly two, and both are public: the browser needs them, and RLS is what protects
the data. **The service role key is never one of them** — it belongs to a migration or a shell on
your own machine, never to a build (`CLAUDE.md` rule 5).

| Variable                        | App    | Example                     | Notes                                                                   |
| ------------------------------- | ------ | --------------------------- | ----------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | web    | `https://<ref>.supabase.co` | `http://127.0.0.1:54329` for the fixture, `:54321` for the Docker stack |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | web    | the project's anon key      | the fixture ignores its value; it only has to satisfy the schema        |
| `EXPO_PUBLIC_SUPABASE_URL`      | mobile | `http://10.0.2.2:54329`     | **not** `127.0.0.1` — inside an emulator that is the emulator           |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | mobile | the project's anon key      | same key as the web app                                                 |

Both are validated with Zod at first use, through the same schema
(`packages/types/src/env.ts`). A missing or malformed value fails with a message that names the
variables and points at the example file rather than surfacing as `undefined` three layers down.

Validation is deliberately lazy rather than at module scope: parsing at import time would make
`next build` fail on a machine with no `.env.local` — including CI, which builds without a
database — even though every catalogue page is dynamic and touches Supabase only at request time.

## Commands

```bash
pnpm dev                  # every app, through turbo
pnpm dev:web              # just the web app
pnpm build                # production builds
pnpm typecheck            # tsc --noEmit everywhere
pnpm lint                 # eslint everywhere
pnpm test                 # vitest (web, api, types, format) + jest (mobile)
pnpm test:e2e             # playwright + axe — brings up the fixture and a prod build itself
pnpm smoke:production https://8kino.live # checks the deployed web, DB connection, policies and SEO routes
pnpm perf                 # lighthouse on the three public pages (see below)
pnpm format               # prettier --write

pnpm dev:fixture          # the no-Docker Supabase stand-in on :54329
pnpm db:verify            # runs the real migrations + seed against PGlite and proves the policies
pnpm db:inspect           # tables, RLS state, indexes, and what anon / viewer / admin each see
pnpm seed:artwork         # generate key art into the posters/backdrops buckets
pnpm seed:remote          # mirror the catalogue into a hosted project (see Deploying)

pnpm db:start             # supabase start          (needs Docker)
pnpm db:reset             # reset + migrate + seed  (needs Docker)
pnpm db:test              # the pgTAP RLS suite     (needs Docker)
pnpm db:types             # regenerate packages/types/src/database.ts

pnpm --filter mobile start | android | ios
```

`pnpm test:e2e` runs a **production build**, so stop `pnpm dev` first — two Next processes writing
into one `.next` fail with "cannot find module for page", which reads exactly like an application
bug.

## The database

Every schema change is a numbered migration in `supabase/migrations/`. **No dashboard-only
changes, ever**, and never edit a migration that has been applied anywhere but locally.

```bash
pnpm db:start    # first run pulls the containers
pnpm db:reset    # drops, re-applies every migration, then the seed
pnpm db:test     # pgTAP: 28 assertions covering the policy matrix
```

Studio is at http://localhost:54323 once the stack is up. Without Docker, `pnpm db:inspect` prints
the same information — tables, RLS, indexes, and a side-by-side of what each role can see — and
`pnpm db:verify` asserts the policies hold.

The seed contains 6 categories, 14 films (12 published, 2 draft), one admin and one viewer.

It writes `poster_path` values but no image bytes, so run `pnpm seed:artwork` after a reset.
That generates a title card per film and category — deterministic, one hue per slug — and
uploads it to the exact paths the rows name. Without it every seeded poster is a 404.

### Creating the first admin user

There is no public admin signup, by design. `handle_new_user` hard-codes the role `viewer` and
never reads one out of `raw_user_meta_data`, because that field is attacker-controlled at signup —
so promotion happens out of band, with the service role.

1. Sign up normally, through `/signup` or the Supabase dashboard.
2. Promote the row. Either against the local stack:

   ```bash
   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
     -c "update public.profiles set role = 'admin' where id = (
           select id from auth.users where email = 'you@example.com')"
   ```

   or against a hosted project, through PostgREST with the service role key:

   ```bash
   curl -X PATCH "$SUPABASE_URL/rest/v1/profiles?id=eq.$USER_ID" \
     -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
     -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
     -H "Content-Type: application/json" \
     -d '{"role":"admin"}'
   ```

   The service role bypasses RLS but still needs a table grant to bypass it _with_; that grant is
   `20260826130000_hardening.sql`. Before it, the `curl` form returned `42501` while the `psql`
   form worked, which is a confusing half-hour.

3. Sign out and back in. The admin link appears in the header and `/admin` stops redirecting.

`prevent_role_self_escalation` makes step 2 the only route: a viewer updating their own
`profiles.role` is rejected, whatever the client sends.

## Deploying

### Web → Vercel

**Why Vercel.** Every catalogue page is dynamic SSR and the app uses middleware, so a static host
is out. Vercel's Hobby plan is the best free fit for that shape: no cold starts (Render's free
tier sleeps after 15 minutes and takes 30–60s to wake, which ruins a link you send someone),
100 GB of transfer against Netlify's ~15 GB credit allowance, and no adapter — Cloudflare Workers
needs OpenNext and has a 3 MiB gzip worker limit on the free plan. Nothing in the code is
Vercel-specific; moving later is a build-config change, not a rewrite.

**1 — the database.** Create a project at supabase.com, then push the schema:

```bash
pnpm exec supabase link --project-ref <ref>
pnpm exec supabase db push
```

**2 — the content.** `db push` sends _migrations, not the seed_, so the project is now an empty
schema. `supabase/seed.sql` must never be pushed as-is either: it carries two accounts whose
password is `movienight-dev`, which is published in this repository. Mirror the catalogue from
your local stack instead, and create an admin whose password only you know:

```bash
# The local Docker stack has to be running — it is the source being mirrored.
export SUPABASE_URL=https://<ref>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=<service_role key>

ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='<at least 12 characters>' pnpm seed:remote

# The art lives in Storage rather than in a table, so it is a second pass.
pnpm seed:artwork
```

The service role key is read from the environment only, never a flag, so it cannot end up in a
shell history file. Neither script writes a credential into the repository.

**3 — the app.** Create a Vercel project for this repository. Set **Root Directory** to `apps/web`,
and configure GitHub Actions secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`; the
workflow in `.github/workflows/deploy-production.yml` deploys commits to `main` and smoke-checks the
live site. If Vercel Git integration is also enabled, turn off its automatic production deployments
to avoid deploying each commit twice. Set these values in Vercel's Production,
Preview and Development environments; the `.env.local` file on your computer is not uploaded to
Vercel:

- `NEXT_PUBLIC_SITE_URL=https://8kino.live`
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `VIDEO_PROVIDER=bunny`, `BUNNY_API_KEY`, `BUNNY_READ_ONLY_KEY`, `BUNNY_LIBRARY_ID`,
  `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_BUNNY_CDN_BASE_URL`
- For verified mobile links, `APPLE_TEAM_ID` and `ANDROID_SHA256_CERT_FINGERPRINTS` (the Android
  Play App Signing SHA-256 fingerprints, comma-separated)

The service-role and Bunny API keys are server-only; never prefix them with `NEXT_PUBLIC_`. Next
inlines public variables at build time, so set them in every environment that builds the app.

**4 — the domain and callback.** Add `8kino.live` and any `www` redirect in Vercel's Domains
settings and apply the DNS records Vercel shows. Set Supabase **Authentication → URL Configuration**
site URL to `https://8kino.live` and add `https://8kino.live/**` to allowed redirect URLs. Check an
actual signup confirmation and password reset before launch.

After each deployment, run `pnpm smoke:production https://8kino.live`. It checks the home page,
live Supabase connection, robots/sitemap, and privacy/terms routes. The health endpoint is
`/api/health`.

**Two things to know about the free tiers.** A free Supabase project **pauses after seven days
with no traffic** — the data survives, but the link is dead until you resume it in the dashboard,
so check it before sending the URL to anyone. And Vercel's Hobby plan prohibits commercial use.

`next.config.ts` allows remote images from `*.supabase.co/storage/v1/**` only. A hosted project on
a custom storage domain needs that pattern widened; nothing else in the config is
environment-specific.

### Mobile → EAS and stores

```bash
pnpm add -g eas-cli
cd apps/mobile
eas login
eas init                             # link this app to your Expo account once
eas env:set production --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --visibility plaintext
eas env:set production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-key> --visibility sensitive
eas build --profile production --platform all
eas submit --profile production --platform android
eas submit --profile production --platform ios
```

The checked-in `eas.json` has development, preview and production profiles. `eas init` links the
EAS project and writes its ID to the app config. `EXPO_PUBLIC_*` values are embedded in the app at
build time: configure them in EAS `production` (and `preview` for preview builds), not only in your
local `.env.local`. Store submission also needs App Store Connect / Google Play credentials and
store records; prepare screenshots, age rating, support URL `https://8kino.live/contact` and privacy
URL `https://8kino.live/privacy`.

The app icon and splash screen assets are checked in under `apps/mobile/assets/`. Deep links use
`8kino.live`; the website serves the association endpoints. Set `APPLE_TEAM_ID` in Vercel and set
`ANDROID_SHA256_CERT_FINGERPRINTS` to the Play App Signing SHA-256 fingerprint(s), comma-separated.
Until those signing values are set, the association endpoints return 503 and verified app links
will not activate. Verify `https://8kino.live/.well-known/apple-app-site-association` and
`https://8kino.live/.well-known/assetlinks.json` after configuring them.

For release, use films and artwork you have distribution rights to. The published
[privacy policy](https://8kino.live/privacy) and [terms](https://8kino.live/terms) identify the
operator and contact; have local counsel review them against your actual retention, hosting region
and user support process before store submission.

### Operations before public launch

- In Supabase, enable automated backups/PITR appropriate to the plan, verify a restore on a
  separate project, configure production SMTP, and set auth redirect URLs to `8kino.live`.
- Set Vercel and Bunny usage alerts, Supabase spend/compute alerts, and an uptime monitor against
  `/api/health`. Route server error logs to an alert destination with a named owner and response
  window; no external error-monitoring account is configured in this repository.
- Upload only licensed films, posters, captions and music; retain rights evidence and a takedown
  contact process. Check the production catalogue and Bunny playback on web and physical iOS/Android
  devices before store release.
- Review rate limits, email deliverability, storage/video costs and database capacity with expected
  traffic. The app does not currently have an external analytics or error-monitoring integration.

Deep links are configured: the scheme is `movienight://`, and `app.json` declares
`applinks:8kino.live` for iOS and the `8kino.live` intent filters for Android. The `.well-known`
association endpoints require the Apple Team ID and Play App Signing fingerprint listed above.

### CI

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

| Job        | What it runs                                                      |
| ---------- | ----------------------------------------------------------------- |
| `verify`   | format check, typecheck, lint, test, build, then `pnpm db:verify` |
| `database` | `supabase start`, `db reset`, and the pgTAP suite                 |
| `e2e`      | Playwright + axe against the fixture and a production build       |

The web build there uses obvious placeholder Supabase values. No secret is ever a build input.

## Testing

| Suite               | Where                                           | Run with         |
| ------------------- | ----------------------------------------------- | ---------------- |
| Unit + component    | `packages/*/test`, `apps/web/src/**/*.test.tsx` | `pnpm test`      |
| Mobile              | `apps/mobile/**/*.test.ts`                      | `pnpm test`      |
| End-to-end + axe    | `apps/web/e2e`                                  | `pnpm test:e2e`  |
| RLS (real Postgres) | `supabase/tests/rls.test.sql`                   | `pnpm db:test`   |
| RLS (no Docker)     | `scripts/verify-rls.mjs`                        | `pnpm db:verify` |
| Lighthouse          | `scripts/lighthouse.mjs`                        | `pnpm perf`      |

The api-package tests run the _real_ query functions against the _real_ migrations and seed
through a PostgREST-shaped PGlite client — sort order, null placement, tiebreakers, offset paging,
full-text search and Zod parsing are all exercised against actual Postgres semantics rather than a
mock's opinion of them.

## Performance

`pnpm perf` runs Lighthouse against the three public pages. It measures whatever is already
listening rather than starting anything, and it wants a **production** build — `next dev`
compiles on first request and instruments every component, so a score taken from it says nothing
about what ships.

```bash
pnpm dev:fixture
pnpm --filter @movienight/web exec next build
pnpm --filter @movienight/web exec next start --port 3100
pnpm perf                          # or: pnpm perf -- --url https://your-staging-url
```

Last local run, against the fixture:

| Page                  | Performance | Accessibility | Best practices | SEO | LCP    | CLS   |
| --------------------- | ----------- | ------------- | -------------- | --- | ------ | ----- |
| `/`                   | 92          | 100           | 100            | 91  | 3022ms | 0.002 |
| `/category/drama`     | 99          | 98            | 100            | 100 | 2036ms | 0.000 |
| `/film/the-last-tram` | 95          | 100           | 100            | 100 | 2880ms | 0.000 |

Every category clears 90 on every page, which is the acceptance bar. **Home LCP does not meet its
2500ms target locally, and locally that number cannot be trusted**: the storage buckets hold no
image bytes, so the fixture draws flat SVG placeholders, and Chrome excludes low-entropy images
from LCP candidacy altogether — the largest paint on the home page here is a paragraph of the hero
synopsis, with no image in the running. Take the real figure from a deployment with real art.
`pnpm perf` prints it as a warning and fails only on the score floors.

The SEO 91 on home is one audit: Next 15 streams metadata, so on a page that opens with a Suspense
boundary the `<title>` and `<meta name="description">` arrive after `</head>` and React hoists
them client-side. Crawlers that execute JavaScript see them; Lighthouse's DOM check does not.

## Video

Every film records which provider owns its ids in `films.video_provider`, so the two can be mixed in
one catalogue. `stub` (the default) plays a public test stream and stores no bytes. `bunny` uploads to
Bunny Stream and plays its HLS.

To enable Bunny, add these to `apps/web/.env.local`:

```bash
VIDEO_PROVIDER=bunny
BUNNY_API_KEY=...          # bunny.net → Stream → library → API key (full access)
BUNNY_READ_ONLY_KEY=...    # the same page's read-only key; this signs webhooks
BUNNY_LIBRARY_ID=...       # digits only
# NEXT_PUBLIC_BUNNY_CDN_BASE_URL=...  # only if the library has its own pull zone
```

Then point the library's **webhook URL** at `https://<your-app>/api/video/webhook`. Without it a film
sits at `processing` until the admin form's own poll happens to see it finish; with it the film becomes
playable on its own, which is what you want for a batch uploaded from a script.

### One video, from the admin

`/admin/films/new` accepts `.mp4`, `.mov` and `.webm` up to 2 GiB. The browser uploads straight to
Bunny in resumable 5 MiB chunks; the server only signs the destination.

### A whole folder

```bash
pnpm seed:video                       # %LOCALAPPDATA%\CapCut\Videos by default
pnpm seed:video -- --dir "D:\clips"
pnpm seed:video -- --posters          # also grabs a frame for the poster (needs ffmpeg)
pnpm seed:video -- --dry-run          # list what it would do, upload nothing
pnpm seed:video -- --force            # re-upload films that are already `ready`
```

It creates a film per video file, keyed on the filename. A film that is already `ready` is skipped,
and one left in `processing` or `errored` — which is what an interrupted run leaves behind — is
uploaded again, so re-running the command is how you recover.

**Videos that fail to play in a browser are almost always a codec problem, not an upload problem.**
CapCut exports at 4K/60 in HEVC or ProRes, which Chrome and Safari on many platforms will not decode
in an `<video>` tag. Bunny transcodes to HLS correctly either way, but re-encode first if you want a
smaller file and a predictable result:

```bash
ffmpeg -i input.mov -c:v libx264 -crf 21 -preset slow -c:a aac -b:a 160k \
       -pix_fmt yuv420p -movflags +faststart output.mp4
```

`-pix_fmt yuv420p` and `-movflags +faststart` are the two that matter: without the first, older
hardware decodes the H.264 in software or not at all; without the second the browser cannot start
playing until the whole file has arrived. Shutter Encoder and HandBrake do the same thing with a
graphical interface if you would rather not use a command line.

## Known limitations

- **Bunny is configured locally but not proven on the production host.** `.env.local` selects
  `VIDEO_PROVIDER=bunny` and contains credentials; Vercel has its own environment and still needs
  those values set there, followed by a real upload, webhook and playback check. `apps/web/src/lib/video.ts`,
  `apps/web/src/lib/video.server.ts` and `apps/mobile/lib/video.ts` are the only modules allowed to
  name an implementation.
- **The seeded key art is generated, not photographic.** `pnpm seed:artwork` draws a typographic
  title card per film rather than leaving the buckets empty (§9 item 8). Real posters go in
  through the admin film form's uploader, which overwrites them.
- **Rate limiting is best-effort against volume, not identity.** An anonymous caller is bucketed by
  the leftmost `x-forwarded-for` entry, which a client talking to PostgREST directly can set to
  anything. The limits are sized to stop a loop, not to prove who is asking; real per-identity
  enforcement belongs at the edge (§9 item 5).
- **iOS is unverified.** The mobile app is verified on an Android emulator; this repository has
  been developed on Windows, where iOS cannot be built or run.
