"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientEnv } from "@/lib/env";

/**
 * The browser client, memoised for the life of the tab.
 *
 * One instance matters: each client owns an auth-refresh timer and a broadcast channel, and a
 * second one races the first for the refresh token.
 */
let client: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (client === null) {
    const env = clientEnv();
    client = createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
  }
  return client;
}
