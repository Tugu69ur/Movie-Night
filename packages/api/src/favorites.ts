import {
  favoriteItemSchema,
  favoriteToggleResultSchema,
  filmSummaryRowSchema,
  paginated,
  rangeFor,
  type FavoriteItem,
  type FavoriteToggleResult,
  type Paginated,
} from "@movienight/types";
import { parseListOrThrow, parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { unwrapList, unwrapMaybe, unwrapVoid, type MovieNightClient } from "./supabase";
import { FILM_SUMMARY_COLUMNS } from "./films";

/** A page of this user's favorites, most recently added first. */
export async function listFavorites(
  supabase: MovieNightClient,
  userId: string,
  page = 1,
  pageSize = 24,
): Promise<Paginated<FavoriteItem>> {
  const context = "listFavorites";
  const { from, to } = rangeFor(page, pageSize);

  const result = await supabase
    .from("favorites")
    .select("film_id,created_at", { count: "exact" })
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("film_id", { ascending: true })
    .range(from, to);

  const { rows, count } = unwrapList(result, context);
  const joins = rows as Array<{ film_id: string; created_at: string }>;
  if (joins.length === 0) return paginated<FavoriteItem>([], page, pageSize, count);

  const films = await supabase
    .from("films")
    .select(FILM_SUMMARY_COLUMNS)
    .in(
      "id",
      joins.map((row) => row.film_id),
    );

  const { rows: filmRows } = unwrapList(films, `${context} films`);
  const byId = new Map(
    parseListOrThrow(filmSummaryRowSchema, filmRows, context).map((film) => [
      film.id,
      { ...film, poster_url: publicUrl(supabase, "posters", film.poster_path) },
    ]),
  );

  // A favorited film that has since been unpublished is invisible to this caller, so it is
  // dropped rather than rendered as a gap. `count` still reflects the join rows, which is the
  // honest answer to "how many have you favorited".
  const items = joins.flatMap((row) => {
    const film = byId.get(row.film_id);
    return film === undefined
      ? []
      : [parseOrThrow(favoriteItemSchema, { film, created_at: row.created_at }, context)];
  });

  return paginated(items, page, pageSize, count);
}

/** Whether this user has favorited one film. Cheap enough to call from a detail page. */
export async function isFavorited(
  supabase: MovieNightClient,
  userId: string,
  filmId: string,
): Promise<boolean> {
  const context = `isFavorited(${filmId})`;
  const result = await supabase
    .from("favorites")
    .select("film_id")
    .eq("user_id", userId)
    .eq("film_id", filmId)
    .maybeSingle();

  return unwrapMaybe(result, context) !== null;
}

/**
 * Adds or removes a favorite and reports which way it went.
 *
 * Returning the resulting state means the caller never has to re-read to know what the button
 * should now say. Two round-trips rather than one upsert-or-delete RPC: the table is tiny, the
 * operation is user-initiated, and a dedicated RPC would be schema surface for no real gain.
 */
export async function toggleFavorite(
  supabase: MovieNightClient,
  userId: string,
  filmId: string,
): Promise<FavoriteToggleResult> {
  const context = `toggleFavorite(${filmId})`;
  const favorited = await isFavorited(supabase, userId, filmId);

  if (favorited) {
    const result = await supabase
      .from("favorites")
      .delete()
      .eq("user_id", userId)
      .eq("film_id", filmId);
    unwrapVoid(result, context);
  } else {
    const result = await supabase.from("favorites").insert({ user_id: userId, film_id: filmId });
    unwrapVoid(result, context);
  }

  return parseOrThrow(
    favoriteToggleResultSchema,
    { film_id: filmId, favorited: !favorited },
    context,
  );
}
