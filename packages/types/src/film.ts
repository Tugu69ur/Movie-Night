import { z } from "zod";
import { slugSchema, storagePathSchema, timestampSchema, uuidSchema } from "./common";
import {
  accessLevelSchema,
  filmSortSchema,
  filmStatusSchema,
  videoProviderSchema,
  videoStatusSchema,
} from "./enums";
import { categorySchema } from "./category";

/**
 * The list-card shape. Deliberately narrower than the full row: a category page renders 24 of
 * these and has no use for synopses, cast arrays or provider asset ids.
 *
 * `search_vector` is never selected anywhere — it is a `tsvector`, it is large, and it is a
 * query input rather than a display value.
 */
export const filmSummaryRowSchema = z.object({
  id: uuidSchema,
  slug: slugSchema,
  title: z.string(),
  poster_path: storagePathSchema.nullable(),
  runtime_seconds: z.number().int().positive().nullable(),
  release_year: z.number().int().nullable(),
  view_count: z.number().int().nonnegative(),
  is_featured: z.boolean(),
  status: filmStatusSchema,
  access_level: accessLevelSchema,
  published_at: timestampSchema.nullable(),
  /** These three values are either all null (a standalone film) or describe one episode. */
  series_title: z.string().nullable(),
  series_slug: slugSchema.nullable(),
  episode_number: z.number().int().positive().nullable(),
  /** Present for video-backed cards so they can fall back to the provider's thumbnail. */
  video_provider: videoProviderSchema.optional(),
  playback_id: z.string().nullable().optional(),
  video_status: videoStatusSchema.optional(),
});

export const filmSummarySchema = filmSummaryRowSchema.extend({
  poster_url: z.url().nullable(),
});

/** Everything the detail page and the admin form need. A superset of the summary row. */
export const filmDetailRowSchema = filmSummaryRowSchema.extend({
  /** Database-maintained public total; individual favorite rows remain private to their owner. */
  favorite_count: z.number().int().nonnegative(),
  synopsis: z.string().nullable(),
  director: z.string().nullable(),
  cast_members: z.array(z.string()),
  language: z.string().nullable(),
  backdrop_path: storagePathSchema.nullable(),
  video_provider: videoProviderSchema,
  video_asset_id: z.string().nullable(),
  playback_id: z.string().nullable(),
  trailer_asset_id: z.string().nullable(),
  trailer_playback_id: z.string().nullable(),
  video_status: videoStatusSchema,
  created_by: uuidSchema.nullable(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

export const filmDetailSchema = filmDetailRowSchema.extend({
  poster_url: z.url().nullable(),
  backdrop_url: z.url().nullable(),
  /** The active categories this film belongs to, in curated order. Chips on the detail page. */
  categories: z.array(categorySchema),
});

/**
 * Admin create payload. `view_count`, `published_at`, `search_vector` and the timestamps are all
 * database-owned and therefore absent: a client that could write `view_count` is a vandalism
 * vector (docs/PLAN.md §5).
 */
const filmFields = z.object({
  title: z.string().trim().min(1).max(200),
  slug: slugSchema,
  synopsis: z.string().trim().max(4000).nullable().default(null),
  runtime_seconds: z.number().int().positive().nullable().default(null),
  release_year: z.number().int().min(1888).max(2100).nullable().default(null),
  director: z.string().trim().max(120).nullable().default(null),
  cast_members: z.array(z.string().trim().min(1)).default([]),
  language: z.string().trim().max(20).nullable().default(null),
  series_title: z.string().trim().min(1).max(200).nullable().default(null),
  series_slug: slugSchema.nullable().default(null),
  episode_number: z.number().int().positive().nullable().default(null),
  poster_path: storagePathSchema.nullable().default(null),
  backdrop_path: storagePathSchema.nullable().default(null),
  video_provider: videoProviderSchema.default("stub"),
  video_asset_id: z.string().nullable().default(null),
  playback_id: z.string().nullable().default(null),
  trailer_asset_id: z.string().nullable().default(null),
  trailer_playback_id: z.string().nullable().default(null),
  video_status: videoStatusSchema.default("processing"),
  status: filmStatusSchema.default("draft"),
  access_level: accessLevelSchema.default("free"),
  is_featured: z.boolean().default(false),
});

function validateEpisodeGroup(
  value: {
    series_title?: string | null;
    series_slug?: string | null;
    episode_number?: number | null;
  },
  context: z.RefinementCtx,
) {
  const fields = [value.series_title, value.series_slug, value.episode_number];
  const present = fields.filter((field) => field !== null && field !== undefined).length;
  if (present === 0 || present === 3) return;

  context.addIssue({
    code: z.ZodIssueCode.custom,
    path: ["series_title"],
    message: "Series name, series slug and episode number must be filled in together.",
  });
}

export const filmInputSchema = filmFields.superRefine(validateEpisodeGroup);
export const filmUpdateSchema = filmFields.partial().superRefine(validateEpisodeGroup);

/**
 * Query parameters for `listFilms`. Offset pagination throughout, justified in docs/PLAN.md §8.4;
 * every sort appends `id` as a tiebreaker so page 2 cannot repeat or skip a row from page 1.
 */
export const filmQuerySchema = z.object({
  categorySlug: slugSchema.optional(),
  sort: filmSortSchema.default("newest"),
  search: z.string().trim().max(200).optional(),
  status: filmStatusSchema.optional(),
  featuredOnly: z.boolean().optional(),
  groupSeries: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(24),
});

export type FilmSummaryRow = z.infer<typeof filmSummaryRowSchema>;
export type FilmSummary = z.infer<typeof filmSummarySchema>;
export type FilmDetailRow = z.infer<typeof filmDetailRowSchema>;
export type FilmDetail = z.infer<typeof filmDetailSchema>;
export type FilmInput = z.input<typeof filmInputSchema>;
export type FilmUpdate = z.infer<typeof filmUpdateSchema>;
export type FilmQuery = z.input<typeof filmQuerySchema>;
export type ResolvedFilmQuery = z.infer<typeof filmQuerySchema>;
