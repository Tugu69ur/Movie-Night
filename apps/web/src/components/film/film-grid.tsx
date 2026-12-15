
import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "@/components/film/film-card";
import { PosterSkeleton } from "@/components/ui/skeleton";

const GRID = [
  "grid grid-cols-2",
  "gap-x-3.5 gap-y-8",
  "sm:grid-cols-3 sm:gap-x-5 sm:gap-y-10",
  "lg:grid-cols-5",
  "xl:grid-cols-6",
  "2xl:gap-x-6 2xl:gap-y-12",
].join(" ");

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
  if (films.length === 0) return null;

  return (
    <ul
      className={GRID}
      aria-label="Киноны жагсаалт"
    >
      {films.map((film, index) => (
        <li
          key={film.id}
          className="
            min-w-0
            animate-in fade-in slide-in-from-bottom-2
            duration-500
          "
          style={{
            animationDelay: `${Math.min(index * 45, 450)}ms`,
            animationFillMode: "both",
          }}
        >
          <FilmCard
            film={film}
            sizes="(min-width: 1536px) 14vw, (min-width: 1280px) 16vw, (min-width: 1024px) 18vw, (min-width: 640px) 28vw, 44vw"
            priority={index < priorityCount}
            headingLevel={headingLevel}
            seriesCard={seriesCard}
            episodeCount={
              film.series_slug === null
                ? undefined
                : seriesEpisodeCounts?.get(film.series_slug)
            }
          />
        </li>
      ))}
    </ul>
  );
}

export function FilmGridSkeleton({
  count = 12,
}: {
  count?: number;
}) {
  return (
    <div
      className={GRID}
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="min-w-0 animate-pulse"
          style={{
            animationDelay: `${(index % 6) * 80}ms`,
          }}
        >
          <PosterSkeleton />
        </div>
      ))}
    </div>
  );
}
