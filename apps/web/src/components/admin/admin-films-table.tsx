import Image from "next/image";
import Link from "next/link";
import type { AdminFilmRow, FilmSort } from "@movienight/types";
import { PosterFallback } from "@/components/film/poster";
import { StatusPill } from "./status-pill";
import { cn } from "@/lib/cn";
import { formatCount, formatDate } from "@movienight/format";
import { routes, type AdminFilmsQuery } from "@/lib/routes";

/**
 * The films table.
 *
 * Sortable headers are links, not buttons: the sort is in the URL, so a header that navigates is
 * both shareable and operable by anything that can follow a link. `aria-sort` on the `th` is what
 * tells a screen reader which column is doing the ordering — the arrow glyph is decorative and
 * marked as such.
 */
export function AdminFilmsTable({
  films,
  query,
}: {
  films: readonly AdminFilmRow[];
  query: AdminFilmsQuery;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
        <caption className="sr-only">
          Films, with poster, title, categories, status, view count and last update
        </caption>
        <thead>
          <tr className="border-b border-border text-xs tracking-wide text-ink-faint uppercase">
            <th scope="col" className="w-14 py-3 pr-3 font-semibold">
              <span className="sr-only">Poster</span>
            </th>
            <SortableHeader
              label="Title"
              sort="title_asc"
              query={query}
              className="min-w-[14rem]"
            />
            <th scope="col" className="px-3 py-3 font-semibold">
              Categories
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Status
            </th>
            <SortableHeader label="Views" sort="most_viewed" query={query} className="text-right" />
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              Updated
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {films.map((film) => (
            <tr key={film.id} className="transition-colors hover:bg-surface">
              <td className="py-3 pr-3">
                <span className="relative block h-14 w-10 overflow-hidden rounded-[0.3rem] bg-surface-raised">
                  {film.poster_url === null ? (
                    <PosterFallback title={film.title} className="text-sm" />
                  ) : (
                    <Image
                      src={film.poster_url}
                      alt=""
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  )}
                </span>
              </td>
              <td className="px-3 py-3">
                <Link
                  href={routes.adminFilmEdit(film.id)}
                  className="font-semibold text-ink transition-colors hover:text-accent"
                >
                  {film.title}
                </Link>
                <span className="mt-0.5 block text-xs text-ink-faint">{film.slug}</span>
              </td>
              <td className="px-3 py-3 text-ink-muted">
                {film.categories.length === 0
                  ? "—"
                  : film.categories.map((category) => category.name).join(", ")}
              </td>
              <td className="px-3 py-3">
                <StatusPill status={film.status} />
              </td>
              <td className="px-3 py-3 text-right tabular-nums text-ink-muted">
                {formatCount(film.view_count)}
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap text-ink-muted">
                {formatDate(film.updated_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * One sortable column header.
 *
 * Clicking the active column flips it where a reverse exists — only `newest`/`oldest` are a true
 * pair, so Title and Views simply re-apply their own sort rather than pretending to toggle.
 */
function SortableHeader({
  label,
  sort,
  query,
  className,
}: {
  label: string;
  sort: FilmSort;
  query: AdminFilmsQuery;
  className?: string;
}) {
  const active = (query.sort ?? "newest") === sort;
  // Title runs A–Z; Views runs highest first. Announcing both as "ascending" would tell a screen
  // reader the opposite of what the column is doing.
  const direction = sort === "title_asc" ? "ascending" : "descending";

  return (
    <th
      scope="col"
      aria-sort={active ? direction : "none"}
      className={cn("px-3 py-3 font-semibold", className)}
    >
      <Link
        href={routes.adminFilms({ ...query, sort, page: 1 })}
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-ink",
          active && "text-accent",
        )}
      >
        {label}
        {active ? <span aria-hidden="true">↓</span> : null}
      </Link>
    </th>
  );
}
