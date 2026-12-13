import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { FilmGrid } from "@/components/film/film-grid";
import { SortSelect } from "@/components/film/sort-select";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { buttonClasses } from "@/components/ui/button";
import { getServerApi } from "@/lib/api";
import { formatCount } from "@movienight/format";
import { routes } from "@/lib/routes";
import { readPage, readSort, type RawSearchParams } from "@/lib/search-params";
import { getSeriesEpisodeCounts } from "@/lib/series-presentation";
import Link from "next/link";

const PAGE_SIZE = 24;

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<RawSearchParams>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const api = await getServerApi();
  const category = await api.getCategoryBySlug(slug);

  if (category === null) return { title: "Category not found" };

  const description = category.description ?? `Short films in ${category.name}.`;
  return {
    title: category.name,
    description,
    openGraph: {
      title: category.name,
      description,
      images: category.artwork_url === null ? undefined : [category.artwork_url],
    },
  };
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const [{ slug }, rawSearch] = await Promise.all([params, searchParams]);
  const sort = readSort(rawSearch);
  const page = readPage(rawSearch);

  const api = await getServerApi();
  const category = await api.getCategoryBySlug(slug);
  if (category === null) notFound();

  const films = await api.listFilms({
    categorySlug: slug,
    sort,
    groupSeries: true,
    page,
    pageSize: PAGE_SIZE,
  });
  const seriesEpisodeCounts = await getSeriesEpisodeCounts(api, films.items);

  return (
    <>
      <header className="relative isolate overflow-hidden">
        {category.artwork_url !== null ? (
          <div className="absolute inset-0 -z-10">
            <Image
              src={category.artwork_url}
              alt=""
              fill
              sizes="100vw"
              className="object-cover opacity-40"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-ground via-ground/75 to-ground/40"
            />
          </div>
        ) : null}
        <Container className="pt-12 pb-10 sm:pt-16">
          <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
            Explore collection
          </p>
          <h1 className="font-display text-title font-extrabold tracking-tight text-balance">
            {category.name}
          </h1>
          {category.description !== null ? (
            <p className="mt-3 max-w-2xl text-prose text-ink-muted">{category.description}</p>
          ) : null}
        </Container>
      </header>

      <Container className="pb-14">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <p className="rounded-pill border border-white/10 bg-surface px-4 py-2 text-sm text-ink-muted">
            {films.total === 0
              ? "No films"
              : `${formatCount(films.total)} ${films.total === 1 ? "film" : "films"}`}
            {films.pageCount > 1 ? ` · page ${films.page} of ${films.pageCount}` : ""}
          </p>
          <SortSelect slug={slug} value={sort} />
        </div>

        {films.items.length === 0 ? (
          <EmptyState
            title={`Nothing in ${category.name} yet`}
            description="This category has no published films at the moment. The rest of the catalogue is still open."
            action={
              <Link href={routes.categories()} className={buttonClasses("surface", "md")}>
                Browse all categories
              </Link>
            }
          />
        ) : (
          <>
            <FilmGrid films={films.items} seriesCard seriesEpisodeCounts={seriesEpisodeCounts} />
            <div className="mt-14">
              <Pagination
                meta={films}
                hrefFor={(target) => routes.category(slug, { sort, page: target })}
              />
            </div>
          </>
        )}
      </Container>
    </>
  );
}
