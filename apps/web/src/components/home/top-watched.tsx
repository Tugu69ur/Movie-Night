
"use client";

import { useRef } from "react";
import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "@/components/film/film-card";
import { SectionHeading } from "@/components/ui/section-heading";

export function TopWatched({
  films,
  seriesEpisodeCounts,
}: {
  films: FilmSummary[];
  seriesEpisodeCounts: ReadonlyMap<string, number>;
}) {
  const railRef = useRef<HTMLUListElement>(null);

  const slide = (direction: number) => {
    const rail = railRef.current;
    if (!rail) return;

    rail.scrollBy({
      left: direction * rail.clientWidth * 0.8,
      behavior: "smooth",
    });
  };

  if (films.length === 0) return null;

  return (
    <section className="relative">
      {/* Heading and navigation */}
      <div className="mb-5 flex items-center justify-between gap-4">
        <SectionHeading title="Их үзсэн кинонууд" />

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => slide(-1)}
            aria-label="Өмнөх кинонууд"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/70 transition hover:border-accent/50 hover:bg-accent hover:text-ground active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => slide(1)}
            aria-label="Дараагийн кинонууд"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/70 transition hover:border-accent/50 hover:bg-accent hover:text-ground active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Carousel */}
      <div className="relative">
        <ul
          ref={railRef}
          aria-label="Их үзсэн кинонууд"
          className="
            flex items-end gap-3 overflow-x-auto
            snap-x snap-mandatory scroll-smooth
            pb-3
            [scrollbar-width:none]
            [&::-webkit-scrollbar]:hidden
          "
        >
          {films.slice(0, 10).map((film, index) => {
            const rank = index + 1;

            return (
              <li
                key={film.id}
                className="group relative flex w-[15rem] shrink-0 snap-start items-end sm:w-[17rem]"
              >
                <span className="sr-only">{rank}-р байр</span>

                {/* Ranking number */}
                <span
                  aria-hidden="true"
                  className="
                    pointer-events-none absolute bottom-0 left-0 z-0
                    select-none text-[8rem] font-black italic
                    leading-[0.8] tracking-[-0.09em]
                    text-transparent
                    bg-gradient-to-b from-white/35 to-white/[0.03]
                    bg-clip-text
                    transition-all duration-500
                    group-hover:from-accent/80
                    group-hover:to-accent/5
                    sm:text-[9.5rem]
                  "
                >
                  {rank}
                </span>

                {/* Poster */}
                <div
                  className="
                    relative z-[1] ml-[3.5rem] w-[10.5rem] shrink-0
                    transition-transform duration-300
                    group-hover:-translate-y-2
                    sm:ml-[4rem] sm:w-[12rem]
                  "
                >
                  <FilmCard
                    film={film}
                    sizes="(min-width: 640px) 12rem, 10.5rem"
                    priority={index === 0}
                    seriesCard
                    episodeCount={
                      film.series_slug === null
                        ? undefined
                        : seriesEpisodeCounts.get(film.series_slug)
                    }
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
