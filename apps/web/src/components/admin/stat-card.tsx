import { formatCount } from "@movienight/format";

/**
 * One number on the dashboard.
 *
 * A `dl` rather than a div with two spans: the label and the value are a term and its definition,
 * and marking them up as one lets a screen reader announce "Published, 12" instead of two
 * unrelated fragments.
 */
export function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <dl className="rounded-card bg-surface-raised px-5 py-4">
      <dt className="text-xs font-semibold tracking-wide text-ink-faint uppercase">{label}</dt>
      <dd className="mt-1.5 font-display text-3xl font-bold tabular-nums">
        {formatCount(value, "mn")}
      </dd>
    </dl>
  );
}
