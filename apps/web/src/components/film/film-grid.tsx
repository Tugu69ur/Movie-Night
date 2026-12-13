import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "@/components/film/film-card";
import { PosterSkeleton } from "@/components/ui/skeleton";

/**
 * The catalogue grid keeps posters easy to scan on phones and expands naturally on desktop.
 *
 * The first row is marked `priority` so the largest-contentful poster is not discovered late.
 *
 * The heading level defaults to `h2` because both callers render this straight after their page
 * `h1` — `/category/[slug]` and `/search` have no section heading above the results. See
 * `FilmCard`'s `headingLevel` for why this cannot be fixed inside the card alone.
 */
const GRID =
  "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-5 xl:grid-cols-6";

export function FilmGrid({
  films,
  priorityCount = 5,
  headingLevel = "h2",
  seriesCard = false,
  seriesEpisodeCounts,
}: {
  films: FilmSummary[];
  priorityCount?: number;
  headingLevel?: "h2" | "h3";
  seriesCard?: boolean;
  seriesEpisodeCounts?: ReadonlyMap<string, number>;
}) {
  return (
    <ul className={GRID}>
      {films.map((film, index) => (
        <li key={film.id}>
          <FilmCard
            film={film}
            priority={index < priorityCount}
            headingLevel={headingLevel}
            seriesCard={seriesCard}
            episodeCount={
              film.series_slug === null ? undefined : seriesEpisodeCounts?.get(film.series_slug)
            }
          />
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
