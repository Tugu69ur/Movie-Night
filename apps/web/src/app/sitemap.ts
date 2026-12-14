import type { MetadataRoute } from "next";
import { listCategories, listFilms } from "@movienight/api";
import { getServerApi } from "@/lib/api";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://8kino.live";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/categories`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${siteUrl}/pricing`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteUrl}/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteUrl}/contact`, changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const api = await getServerApi();
    const categories = await listCategories(api.supabase);
    const filmSlugs: string[] = [];
    let page = 1;
    let hasMore = true;
    while (hasMore) {
      const result = await listFilms(api.supabase, {
        status: "published",
        page,
        pageSize: 100,
        sort: "newest",
      });
      filmSlugs.push(...result.items.map((film) => film.slug));
      hasMore = result.hasMore;
      page += 1;
    }
    const seriesSlugs = new Set<string>();
    let seriesPage = 1;
    let hasSeriesMore = true;
    while (hasSeriesMore) {
      const result = await listFilms(api.supabase, {
        status: "published",
        page: seriesPage,
        pageSize: 100,
        sort: "newest",
        groupSeries: true,
      });
      for (const film of result.items) {
        if (film.series_slug !== null) seriesSlugs.add(film.series_slug);
      }
      hasSeriesMore = result.hasMore;
      seriesPage += 1;
    }

    base.push(
      ...categories.map((category) => ({
        url: `${siteUrl}/category/${category.slug}`,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
      ...[...seriesSlugs].map((slug) => ({
        url: `${siteUrl}/series/${slug}`,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
      ...filmSlugs.map((slug) => ({
        url: `${siteUrl}/film/${slug}`,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    );
  } catch {
    // Keep the public sitemap available if Supabase is temporarily unreachable.
  }

  return base;
}
