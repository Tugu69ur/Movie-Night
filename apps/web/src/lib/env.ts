import {
  clientEnvSchema,
  serverEnvSchema,
  type ClientEnv,
  type ServerEnv,
} from "@movienight/types";

/**
 * The browser-safe half of the environment, validated once and cached.
 *
 * Resolution is deliberately lazy. Parsing at module scope would make `next build` fail on a
 * machine that has no `.env.local` — including CI, which builds without a database — even though
 * every catalogue page is dynamic and never touches Supabase at build time.
 *
 * `NEXT_PUBLIC_*` names are spelled out rather than looked up dynamically because Next inlines
 * these at build time by static substitution; `process.env[name]` would inline nothing.
 */
let cached: ClientEnv | null = null;

export function clientEnv(): ClientEnv {
  if (cached !== null) return cached;

  const parsed = clientEnvSchema.safeParse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // `NEXT_PUBLIC_`-prefixed, not just because it is public but because that prefix is the only
    // thing Next will inline into a Client Component. A plain `BUNNY_CDN_BASE_URL` is not
    // substituted there and reads as `undefined` in the browser even though the server sees it.
    bunnyCdnBaseUrl: process.env.NEXT_PUBLIC_BUNNY_CDN_BASE_URL,
  });

  if (!parsed.success) {
    throw new Error(
      "Supabase environment missing or invalid. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY — see apps/web/.env.example, or run `pnpm dev:fixture` " +
        "for the no-Docker local stack.",
    );
  }

  cached = parsed.data;
  return cached;
}

/**
 * The server-only half: the service role key and the video provider's credentials.
 *
 * Lazy and cached for the same reason as `clientEnv`, and the *second* reason matters more here —
 * a `next build` prerender must not need a Bunny account. Only the `/api/video` route handlers
 * ever call it, and they are dynamic, so nothing is read at build time.
 *
 * A missing variable is not a thrown error here. The whole `videoProvider` block is optional by
 * design: a deployment on the stub provider validates without ever naming a Bunny key, and the
 * caller decides whether a particular field is mandatory for what it is about to do.
 */
let cachedServer: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cachedServer !== null) return cachedServer;

  const parsed = serverEnvSchema.safeParse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    videoProvider: process.env.VIDEO_PROVIDER,
    bunnyApiKey: process.env.BUNNY_API_KEY,
    bunnyReadOnlyKey: process.env.BUNNY_READ_ONLY_KEY,
    bunnyLibraryId: process.env.BUNNY_LIBRARY_ID,
    // Read from both names so an existing `.env.local` keeps working. The public one is what the
    // browser gets; the server is happy with either, and Next inlines only the `NEXT_PUBLIC_` form.
    bunnyCdnBaseUrl: process.env.NEXT_PUBLIC_BUNNY_CDN_BASE_URL ?? process.env.BUNNY_CDN_BASE_URL,
  });

  if (!parsed.success) {
    throw new Error(
      "Server environment missing or invalid. Set SUPABASE_SERVICE_ROLE_KEY, and for Bunny set " +
        "VIDEO_PROVIDER=bunny with BUNNY_API_KEY, BUNNY_LIBRARY_ID and BUNNY_READ_ONLY_KEY — see " +
        "apps/web/.env.example.",
    );
  }

  cachedServer = parsed.data;
  return cachedServer;
}

/** True when the app is pointed at a local stack rather than a hosted Supabase project. */
export function isLocalSupabase(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
  } catch {
    return false;
  }
}

/**
 * Whether the environment is present at all, without throwing.
 *
 * The site chrome uses this to render its signed-out state on a misconfigured deployment rather
 * than taking the whole layout down; pages still fail loudly through their error boundary,
 * which is where a missing database belongs.
 */
export function hasClientEnv(): boolean {
  return (
    typeof process.env.NEXT_PUBLIC_SUPABASE_URL === "string" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "" &&
    typeof process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "string" &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== ""
  );
}
