import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "@/components/film/film-card";
import { FilmRail } from "@/components/film/film-rail";
import { SectionHeading } from "@/components/ui/section-heading";

/**
 * A ranked rail of the most-watched films.
 *
 * The numeral sits outside the link so the accessible name stays the title — a screen reader
 * hears "Number 3" and then the film, rather than a heading that has swallowed its own rank.
 * Ten is the cap because a longer list stops reading as a ranking and starts reading as a grid.
 */
export function TopWatched({
  films,
  seriesEpisodeCounts,
}: {
  films: FilmSummary[];
  seriesEpisodeCounts: ReadonlyMap<string, number>;
}) {
  return (
    <section>
      <SectionHeading title="Их үзсэн кинонууд" />
      <FilmRail label="Их үзсэн кинонууд">
        {films.map((film, index) => (
          <li key={film.id} className="flex w-[16.5rem] shrink-0 items-end sm:w-[18.5rem]">
            <span className="sr-only">{index + 1}-р байр</span>
            <span aria-hidden="true" className="rank-index">
              {index + 1}
            </span>
            <div className="relative z-[1] w-[11rem] shrink-0 sm:w-[12.5rem]">
              <FilmCard
                film={film}
                sizes="(min-width: 640px) 14rem, 12.5rem"
                priority={index === 0}
                seriesCard
                episodeCount={
                  film.series_slug === null ? undefined : seriesEpisodeCounts.get(film.series_slug)
                }
              />
            </div>
          </li>
        ))}
      </FilmRail>
    </section>
  );
}
