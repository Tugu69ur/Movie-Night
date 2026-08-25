import { z } from "zod";
import { timestampSchema, uuidSchema } from "./common";
import { filmSummarySchema } from "./film";

/** A `public.favorites` row. Private to its owner — admins included. */
export const favoriteRowSchema = z.object({
  user_id: uuidSchema,
  film_id: uuidSchema,
  created_at: timestampSchema,
});

export const favoriteSchema = favoriteRowSchema;

/** One row of the favorites list: the join row plus enough film to draw a card. */
export const favoriteItemSchema = z.object({
  film: filmSummarySchema,
  created_at: timestampSchema,
});

/** `toggleFavorite` reports which way it went, so the caller need not re-read to know. */
export const favoriteToggleResultSchema = z.object({
  film_id: uuidSchema,
  favorited: z.boolean(),
});

export type FavoriteRow = z.infer<typeof favoriteRowSchema>;
export type Favorite = z.infer<typeof favoriteSchema>;
export type FavoriteItem = z.infer<typeof favoriteItemSchema>;
export type FavoriteToggleResult = z.infer<typeof favoriteToggleResultSchema>;
