import type { Metadata } from "next";
import Link from "next/link";
import { AdminFilmFilters } from "@/components/admin/admin-film-filters";
import { AdminFilmsTable } from "@/components/admin/admin-films-table";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { requireAdmin } from "@/lib/admin";
import { formatCount } from "@movienight/format";
import { routes, type AdminFilmsQuery } from "@/lib/routes";
import {
  readCategoryFilter,
  readPage,
  readQuery,
  readSort,
  readStatusFilter,
  type RawSearchParams,
} from "@/lib/search-params";

export const metadata: Metadata = { title: "Films" };

const PAGE_SIZE = 20;

/**
 * The films table.
 *
 * Unlike the viewer's catalogue this deliberately passes no `status` unless one was asked for:
 * an admin session is allowed to see drafts, and the whole point of the desk is that they are
 * listed alongside everything else until someone filters them out.
 */
export default async function AdminFilmsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { api } = await requireAdmin();
  const params = await searchParams;

  const query: AdminFilmsQuery = {
    status: readStatusFilter(params),
    category: readCategoryFilter(params),
    q: readQuery(params),
    sort: readSort(params),
    page: readPage(params),
  };

  const [categories, page] = await Promise.all([
    api.listCategories(),
    api.listAdminFilms({
      status: query.status,
      categorySlug: query.category,
      search: query.q === "" ? undefined : query.q,
      sort: query.sort,
      page: query.page,
      pageSize: PAGE_SIZE,
    }),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-title font-bold">Films</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {formatCount(page.total)}
            {page.total === 1 ? " film" : " films"}
            {query.q === "" ? "" : ` matching “${query.q}”`}
          </p>
        </div>
        <Link href={routes.adminFilmNew()} className={buttonClasses("accent", "md")}>
          New film
        </Link>
      </header>

      <AdminFilmFilters
        categories={categories}
        state={{
          status: query.status,
          category: query.category,
          q: query.q ?? "",
          sort: query.sort ?? "newest",
        }}
      />

      {page.items.length === 0 ? (
        <EmptyState
          title="Nothing here"
          description="No film matches these filters. Try clearing the search or the status."
        />
      ) : (
        <>
          <AdminFilmsTable films={page.items} query={query} />
          <Pagination meta={page} hrefFor={(next) => routes.adminFilms({ ...query, page: next })} />
        </>
      )}
    </div>
  );
}
