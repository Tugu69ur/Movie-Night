import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "@/components/film/film-card";
import { PosterSkeleton } from "@/components/ui/skeleton";

/**
 * The catalogue grid: 1 column on a phone, 2 on a tablet, 4 then 5 on a desktop — the breakpoints
 * the Phase 3 brief names, verified at 375 / 768 / 1440px.
 *
 * The first row is marked `priority` so the largest-contentful poster is not discovered late.
 */
const GRID = "grid grid-cols-1 gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5";

export function FilmGrid({
  films,
  priorityCount = 5,
}: {
  films: FilmSummary[];
  priorityCount?: number;
}) {
  return (
    <ul className={GRID}>
      {films.map((film, index) => (
        <li key={film.id}>
          <FilmCard film={film} priority={index < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

export function FilmGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className={GRID} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <PosterSkeleton key={index} />
      ))}
    </div>
  );
}
