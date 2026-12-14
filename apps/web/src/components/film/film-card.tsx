import Link from "next/link";
import type { FilmSummary } from "@movienight/types";
import { Poster } from "@/components/film/poster";
import { cn } from "@/lib/cn";
import { formatRuntime, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";
import { thumbnailUrlFor } from "@/lib/video";

/** The default `sizes` for a card in the 1 → 2 → 4 → 5 column grid. */
export const CARD_SIZES =
  "(min-width: 1536px) 14vw, (min-width: 1280px) 16vw, (min-width: 1024px) 18vw, (min-width: 640px) 28vw, 44vw";

/**
 * One film, as a poster-forward card.
 *
 * The entire card is a single link. Splitting the poster and the title into two links would put
 * every film in the tab order twice and announce the same destination twice, which is the most
 * common way a grid like this becomes unusable with a keyboard.
 *
 * `headingLevel` exists because the card appears under two different parents. On the home page it
 * sits inside a rail under a `SectionHeading`, so `h3` is right. On `/category/[slug]`,
 * `/search` and `/favorites` the grid follows the page's `h1` with nothing in between, so `h3`
 * skips a level — and axe does not catch it, because `heading-order` is tagged `best-practice`
 * rather than `wcag2aa`, which is the only tag set the accessibility specs filter on. The caller
 * passes what its own heading structure needs; there is no value that is correct everywhere.
 */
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
  const title = isSeriesCard ? (film.series_title ?? film.title) : film.title;
  const href = seriesSlug === null ? routes.film(film.slug) : routes.series(seriesSlug);
  const meta = isSeriesCard
    ? metaLine([
        film.release_year,
        episodeCount === undefined ? "Цуврал" : `${episodeCount} анги`,
      ])
    : metaLine([film.release_year, formatRuntime(film.runtime_seconds, "mn")]);

  return (
    <article>
      <Link href={href} className="group block rounded-card">
        <div className="poster-glow relative aspect-2/3 w-full overflow-hidden rounded-xl bg-surface-raised ring-1 ring-white/[0.08] transition-[transform,box-shadow] duration-500 group-hover:z-10 group-hover:-translate-y-1.5 group-hover:shadow-[0_24px_48px_rgb(0_0_0_/_0.55),0_0_0_1px_rgb(230_49_62_/_0.7)] group-focus-visible:z-10 group-focus-visible:-translate-y-1.5">
          <Poster
            src={film.poster_url}
            fallbackSrc={thumbnailUrlFor(film)}
            title={title}
            sizes={sizes}
            priority={priority}
            className="transition-transform duration-700 group-hover:scale-[1.08]"
          />

          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ground/90 to-transparent opacity-80"
          />

          {isSeriesCard ? (
            <div className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
              <span className="rounded-md bg-accent px-2 py-1 text-[0.58rem] font-extrabold tracking-wide text-accent-ink shadow-lg uppercase">
                Цуврал
              </span>
              {episodeCount !== undefined ? (
                <span className="rounded-md bg-gold px-2 py-1 text-[0.62rem] font-extrabold text-accent-ink shadow-lg">
                  {episodeCount} анги
                </span>
              ) : null}
            </div>
          ) : null}

          {/* The play affordance is the accent colour and appears on hover or keyboard focus,
              so a pointer and a Tab key reveal the same thing. */}
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-ground/45 opacity-0 transition-opacity duration-300",
              "group-hover:opacity-100 group-focus-visible:opacity-100",
            )}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-pill bg-accent text-accent-ink shadow-[0_8px_28px_rgb(230_49_62_/_0.5)]">
              <PlayGlyph className="h-4 w-4 translate-x-px" />
            </span>
          </span>

          {film.status === "draft" ? (
            <span className="absolute top-2 left-2 rounded-pill bg-ground/85 px-2.5 py-1 text-[0.625rem] font-bold tracking-widest text-accent uppercase">
              Ноорог
            </span>
          ) : null}
        </div>

        <Heading className="mt-3 line-clamp-2 min-h-[2.6em] font-display text-sm leading-snug font-bold text-balance text-ink transition-colors group-hover:text-accent sm:text-[0.9375rem]">
          {title}
        </Heading>
        {meta !== "" ? (
          <p className="mt-1 text-[0.7rem] tracking-wide text-ink-faint sm:text-xs">{meta}</p>
        ) : null}
      </Link>
    </article>
  );
}

export function PlayGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 14" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M11.5 6.13a1 1 0 0 1 0 1.74l-9.5 5.5A1 1 0 0 1 .5 12.5v-11A1 1 0 0 1 2 .63l9.5 5.5Z" />
    </svg>
  );
}
