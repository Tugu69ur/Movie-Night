import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmForm } from "@/components/admin/film-form";
import { StatusPill } from "@/components/admin/status-pill";
import { requireAdmin } from "@/lib/admin";
import { getConfiguredVideoProvider } from "@/lib/video.server";
import { formatCount, formatDate } from "@movienight/format";
import { routes } from "@/lib/routes";

interface EditFilmPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: EditFilmPageProps): Promise<Metadata> {
  const { id } = await params;
  const { api } = await requireAdmin();
  const film = await api.getFilmById(id);
  return { title: film === null ? "Film not found" : `Edit ${film.title}` };
}

export default async function EditFilmPage({ params }: EditFilmPageProps) {
  const { id } = await params;
  const { api } = await requireAdmin();

  const [film, categories] = await Promise.all([api.getFilmById(id), api.listCategories()]);
  if (film === null) notFound();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-title font-bold">{film.title}</h1>
          <StatusPill status={film.status} />
        </div>
        <p className="text-sm text-ink-muted">
          {formatCount(film.view_count)} views · updated {formatDate(film.updated_at)} ·{" "}
          {film.status === "published" ? (
            <Link href={routes.film(film.slug)} className="text-accent hover:underline">
              View public page
            </Link>
          ) : (
            <span className="text-ink-faint">not yet public</span>
          )}
        </p>
      </header>
      <FilmForm
        categories={categories}
        film={film}
        videoProvider={getConfiguredVideoProvider()}
      />
    </div>
  );
}
