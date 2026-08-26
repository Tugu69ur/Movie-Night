import type { Metadata } from "next";
import { CategoryManager } from "@/components/admin/category-manager";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Categories" };

export default async function AdminCategoriesPage() {
  const { api } = await requireAdmin();
  const categories = await api.listCategories();

  return (
    <div className="space-y-6">
      <h1 className="font-display text-title font-bold">Categories</h1>
      <CategoryManager categories={categories} />
    </div>
  );
}
