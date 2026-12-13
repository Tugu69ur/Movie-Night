import type { Route } from "next";
import Link from "next/link";
import type { PageMeta } from "@movienight/types";
import { cn } from "@/lib/cn";

/**
 * Offset pagination, rendered as links (docs/PLAN.md §8.4).
 *
 * Links rather than buttons on purpose: a page of a catalogue is a distinct URL that has to be
 * shareable, indexable and openable in a new tab. The window keeps first and last always
 * reachable, so a viewer on page 7 of 9 can still get home in one click.
 */
export function Pagination({
  meta,
  hrefFor,
}: {
  meta: PageMeta;
  hrefFor: (page: number) => Route;
}) {
  if (meta.pageCount <= 1) return null;

  const pages = pageWindow(meta.page, meta.pageCount);

  return (
    <nav
      aria-label="Хуудаслалт"
      className="flex flex-wrap items-center justify-center gap-1.5 pt-4"
    >
      <Step
        href={hrefFor(meta.page - 1)}
        label="Өмнөх хуудас"
        glyph="←"
        disabled={meta.page <= 1}
      />

      <ol className="flex flex-wrap items-center justify-center gap-1.5">
        {pages.map((page, index) =>
          page === null ? (
            <li
              key={`gap-${index}`}
              aria-hidden="true"
              className="px-1 text-sm text-ink-faint select-none"
            >
              …
            </li>
          ) : (
            <li key={page}>
              <Link
                href={hrefFor(page)}
                aria-label={`${page}-р хуудас`}
                aria-current={page === meta.page ? "page" : undefined}
                className={cn(
                  "flex h-9 min-w-9 items-center justify-center rounded-pill px-3 text-sm font-medium transition-colors",
                  page === meta.page
                    ? "bg-accent text-accent-ink"
                    : "bg-surface-raised text-ink-muted hover:bg-surface-hover hover:text-ink",
                )}
              >
                {page}
              </Link>
            </li>
          ),
        )}
      </ol>

      <Step
        href={hrefFor(meta.page + 1)}
        label="Дараагийн хуудас"
        glyph="→"
        disabled={!meta.hasMore}
      />
    </nav>
  );
}

function Step({
  href,
  label,
  glyph,
  disabled,
}: {
  href: Route;
  label: string;
  glyph: string;
  disabled: boolean;
}) {
  // A disabled step is rendered as a span, not a link with a dead href: a keyboard user should
  // not be able to tab onto a control that cannot act.
  if (disabled) {
    return (
      <span
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center rounded-pill text-sm text-ink-faint"
      >
        {glyph}
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-pill bg-surface-raised text-sm text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
    >
      <span aria-hidden="true">{glyph}</span>
    </Link>
  );
}

/** First, last, and a window around the current page. `null` is an ellipsis. */
export function pageWindow(current: number, pageCount: number): Array<number | null> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);

  const window = new Set<number>([1, pageCount, current]);
  for (const offset of [-1, 1]) {
    const page = current + offset;
    if (page >= 1 && page <= pageCount) window.add(page);
  }

  const sorted = [...window].sort((a, b) => a - b);
  const output: Array<number | null> = [];
  let previous = 0;

  for (const page of sorted) {
    if (previous !== 0 && page - previous > 1) output.push(null);
    output.push(page);
    previous = page;
  }

  return output;
}
