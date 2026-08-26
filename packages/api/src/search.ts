/**
 * Turns whatever a viewer typed into a `to_tsquery` string.
 *
 * The catalogue already has a `search_vector` generated column with a GIN index (Phase 1), so
 * search runs against full text rather than the naive `ILIKE` the Phase 3 brief sketched — see
 * the deviation note in docs/PLAN.md. Weighting comes from the column: title A, director and
 * cast B, synopsis C.
 *
 * The last term gets a `:*` prefix match so search-as-you-type finds "The Last Tram" from
 * "tra". Everything that is not a word character is dropped rather than escaped: `to_tsquery`
 * takes an operator language, and letting user input reach it unfiltered is a syntax error at
 * best.
 */
import { ApiError } from "./errors";
import type { MovieNightClient } from "./supabase";

export function buildTsQuery(input: string): string | null {
  const terms = input
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 0);

  if (terms.length === 0) return null;

  return terms.map((term, index) => (index === terms.length - 1 ? `${term}:*` : term)).join(" & ");
}

/**
 * How many matches one search can page through.
 *
 * The database ranks before it truncates, so this takes the best `SEARCH_ID_LIMIT` results
 * rather than an arbitrary slice — but it does mean a query matching more than this cannot be
 * paged to its end. At catalogue scale that is unreachable; the cap exists so a one-character
 * query cannot ask the server for every id it owns.
 */
export const SEARCH_ID_LIMIT = 500;

/**
 * The film ids matching a query, best match first.
 *
 * This is an RPC rather than a `textSearch` filter on the list query, and the reason is rate
 * limiting: PostgREST runs a GET inside a read-only transaction, so a counter cannot be written
 * from inside one, and a search nobody can meter is the cheapest way to make a database work
 * hard. A POSTed RPC can meter itself — `search_film_ids` calls `enforce_rate_limit` before it
 * touches the index, and a caller over the limit gets `ApiError { code: "rate_limited" }`.
 *
 * The function is `SECURITY INVOKER`, so RLS still decides which ids come back: an anonymous
 * search can no more reach a draft film than an anonymous list can.
 *
 * Returns `null` — not `[]` — when the input holds no searchable term at all, because "the
 * viewer typed `!!!`" and "nothing matched" are different answers: the first leaves the list
 * unfiltered, the second empties it.
 */
export async function searchFilmIds(
  supabase: MovieNightClient,
  query: string,
  limit = SEARCH_ID_LIMIT,
): Promise<string[] | null> {
  const tsQuery = buildTsQuery(query);
  if (tsQuery === null) return null;

  const result = await supabase.rpc("search_film_ids", { p_query: tsQuery, p_limit: limit });
  if (result.error !== null) throw ApiError.fromPostgrest(result.error, "searchFilmIds");

  // `returns uuid[]` arrives as a JSON array. An empty match set is `[]`, never null, but a
  // fixture or a future Postgres could disagree and "no matches" must not read as a failure.
  return Array.isArray(result.data) ? (result.data as string[]) : [];
}
