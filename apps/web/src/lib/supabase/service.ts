import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

/**
 * A Supabase client that bypasses RLS, for the handful of requests that have no session.
 *
 * Today that is exactly one: the video provider's webhook, which arrives from bunny.net with a
 * signature and no signed-in admin behind it. Every other write in the app goes through a cookie
 * session and the anon key, and stays subject to `is_admin()`.
 *
 * The key is never returned, forwarded or logged from this module — it is read, passed to the
 * client, and forgotten. If a second caller ever needs this, that is a design question, not a
 * second import.
 */
let cached: SupabaseClient | null = null;

export function createSupabaseServiceClient(): SupabaseClient {
  if (cached !== null) return cached;

  const env = serverEnv();
  if (env.supabaseServiceRoleKey === undefined || env.supabaseServiceRoleKey.length < 20) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  }

  cached = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    // No session to persist, and no cookie to read: this is a machine talking to a database.
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return cached;
}
