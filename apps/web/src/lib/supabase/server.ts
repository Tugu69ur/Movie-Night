import "server-only";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientEnv } from "@/lib/env";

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

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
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
