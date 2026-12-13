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
    <Container className="py-14">
      <header className="mb-10">
        <h1 className="font-display text-title font-extrabold tracking-tight text-balance">
          Categories
        </h1>
        <p className="mt-3 max-w-2xl text-prose text-ink-muted">
          Six ways into the catalogue. Every film belongs to at least one.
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
