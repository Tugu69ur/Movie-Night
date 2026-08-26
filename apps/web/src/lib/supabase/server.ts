import "server-only";

import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientEnv } from "@/lib/env";

/**
 * The viewer's address, forwarded to Supabase so the database can tell them apart.
 *
 * `public.rate_limit_actor()` buckets an anonymous caller by the leftmost `x-forwarded-for`
 * entry. Search is server-rendered here, so without this every anonymous visitor would arrive
 * at PostgREST wearing this server's address and share one bucket — the first busy minute would
 * rate-limit the whole site. Forwarding the header restores per-visitor accounting.
 *
 * It is not a security control. A client calling PostgREST directly sends whatever header it
 * likes, which is why the limits are sized to stop a loop rather than to prove an identity, and
 * why nothing but rate limiting reads this (docs/PLAN.md §9 item 5).
 */
async function forwardedFor(): Promise<Record<string, string>> {
  try {
    const store = await headers();
    const value = store.get("x-forwarded-for") ?? store.get("x-real-ip");
    return value === null || value === "" ? {} : { "x-forwarded-for": value };
  } catch {
    // No request scope — a build-time render. There is no visitor to attribute.
    return {};
  }
}

/**
 * A cookie-backed Supabase client for Server Components, route handlers and Server Actions.
 *
 * Built fresh per request — never module-scoped — because it carries one caller's session.
 * The anon key is the only credential involved: RLS is what protects the data (CLAUDE.md rule 5).
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  // Cookies first: reading them is what marks the render dynamic. Validating the environment
  // ahead of that would throw during `next build`'s prerender attempt on a machine with no
  // `.env.local` — CI builds without a database, and every catalogue page is dynamic anyway.
  const store = await cookies();
  const env = clientEnv();
  const global = { headers: await forwardedFor() };

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    global,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) {
            store.set(name, value, options);
          }
        } catch {
          // A Server Component cannot write cookies. Middleware refreshes the session on every
          // request, so a refresh that lands here has already been persisted there — swallowing
          // it is correct, and throwing would break every page for a signed-in viewer.
        }
      },
    },
  });
}
