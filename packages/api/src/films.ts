import {
  categoryRowSchema,
  filmDetailRowSchema,
  filmQuerySchema,
  filmSummaryRowSchema,
  paginated,
  rangeFor,
  type Category,
  type FilmDetail,
  type FilmDetailRow,
  type FilmQuery,
  type FilmSort,
  type FilmStatus,
  type FilmSummary,
  type Paginated,
} from "@movienight/types";
import { ApiError } from "./errors";
import { parseListOrThrow, parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { searchFilmIds } from "./search";
import { unwrapList, unwrapMaybe, type MovieNightClient } from "./supabase";
import { CATEGORY_COLUMNS, getCategoryBySlug } from "./categories";

/**
 * Explicit column lists, never `select("*")`. `films.search_vector` is a large tsvector that no
 * screen renders, and shipping it to a phone with every card would waste the whole reason the
 * summary shape exists.
 */
const FILM_SUMMARY_COLUMNS = [
  "id",
  "slug",
  "title",
  "poster_path",
  "runtime_seconds",
  "release_year",
  "view_count",
  "is_featured",
  "status",
  "access_level",
  "published_at",
  "series_title",
  "series_slug",
  "episode_number",
  "video_provider",
  "playback_id",
  "video_status",
].join(",");

const FILM_DETAIL_COLUMNS = [
  FILM_SUMMARY_COLUMNS,
  "favorite_count",
  "synopsis",
  "director",
  "cast_members",
  "language",
  "backdrop_path",
  "video_asset_id",
  "trailer_asset_id",
  "trailer_playback_id",
  "created_by",
  "created_at",
  "updated_at",
].join(",");

/** The slice of the PostgREST builder the sort helper touches. Structural, so it stays honest. */
interface OrderableQuery {
  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }): OrderableQuery;
}

function toSummaries(supabase: MovieNightClient, rows: unknown[], context: string): FilmSummary[] {
  return parseListOrThrow(filmSummaryRowSchema, rows, context).map((row) => ({
    ...row,
    poster_url: publicUrl(supabase, "posters", row.poster_path),
  }));
}

/**
 * Applies a sort, with `id` always appended as a tiebreaker.
 *
 * Without it, two films published in the same second — or, under `most_viewed`, sharing a view
 * count — can swap places between page 1 and page 2, so one row is shown twice and another is
 * never shown at all. `curated` never reaches here: it orders by the join table, in `listFilms`.
 */
function applySort<TQuery extends OrderableQuery>(
  query: TQuery,
  sort: Exclude<FilmSort, "curated">,
): TQuery {
  switch (sort) {
    case "newest":
      return query
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("id", { ascending: true }) as TQuery;
    case "oldest":
      return query
        .order("published_at", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true }) as TQuery;
    case "title_asc":
      return query.order("title", { ascending: true }).order("id", { ascending: true }) as TQuery;
    case "most_viewed":
      return query
        .order("view_count", { ascending: false })
        .order("id", { ascending: true }) as TQuery;
  }
}

/**
 * A page of films.
 *
 * Offset pagination throughout (docs/PLAN.md §8.4). A category filter resolves the category's
 * film ids first and then filters `films` by id, rather than leaning on a PostgREST embedded
 * join: the id list is bounded by the size of one category, and the two-step form behaves
 * identically under every sort — including the curated one, which orders by a column on the join
 * table rather than on `films`.
 *
 * Nothing here filters by `status` unless asked. Visibility is RLS's job, funnelled through
 * `public.film_is_visible()`: an anonymous viewer already cannot see a draft, and an admin
 * client is meant to. Pass `status` when a screen wants a subset of what it may already see.
 */
export async function listFilms(
  supabase: MovieNightClient,
  query: FilmQuery = {},
): Promise<Paginated<FilmSummary>> {
  const { categorySlug, sort, search, status, featuredOnly, groupSeries, page, pageSize } =
    filmQuerySchema.parse(query);
  const context = "listFilms";

  if (sort === "curated" && categorySlug === undefined) {
    throw new ApiError(
      "invalid_request",
      "the curated sort orders by film_categories.position, which only exists inside a category",
    );
  }

  let categoryFilmIds: string[] | null = null;

  if (categorySlug !== undefined) {
    const category = await getCategoryBySlug(supabase, categorySlug);
    if (category === null) return paginated<FilmSummary>([], page, pageSize, 0);

    categoryFilmIds = await listCategoryFilmIds(supabase, category.id);
    if (categoryFilmIds.length === 0) return paginated<FilmSummary>([], page, pageSize, 0);
  }

  // Search resolves to a list of ids up front rather than to a filter on the list query, because
  // the rate limiter can only live on a POSTed RPC (see `searchFilmIds`). It reads like the
  // category step above for the same reason: both narrow the same `.in("id", …)`.
  const searchIds = search === undefined ? null : await searchFilmIds(supabase, search);
  if (searchIds !== null && searchIds.length === 0) {
    return paginated<FilmSummary>([], page, pageSize, 0);
  }

  if (sort === "curated") {
    // `categoryFilmIds` is populated here: a curated sort without a category threw above, and a
    // missing or empty category returned an empty page.
    return listCuratedPage(supabase, categoryFilmIds ?? [], {
      searchIds,
      status,
      featuredOnly,
      groupSeries,
      page,
      pageSize,
    });
  }

  const { from, to } = rangeFor(page, pageSize);
  let builder = supabase.from("films").select(FILM_SUMMARY_COLUMNS, { count: "exact" });

  if (categoryFilmIds !== null) builder = builder.in("id", categoryFilmIds);
  if (searchIds !== null) builder = builder.in("id", searchIds);
  if (status !== undefined) builder = builder.eq("status", status);
  if (featuredOnly === true) builder = builder.eq("is_featured", true);
  if (groupSeries) builder = builder.or("series_slug.is.null,episode_number.eq.1");

  const result = await applySort(builder, sort).range(from, to);
  const { rows, count } = unwrapList(result, context);
  return paginated(toSummaries(supabase, rows, context), page, pageSize, count);
}

/**
 * The curated page: the order lives in `film_categories.position`, so ids are paginated first
 * and rows fetched second. The intermediate "which of these ids survive the other filters" query
 * is what keeps `total` exact, and an exact total is why offset pagination won in the first place.
 */
async function listCuratedPage(
  supabase: MovieNightClient,
  orderedIds: string[],
  options: {
    /** Ids the search matched, or `null` when this page is not a search. */
    searchIds: string[] | null;
    status: FilmStatus | undefined;
    featuredOnly: boolean | undefined;
    groupSeries: boolean;
    page: number;
    pageSize: number;
  },
): Promise<Paginated<FilmSummary>> {
  const context = "listFilms(curated)";
  const { searchIds, status, featuredOnly, groupSeries, page, pageSize } = options;

  let survivors = orderedIds;

  if (status !== undefined || featuredOnly === true || searchIds !== null || groupSeries) {
    let builder = supabase.from("films").select("id").in("id", orderedIds);
    if (status !== undefined) builder = builder.eq("status", status);
    if (featuredOnly === true) builder = builder.eq("is_featured", true);
    if (searchIds !== null) builder = builder.in("id", searchIds);
    if (groupSeries) builder = builder.or("series_slug.is.null,episode_number.eq.1");

    const { rows } = unwrapList(await builder, `${context} filter`);
    const kept = new Set(rows.map((row) => (row as { id: string }).id));
    survivors = orderedIds.filter((id) => kept.has(id));
  }

  const { from } = rangeFor(page, pageSize);
  const pageIds = survivors.slice(from, from + pageSize);
  if (pageIds.length === 0) return paginated<FilmSummary>([], page, pageSize, survivors.length);

  const result = await supabase.from("films").select(FILM_SUMMARY_COLUMNS).in("id", pageIds);
  const { rows } = unwrapList(result, context);
  const byId = new Map(toSummaries(supabase, rows, context).map((film) => [film.id, film]));

  const items = pageIds.flatMap((id) => {
    const film = byId.get(id);
    return film === undefined ? [] : [film];
  });
  return paginated(items, page, pageSize, survivors.length);
}

/**
 * The film ids in a category, in curated order.
 *
 * RLS on `film_categories` already hides rows whose film is not visible, so no status filter
 * belongs here — that invisible-draft-through-an-active-category leak is exactly what the
 * Phase 1 proof covers.
 */
async function listCategoryFilmIds(
  supabase: MovieNightClient,
  categoryId: string,
): Promise<string[]> {
  const result = await supabase
    .from("film_categories")
    .select("film_id,position")
    .eq("category_id", categoryId)
    .order("position", { ascending: true })
    .order("film_id", { ascending: true });

  const { rows } = unwrapList(result, "listCategoryFilmIds");
  return rows.map((row) => (row as { film_id: string }).film_id);
}

/** The home page hero rail. Featured films, newest first. */
export async function getFeaturedFilms(
  supabase: MovieNightClient,
  limit = 5,
): Promise<FilmSummary[]> {
  const context = "getFeaturedFilms";
  const result = await supabase
    .from("films")
    .select(FILM_SUMMARY_COLUMNS)
    .eq("is_featured", true)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .limit(limit);

  const { rows } = unwrapList(result, context);
  return toSummaries(supabase, rows, context);
}

/** One film with everything the detail page draws, including its category chips. */
export async function getFilmBySlug(
  supabase: MovieNightClient,
  slug: string,
): Promise<FilmDetail | null> {
  const context = `getFilmBySlug(${slug})`;
  const result = await supabase
    .from("films")
    .select(FILM_DETAIL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  if (row === null) return null;
  return withDerived(supabase, parseOrThrow(filmDetailRowSchema, row, context), context);
}

/** One film by id: the admin form addresses rows by id, not by a slug it is about to change. */
export async function getFilmById(
  supabase: MovieNightClient,
  id: string,
): Promise<FilmDetail | null> {
  const context = `getFilmById(${id})`;
  const result = await supabase
    .from("films")
    .select(FILM_DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  if (row === null) return null;
  return withDerived(supabase, parseOrThrow(filmDetailRowSchema, row, context), context);
}

/**
 * All viewable episodes in a short drama, in the order a viewer should watch them.
 *
 * The series is deliberately derived from episode rows: one video is still one film row, so
 * existing video upload, entitlement and watch-progress code needs no special case.
 */
export async function getSeriesEpisodes(
  supabase: MovieNightClient,
  seriesSlug: string,
): Promise<FilmSummary[]> {
  const context = `getSeriesEpisodes(${seriesSlug})`;
  const result = await supabase
    .from("films")
    .select(FILM_SUMMARY_COLUMNS)
    .eq("series_slug", seriesSlug)
    .order("episode_number", { ascending: true })
    .order("id", { ascending: true });

  const { rows } = unwrapList(result, context);
  return toSummaries(supabase, rows, context);
}

async function withDerived(
  supabase: MovieNightClient,
  film: FilmDetailRow,
  context: string,
): Promise<FilmDetail> {
  return {
    ...film,
    poster_url: publicUrl(supabase, "posters", film.poster_path),
    backdrop_url: publicUrl(supabase, "backdrops", film.backdrop_path),
    categories: await listFilmCategories(supabase, film.id, context),
  };
}

/** The categories a film belongs to, ordered by its curated position within each. */
export async function listFilmCategories(
  supabase: MovieNightClient,
  filmId: string,
  context = "listFilmCategories",
): Promise<Category[]> {
  const joins = await supabase
    .from("film_categories")
    .select("category_id,position")
    .eq("film_id", filmId)
    .order("position", { ascending: true })
    .order("category_id", { ascending: true });

  const { rows } = unwrapList(joins, `${context} joins`);
  const ids = rows.map((row) => (row as { category_id: string }).category_id);
  if (ids.length === 0) return [];

  const result = await supabase.from("categories").select(CATEGORY_COLUMNS).in("id", ids);
  const { rows: categoryRows } = unwrapList(result, `${context} categories`);
  const parsed = parseListOrThrow(categoryRowSchema, categoryRows, context);
  const byId = new Map(parsed.map((category) => [category.id, category]));

  return ids.flatMap((id) => {
    const category = byId.get(id);
    return category === undefined
      ? []
      : [{ ...category, artwork_url: publicUrl(supabase, "posters", category.artwork_path) }];
  });
}

export { FILM_DETAIL_COLUMNS, FILM_SUMMARY_COLUMNS, toSummaries };

/**
 * Other films worth watching next: same categories, never this one.
 *
 * Two queries rather than a join, for the same reason `listAdminFilms` uses two — PostgREST's
 * embedded resources cannot express "films sharing any of these categories, ranked" without an
 * awkward filter, and two indexed lookups are cheaper to reason about than one clever one.
 *
 * Ranked by view count so the suggestion is the well-watched neighbour rather than whichever row
 * came back first, with the usual `id` tiebreaker so page order is stable (§8.4). RLS filters the
 * second query, so a draft never surfaces as a recommendation.
 */
export async function getRelatedFilms(
  supabase: MovieNightClient,
  filmId: string,
  limit = 6,
): Promise<FilmSummary[]> {
  const context = `getRelatedFilms(${filmId})`;

  const memberships = await supabase
    .from("film_categories")
    .select("category_id")
    .eq("film_id", filmId);

  const categoryIds = [
    ...new Set(
      unwrapList(memberships, `${context} categories`).rows.map(
        (row) => (row as { category_id: string }).category_id,
      ),
    ),
  ];

  // A film in no category has no neighbours. Falling back to "anything popular" would dress an
  // absence of information up as a recommendation.
  if (categoryIds.length === 0) return [];

  const siblings = await supabase
    .from("film_categories")
    .select("film_id")
    .in("category_id", categoryIds);

  const siblingIds = [
    ...new Set(
      unwrapList(siblings, `${context} siblings`).rows.map(
        (row) => (row as { film_id: string }).film_id,
      ),
    ),
  ].filter((id) => id !== filmId);

  if (siblingIds.length === 0) return [];

  const result = await supabase
    .from("films")
    .select(FILM_SUMMARY_COLUMNS)
    .in("id", siblingIds)
    .order("view_count", { ascending: false })
    .order("id", { ascending: true })
    .limit(limit);

  const { rows } = unwrapList(result, context);
  return toSummaries(supabase, rows, context);
}
