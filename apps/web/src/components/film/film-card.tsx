
import Link from "next/link";
import type { FilmSummary } from "@movienight/types";
import { Poster } from "@/components/film/poster";
import { cn } from "@/lib/cn";
import { formatRuntime, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";
import { thumbnailUrlFor } from "@/lib/video";

/** The default sizes for a card in the 1 → 2 → 4 → 5 column grid. */
export const CARD_SIZES =
  "(min-width: 1536px) 14vw, (min-width: 1280px) 16vw, (min-width: 1024px) 18vw, (min-width: 640px) 28vw, 44vw";

export function FilmCard({
  film,
  sizes = CARD_SIZES,
  priority = false,
  headingLevel: Heading = "h3",
  seriesCard = false,
  episodeCount,
}: {
  film: FilmSummary;
  sizes?: string;
  priority?: boolean;
  headingLevel?: "h2" | "h3";
  seriesCard?: boolean;
  episodeCount?: number;
}) {
  const seriesSlug = seriesCard ? film.series_slug : null;
  const isSeriesCard = seriesSlug !== null;

  const title = isSeriesCard
    ? (film.series_title ?? film.title)
    : film.title;

  const href =
    seriesSlug === null
      ? routes.film(film.slug)
      : routes.series(seriesSlug);

  const meta = isSeriesCard
    ? metaLine([
        film.release_year,
        episodeCount === undefined ? "Цуврал" : `${episodeCount} анги`,
      ])
    : metaLine([
        film.release_year,
        formatRuntime(film.runtime_seconds, "mn"),
      ]);

  return (
    <article className="min-w-0">
      <Link
        href={href}
        className="group block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-ground"
      >
        {/* Poster */}
        <div
          className="
            poster-glow relative isolate aspect-[2/3] w-full
            overflow-hidden rounded-xl bg-surface-raised
            ring-1 ring-white/[0.08]
            transition-all duration-500 ease-out
            group-hover:-translate-y-1.5
            group-hover:ring-accent/50
            group-hover:shadow-[0_20px_45px_rgb(0_0_0_/_0.45),0_0_0_1px_rgb(230_49_62_/_0.2)]
          "
        >
          {/* Artwork */}
          <Poster
            src={film.poster_url}
            fallbackSrc={thumbnailUrlFor(film)}
            title={title}
            sizes={sizes}
            priority={priority}
            className="
              transition-transform duration-700 ease-out
              group-hover:scale-[1.07]
            "
          />

          {/* Cinematic overlay */}
          <span
            aria-hidden="true"
            className="
              absolute inset-0
              bg-gradient-to-t
              from-ground/90 via-ground/10 to-ground/5
              opacity-80 transition-opacity duration-500
              group-hover:opacity-100
            "
          />

          {/* Top labels */}
          {isSeriesCard && (
            <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
              <span className="
                rounded-md border border-accent/30
                bg-ground/80 px-2 py-1
                text-[0.58rem] font-extrabold
                tracking-wider text-accent uppercase
                shadow-lg backdrop-blur-md
              ">
                Цуврал
              </span>

              {episodeCount !== undefined && (
                <span className="
                  rounded-md border border-white/15
                  bg-ground/80 px-2 py-1
                  text-[0.58rem] font-bold
                  text-white shadow-lg backdrop-blur-md
                ">
                  {episodeCount} анги
                </span>
              )}
            </div>
          )}

          {/* Draft status */}
          {film.status === "draft" && (
            <span className="
              absolute left-2.5 top-2.5
              rounded-md border border-accent/30
              bg-ground/85 px-2.5 py-1
              text-[0.58rem] font-bold
              tracking-wider text-accent uppercase
              backdrop-blur-md
            ">
              Ноорог
            </span>
          )}

          {/* Play button */}
          <span
            aria-hidden="true"
            className="
              absolute inset-0 flex items-center justify-center
              bg-ground/30 opacity-0
              transition-all duration-300
              group-hover:opacity-100
              group-focus-visible:opacity-100
            "
          >
            <span className="
              flex h-12 w-12 items-center justify-center
              rounded-full border border-white/20
              bg-accent text-accent-ink
              shadow-[0_0_30px_rgb(230_49_62_/_0.4)]
              transition-transform duration-300
              group-hover:scale-110
            ">
              <PlayGlyph className="h-4 w-4 translate-x-px" />
            </span>
          </span>
        </div>

        {/* Information */}
        <div className="mt-3 space-y-1 px-0.5">
          <Heading
            className="
              line-clamp-2 min-h-[2.6em]
              font-display text-sm font-bold
              leading-snug text-balance text-ink
              transition-colors duration-300
              group-hover:text-accent
              sm:text-[0.9375rem]
            "
          >
            {title}
          </Heading>

          {meta !== "" && (
            <p className="
              truncate text-[0.68rem]
              font-medium tracking-wide
              text-ink-faint sm:text-xs
            ">
              {meta}
            </p>
          )}
        </div>
      </Link>
    </article>
  );
}

export function PlayGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 14"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M11.5 6.13a1 1 0 0 1 0 1.74l-9.5 5.5A1 1 0 0 1 .5 12.5v-11A1 1 0 0 1 2 .63l9.5 5.5Z" />
    </svg>
  );
}
