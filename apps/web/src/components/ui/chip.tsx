import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

/** A category chip. A link when it goes somewhere, plain text when it is just a label. */
export function Chip({ href, children }: { href?: Route; children: ReactNode }) {
  const className =
    "inline-flex items-center rounded-pill border border-border/70 bg-surface-raised/70 px-3 py-1.5 text-xs font-medium tracking-wide text-ink-muted uppercase backdrop-blur-sm transition-colors";

  if (href === undefined) return <span className={className}>{children}</span>;

  return (
    <Link href={href} className={`${className} hover:bg-surface-hover hover:text-ink`}>
      {children}
    </Link>
  );
}
