import { Suspense } from "react";
import type { ApiClient } from "@movienight/api";
import { ContinueWatching } from "@/components/home/continue-watching";
import { Hero } from "@/components/home/hero";
import { FilmCard } from "@/components/film/film-card";
import { FilmRail } from "@/components/film/film-rail";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";
import { PosterSkeleton, Skeleton } from "@/components/ui/skeleton";
import { getServerApi } from "@/lib/api";
import { routes } from "@/lib/routes";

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

      <Container className="flex flex-col gap-14 py-14">
        <ContinueWatching />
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
  const film = await resolveHero(api);
  return film === null ? null : <Hero film={film} />;
}

async function CategoryRails() {
  const api = await getServerApi();
  const categories = (await api.listCategories()).filter((category) => category.is_active);

  // Fetched in parallel: six sequential category queries would put the whole page behind the
  // slowest one, six times over.
  const rails = await Promise.all(
    categories.map(async (category) => ({
      category,
      films: (
        await api.listFilms({ categorySlug: category.slug, sort: "curated", pageSize: RAIL_SIZE })
      ).items,
    })),
  );

  const populated = rails.filter((rail) => rail.films.length > 0);

  if (populated.length === 0) {
    return (
      <EmptyState
        title="Nothing published yet"
        description="The catalogue is empty. Once films are published they show up here, newest first."
      />
    );
  }

  return (
    <>
      {populated.map(({ category, films }) => (
        <section key={category.id}>
          <SectionHeading title={category.name} href={routes.category(category.slug)} />
          <FilmRail label={`${category.name} films`}>
            {films.map((film) => (
              <li key={film.id} className={RAIL_ITEM}>
                <FilmCard film={film} sizes="(min-width: 640px) 15rem, 13.5rem" />
              </li>
            ))}
          </FilmRail>
        </section>
      ))}
    </>
  );
}

async function resolveHero(api: ApiClient) {
  const featured = await api.getFeaturedFilms(1);
  const candidate = featured[0] ?? (await api.listFilms({ sort: "newest", pageSize: 1 })).items[0];
  return candidate === undefined ? null : api.getFilmBySlug(candidate.slug);
}

function HeroSkeleton() {
  return (
    <Container className="pt-24 pb-14 sm:pt-32">
      <div className="flex min-h-[18rem] flex-col justify-end gap-4 sm:min-h-[24rem]">
        <Skeleton className="h-3 w-28 rounded-sm" />
        <Skeleton className="h-12 w-full max-w-xl rounded-sm" />
        <Skeleton className="h-4 w-64 rounded-sm" />
        <Skeleton className="mt-2 h-12 w-40 rounded-pill" />
      </div>
    </Container>
  );
}

function RailsSkeleton() {
  return (
    <div className="flex flex-col gap-14" aria-hidden="true">
      {Array.from({ length: 2 }, (_, section) => (
        <div key={section}>
          <Skeleton className="mb-5 h-5 w-40 rounded-sm" />
          <div className="flex gap-5 overflow-hidden">
            {Array.from({ length: 6 }, (_, card) => (
              <PosterSkeleton key={card} className={RAIL_ITEM} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
