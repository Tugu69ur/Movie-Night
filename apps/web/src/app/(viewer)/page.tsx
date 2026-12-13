import { Suspense } from "react";
import type { Metadata } from "next";
import type { ApiClient } from "@movienight/api";
import type { FilmDetail } from "@movienight/types";
import { ContinueWatching } from "@/components/home/continue-watching";
import { Hero } from "@/components/home/hero";
import { TopWatched } from "@/components/home/top-watched";
import { FilmCard } from "@/components/film/film-card";
import { FilmRail } from "@/components/film/film-rail";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";
import { PosterSkeleton, Skeleton } from "@/components/ui/skeleton";
import { getServerApi } from "@/lib/api";
import { routes } from "@/lib/routes";
import { getSeriesEpisodeCounts } from "@/lib/series-presentation";

/**
 * Declared on the page rather than inherited from the root layout.
 *
 * The home page opens with a Suspense boundary, so Next flushes the shell before the layout's
 * own metadata has resolved and the title and description land after `</head>` — where a crawler
 * that does not run JavaScript never sees them. Metadata on the page itself is static, so it is
 * known at the first flush and goes where it belongs.
 */
export const metadata: Metadata = {
  title: "Movie Night",
  description:
    "Short films worth an evening: browse by category, pick something, and watch it. Free, no account needed.",
};

/** Films per rail. One screen-and-a-bit at desktop widths, so the overflow is visible. */
const RAIL_SIZE = 12;
const RAIL_ITEM = "w-[13.5rem] shrink-0 sm:w-[15rem]";

/**
 * The home page streams: the hero and the rails are separate Suspense boundaries, so the header
 * and the featured film are on screen before six category queries have finished.
 *
 * There is deliberately no `loading.tsx` in this route group. A segment-level loading file makes
 * every page under it flush its shell immediately, and a `notFound()` raised after that cannot
 * change the status code any more — which turns every missing film into a soft 404. Suspense
 * here buys the same skeletons without spending the status code of the two routes that need it.
 */
export default function HomePage() {
  return (
    <>
      <Suspense fallback={<HeroSkeleton />}>
        <HeroSection />
      </Suspense>

      <Container className="relative z-[1] -mt-6 flex flex-col gap-12 py-6 sm:-mt-8 sm:gap-14 sm:py-8">
        <ContinueWatching />
        <Suspense fallback={<RailSkeleton />}>
          <TopWatchedSection />
        </Suspense>
        <Suspense fallback={<RailsSkeleton />}>
          <CategoryRails />
        </Suspense>
      </Container>
    </>
  );
}

/**
 * The hero film: the newest featured one, falling back to the newest published film.
 *
 * The detail row is fetched rather than reusing the summary because the hero wants a backdrop
 * and a synopsis, and neither is on the card shape — that narrowness is the point of it.
 */
async function HeroSection() {
  const api = await getServerApi();
  const films = await resolveHeroes(api);
  return films.length === 0 ? null : <Hero films={films} />;
}

/** Up to ten published films, most viewed first. Hidden when the catalogue is too thin to rank. */
async function TopWatchedSection() {
  const api = await getServerApi();
  const { items } = await api.listFilms({
    status: "published",
    sort: "most_viewed",
    groupSeries: true,
    pageSize: 10,
  });
  if (items.length < 4) return null;
  const seriesEpisodeCounts = await getSeriesEpisodeCounts(api, items);
  return <TopWatched films={items} seriesEpisodeCounts={seriesEpisodeCounts} />;
}

/**
 * The list of rails, each streaming on its own.
 *
 * The category list is one cheap query; the six film queries behind it are not, and awaiting all
 * of them together put every rail behind the slowest one — the page held a full-width skeleton
 * until the last query landed. A boundary per rail lets each one paint as it arrives, which is
 * what keeps the first rail inside the LCP budget on a cold cache.
 *
 * "The catalogue is empty" is answered by its own count rather than by inspecting the rails,
 * because with per-rail streaming no single place knows that they all came back empty.
 */
async function CategoryRails() {
  const api = await getServerApi();
  const [categories, published] = await Promise.all([
    api.listCategories(),
    api.listFilms({ status: "published", pageSize: 1 }),
  ]);

  if (published.total === 0) {
    return (
      <EmptyState
        title="Nothing published yet"
        description="The catalogue is empty. Once films are published they show up here, newest first."
      />
    );
  }

  return (
    <>
      {categories
        .filter((category) => category.is_active)
        .map((category, index) => (
          <Suspense key={category.id} fallback={<RailSkeleton />}>
            {/* At phone width the first rail is already inside the viewport, so its opening
                poster is the largest thing painted — the LCP element. Left lazy it is discovered
                only after the layout settles, which Lighthouse flags three ways at once. */}
            <CategoryRail slug={category.slug} name={category.name} eager={index === 0} />
          </Suspense>
        ))}
    </>
  );
}

/**
 * One category's rail, or nothing at all when the category holds no visible film.
 *
 * `eager` is set on the first rail only, and only its first card takes it: a second high-priority
 * image does not make the first one arrive sooner, it makes them compete for the same connection.
 */
async function CategoryRail({
  slug,
  name,
  eager = false,
}: {
  slug: string;
  name: string;
  eager?: boolean;
}) {
  const api = await getServerApi();
  const { items } = await api.listFilms({
    categorySlug: slug,
    sort: "curated",
    groupSeries: true,
    pageSize: RAIL_SIZE,
  });

  if (items.length === 0) return null;
  const seriesEpisodeCounts = await getSeriesEpisodeCounts(api, items);

  return (
    <section>
      <SectionHeading title={name} href={routes.category(slug)} />
      <FilmRail label={`${name} films`}>
        {items.map((film, index) => (
          <li key={film.id} className={RAIL_ITEM}>
            <FilmCard
              film={film}
              sizes="(min-width: 640px) 15rem, 13.5rem"
              priority={eager && index === 0}
              seriesCard
              episodeCount={
                film.series_slug === null ? undefined : seriesEpisodeCounts.get(film.series_slug)
              }
            />
          </li>
        ))}
      </FilmRail>
    </section>
  );
}

async function resolveHeroes(api: ApiClient) {
  const featured = await api.getFeaturedFilms(5);
  const pool =
    featured.length > 0
      ? featured
      : (await api.listFilms({ status: "published", sort: "newest", pageSize: 1 })).items;
  const details = await Promise.all(pool.map((film) => api.getFilmBySlug(film.slug)));
  return details.filter((film): film is FilmDetail => film !== null);
}

function HeroSkeleton() {
  return (
    <Container className="pt-16 pb-12">
      <div className="flex min-h-[24rem] flex-col justify-end gap-4">
        <Skeleton className="h-3 w-28 rounded-sm" />
        <Skeleton className="h-12 w-full max-w-xl rounded-sm" />
        <Skeleton className="h-4 w-64 rounded-sm" />
        <Skeleton className="mt-2 h-12 w-40 rounded-pill" />
      </div>
    </Container>
  );
}

function RailSkeleton() {
  return (
    <div aria-hidden="true">
      <Skeleton className="mb-5 h-5 w-40 rounded-sm" />
      <div className="flex gap-5 overflow-hidden">
        {Array.from({ length: 6 }, (_, card) => (
          <PosterSkeleton key={card} className={RAIL_ITEM} />
        ))}
      </div>
    </div>
  );
}

function RailsSkeleton() {
  return (
    <div className="flex flex-col gap-14">
      <RailSkeleton />
      <RailSkeleton />
    </div>
  );
}
