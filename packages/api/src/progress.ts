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
 * What counts as "mid-film" for the continue-watching rail (docs/PLAN.md §6, Phase 6).
 *
 * Exported because both apps draw a progress bar from the same ratio, and a rail that hides a
 * film at 95% while the card still shows it at 94% would be its own small mystery.
 */
export const CONTINUE_WATCHING_MIN_RATIO = 0.05;
export const CONTINUE_WATCHING_MAX_RATIO = 0.95;

/** How far through a film a progress row is, or `null` when the runtime is unknown. */
export function watchedRatio(item: {
  position_seconds: number;
  film: { runtime_seconds: number | null };
}): number | null {
  const runtime = item.film.runtime_seconds;
  if (runtime === null || runtime <= 0) return null;
  return item.position_seconds / runtime;
}

/**
 * Whether a row belongs on the rail.
 *
 * A film with no runtime has no ratio to judge, and is kept: dropping it would lose a real
 * half-watched film over missing metadata.
 */
export function inProgress(item: {
  completed: boolean;
  position_seconds: number;
  film: { runtime_seconds: number | null };
}): boolean {
  if (item.completed) return false;
  const ratio = watchedRatio(item);
  if (ratio === null) return item.position_seconds > 0;
  return ratio >= CONTINUE_WATCHING_MIN_RATIO && ratio <= CONTINUE_WATCHING_MAX_RATIO;
}

/**
 * Turns progress rows into items, dropping any whose film the caller cannot see.
 *
 * Shared by the rail and the history because they are the same two queries with a different
 * filter — and because a row whose film has since been unpublished must vanish from both. The
 * second query is RLS-filtered, so that happens by construction rather than by remembering to
 * check.
 */
async function hydrateProgress(
  supabase: MovieNightClient,
  rows: unknown[],
  context: string,
): Promise<ContinueWatchingItem[]> {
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

/**
 * The "continue watching" rail.
 *
 * `userId` is passed in rather than read from the client's session: this package never touches
 * auth, so a server component can fetch one user's rail without a session round-trip, and RLS
 * still rejects the query if that id is not the caller's.
 *
 * Only genuinely mid-film rows qualify: past `CONTINUE_WATCHING_MIN_RATIO` so a film someone
 * opened and abandoned in the first seconds does not colonise the rail, and below
 * `CONTINUE_WATCHING_MAX_RATIO` so one they have effectively finished drops off it. Films with
 * no known runtime are kept — there is no ratio to judge them by, and hiding them would lose the
 * row entirely.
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
    // Over-fetch: the ratio bounds below discard rows, and trimming after that keeps a rail of
    // `limit` items rather than however many survived.
    .limit(limit * 3);

  const { rows } = unwrapList(progress, context);
  const items = await hydrateProgress(supabase, rows, context);

  return items.filter((item) => inProgress(item)).slice(0, limit);
}

/**
 * Everything this user has watched, finished films included.
 *
 * Distinct from the rail on purpose: the rail answers "what should I resume", the history
 * answers "what have I seen". Same shape, because a history entry needs exactly the film,
 * position and completion the rail needs.
 */
export async function getWatchHistory(
  supabase: MovieNightClient,
  userId: string,
  limit = 24,
): Promise<ContinueWatchingItem[]> {
  const context = "getWatchHistory";
  const progress = await supabase
    .from("watch_progress")
    .select(PROGRESS_COLUMNS)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .order("film_id", { ascending: true })
    .limit(limit);

  const { rows } = unwrapList(progress, context);
  return hydrateProgress(supabase, rows, context);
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
