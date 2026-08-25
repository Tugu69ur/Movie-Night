"use client";

import { useQuery, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import type {
  Category,
  ContinueWatchingItem,
  FavoriteItem,
  FilmDetail,
  FilmQuery,
  FilmSummary,
  Paginated,
  WatchProgress,
} from "@movienight/types";
import { useApi } from "../context";
import { queryKeys } from "../keys";

/**
 * One hook per query function, keys always from `queryKeys` (CLAUDE.md).
 *
 * Each hook takes the same `options` escape hatch — `enabled`, `staleTime`, `placeholderData` —
 * minus the parts it owns, so a screen can tune caching without reaching around the hook and
 * rebuilding the key by hand.
 */
type Options<TData> = Omit<UseQueryOptions<TData, Error, TData>, "queryKey" | "queryFn">;

export function useCategories(options?: Options<Category[]>): UseQueryResult<Category[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: () => api.listCategories(),
    ...options,
  });
}

export function useCategory(
  slug: string,
  options?: Options<Category | null>,
): UseQueryResult<Category | null, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.categories.detail(slug),
    queryFn: () => api.getCategoryBySlug(slug),
    ...options,
  });
}

export function useFilms(
  query: FilmQuery = {},
  options?: Options<Paginated<FilmSummary>>,
): UseQueryResult<Paginated<FilmSummary>, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.list(query),
    queryFn: () => api.listFilms(query),
    ...options,
  });
}

export function useFeaturedFilms(
  limit = 5,
  options?: Options<FilmSummary[]>,
): UseQueryResult<FilmSummary[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.featured(limit),
    queryFn: () => api.getFeaturedFilms(limit),
    ...options,
  });
}

export function useFilm(
  slug: string,
  options?: Options<FilmDetail | null>,
): UseQueryResult<FilmDetail | null, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.detail(slug),
    queryFn: () => api.getFilmBySlug(slug),
    ...options,
  });
}

export function useFilmById(
  id: string,
  options?: Options<FilmDetail | null>,
): UseQueryResult<FilmDetail | null, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.byId(id),
    queryFn: () => api.getFilmById(id),
    ...options,
  });
}

/**
 * Signed-in-only rails take the user id as an argument rather than reading a session: this
 * package never touches auth. Pass `null` while the session is still loading and the query
 * stays disabled instead of firing with a placeholder id.
 */
export function useContinueWatching(
  userId: string | null,
  limit = 12,
  options?: Options<ContinueWatchingItem[]>,
): UseQueryResult<ContinueWatchingItem[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.progress.continueWatching(userId ?? "anonymous"),
    queryFn: () => (userId === null ? Promise.resolve([]) : api.getContinueWatching(userId, limit)),
    enabled: userId !== null,
    ...options,
  });
}

export function useWatchProgress(
  userId: string | null,
  filmId: string,
  options?: Options<WatchProgress | null>,
): UseQueryResult<WatchProgress | null, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.progress.forFilm(userId ?? "anonymous", filmId),
    queryFn: () => (userId === null ? Promise.resolve(null) : api.getWatchProgress(userId, filmId)),
    enabled: userId !== null,
    ...options,
  });
}

export function useFavorites(
  userId: string | null,
  page = 1,
  pageSize = 24,
  options?: Options<Paginated<FavoriteItem>>,
): UseQueryResult<Paginated<FavoriteItem>, Error> {
  const api = useApi();
  return useQuery({
    queryKey: [...queryKeys.favorites.list(userId ?? "anonymous"), page, pageSize],
    queryFn: () =>
      userId === null
        ? Promise.resolve({ items: [], page, pageSize, total: 0, pageCount: 0, hasMore: false })
        : api.listFavorites(userId, page, pageSize),
    enabled: userId !== null,
    ...options,
  });
}

export function useIsFavorited(
  userId: string | null,
  filmId: string,
  options?: Options<boolean>,
): UseQueryResult<boolean, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.favorites.forFilm(userId ?? "anonymous", filmId),
    queryFn: () => (userId === null ? Promise.resolve(false) : api.isFavorited(userId, filmId)),
    enabled: userId !== null,
    ...options,
  });
}
