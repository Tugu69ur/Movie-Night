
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

export function Hero({ films }: { films: FilmDetail[] }) {
  const [active, setActive] = useState(0);
  const film = films[active] ?? films[0];

  if (!film) return null;

  const art = film.backdrop_url ?? film.poster_url;

  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate min-h-[390px] overflow-hidden bg-ground sm:min-h-[440px] lg:min-h-[490px]"
    >
      {/* Background artwork */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div key={film.id} className="absolute inset-0 animate-in fade-in duration-700">
          <Poster
            src={art}
            fallbackSrc={thumbnailUrlFor(film)}
            title={film.title}
            sizes="100vw"
            priority={active === 0}
            className="object-cover object-[65%_30%] opacity-80"
          />
        </div>

        {/* Cinematic gradients */}
        <div className="absolute inset-0 bg-gradient-to-r from-ground via-ground/85 via-35% to-ground/15" />
        <div className="absolute inset-0 bg-gradient-to-t from-ground via-ground/10 to-ground/15" />
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-ground/35 to-transparent" />
      </div>

      <Container className="relative flex min-h-[390px] flex-col justify-end pb-8 pt-24 sm:min-h-[440px] sm:pb-10 lg:min-h-[490px] lg:pb-12">

        {/* Film information */}
        <div className="max-w-xl">

          {/* Label */}
          <div className="mb-4 flex items-center gap-2.5">
            <span className="h-px w-6 bg-accent" />
            <span className="text-[0.62rem] font-bold uppercase tracking-[0.24em] text-accent">
              Онцлох кино
            </span>
          </div>

          {/* Title */}
          <h1
            id="hero-title"
            key={film.id}
            className="animate-in fade-in slide-in-from-bottom-2 duration-500 max-w-[550px] font-[family-name:var(--font-editorial)] text-[clamp(2rem,4.5vw,3.75rem)] font-semibold italic leading-[0.96] tracking-[-0.045em] text-white text-balance drop-shadow-[0_4px_20px_rgb(0_0_0_/_0.4)]"
          >
            {film.title}
          </h1>

          {/* Metadata */}
          <p className="mt-4 text-xs font-medium tracking-wide text-white/60 sm:text-sm">
            {metaLine([
              film.release_year,
              formatRuntime(film.runtime_seconds, "mn"),
              film.director,
            ])}
          </p>

          {/* Categories */}
          {film.categories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
              {film.categories.slice(0, 3).map((category, index) => (
                <span key={category.id} className="flex items-center gap-3">
                  <Link
                    href={routes.category(category.slug)}
                    className="text-xs font-medium text-white/75 transition-colors hover:text-accent"
                  >
                    {category.name}
                  </Link>
                  {index !== Math.min(film.categories.length, 3) - 1 && (
                    <span className="text-white/25">/</span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Synopsis */}
          {film.synopsis && (
            <p className="mt-3 line-clamp-2 max-w-[440px] text-sm leading-6 text-white/65">
              {film.synopsis}
            </p>
          )}

          {/* Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href={routes.film(film.slug)}
              className={cn(
                buttonClasses("accent", "lg"),
                "min-w-[135px] justify-center"
              )}
            >
              <PlayGlyph className="h-3.5 w-3.5" />
              Одоо үзэх
            </Link>

            <Link
              href={routes.categories()}
              className={cn(
                buttonClasses("surface", "lg"),
                "border border-white/15 bg-white/[0.07] backdrop-blur-md hover:bg-white/[0.13]"
              )}
            >
              Бүх кино
            </Link>
          </div>
        </div>

        {/* Featured film selector */}
        {films.length > 1 && (
          <div className="mt-8 flex items-center justify-between gap-4 border-t border-white/10 pt-4">

            <div className="hidden sm:block shrink-0">
              <p className="text-[0.6rem] font-bold uppercase tracking-[0.2em] text-white/40">
                Онцлох бүтээлүүд
              </p>
              <p className="mt-1 text-xs tabular-nums text-white/55">
                {String(active + 1).padStart(2, "0")} /{" "}
                {String(films.length).padStart(2, "0")}
              </p>
            </div>

            <div
              role="group"
              aria-label="Онцлох кинонууд"
              className="flex flex-1 justify-start gap-2 overflow-x-auto pb-1 sm:justify-end"
            >
              {films.map((candidate, index) => (
                <button
                  key={candidate.id}
                  type="button"
                  aria-pressed={index === active}
                  aria-label={`${candidate.title} сонгох`}
                  onClick={() => setActive(index)}
                  className={cn(
                    "group relative h-14 w-10 shrink-0 overflow-hidden rounded-md bg-surface-raised transition-all duration-300 sm:h-[68px] sm:w-[48px]",
                    index === active
                      ? "ring-2 ring-accent ring-offset-2 ring-offset-ground"
                      : "opacity-50 hover:opacity-100"
                  )}
                >
                  <Poster
                    src={candidate.poster_url}
                    fallbackSrc={thumbnailUrlFor(candidate)}
                    title={candidate.title}
                    sizes="48px"
                    className="transition-transform duration-300 group-hover:scale-110"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
