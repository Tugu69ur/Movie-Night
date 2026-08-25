import { filmViewInputSchema, type FilmViewInput } from "@movienight/types";
import { unwrapVoid, type MovieNightClient } from "./supabase";

/**
 * The minimum playback a session must accumulate before it counts as a view.
 *
 * The client is not trusted with this — `record_film_view()` will grow the same rule server-side
 * in Phase 6. It lives here so the player has one number to check before spending a round-trip.
 */
export const VIEW_THRESHOLD_SECONDS = 30;

/**
 * Records a view.
 *
 * There is deliberately no INSERT policy on `film_views`: this RPC is the only way in, and it
 * re-checks visibility server-side, so an anonymous caller cannot register a view against a
 * draft film. `films.view_count` is then maintained by a trigger — a client that could write the
 * counter directly would be a free vandalism vector.
 */
export async function recordFilmView(
  supabase: MovieNightClient,
  input: FilmViewInput,
): Promise<void> {
  const payload = filmViewInputSchema.parse(input);

  const result = await supabase.rpc("record_film_view", {
    p_film_id: payload.film_id,
    p_session_id: payload.session_id,
    p_watched_seconds: payload.watched_seconds,
  });

  unwrapVoid(result, "recordFilmView");
}

/** Whether this much playback earns a view. Kept next to the threshold so they cannot drift. */
export function qualifiesAsView(watchedSeconds: number): boolean {
  return watchedSeconds >= VIEW_THRESHOLD_SECONDS;
}
