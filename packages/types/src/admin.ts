import { z } from "zod";
import { categorySchema } from "./category";
import { timestampSchema } from "./common";
import { filmSummarySchema } from "./film";

/**
 * The admin dashboard's numbers.
 *
 * Assembled in `packages/api` from several counted queries rather than read from a view: each
 * count is a `head` request that transfers no rows, and a view would need a migration every time
 * the dashboard learns a new number.
 */
export const adminStatsSchema = z.object({
  filmsTotal: z.number().int().nonnegative(),
  filmsPublished: z.number().int().nonnegative(),
  filmsDraft: z.number().int().nonnegative(),
  categoriesTotal: z.number().int().nonnegative(),
  /** Top 5 by `view_count`. */
  topByViews: z.array(filmSummarySchema),
  /** Newest rows by `created_at` — "recent uploads" on the dashboard. */
  recentlyAdded: z.array(filmSummarySchema),
});

export type AdminStats = z.infer<typeof adminStatsSchema>;

/** Aggregated viewing analytics returned by the admin only dashboard RPC. */
export const adminDashboardAnalyticsSchema = z.object({
  views: z.number().int().nonnegative(),
  uniqueViewers: z.number().int().nonnegative(),
  watchSeconds: z.number().int().nonnegative(),
  members: z.number().int().nonnegative(),
  activeMembers: z.number().int().nonnegative(),
  newMembers: z.number().int().nonnegative(),
  videoProcessing: z.number().int().nonnegative(),
  videoErrored: z.number().int().nonnegative(),
  viewsByDay: z.array(z.object({ day: z.string(), views: z.number().int().nonnegative() })),
  topFilms: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string(),
      views: z.number().int().nonnegative(),
      watchSeconds: z.number().int().nonnegative(),
    }),
  ),
});

export type AdminDashboardAnalytics = z.infer<typeof adminDashboardAnalyticsSchema>;

/**
 * One row of the admin films table.
 *
 * The viewer's summary shape plus the two things only the desk needs: when the row last changed,
 * and which categories it is filed under. Both are attached by `listAdminFilms` after the page
 * is fetched rather than embedded in the select — an embedded join would change the shape every
 * viewer query returns for the sake of one screen.
 */
export const adminFilmRowSchema = filmSummarySchema.extend({
  updated_at: timestampSchema,
  categories: z.array(categorySchema),
});

export type AdminFilmRow = z.infer<typeof adminFilmRowSchema>;
