import Link from "next/link";
import type { FilmDetail } from "@movienight/types";
import { PlayGlyph } from "@/components/film/film-card";
import { Poster } from "@/components/film/poster";
import { buttonClasses } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/ui/container";
import { formatRuntime, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";
import { thumbnailUrlFor } from "@/lib/video";

/**
 * The featured film, full-bleed.
 *
 * The backdrop is the only saturated thing above the fold; everything laid over it is neutral,
 * and the two gradients exist to guarantee text contrast rather than for decoration — which is
 * why they are opaque at the bottom-left where the copy sits.
 */
export function Hero({ film }: { film: FilmDetail }) {
  const art = film.backdrop_url ?? film.poster_url;

  return (
    <section aria-labelledby="hero-title" className="relative isolate">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        {/* Through `Poster` rather than a bare `Image`, so a backdrop whose object is missing
            degrades to the same typographic stand-in the cards use instead of a broken icon. */}
        <Poster
          src={art}
          fallbackSrc={thumbnailUrlFor(film)}
          title={film.title}
          sizes="100vw"
          priority
          className="object-center opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ground via-ground/75 to-ground/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-ground via-ground/55 to-transparent"
        />
      </div>

      <Container className="flex min-h-[26rem] flex-col justify-end pt-24 pb-14 sm:min-h-[32rem] sm:pt-32 lg:min-h-[36rem]">
        <p className="mb-4 text-xs font-bold tracking-[0.2em] text-accent uppercase">
          Featured film
        </p>

        <h1
          id="hero-title"
          className="max-w-3xl font-display text-hero font-bold text-balance text-ink"
        >
          {film.title}
        </h1>

        <p className="mt-4 text-sm text-ink-muted">
          {metaLine([
            film.release_year,
            formatRuntime(film.runtime_seconds),
            film.director === null ? null : `Dir. ${film.director}`,
          ])}
        </p>

        {film.synopsis !== null ? (
          <p className="mt-5 max-w-2xl text-prose text-ink-muted">{film.synopsis}</p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href={routes.film(film.slug)} className={buttonClasses("accent", "lg")}>
            <PlayGlyph className="h-3.5 w-3.5" />
            Watch now
          </Link>

          {film.categories.slice(0, 3).map((category) => (
            <Chip key={category.id} href={routes.category(category.slug)}>
              {category.name}
            </Chip>
          ))}
        </div>
      </Container>
    </section>
  );
}
