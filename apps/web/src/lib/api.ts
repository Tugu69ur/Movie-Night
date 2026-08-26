import "server-only";

import { createApiClient, type ApiClient } from "@movienight/api";
import { createSupabaseServerClient } from "./supabase/server";
import type { Viewer } from "@movienight/types";

/** The bound data client for one server render. */
export async function getServerApi(): Promise<ApiClient> {
  return createApiClient(await createSupabaseServerClient());
}

/**
 * The signed-in viewer, or `null`.
 *
 * `getUser()` rather than `getSession()`: a session is decoded from a cookie the browser
 * controls, while `getUser()` is checked against the auth server. Anything that decides what a
 * page renders has to use the one that cannot be forged.
 */
export async function getViewer(): Promise<Viewer | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error !== null || data.user === null) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}

/**
 * The api client and the viewer together, for pages that need both. Building them separately
 * would parse the same request cookies twice and ask the auth server twice.
 */
export async function getServerContext(): Promise<{ api: ApiClient; viewer: Viewer | null }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const viewer: Viewer | null =
    error !== null || data.user === null
      ? null
      : { id: data.user.id, email: data.user.email ?? null };

  return { api: createApiClient(supabase), viewer };
}
