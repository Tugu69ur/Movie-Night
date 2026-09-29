/**
 * The single source of truth for every closed set of values in the product.
 *
 * The database stores these as `text` + `CHECK` rather than Postgres `ENUM` types (see
 * docs/PLAN.md §5). That buys migration freedom at the cost of two lists that can drift, so
 * `enums.test.ts` reads the migration SQL and asserts these members equal the CHECK lists.
 */
import { z } from "zod";

export const roleSchema = z.enum(["viewer", "admin"]);
export const filmStatusSchema = z.enum(["draft", "published"]);
export const videoStatusSchema = z.enum(["processing", "ready", "errored"]);
export const videoProviderSchema = z.enum(["stub", "bunny"]);
export const accessLevelSchema = z.enum(["free", "members", "paid"]);

/**
 * `curated` orders by `film_categories.position`, which only exists inside a category — asking
 * for it without one is a programming error, and `listFilms` rejects it as such.
 */
export const filmSortSchema = z.enum(["newest", "oldest", "title_asc", "most_viewed", "curated"]);

export type Role = z.infer<typeof roleSchema>;
export type FilmStatus = z.infer<typeof filmStatusSchema>;
export type VideoStatus = z.infer<typeof videoStatusSchema>;
export type VideoProvider = z.infer<typeof videoProviderSchema>;
export type AccessLevel = z.infer<typeof accessLevelSchema>;
export type FilmSort = z.infer<typeof filmSortSchema>;

/** Every sort the catalogue supports, in the order the UI offers them. */
export const FILM_SORTS = filmSortSchema.options;

/** Storage buckets. Category artwork lives under a `categories/` prefix in `posters` (§8.2). */
export const bucketSchema = z.enum(["posters", "backdrops"]);
export type Bucket = z.infer<typeof bucketSchema>;
