import type { Metadata } from "next";
import { FilmGrid } from "@/components/film/film-grid";
import { SearchBox } from "@/components/search/search-box";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { getServerApi } from "@/lib/api";
import { formatCount } from "@movienight/format";
import { routes } from "@/lib/routes";
import { readPage, readQuery, type RawSearchParams } from "@/lib/search-params";
import { getSeriesEpisodeCounts } from "@/lib/series-presentation";

const PAGE_SIZE = 24;

export const metadata: Metadata = {
  title: "Search",
  description: "Search the Movie Night catalogue by title, director, cast or synopsis.",
  // A search results page has nothing to offer an index, and every distinct `?q=` is a new URL.
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const query = readQuery(raw);
  const page = readPage(raw);

  const api = await getServerApi();
  // Full text against `films.search_vector`, not `ILIKE` (docs/PLAN.md §8.7). The last term
  // carries a `:*` prefix, so "tra" already finds "The Last Tram".
  const results =
    query === ""
      ? null
      : await api.listFilms({ search: query, groupSeries: true, page, pageSize: PAGE_SIZE });
  const seriesEpisodeCounts =
    results === null ? new Map<string, number>() : await getSeriesEpisodeCounts(api, results.items);

  return (
    <Container className="py-10 sm:py-14">
      <header className="mb-8">
        <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
          Search the catalogue
        </p>
        <h1 className="font-display text-title font-bold text-balance">Find a film</h1>
      </header>

      <div className="mb-10 max-w-2xl">
        <SearchBox query={query} />
      </div>

      {/* Announced rather than only drawn: with a debounced input, the result count changing is
          the only feedback a screen reader gets that anything happened. */}
      <p role="status" aria-live="polite" className="mb-7 text-sm text-ink-muted">
        {results === null
          ? "Type to search the catalogue."
          : `${formatCount(results.total)} ${results.total === 1 ? "result" : "results"} for “${query}”`}
      </p>

      {results === null ? null : results.items.length === 0 ? (
        <EmptyState
          title="No films match that"
          description="Try a shorter phrase, a director's surname, or a word from the synopsis — search covers all three."
        />
      ) : (
        <>
          <FilmGrid films={results.items} seriesCard seriesEpisodeCounts={seriesEpisodeCounts} />
          <div className="mt-14">
            <Pagination meta={results} hrefFor={(target) => routes.search(query, target)} />
          </div>
        </>
      )}
    </Container>
  );
}
