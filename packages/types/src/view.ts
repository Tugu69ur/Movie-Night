import { z } from "zod";
import { timestampSchema, uuidSchema } from "./common";

/**
 * A `public.film_views` row. Clients never insert directly — `record_film_view()` is the only
 * writable path, and `films.view_count` is maintained by a trigger from this table.
 */
export const filmViewRowSchema = z.object({
  id: uuidSchema,
  film_id: uuidSchema,
  user_id: uuidSchema.nullable(),
  session_id: z.string().nullable(),
  watched_seconds: z.number().int().nonnegative(),
  created_at: timestampSchema,
});

/**
 * What the player reports. A view counts once per session after 30 seconds of playback; the
 * threshold is enforced server-side in Phase 6, and this schema is the client half of it.
 */
export const filmViewInputSchema = z.object({
  film_id: uuidSchema,
  session_id: z.string().min(1).max(120),
  watched_seconds: z.number().int().nonnegative().default(0),
});

export type FilmViewRow = z.infer<typeof filmViewRowSchema>;
export type FilmViewInput = z.input<typeof filmViewInputSchema>;
