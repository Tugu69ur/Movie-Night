import type { Metadata } from "next";
import { CategoryCard } from "@/components/category/category-card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { getServerApi } from "@/lib/api";

export const metadata: Metadata = {
  title: "Categories",
  description: "Every collection of short films on Movie Night.",
};

export default async function CategoriesPage() {
  const api = await getServerApi();
  // RLS already hides inactive categories from a viewer; the filter is what stops an admin
  // session from being shown drafts of the catalogue on a public browse page.
  const categories = (await api.listCategories()).filter((category) => category.is_active);

  return (
    <Container className="py-10 sm:py-14">
      <header className="mb-9 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
            Find your next watch
          </p>
          <h1 className="font-display text-title font-extrabold tracking-tight text-balance">
            Browse by mood
          </h1>
          <p className="mt-3 max-w-2xl text-prose text-ink-muted">
            Explore short films by the stories and feelings you’re in the mood for.
          </p>
        </div>
        <p className="rounded-pill border border-white/10 bg-surface px-4 py-2 text-sm text-ink-muted">
          <span className="font-semibold text-ink">{categories.length}</span>{" "}
          {categories.length === 1 ? "collection" : "collections"}
        </p>
      </header>

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Nothing has been published into a category. Check back once the catalogue fills out."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li key={category.id}>
              <CategoryCard category={category} />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
