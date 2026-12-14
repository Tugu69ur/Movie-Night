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
    <section
      aria-labelledby="hero-title"
      className="relative isolate min-h-[27rem] overflow-hidden sm:min-h-[36rem]"
    >
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-y-0 right-0 w-full sm:w-[68%] lg:w-[62%]">
          <Poster
            key={film.id}
            src={art}
            fallbackSrc={thumbnailUrlFor(film)}
            title={film.title}
            sizes="(max-width: 640px) 100vw, 68vw"
            priority={active === 0}
            className="object-[70%_38%] opacity-75 sm:object-[72%_38%]"
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-ground via-ground/65 to-ground/10"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-ground/95 via-ground/70 to-ground/10"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ground to-transparent"
        />
      </div>

      <Container className="relative flex min-h-[27rem] flex-col justify-end pt-16 pb-7 sm:min-h-[36rem] sm:pb-14">
        <div className="max-w-2xl">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <p className="inline-flex items-center gap-2 rounded-pill border border-accent/30 bg-ground/55 px-3 py-1.5 text-[0.65rem] font-bold tracking-[0.16em] text-accent uppercase backdrop-blur-md">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]"
              />
              Онцлох кино
            </p>
            <span className="text-[0.68rem] font-semibold tracking-[0.2em] text-white/55 uppercase">
              8kino · Сонголт
            </span>
          </div>

          <h1
            id="hero-title"
            className="font-[family-name:var(--font-editorial)] text-[clamp(2.1rem,5.2vw,4rem)] leading-[0.95] font-semi italic tracking-[-0.035em] text-balance text-ink drop-shadow-[0_8px_28px_rgb(0_0_0_/_0.65)] max-w-[450px] "
          >
            {film.title}
          </h1>

          <p className="mt-5 inline-flex rounded-lg border border-white/10 bg-ground/45 px-3.5 py-2 text-xs font-semibold tracking-wide text-white/85 backdrop-blur-md sm:text-sm">
            {metaLine([
              film.release_year,
              formatRuntime(film.runtime_seconds, "mn"),
              film.director === null ? null : film.director,
            ])}
          </p>

          {film.categories.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {film.categories.slice(0, 4).map((category) => (
                <li key={category.id}>
                  <Link
                    href={routes.category(category.slug)}
                    className="inline-flex rounded-pill border border-white/15 bg-ground/35 px-3 py-1 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:border-accent/60 hover:text-accent"
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}

          {film.synopsis !== null ? (
            <p className="mt-4 max-w-xl text-sm leading-7 text-white/75 line-clamp-3 sm:text-[0.9375rem]">
              {film.synopsis}
            </p>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href={routes.film(film.slug)} className={buttonClasses("accent", "lg")}>
              <PlayGlyph className="h-3.5 w-3.5" />
              Одоо үзэх
            </Link>
            <Link href={routes.categories()} className={buttonClasses("surface", "lg")}>
              Кино үзэх
            </Link>

            {films.length > 1 ? (
              <div role="group" aria-label="Онцлох кинонууд" className="ml-1 flex gap-2 sm:ml-3">
                {films.map((candidate, index) => (
                  <button
                    key={candidate.id}
                    type="button"
                    aria-pressed={index === active}
                    aria-label={candidate.title}
                    onClick={() => setActive(index)}
                    className={cn(
                      "relative h-14 w-10 overflow-hidden rounded-md bg-surface-raised ring-2 transition sm:h-[4.25rem] sm:w-12",
                      index === active
                        ? "ring-accent"
                        : "ring-white/20 opacity-70 hover:opacity-100",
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
        </div>
      </Container>
    </section>
  );
}
