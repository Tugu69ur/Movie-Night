import "server-only";

import { redirect } from "next/navigation";
import { createApiClient, type ApiClient } from "@movienight/api";
import { createSupabaseServerClient } from "./supabase/server";
import { routes } from "./routes";
import type { Viewer } from "@movienight/types";

export interface AdminContext {
  api: ApiClient;
  viewer: Viewer;
}

/**
 * The admin gate, on the server, before anything renders.
 *
 * Two things have to be true and neither is negotiable from the browser: the caller is signed in
 * according to `getUser()` (checked against the auth server, not decoded from a cookie), and
 * their `profiles.role` is `admin`. A non-admin is redirected to `/` — the brief's acceptance
 * criterion — rather than shown a 403, because "there is an admin panel and you may not have it"
 * is information a viewer has no need for.
 *
 * This is not what protects the data. `is_admin()` inside every RLS policy is, and it holds even
 * for someone calling PostgREST directly with the anon key and no browser at all. This guard
 * exists so an admin-only page never renders its shell to a viewer (CLAUDE.md rule 8's sibling:
 * hiding UI is never the guard, but the guard should also hide the UI).
 */
export async function requireAdmin(): Promise<AdminContext> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error !== null || data.user === null) redirect(routes.login("/admin"));

  const api = createApiClient(supabase);
  const role = await api.getRole(data.user.id);
  if (role !== "admin") redirect(routes.home());

  return { api, viewer: { id: data.user.id, email: data.user.email ?? null } };
}
