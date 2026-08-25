import {
  continueWatchingItemSchema,
  filmSummaryRowSchema,
  watchProgressInputSchema,
  watchProgressRowSchema,
  type ContinueWatchingItem,
  type WatchProgress,
  type WatchProgressInput,
} from "@movienight/types";
import { parseListOrThrow, parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { unwrap, unwrapList, unwrapMaybe, type MovieNightClient } from "./supabase";
import { FILM_SUMMARY_COLUMNS } from "./films";

const PROGRESS_COLUMNS = "user_id,film_id,position_seconds,completed,updated_at";

/**
 * The "continue watching" rail.
 *
 * `userId` is passed in rather than read from the client's session: this package never touches
 * auth, so a server component can fetch one user's rail without a session round-trip, and RLS
 * still rejects the query if that id is not the caller's.
 *
 * Films that have since been unpublished simply drop out — the second query is RLS-filtered, and
 * a row with no visible film is dropped rather than rendered as a hole in the rail.
 */
export async function getContinueWatching(
  supabase: MovieNightClient,
  userId: string,
  limit = 12,
): Promise<ContinueWatchingItem[]> {
  const context = "getContinueWatching";
  const progress = await supabase
    .from("watch_progress")
    .select(PROGRESS_COLUMNS)
    .eq("user_id", userId)
    .eq("completed", false)
    .order("updated_at", { ascending: false })
    .order("film_id", { ascending: true })
    .limit(limit);

  const { rows } = unwrapList(progress, context);
  const parsed = parseListOrThrow(watchProgressRowSchema, rows, context);
  if (parsed.length === 0) return [];

  const films = await supabase
    .from("films")
    .select(FILM_SUMMARY_COLUMNS)
    .in(
      "id",
      parsed.map((row) => row.film_id),
    );

  const { rows: filmRows } = unwrapList(films, `${context} films`);
  const byId = new Map(
    parseListOrThrow(filmSummaryRowSchema, filmRows, context).map((film) => [
      film.id,
      { ...film, poster_url: publicUrl(supabase, "posters", film.poster_path) },
    ]),
  );

  return parsed.flatMap((row) => {
    const film = byId.get(row.film_id);
    if (film === undefined) return [];
    return [
      parseOrThrow(
        continueWatchingItemSchema,
        {
          film,
          position_seconds: row.position_seconds,
          completed: row.completed,
          updated_at: row.updated_at,
        },
        context,
      ),
    ];
  });
}

/** Where this user left off in one film, or `null` if they have not started it. */
export async function getWatchProgress(
  supabase: MovieNightClient,
  userId: string,
  filmId: string,
): Promise<WatchProgress | null> {
  const context = `getWatchProgress(${filmId})`;
  const result = await supabase
    .from("watch_progress")
    .select(PROGRESS_COLUMNS)
    .eq("user_id", userId)
    .eq("film_id", filmId)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  return row === null ? null : parseOrThrow(watchProgressRowSchema, row, context);
}

/**
 * Records playback position. An upsert, because the primary key is `(user_id, film_id)` — the
 * player calls this every few seconds and must never accumulate rows.
 */
export async function saveWatchProgress(
  supabase: MovieNightClient,
  userId: string,
  input: WatchProgressInput,
): Promise<WatchProgress> {
  const context = "saveWatchProgress";
  const payload = watchProgressInputSchema.parse(input);

  const result = await supabase
    .from("watch_progress")
    .upsert({ ...payload, user_id: userId }, { onConflict: "user_id,film_id" })
    .select(PROGRESS_COLUMNS)
    .single();

  return parseOrThrow(watchProgressRowSchema, unwrap(result, context), context);
}
