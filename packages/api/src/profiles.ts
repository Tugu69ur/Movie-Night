import { profileRowSchema, type Profile, type Role } from "@movienight/types";
import { parseOrThrow } from "./parse";
import { unwrapMaybe, type MovieNightClient } from "./supabase";

const PROFILE_COLUMNS = ["id", "display_name", "avatar_path", "role", "created_at"].join(",");

/**
 * One profile, or `null`.
 *
 * RLS decides what "or null" means here: `profiles_read_own` lets a user read their own row and
 * `profiles_read_all_admin` lets an admin read everyone's, so a non-admin asking about someone
 * else gets an empty result rather than an error. That is the behaviour the admin guard wants —
 * "not visible" and "not an admin" should look the same to the caller.
 *
 * `avatar_url` is always null: `avatar_path` has a column but no bucket yet (docs/PLAN.md §5
 * lists `posters` and `backdrops` only), so there is nothing to derive a URL from. When an
 * avatars bucket lands, this is the one place that changes.
 */
export async function getProfile(
  supabase: MovieNightClient,
  userId: string,
): Promise<Profile | null> {
  const context = `getProfile(${userId})`;
  const result = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  if (row === null) return null;
  return { ...parseOrThrow(profileRowSchema, row, context), avatar_url: null };
}

/**
 * The caller's role, as the database sees it.
 *
 * This is a read for rendering decisions — which nav to draw, whether to redirect. It is never
 * the thing that protects a write: `is_admin()` inside an RLS policy is, and it runs whether or
 * not anyone consulted this function (CLAUDE.md — hiding UI is never the guard).
 */
export async function getRole(supabase: MovieNightClient, userId: string): Promise<Role | null> {
  const profile = await getProfile(supabase, userId);
  return profile === null ? null : profile.role;
}
