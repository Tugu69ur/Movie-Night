import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FilmCard } from "@/components/film/film-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { getServerContext } from "@/lib/api";
import { routes } from "@/lib/routes";
import { formatCount } from "@movienight/format";

export const metadata: Metadata = {
  title: "Хадгалсан кино",
  description: "Таны хадгалсан кинонууд.",
};

/**
 * The films this viewer saved.
 *
 * Signed-out visitors are redirected to sign in with `?next=/favorites` rather than shown an
 * empty page: there is nothing here to see anonymously, and the page has no meaning without a
 * viewer to own it. The guard is server-side, like the admin one — RLS would return an empty
 * list anyway, but a page that renders "no favourites" to someone who has some is a bug report
 * waiting to happen.
 */
export default async function FavoritesPage() {
  const { api, viewer } = await getServerContext();
  if (viewer === null) redirect(routes.login(routes.favorites()));

  const page = await api.listFavorites(viewer.id, 1, 48);

  return (
    <Container className="py-10 sm:py-14">
      <header className="mb-8">
        <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
          Таны хадгалсан кинонууд
        </p>
        <h1 className="font-display text-title font-bold">Хадгалсан кино</h1>
      </header>
      <p className="mt-2 text-sm text-ink-muted">
        {page.total === 0
          ? "Одоогоор кино хадгалаагүй байна."
          : `${formatCount(page.total, "mn")} кино хадгалсан байна.`}
      </p>

      {page.items.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="Хадгалсан кино алга."
            description="Киноны хуудсанд орж хадгалах товчийг дарна уу. Хадгалсан кино тань мобайл апп дээр ч харагдана."
          />
        </div>
      ) : (
        <ul className="mt-10 grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
          {page.items.map((item) => (
            <li key={item.film.id}>
              <FilmCard film={item.film} headingLevel="h2" />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
