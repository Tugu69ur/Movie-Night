import Link from "next/link";
import { formatCount, metaLine } from "@movienight/format";
import type { FilmSummary } from "@movienight/types";
import { routes } from "@/lib/routes";
import { StatusPill } from "./status-pill";

/**
 * A short list of films on the dashboard — top by views, most recently added.
 *
 * Each row links to the edit form rather than the public page: this is the desk, and the thing
 * an admin wants from "Salt Flats has 934 views" is the ability to change it.
 */
export function FilmMiniList({
  films,
  emptyLabel,
  trailing,
}: {
  films: readonly FilmSummary[];
  emptyLabel: string;
  trailing?: (film: FilmSummary) => string;
}) {
  if (films.length === 0) {
    return <p className="px-1 py-6 text-sm text-ink-faint">{emptyLabel}</p>;
  }

  return (
    <ul className="divide-y divide-border">
      {films.map((film) => (
        <li key={film.id}>
          <Link
            href={routes.adminFilmEdit(film.id)}
            className="flex items-center gap-4 rounded-card px-1 py-3 transition-colors hover:bg-surface"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{film.title}</span>
              <span className="mt-0.5 block truncate text-xs text-ink-faint">
                {metaLine([film.release_year, `${formatCount(film.view_count, "mn")} үзэлт`])}
              </span>
            </span>
            {trailing === undefined ? (
              <StatusPill status={film.status} />
            ) : (
              <span className="shrink-0 text-sm tabular-nums text-ink-muted">{trailing(film)}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
