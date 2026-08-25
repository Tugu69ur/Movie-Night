import { clientEnvSchema, type ClientEnv } from "@movienight/types";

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
