import type { Route } from "next";
import Link from "next/link";

/**
 * A rail or grid heading with an optional "See all". The link carries the section name in its
 * accessible label — "See all" on its own is useless in a list of links.
 */
export function SectionHeading({
  title,
  href,
  linkLabel = "Бүгдийг үзэх",
}: {
  title: string;
  href?: Route;
  linkLabel?: string;
}) {
  return (
    <div className="mb-5 flex items-baseline justify-between gap-4">
      <h2 className="flex items-center gap-2.5 font-display text-section font-extrabold tracking-tight text-ink">
        <span aria-hidden="true" className="h-4 w-1 shrink-0 rounded-pill bg-accent" />
        {title}
      </h2>
      {href !== undefined ? (
        <Link
          href={href}
          className="shrink-0 text-xs font-semibold tracking-wide text-ink-muted uppercase transition-colors hover:text-accent"
        >
          {linkLabel}
          <span className="sr-only">: {title}</span>
          <span aria-hidden="true"> →</span>
        </Link>
      ) : null}
    </div>
  );
}
