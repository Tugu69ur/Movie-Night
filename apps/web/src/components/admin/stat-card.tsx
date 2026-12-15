import { formatCount } from "@movienight/format";

/**
 * One number on the dashboard.
 *
 * A `dl` rather than a div with two spans: the label and the value are a term and its definition,
 * and marking them up as one lets a screen reader announce "Published, 12" instead of two
 * unrelated fragments.
 */
export function StatCard({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: number | string;
  detail?: string;
  accent?: boolean;
}) {
  return (
    <dl className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-surface p-4 sm:p-5">
      {accent ? (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/80 to-transparent"
        />
      ) : null}
      <dt className="text-[0.68rem] font-bold tracking-[0.14em] text-ink-faint uppercase">{label}</dt>
      <dd className="mt-2 font-display text-[clamp(1.45rem,3vw,2rem)] leading-none font-extrabold tabular-nums tracking-tight text-ink">
        {typeof value === "number" ? formatCount(value, "mn") : value}
      </dd>
      {detail ? (
        <dd
          className={
            accent ? "mt-3 truncate text-xs font-semibold text-accent" : "mt-3 truncate text-xs text-ink-muted"
          }
        >
          {detail}
        </dd>
      ) : null}
    </dl>
  );
}
