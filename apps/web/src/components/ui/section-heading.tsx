import type { Route } from "next";
import Link from "next/link";

/**
 * A rail or grid heading with an optional "See all". The link carries the section name in its
 * accessible label — "See all" on its own is useless in a list of links.
 */
export function SectionHeading({
  title,
  href,
  linkLabel = "See all",
}: {
  title: string;
  href?: Route;
  linkLabel?: string;
}) {
  return (
    <div className="mb-5 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-section font-semibold text-ink">{title}</h2>
      {href !== undefined ? (
        <Link
          href={href}
          className="shrink-0 text-xs font-semibold tracking-wide text-ink-muted uppercase transition-colors hover:text-accent"
        >
          {linkLabel}
          <span className="sr-only"> in {title}</span>
          <span aria-hidden="true"> →</span>
        </Link>
      ) : null}
    </div>
  );
}
