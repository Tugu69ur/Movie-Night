import type { Bucket } from "@movienight/types";
import type { MovieNightClient } from "./supabase";

/**
 * Derives a public Storage URL from a stored object path.
 *
 * Rows store paths, never URLs (docs/PLAN.md §5), and the URL is built from the caller's own
 * client — so the project URL is never baked into a row and a project or CDN move costs nothing.
 */
export function publicUrl(
  supabase: MovieNightClient,
  bucket: Bucket,
  path: string | null,
): string | null {
  if (path === null || path === "") return null;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
