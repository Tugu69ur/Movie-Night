import { useFilms } from "@movienight/api";
import type { Category } from "@movienight/types";
import { FilmRail } from "./film-rail";

/**
 * One category's rail.
 *
 * A component per category rather than a loop in the home screen, because each rail is its own
 * query and hooks cannot be called in a loop. It also means one slow category does not hold up
 * the other five.
 */
export function CategoryRail({ category }: { category: Category }) {
  const films = useFilms({ categorySlug: category.slug, sort: "curated", pageSize: 12 });

  // A rail that failed or is still loading renders nothing rather than a skeleton: the home
  // screen already has content above it, and six spinners stacked down the page is worse than
  // six rails that arrive as they arrive.
  if (films.data === undefined) return null;

  return (
    <FilmRail title={category.name} films={films.data.items} href={`/category/${category.slug}`} />
  );
}
