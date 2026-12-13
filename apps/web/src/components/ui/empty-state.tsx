import type { ReactNode } from "react";

/**
 * The real empty state every list owes its viewer (Phase 3 brief). Never a bare "No results" —
 * an empty list is a dead end unless it says what to do next.
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-border/50 bg-surface px-6 py-16 text-center">
      <p className="font-display text-section font-semibold text-ink">{title}</p>
      <p className="max-w-prose text-sm leading-relaxed text-ink-muted">{description}</p>
      {action !== undefined ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}
