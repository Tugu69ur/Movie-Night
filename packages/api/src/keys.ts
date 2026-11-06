import type { FilmQuery } from "@movienight/types";

/**
 * Every TanStack Query key in the product. Never write an inline array literal at a call site
 * (CLAUDE.md): an invalidation that misses by one element fails silently and looks like a
 * caching bug for the rest of the afternoon.
 */
export const queryKeys = {
  all: ["movienight"] as const,

  categories: {
    all: () => [...queryKeys.all, "categories"] as const,
    list: () => [...queryKeys.categories.all(), "list"] as const,
    detail: (slug: string) => [...queryKeys.categories.all(), "detail", slug] as const,
  },

  films: {
    all: () => [...queryKeys.all, "films"] as const,
    /**
     * The query object is normalised before it enters the key so that `{ page: 1, sort: 'newest' }`
     * and `{ sort: 'newest' }` are one cache entry rather than two.
     */
    list: (query: FilmQuery) => [...queryKeys.films.all(), "list", filmQueryKey(query)] as const,
    detail: (slug: string) => [...queryKeys.films.all(), "detail", slug] as const,
    byId: (id: string) => [...queryKeys.films.all(), "byId", id] as const,
    featured: (limit: number) => [...queryKeys.films.all(), "featured", limit] as const,
    related: (filmId: string, limit: number) =>
      [...queryKeys.films.all(), "related", filmId, limit] as const,
    seriesEpisodes: (seriesSlug: string) =>
      [...queryKeys.films.all(), "series-episodes", seriesSlug] as const,
    categoriesOf: (filmId: string) => [...queryKeys.films.all(), "categories", filmId] as const,
  },

  progress: {
    all: () => [...queryKeys.all, "progress"] as const,
    continueWatching: (userId: string) =>
      [...queryKeys.progress.all(), "continue", userId] as const,
    forFilm: (userId: string, filmId: string) =>
      [...queryKeys.progress.all(), "film", userId, filmId] as const,
    history: (userId: string) => [...queryKeys.progress.all(), "history", userId] as const,
  },

  favorites: {
    all: () => [...queryKeys.all, "favorites"] as const,
    list: (userId: string) => [...queryKeys.favorites.all(), "list", userId] as const,
    forFilm: (userId: string, filmId: string) =>
      [...queryKeys.favorites.all(), "film", userId, filmId] as const,
  },

  admin: {
    all: () => [...queryKeys.all, "admin"] as const,
    stats: () => [...queryKeys.admin.all(), "stats"] as const,
    films: (query: FilmQuery) => [...queryKeys.admin.all(), "films", filmQueryKey(query)] as const,
    slug: (slug: string, exceptId?: string) =>
      [...queryKeys.admin.all(), "slug", slug, exceptId ?? null] as const,
  },

  profile: {
    all: () => [...queryKeys.all, "profile"] as const,
    detail: (userId: string) => [...queryKeys.profile.all(), "detail", userId] as const,
  },
} as const;

/** Stable, key-sorted, undefined-free projection of a film query. */
export function filmQueryKey(query: FilmQuery): Record<string, unknown> {
  const entries = Object.entries(query).filter(([, value]) => value !== undefined && value !== "");
  entries.sort(([a], [b]) => a.localeCompare(b));
  return Object.fromEntries(entries);
}
