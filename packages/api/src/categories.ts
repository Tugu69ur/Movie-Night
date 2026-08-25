import { categoryRowSchema, type Category } from "@movienight/types";
import { parseListOrThrow, parseOrThrow } from "./parse";
import { publicUrl } from "./storage";
import { unwrapList, unwrapMaybe, type MovieNightClient } from "./supabase";

const CATEGORY_COLUMNS =
  "id,name,slug,description,artwork_path,sort_order,is_active,created_at,updated_at";

/** Attaches the derived artwork URL. Category art lives in `posters/categories/…` (§8.2). */
function toCategory(supabase: MovieNightClient, row: unknown, context: string): Category {
  const parsed = parseOrThrow(categoryRowSchema, row, context);
  return { ...parsed, artwork_url: publicUrl(supabase, "posters", parsed.artwork_path) };
}

/**
 * Every category the caller may see, in curated order.
 *
 * There is no `is_active` filter here on purpose: the RLS policy already hides inactive
 * categories from viewers, and an admin client is meant to see them. Filtering again in the
 * client would make the admin list silently wrong.
 */
export async function listCategories(supabase: MovieNightClient): Promise<Category[]> {
  const context = "listCategories";
  const result = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const { rows } = unwrapList(result, context);
  return parseListOrThrow(categoryRowSchema, rows, context).map((row) => ({
    ...row,
    artwork_url: publicUrl(supabase, "posters", row.artwork_path),
  }));
}

/** One category by slug, or `null`. A missing category is a 404 page, not an exception. */
export async function getCategoryBySlug(
  supabase: MovieNightClient,
  slug: string,
): Promise<Category | null> {
  const context = `getCategoryBySlug(${slug})`;
  const result = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  return row === null ? null : toCategory(supabase, row, context);
}

/** One category by id. Used by the admin reorder screen, which addresses rows by id. */
export async function getCategoryById(
  supabase: MovieNightClient,
  id: string,
): Promise<Category | null> {
  const context = `getCategoryById(${id})`;
  const result = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  const row = unwrapMaybe(result, context);
  return row === null ? null : toCategory(supabase, row, context);
}

export { CATEGORY_COLUMNS };
