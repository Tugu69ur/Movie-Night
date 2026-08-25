import {
  categoryInputSchema,
  categoryRowSchema,
  categoryUpdateSchema,
  filmDetailRowSchema,
  filmInputSchema,
  filmUpdateSchema,
  type Category,
  type CategoryInput,
  type CategoryUpdate,
  type FilmDetail,
  type FilmInput,
  type FilmUpdate,
} from "@movienight/types";
import { parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { unwrap, unwrapVoid, type MovieNightClient } from "./supabase";
import { CATEGORY_COLUMNS } from "./categories";
import { FILM_DETAIL_COLUMNS, listFilmCategories } from "./films";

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
