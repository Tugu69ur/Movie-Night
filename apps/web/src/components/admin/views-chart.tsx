import type { AdminDashboardAnalytics } from "@movienight/types";
import { formatCount } from "@movienight/format";
import Link from "next/link";
import { routes } from "@/lib/routes";

const PERIODS = [7, 30, 90] as const;

/** A lightweight, accessible SVG chart with no client bundle or chart-library dependency. */
export function ViewsChart({
  points,
  period,
}: {
  points: AdminDashboardAnalytics["viewsByDay"];
  period: number;
}) {
  const values = points.map((point) => point.views);
  const maximum = Math.max(1, ...values);
  const coordinates = values.map((value, index) => {
    const x = points.length <= 1 ? 360 : 24 + (index / (points.length - 1)) * 672;
    const y = 202 - (value / maximum) * 166;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = coordinates.join(" ");
  const area = `24,210 ${line} 696,210`;
  const firstDay = points[0]?.day;
  const lastDay = points.at(-1)?.day;
  const dateLabel = (value: string | undefined) =>
    value === undefined
      ? "—"
      : new Intl.DateTimeFormat("mn-MN", { month: "short", day: "numeric", timeZone: "UTC" }).format(
          new Date(`${value}T12:00:00Z`),
        );

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-ink-faint uppercase">
            Үзэлтийн идэвх
          </p>
          <h2 className="mt-1 font-display text-xl font-bold">Сүүлийн {period} хоног</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden rounded-pill border border-white/[0.08] bg-ground/70 px-3 py-1.5 text-xs font-medium text-ink-muted sm:inline-flex">
            {formatCount(points.reduce((sum, point) => sum + point.views, 0), "mn")} үзэлт
          </span>
        <nav aria-label="Графикийн хугацаа" className="flex rounded-pill bg-ground p-1">
            {PERIODS.map((days) => (
              <Link
                key={days}
                href={routes.adminPeriod(days)}
                aria-current={period === days ? "page" : undefined}
                className={period === days
                  ? "rounded-pill bg-surface-raised px-2.5 py-1.5 text-xs font-bold text-accent"
                  : "rounded-pill px-2.5 py-1.5 text-xs font-semibold text-ink-faint transition-colors hover:text-ink"}
              >
                {days}х
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <div
        className="mt-5 overflow-hidden"
        role="img"
        aria-label={`Сүүлийн ${period} хоногийн өдөр тутмын үзэлтийн график`}
      >
        <svg viewBox="0 0 720 230" className="h-auto w-full" preserveAspectRatio="none">
          {[36, 91, 146, 201].map((y) => (
            <line
              key={y}
              x1="24"
              x2="696"
              y1={y}
              y2={y}
              stroke="rgb(255 255 255 / 0.08)"
              strokeDasharray="4 7"
            />
          ))}
          <polygon points={area} fill="url(#views-fill)" />
          {coordinates.length > 1 ? (
            <polyline
              points={line}
              fill="none"
              stroke="#f0b429"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <defs>
            <linearGradient id="views-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#f0b429" stopOpacity="0.27" />
              <stop offset="100%" stopColor="#f0b429" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] font-medium text-ink-faint">
        <span>{dateLabel(firstDay)}</span>
        <span>Өдөр тутмын кино үзэлт</span>
        <span>{dateLabel(lastDay)}</span>
      </div>
      <ol className="sr-only">
        {points.map((point) => (
          <li key={point.day}>{point.day}: {formatCount(point.views, "mn")} үзэлт</li>
        ))}
      </ol>
    </section>
  );
}
