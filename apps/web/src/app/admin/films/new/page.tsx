import type { Metadata } from "next";
import { FilmForm } from "@/components/admin/film-form";
import { requireAdmin } from "@/lib/admin";
import { getConfiguredVideoProvider } from "@/lib/video.server";

export const metadata: Metadata = { title: "New film" };

export default async function NewFilmPage() {
  const { api } = await requireAdmin();
  const categories = await api.listCategories();

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-title font-bold">New film</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Saved as a draft until you publish it. Nothing here is visible to viewers before then.
        </p>
      </header>
      <FilmForm categories={categories} videoProvider={getConfiguredVideoProvider()} />
    </div>
  );
}
