/**
 * Primitives shared by every schema in this package.
 *
 * Defined once because the alternative is fourteen slightly different opinions about what a
 * timestamp looks like, and the first one to disagree with PostgREST fails at runtime.
 */
import { z } from "zod";

/** A Postgres `uuid` as PostgREST serialises it. */
export const uuidSchema = z.uuid();

/**
 * A Postgres `timestamptz` as PostgREST serialises it: ISO 8601 *with an offset*
 * (`2026-08-25T12:34:56.789+00:00`), not the `Z` form. `offset: true` is therefore load-bearing —
 * without it every timestamp in the catalogue fails to parse.
 */
export const timestampSchema = z.iso.datetime({ offset: true });

/** Lowercase, hyphenated, no leading or trailing hyphen. Mirrors what the admin form produces. */
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be lowercase words separated by single hyphens");

/** A Supabase Storage object path (`films/the-last-tram.jpg`), never a fully-qualified URL. */
export const storagePathSchema = z.string().min(1).max(400);

export type Uuid = z.infer<typeof uuidSchema>;
export type Timestamp = z.infer<typeof timestampSchema>;
export type Slug = z.infer<typeof slugSchema>;
