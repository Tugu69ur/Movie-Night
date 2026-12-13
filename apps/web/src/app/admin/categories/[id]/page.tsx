import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryFilmsOrder } from "@/components/admin/category-films-order";
import { requireAdmin } from "@/lib/admin";
import { routes } from "@/lib/routes";

interface CategoryOrderPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: CategoryOrderPageProps): Promise<Metadata> {
  const { id } = await params;
  const { api } = await requireAdmin();
  const category = await api.getCategoryById(id);
  return { title: category === null ? "Ангилал олдсонгүй" : `${category.name} ангиллын дараалал` };
}

/**
 * Curated order within one category.
 *
 * The list is fetched with the `curated` sort, which is the only sort that reads
 * `film_categories.position` — the very column this page rewrites.
 */
export default async function CategoryOrderPage({ params }: CategoryOrderPageProps) {
  const { id } = await params;
  const { api } = await requireAdmin();

  const category = await api.getCategoryById(id);
  if (category === null) notFound();

  const page = await api.listFilms({
    categorySlug: category.slug,
    sort: "curated",
    pageSize: 100,
  });

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          href={routes.adminCategories()}
          className="text-xs font-semibold tracking-wide text-ink-muted uppercase transition-colors hover:text-accent"
        >
          <span aria-hidden="true">← </span>          Бүх ангилал
        </Link>
        <h1 className="font-display text-title font-bold">{category.name}</h1>
        <p className="text-sm text-ink-muted">
          <span className="text-ink">/category/{category.slug}</span> хуудсанд кинонууд ямар
          дарааллаар харагдахыг тохируулна.
        </p>
      </header>

      <CategoryFilmsOrder categoryId={category.id} films={page.items} />
    </div>
  );
}
