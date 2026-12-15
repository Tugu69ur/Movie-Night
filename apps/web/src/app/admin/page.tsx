import type { Metadata } from "next";
import Link from "next/link";
import { FilmMiniList } from "@/components/admin/film-mini-list";
import { RevenueStatus } from "@/components/admin/revenue-status";
import { StatCard } from "@/components/admin/stat-card";
import { ViewsChart } from "@/components/admin/views-chart";
import { buttonClasses } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";
import { requireAdmin } from "@/lib/admin";
import { formatCount } from "@movienight/format";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Хянах самбар" };

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const period = [7, 30, 90].includes(Number(params.period)) ? Number(params.period) : 30;
  const { api } = await requireAdmin();
  const [stats, analytics] = await Promise.all([
    api.getAdminStats(),
    api.getAdminDashboardAnalytics(period),
  ]);

  const recentSeven = analytics?.viewsByDay.slice(-7).reduce((sum, point) => sum + point.views, 0) ?? 0;
  const previousSeven = analytics?.viewsByDay
    .slice(-14, -7)
    .reduce((sum, point) => sum + point.views, 0) ?? 0;
  const viewsChange =
    previousSeven === 0
      ? null
      : Math.round(((recentSeven - previousSeven) / previousSeven) * 100);
  const generatedAt = new Intl.DateTimeFormat("mn-MN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Ulaanbaatar",
  }).format(new Date());

  return (
    <div className="space-y-8 sm:space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-2 text-xs font-bold tracking-[0.18em] text-accent uppercase">
            8kino · Удирдлага
          </p>
          <h1 className="font-display text-title font-bold">Хянах самбар</h1>
          <p className="mt-2 text-sm text-ink-muted">
            {generatedAt} <span className="mx-1 text-ink-faint" aria-hidden="true">·</span>
            Каталог болон үзэгчдийн тойм
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={routes.adminCategories()} className={buttonClasses("surface", "md")}>
            Ангилал удирдах
          </Link>
          <Link href={routes.adminFilmNew()} className={buttonClasses("accent", "md")}>
            + Шинэ кино
          </Link>
        </div>
      </header>

      {analytics === null ? (
        <section className="rounded-xl border border-accent/20 bg-accent/[0.06] p-4 text-sm leading-6 text-ink-muted">
          <strong className="text-accent">Үзэлтийн тайланг түр харуулах боломжгүй.</strong>{" "}
          Админ самбарын өгөгдлийн сангийн шинэчлэлтийг суулгасны дараа үзэлт, график болон гишүүний
          үзүүлэлтүүд харагдана. Кино, ангилал удирдах боломж хэвээр.
        </section>
      ) : (
      <section
        aria-label={`Сүүлийн ${period} хоногийн үзүүлэлтүүд`}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatCard
          label="Нийт үзэлт"
          value={analytics.views}
          detail={
            viewsChange === null
              ? `Сүүлийн ${period} хоног`
              : `Өмнөх 7 хоногоос ${viewsChange > 0 ? "+" : ""}${viewsChange}%`
          }
          accent
        />
        <StatCard
          label="Үзэгч"
          value={analytics.uniqueViewers}
          detail={`${period} хоног · сессээр тооцов`}
        />
        <StatCard
          label="Үзсэн хугацаа"
          value={`${(analytics.watchSeconds / 3600).toLocaleString("mn-MN", { maximumFractionDigits: 1 })} цаг`}
          detail={`${period} хоногт цугларсан үзсэн хугацаа`}
        />
        <StatCard
          label="Гишүүн"
          value={analytics.members}
          detail={`${formatCount(analytics.activeMembers, "mn")} идэвхтэй · ${formatCount(analytics.newMembers, "mn")} шинэ`}
        />
      </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,0.85fr)]">
        {analytics === null ? null : <ViewsChart points={analytics.viewsByDay} period={period} />}
        <RevenueStatus />
      </div>

      {analytics === null ? null : (
      <section className="grid gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="rounded-2xl border border-white/[0.07] bg-surface p-5 sm:p-6">
          <SectionHeading title="Трендэд орсон кино" />
          {analytics.topFilms.length > 0 ? (
            <ol className="divide-y divide-white/[0.06]">
              {analytics.topFilms.map((film, index) => (
                <li key={film.id} className="flex items-center gap-4 py-3.5 first:pt-1 last:pb-0">
                  <span className="w-7 font-display text-lg font-extrabold tabular-nums text-accent/70">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{film.title}</span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold tabular-nums text-ink">
                      {formatCount(film.views, "mn")}
                    </span>
                    <span className="block text-[0.68rem] text-ink-faint">үзэлт</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-8 text-sm text-ink-muted">Энэ хугацаанд үзэлт бүртгэгдээгүй байна.</p>
          )}
          <p className="mt-5 border-t border-white/[0.06] pt-4 text-xs text-ink-faint">
            Зөвхөн сүүлийн {period} хоногийн үзэлтийг эрэмбэлэв.
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-surface p-5 sm:p-6">
          <SectionHeading title="Каталогийн төлөв" href={routes.adminFilms()} />
          <div className="grid grid-cols-2 gap-3">
            <MiniMetric label="Нийт кино" value={stats.filmsTotal} />
            <MiniMetric label="Нийтэлсэн" value={stats.filmsPublished} />
            <MiniMetric label="Ноорог" value={stats.filmsDraft} />
            <MiniMetric label="Ангилал" value={stats.categoriesTotal} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4 text-xs">
            <span className="rounded-pill bg-white/[0.06] px-3 py-1.5 text-ink-muted">
              Боловсруулж буй видео:
              <strong className="ml-1 text-ink">{formatCount(analytics.videoProcessing, "mn")}</strong>
            </span>
            <span
              className={
                analytics.videoErrored > 0
                  ? "rounded-pill bg-red-400/10 px-3 py-1.5 text-red-300"
                  : "rounded-pill bg-white/[0.06] px-3 py-1.5 text-ink-muted"
              }
            >
              Алдаатай видео: <strong className="ml-1">{formatCount(analytics.videoErrored, "mn")}</strong>
            </span>
          </div>
        </div>
      </section>
      )}

      {analytics === null ? (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Каталогийн тойм">
          <MiniMetric label="Нийт кино" value={stats.filmsTotal} />
          <MiniMetric label="Нийтэлсэн" value={stats.filmsPublished} />
          <MiniMetric label="Ноорог" value={stats.filmsDraft} />
          <MiniMetric label="Ангилал" value={stats.categoriesTotal} />
        </section>
      ) : null}

      <section className="rounded-2xl border border-white/[0.07] bg-surface p-5 sm:p-6">
        <SectionHeading title="Сүүлд нэмэгдсэн" href={routes.adminFilms()} />
        <FilmMiniList films={stats.recentlyAdded} emptyLabel="Одоогоор кино алга." />
      </section>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: number }) {
  return (
    <dl className="rounded-xl bg-ground/70 p-3.5">
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="mt-1 font-display text-xl font-bold tabular-nums">{formatCount(value, "mn")}</dd>
    </dl>
  );
}
