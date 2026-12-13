"use client";

import Link from "next/link";
import { useState } from "react";
import type { FilmDetail } from "@movienight/types";
import { PlayGlyph } from "@/components/film/film-card";
import { Poster } from "@/components/film/poster";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { formatRuntime, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { thumbnailUrlFor } from "@/lib/video";

/**
 * The featured film, full-bleed, with a thumbnail strip when more than one is featured.
 *
 * The strip is local state: choosing another film swaps the backdrop without a navigation.
 * The watch link is a real href, so the hero still plays with JavaScript off — it just stays
 * on the first film.
 */
export function Hero({ films }: { films: FilmDetail[] }) {
  const [active, setActive] = useState(0);
  const film = films[active] ?? films[0];
  if (film === undefined) return null;

  const art = film.backdrop_url ?? film.poster_url;

  return (
    <section aria-labelledby="hero-title" className="relative isolate min-h-[32rem] sm:min-h-[36rem]">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <Poster
          key={film.id}
          src={art}
          fallbackSrc={thumbnailUrlFor(film)}
          title={film.title}
          sizes="100vw"
          priority={active === 0}
          className="object-center opacity-90"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ground via-ground/75 to-ground/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-ground via-ground/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ground to-transparent"
        />
      </div>

      <Container className="relative flex min-h-[32rem] flex-col justify-end pt-16 pb-10 sm:min-h-[36rem] sm:pb-12">
        <p className="mb-3 text-xs font-bold tracking-[0.22em] text-accent uppercase">
          Featured film
        </p>

        <h1
          id="hero-title"
          className="max-w-3xl font-display text-[clamp(2.4rem,5.5vw,4.25rem)] leading-[0.96] font-black tracking-[-0.04em] text-balance text-ink drop-shadow-[0_12px_40px_rgb(0_0_0_/_0.7)]"
        >
          {film.title}
        </h1>

        <p className="mt-4 text-sm font-medium tracking-wide text-ink">
          {metaLine([
            film.release_year,
            formatRuntime(film.runtime_seconds),
            film.director === null ? null : film.director,
          ])}
        </p>

        {film.categories.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {film.categories.slice(0, 4).map((category) => (
              <li key={category.id}>
                <Link
                  href={routes.category(category.slug)}
                  className="inline-flex rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:bg-white/20"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        {film.synopsis !== null ? (
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted line-clamp-3">
            {film.synopsis}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap items-end gap-5">
          <Link href={routes.film(film.slug)} className={buttonClasses("light", "lg")}>
            <PlayGlyph className="h-3.5 w-3.5" />
            Watch now
          </Link>

          {films.length > 1 ? (
            <div role="group" aria-label="Featured films" className="flex gap-2">
              {films.map((candidate, index) => (
                <button
                  key={candidate.id}
                  type="button"
                  aria-pressed={index === active}
                  aria-label={candidate.title}
                  onClick={() => setActive(index)}
                  className={cn(
                    "relative h-[4.6rem] w-12 overflow-hidden rounded-md bg-surface-raised ring-2 transition",
                    index === active
                      ? "ring-accent"
                      : "ring-transparent opacity-70 hover:opacity-100",
                  )}
                >
                  <Poster
                    src={candidate.poster_url}
                    fallbackSrc={thumbnailUrlFor(candidate)}
                    title={candidate.title}
                    sizes="48px"
                  />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
