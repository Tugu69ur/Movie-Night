import { z } from "zod";
import { timestampSchema, uuidSchema } from "./common";
import { filmSummarySchema } from "./film";

/** A `public.watch_progress` row. Primary key is `(user_id, film_id)`, so writes are upserts. */
export const watchProgressRowSchema = z.object({
  user_id: uuidSchema,
  film_id: uuidSchema,
  position_seconds: z.number().int().nonnegative(),
  completed: z.boolean(),
  updated_at: timestampSchema,
});

export const watchProgressSchema = watchProgressRowSchema;

/** What the player sends. `completed` is decided by the caller, not inferred from the position. */
export const watchProgressInputSchema = z.object({
  film_id: uuidSchema,
  position_seconds: z.number().int().nonnegative(),
  completed: z.boolean().default(false),
});

/** One row of the "continue watching" rail: the progress plus enough film to draw a card. */
export const continueWatchingItemSchema = z.object({
  film: filmSummarySchema,
  position_seconds: z.number().int().nonnegative(),
  completed: z.boolean(),
  updated_at: timestampSchema,
});

export type WatchProgressRow = z.infer<typeof watchProgressRowSchema>;
export type WatchProgress = z.infer<typeof watchProgressSchema>;
export type WatchProgressInput = z.input<typeof watchProgressInputSchema>;
export type ContinueWatchingItem = z.infer<typeof continueWatchingItemSchema>;
