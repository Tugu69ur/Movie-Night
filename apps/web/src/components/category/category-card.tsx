
import Image from "next/image";
import Link from "next/link";
import type { Category } from "@movienight/types";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";

export function CategoryCard({ category }: { category: Category }) {
  return (
    <article className="group">
      <Link
        href={routes.category(category.slug)}
        className="block"
      >
        {/* Artwork */}
        <div
          className={cn(
            "poster-glow relative aspect-[16/10] w-full",
            "overflow-hidden rounded-xl bg-surface-raised",
            "ring-1 ring-white/[0.08]",
            "transition-all duration-500",
            "group-hover:-translate-y-1",
            "group-hover:ring-accent/40",
            "group-hover:shadow-[0_20px_45px_rgb(0_0_0_/_0.4)]"
          )}
        >
          {/* Background image */}
          {category.artwork_url !== null ? (
            <Image
              src={category.artwork_url}
              alt=""
              fill
              sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
              className="
                object-cover
                transition-transform duration-700
                group-hover:scale-110
              "
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-surface-raised via-surface to-ground" />
          )}

          {/* Cinematic overlay */}
          <div
            aria-hidden="true"
            className="
              absolute inset-0
              bg-gradient-to-t
              from-ground via-ground/35 to-ground/5
              transition-opacity duration-500
              group-hover:from-ground/95
            "
          />

          {/* Top status */}
          {!category.is_active && (
            <span className="
              absolute left-3 top-3 z-10
              rounded-full border border-accent/30
              bg-ground/75 px-3 py-1
              text-[0.6rem] font-bold uppercase
              tracking-[0.15em] text-accent
              backdrop-blur-md
            ">
              Нууц
            </span>
          )}

          {/* Bottom content */}
          <div className="absolute inset-x-0 bottom-0 z-10 p-4 sm:p-5">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="
                  font-display text-xl font-bold
                  leading-tight text-white
                  transition-colors duration-300
                  group-hover:text-accent
                  sm:text-2xl
                ">
                  {category.name}
                </h2>

                {category.description !== null && (
                  <p className="
                    mt-2 line-clamp-2 max-w-sm
                    text-xs leading-relaxed
                    text-white/65 sm:text-sm
                  ">
                    {category.description}
                  </p>
                )}
              </div>

              {/* Arrow */}
              <span
                aria-hidden="true"
                className="
                  mb-0.5 flex h-9 w-9 shrink-0
                  items-center justify-center
                  rounded-full border border-white/20
                  bg-white/[0.08] text-white
                  backdrop-blur-md
                  transition-all duration-300
                  group-hover:border-accent
                  group-hover:bg-accent
                  group-hover:text-ground
                  group-hover:translate-x-1
                "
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
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </span>
            </div>
          </div>
        </div>
      </Link>
    </article>
  );
}
