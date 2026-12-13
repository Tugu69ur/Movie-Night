"use client";

import Link from "next/link";
import { useContinueWatching } from "@movienight/api";
import type { ContinueWatchingItem } from "@movienight/types";
import { Poster } from "@/components/film/poster";
import { FilmRail } from "@/components/film/film-rail";
import { useViewer } from "@/components/providers";
import { SectionHeading } from "@/components/ui/section-heading";
import { PosterSkeleton } from "@/components/ui/skeleton";
import { formatTimecode, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";

const RAIL_ITEM = "w-[15rem] shrink-0 sm:w-[17rem]";

/**
 * The "Үргэлжлүүлэн үзэх" rail — signed in only.
 *
 * A Client Component because it is the one home-page section that is per-viewer: rendering it on
 * the server would make the whole home page uncacheable for the sake of one rail. When there is
 * nothing to resume the section disappears entirely rather than showing an empty state, because
 * an empty rail on a home page is a dead end, not information.
 */
export function ContinueWatching() {
  const viewer = useViewer();
  const { data, isPending, isError } = useContinueWatching(viewer?.id ?? null);

  if (viewer === null || isError) return null;

  if (isPending) {
    return (
      <section aria-busy="true">
        <SectionHeading title="Үргэлжлүүлэн үзэх" />
        <div className="flex gap-5 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <PosterSkeleton key={index} className={RAIL_ITEM} />
          ))}
        </div>
      </section>
    );
  }

  if (data.length === 0) return null;

  return (
    <section>
      <SectionHeading title="Үргэлжлүүлэн үзэх" />
      <FilmRail label="Үргэлжлүүлэн үзэх">
        {data.map((item) => (
          <li key={item.film.id} className={RAIL_ITEM}>
            <ResumeCard item={item} />
          </li>
        ))}
      </FilmRail>
    </section>
  );
}

function ResumeCard({ item }: { item: ContinueWatchingItem }) {
  const { film, position_seconds } = item;
  const runtime = film.runtime_seconds;
  const percent =
    runtime !== null && runtime > 0 ? Math.min(100, (position_seconds / runtime) * 100) : 0;
  const remaining = runtime !== null ? Math.max(0, runtime - position_seconds) : null;

  return (
    <Link href={routes.film(film.slug)} className="group block rounded-card">
      <div className="poster-glow relative aspect-2/3 w-full overflow-hidden rounded-card bg-surface-raised transition-[transform,box-shadow] duration-500 group-hover:-translate-y-1.5 group-hover:shadow-[0_24px_50px_rgb(0_0_0_/_0.65),0_0_0_1px_rgb(240_180_41_/_0.35)]">
        <Poster
          src={film.poster_url}
          title={film.title}
          sizes="(min-width: 640px) 17rem, 15rem"
          className="transition-transform duration-700 group-hover:scale-[1.08]"
        />
        {/* A progress bar, not a percentage: the poster is the label and the bar is the value. */}
        <div
          role="progressbar"
          aria-label={`${film.title} — үзсэн`}
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="absolute right-0 bottom-0 left-0 h-1 bg-ground/70"
        >
          <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <h3 className="mt-3 font-display text-[0.9375rem] leading-snug font-semibold text-ink transition-colors group-hover:text-accent">
        {film.title}
      </h3>
      <p className="mt-1 text-xs text-ink-faint">
        {metaLine([
          `${formatTimecode(position_seconds)} үзсэн`,
          remaining === null ? null : `${formatTimecode(remaining)} үлдсэн`,
        ])}
      </p>
    </Link>
  );
}
