import type { Metadata } from "next";
import Link from "next/link";
import { FilmMiniList } from "@/components/admin/film-mini-list";
import { StatCard } from "@/components/admin/stat-card";
import { buttonClasses } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";
import { requireAdmin } from "@/lib/admin";
import { formatCount } from "@movienight/format";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "Хянах самбар" };

/**
 * The admin landing page.
 *
 * An RSC with no client interactivity at all: every number is read once per request and none of
 * them change without a navigation. `getAdminStats` fires its counts in parallel, so this is one
 * round trip's worth of latency rather than six.
 */
export default async function AdminDashboardPage() {
  const { api } = await requireAdmin();
  const stats = await api.getAdminStats();

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-title font-bold">Хянах самбар</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {formatCount(stats.filmsTotal, "mn")} кино · {formatCount(stats.categoriesTotal, "mn")}{" "}
            ангилал.
          </p>
        </div>
        <Link href={routes.adminFilmNew()} className={buttonClasses("accent", "md")}>
          Шинэ кино
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Нийт кино" value={stats.filmsTotal} />
        <StatCard label="Нийтэлсэн" value={stats.filmsPublished} />
        <StatCard label="Ноорог" value={stats.filmsDraft} />
        <StatCard label="Ангилал" value={stats.categoriesTotal} />
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <section>
          <SectionHeading title="Их үзсэн" href={routes.adminFilms({ sort: "most_viewed" })} />
          <FilmMiniList
            films={stats.topByViews}
            emptyLabel="Одоогоор кино алга."
            trailing={(film) => `${formatCount(film.view_count, "mn")} үзэлт`}
          />
        </section>

        <section>
          <SectionHeading title="Сүүлд нэмэгдсэн" href={routes.adminFilms()} />
          <FilmMiniList films={stats.recentlyAdded} emptyLabel="Одоогоор кино алга." />
        </section>
      </div>
    </div>
  );
}
