import type { Bucket } from "@movienight/types";
import { ApiError } from "./errors";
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

/** What an image has to be to reach a bucket. Enforced again by bucket policy server-side. */
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface UploadedImage {
  path: string;
  url: string | null;
}

/**
 * Puts one image in a bucket and hands back the path to store on the row.
 *
 * The path is the caller's to choose — `objectPathFor` builds the conventional one — because the
 * row is what remembers it, and a path this function invented would have to be guessed again to
 * replace the file later.
 *
 * `upsert` defaults to true: re-uploading a poster for the same film is a correction, not a
 * conflict, and a second object with a suffixed name would leave the first one orphaned in the
 * bucket forever.
 */
export async function uploadImage(
  supabase: MovieNightClient,
  bucket: Bucket,
  path: string,
  file: Blob,
  options: { upsert?: boolean } = {},
): Promise<UploadedImage> {
  const context = `uploadImage(${bucket}/${path})`;

  if (file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(
      "invalid_request",
      `${context}: ${String(file.size)} bytes exceeds the ${String(MAX_IMAGE_BYTES)} byte limit`,
    );
  }

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    upsert: options.upsert ?? true,
    contentType: file.type === "" ? undefined : file.type,
    cacheControl: "3600",
  });

  // Storage returns its own error type, not a PostgrestError, so `ApiError.fromPostgrest` does
  // not apply. A denied upload is an RLS decision like any other, hence `forbidden`.
  if (error !== null) {
    const denied = /(row-level security|unauthorized|forbidden)/i.test(error.message);
    throw new ApiError(
      denied ? "forbidden" : "query_failed",
      `${context}: ${error.message}`,
      error,
    );
  }

  return { path, url: publicUrl(supabase, bucket, path) };
}

/** Removes one object. A missing object is not an error — the intent was "make it not there". */
export async function removeImage(
  supabase: MovieNightClient,
  bucket: Bucket,
  path: string,
): Promise<void> {
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error !== null) {
    throw new ApiError("query_failed", `removeImage(${bucket}/${path}): ${error.message}`, error);
  }
}

/**
 * The conventional object path for a piece of artwork.
 *
 * Keyed by slug rather than by id so a human browsing the bucket can tell what they are looking
 * at, and prefixed by kind so category artwork sits under `categories/` in the `posters` bucket
 * as docs/PLAN.md §8.2 specifies.
 */
export function objectPathFor(
  kind: "films" | "categories",
  slug: string,
  fileName: string,
): string {
  const dot = fileName.lastIndexOf(".");
  const extension = dot === -1 ? "jpg" : fileName.slice(dot + 1).toLowerCase();
  const safe = extension.replace(/[^a-z0-9]/g, "") || "jpg";
  return `${kind}/${slug}.${safe}`;
}
