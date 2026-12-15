import {
  categoryInputSchema,
  categoryRowSchema,
  categoryUpdateSchema,
  adminDashboardAnalyticsSchema,
  filmDetailRowSchema,
  filmInputSchema,
  filmUpdateSchema,
  type AdminFilmRow,
  type AdminDashboardAnalytics,
  type AdminStats,
  type Category,
  type CategoryInput,
  type CategoryUpdate,
  type FilmDetail,
  type FilmInput,
  type FilmQuery,
  type FilmStatus,
  type FilmUpdate,
  type Paginated,
  type VideoStatus,
} from "@movienight/types";
import { ApiError } from "./errors";
import { parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { unwrap, unwrapList, unwrapVoid, type MovieNightClient } from "./supabase";
import { CATEGORY_COLUMNS } from "./categories";
import {
  FILM_DETAIL_COLUMNS,
  FILM_SUMMARY_COLUMNS,
  listFilmCategories,
  listFilms,
  toSummaries,
} from "./films";

/**
 * Admin mutations.
 *
 * None of these check whether the caller is an admin. That check belongs to the database —
 * `is_admin()` inside an RLS policy or a `SECURITY DEFINER` guard — and a client-side copy of it
 * would be decoration: an attacker calls PostgREST directly, not this function. A non-admin
 * caller gets SQLSTATE 42501 back, which surfaces here as `ApiError { code: "forbidden" }`.
 */

async function toFilmDetail(
  supabase: MovieNightClient,
  row: unknown,
  context: string,
): Promise<FilmDetail> {
  const film = parseOrThrow(filmDetailRowSchema, row, context);
  return {
    ...film,
    poster_url: publicUrl(supabase, "posters", film.poster_path),
    backdrop_url: publicUrl(supabase, "backdrops", film.backdrop_path),
    categories: await listFilmCategories(supabase, film.id, context),
  };
}

function toCategory(supabase: MovieNightClient, row: unknown, context: string): Category {
  const parsed = parseOrThrow(categoryRowSchema, row, context);
  return { ...parsed, artwork_url: publicUrl(supabase, "posters", parsed.artwork_path) };
}

export async function createFilm(
  supabase: MovieNightClient,
  input: FilmInput,
): Promise<FilmDetail> {
  const context = "createFilm";
  const payload = filmInputSchema.parse(input);
  const result = await supabase.from("films").insert(payload).select(FILM_DETAIL_COLUMNS).single();
  return toFilmDetail(supabase, unwrap(result, context), context);
}

export async function updateFilm(
  supabase: MovieNightClient,
  id: string,
  patch: FilmUpdate,
): Promise<FilmDetail> {
  const context = `updateFilm(${id})`;
  const payload = filmUpdateSchema.parse(patch);
  const result = await supabase
    .from("films")
    .update(payload)
    .eq("id", id)
    .select(FILM_DETAIL_COLUMNS)
    .single();

  return toFilmDetail(supabase, unwrap(result, context), context);
}

export async function deleteFilm(supabase: MovieNightClient, id: string): Promise<void> {
  unwrapVoid(await supabase.from("films").delete().eq("id", id), `deleteFilm(${id})`);
}

/**
 * Records a video provider's verdict on a film, keyed by the asset id the row already holds.
 *
 * The one write that does not come from an admin form. A webhook has no session, so this runs on
 * the service role, and the asset id is the only thing tying the two sides together — which is why
 * the upload form writes `video_asset_id` the moment the bytes are on their way and not when the
 * encode finishes.
 *
 * Returns how many rows moved rather than throwing when nothing matched. A webhook arrives for
 * every video in the library, including ones uploaded through Bunny's own dashboard, and "no film
 * here has that asset" is the expected answer for those. An error would make Bunny retry forever.
 */
export async function recordVideoEvent(
  supabase: MovieNightClient,
  event: { assetId: string; status: VideoStatus; playbackId: string | null },
): Promise<number> {
  const context = `recordVideoEvent(${event.assetId})`;
  const patch = {
    video_status: event.status,
    // A null playback id is a correction, not a no-op: a film that failed to encode must not keep
    // a manifest id pointing at a rendition Bunny never produced.
    playback_id: event.playbackId,
  };

  const result = await supabase
    .from("films")
    .update(patch)
    .eq("video_asset_id", event.assetId)
    .select("id");

  if (result.error !== null) throw ApiError.fromPostgrest(result.error, context);
  return result.data?.length ?? 0;
}

/**
 * Replaces a film's category memberships wholesale.
 *
 * Delete-then-insert rather than a diff: the set is a handful of rows, and "what this film is
 * in" is one intention, not three. `position` defaults to the end of each category unless given.
 */
export async function setFilmCategories(
  supabase: MovieNightClient,
  filmId: string,
  assignments: ReadonlyArray<{ categoryId: string; position?: number }>,
): Promise<void> {
  const context = `setFilmCategories(${filmId})`;

  unwrapVoid(
    await supabase.from("film_categories").delete().eq("film_id", filmId),
    `${context} clear`,
  );

  if (assignments.length === 0) return;

  const rows = assignments.map((assignment, index) => ({
    film_id: filmId,
    category_id: assignment.categoryId,
    position: assignment.position ?? index + 1,
  }));

  unwrapVoid(await supabase.from("film_categories").insert(rows), `${context} insert`);
}

/**
 * Rewrites the curated order of one category in a single transaction.
 *
 * This is an RPC rather than a batch of updates because `position` carries no unique constraint
 * precisely so that a wholesale rewrite is possible — a pairwise swap under a unique constraint
 * fails mid-statement (docs/PLAN.md §5).
 */
export async function reorderFilmsInCategory(
  supabase: MovieNightClient,
  categoryId: string,
  filmIds: readonly string[],
): Promise<void> {
  const result = await supabase.rpc("reorder_films_in_category", {
    p_category_id: categoryId,
    p_film_ids: [...filmIds],
  });
  unwrapVoid(result, `reorderFilmsInCategory(${categoryId})`);
}

export async function createCategory(
  supabase: MovieNightClient,
  input: CategoryInput,
): Promise<Category> {
  const context = "createCategory";
  const payload = categoryInputSchema.parse(input);
  const result = await supabase
    .from("categories")
    .insert(payload)
    .select(CATEGORY_COLUMNS)
    .single();

  return toCategory(supabase, unwrap(result, context), context);
}

export async function updateCategory(
  supabase: MovieNightClient,
  id: string,
  patch: CategoryUpdate,
): Promise<Category> {
  const context = `updateCategory(${id})`;
  const payload = categoryUpdateSchema.parse(patch);
  const result = await supabase
    .from("categories")
    .update(payload)
    .eq("id", id)
    .select(CATEGORY_COLUMNS)
    .single();

  return toCategory(supabase, unwrap(result, context), context);
}

export async function deleteCategory(supabase: MovieNightClient, id: string): Promise<void> {
  unwrapVoid(await supabase.from("categories").delete().eq("id", id), `deleteCategory(${id})`);
}

/** Rewrites `categories.sort_order` for the whole list, atomically. Same reasoning as above. */
export async function reorderCategories(
  supabase: MovieNightClient,
  categoryIds: readonly string[],
): Promise<void> {
  const result = await supabase.rpc("reorder_categories", { p_category_ids: [...categoryIds] });
  unwrapVoid(result, "reorderCategories");
}

/**
 * Whether a slug is free.
 *
 * The database has the unique constraint and it is what actually decides — this is the check that
 * lets the form say so in an inline error instead of letting the save round-trip and come back as
 * SQLSTATE 23505. `exceptId` is what makes an edit that leaves the slug alone still valid.
 */
export async function isSlugAvailable(
  supabase: MovieNightClient,
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const context = `isSlugAvailable(${slug})`;
  let builder = supabase.from("films").select("id").eq("slug", slug);
  if (exceptId !== undefined) builder = builder.neq("id", exceptId);

  const { rows } = unwrapList(await builder.limit(1), context);
  return rows.length === 0;
}

/** Same question for categories, which have their own unique slug. */
export async function isCategorySlugAvailable(
  supabase: MovieNightClient,
  slug: string,
  exceptId?: string,
): Promise<boolean> {
  const context = `isCategorySlugAvailable(${slug})`;
  let builder = supabase.from("categories").select("id").eq("slug", slug);
  if (exceptId !== undefined) builder = builder.neq("id", exceptId);

  const { rows } = unwrapList(await builder.limit(1), context);
  return rows.length === 0;
}

/**
 * The dashboard's numbers, in one round of parallel queries.
 *
 * The three counts are `head` requests: PostgREST reports the count in a header and sends no
 * rows, so "how many drafts" costs a request but no payload. Every number here is what the
 * *caller* may see — an admin session sees drafts because RLS lets it, and the same call from a
 * viewer session would return the published-only truth rather than leaking a total.
 */
export async function getAdminStats(supabase: MovieNightClient): Promise<AdminStats> {
  const context = "getAdminStats";

  const countOf = async (status?: FilmStatus): Promise<number> => {
    let builder = supabase.from("films").select("id", { count: "exact", head: true });
    if (status !== undefined) builder = builder.eq("status", status);
    const { count } = unwrapList(await builder, `${context} count(${status ?? "all"})`);
    return count;
  };

  const [filmsTotal, filmsPublished, filmsDraft, categoryCount, top, recent] = await Promise.all([
    countOf(),
    countOf("published"),
    countOf("draft"),
    (async () => {
      const result = await supabase.from("categories").select("id", { count: "exact", head: true });
      return unwrapList(result, `${context} count(categories)`).count;
    })(),
    supabase
      .from("films")
      .select(FILM_SUMMARY_COLUMNS)
      .order("view_count", { ascending: false })
      .order("id", { ascending: true })
      .limit(5),
    supabase
      .from("films")
      .select(FILM_SUMMARY_COLUMNS)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(5),
  ]);

  return {
    filmsTotal,
    filmsPublished,
    filmsDraft,
    categoriesTotal: categoryCount,
    topByViews: toSummaries(supabase, unwrapList(top, `${context} top`).rows, `${context} top`),
    recentlyAdded: toSummaries(
      supabase,
      unwrapList(recent, `${context} recent`).rows,
      `${context} recent`,
    ),
  };
}

/** Aggregated analytics are computed inside Postgres so large view histories are never truncated. */
export async function getAdminDashboardAnalytics(
  supabase: MovieNightClient,
  days = 30,
): Promise<AdminDashboardAnalytics | null> {
  const result = await supabase.rpc("admin_dashboard_analytics", { p_days: days });
  if (result.error !== null) {
    // Keep the admin desk usable while an environment is waiting for the migration. Other
    // database failures still surface instead of being disguised as an empty dashboard.
    if (result.error.code === "PGRST202" || result.error.code === "42883") return null;
    throw ApiError.fromPostgrest(result.error, "getAdminDashboardAnalytics");
  }
  if (result.data === null) return null;
  const data = result.data;
  return adminDashboardAnalyticsSchema.parse(data);
}

/**
 * A page of the admin films table.
 *
 * Delegates every filter, sort and offset decision to `listFilms` rather than restating them:
 * that function already owns the curated-sort special case, the `id` tiebreaker and the exact
 * total, and a second copy of that logic here would drift the first time one of them changed.
 *
 * What it adds is two lookups for the page's ids — `updated_at`, and the category memberships —
 * so the table costs three round trips regardless of page size, rather than one per row.
 */
export async function listAdminFilms(
  supabase: MovieNightClient,
  query: FilmQuery = {},
): Promise<Paginated<AdminFilmRow>> {
  const context = "listAdminFilms";
  const page = await listFilms(supabase, query);
  if (page.items.length === 0) return { ...page, items: [] };

  const ids = page.items.map((film) => film.id);

  const [timestamps, memberships] = await Promise.all([
    supabase.from("films").select("id,updated_at").in("id", ids),
    supabase.from("film_categories").select("film_id,category_id,position").in("film_id", ids),
  ]);

  const updatedById = new Map(
    unwrapList(timestamps, `${context} timestamps`).rows.map((row) => {
      const typed = row as { id: string; updated_at: string };
      return [typed.id, typed.updated_at];
    }),
  );

  const joinRows = unwrapList(memberships, `${context} memberships`).rows.map(
    (row) => row as { film_id: string; category_id: string; position: number },
  );

  const categoriesById = new Map<string, Category>();
  const categoryIds = [...new Set(joinRows.map((row) => row.category_id))];

  if (categoryIds.length > 0) {
    const result = await supabase.from("categories").select(CATEGORY_COLUMNS).in("id", categoryIds);
    for (const row of unwrapList(result, `${context} categories`).rows) {
      const category = toCategory(supabase, row, context);
      categoriesById.set(category.id, category);
    }
  }

  const byFilm = new Map<string, Category[]>();
  for (const row of [...joinRows].sort((a, b) => a.position - b.position)) {
    const category = categoriesById.get(row.category_id);
    if (category === undefined) continue;
    const existing = byFilm.get(row.film_id);
    if (existing === undefined) byFilm.set(row.film_id, [category]);
    else existing.push(category);
  }

  return {
    ...page,
    items: page.items.map((film) => ({
      ...film,
      // A row always has an `updated_at`; the fallback keeps the shape honest if the second
      // query raced a delete rather than inventing a timestamp that looks real.
      updated_at: updatedById.get(film.id) ?? film.published_at ?? new Date(0).toISOString(),
      categories: byFilm.get(film.id) ?? [],
    })),
  };
}
