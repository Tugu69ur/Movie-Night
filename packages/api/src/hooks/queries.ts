"use client";

import { useQuery, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import type {
  AdminStats,
  Category,
  ContinueWatchingItem,
  FavoriteItem,
  FilmDetail,
  FilmQuery,
  FilmSummary,
  Paginated,
  Profile,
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

/** Other films in the same categories. Disabled until there is a film id to ask about. */
export function useRelatedFilms(
  filmId: string | null,
  limit = 6,
  options?: Options<FilmSummary[]>,
): UseQueryResult<FilmSummary[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.related(filmId ?? "none", limit),
    queryFn: () => (filmId === null ? Promise.resolve([]) : api.getRelatedFilms(filmId, limit)),
    enabled: filmId !== null,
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

/** Episodes are a series rail, ordered by their one-based episode number. */
export function useSeriesEpisodes(
  seriesSlug: string | null,
  options?: Options<FilmSummary[]>,
): UseQueryResult<FilmSummary[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.films.seriesEpisodes(seriesSlug ?? "none"),
    queryFn: () =>
      seriesSlug === null ? Promise.resolve([]) : api.getSeriesEpisodes(seriesSlug),
    enabled: seriesSlug !== null,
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

/**
 * Everything the viewer has watched, finished films included.
 *
 * Separate from `useContinueWatching` rather than a flag on it: they answer different questions,
 * and sharing a cache entry would mean the profile screen and the home rail invalidating each
 * other for no reason.
 */
export function useWatchHistory(
  userId: string | null,
  limit = 24,
  options?: Options<ContinueWatchingItem[]>,
): UseQueryResult<ContinueWatchingItem[], Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.progress.history(userId ?? "anonymous"),
    queryFn: () => (userId === null ? Promise.resolve([]) : api.getWatchHistory(userId, limit)),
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

/**
 * The admin dashboard's numbers.
 *
 * Kept under its own key namespace rather than reusing `films.list`: an admin list carries
 * drafts, and a cache entry shared with a viewer-facing list is a draft waiting to be rendered
 * to someone who may not see it.
 */
export function useAdminStats(options?: Options<AdminStats>): UseQueryResult<AdminStats, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.admin.stats(),
    queryFn: () => api.getAdminStats(),
    ...options,
  });
}

/** The admin films table. Same `listFilms` underneath; a separate key for the reason above. */
export function useAdminFilms(
  query: FilmQuery = {},
  options?: Options<Paginated<FilmSummary>>,
): UseQueryResult<Paginated<FilmSummary>, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.admin.films(query),
    queryFn: () => api.listFilms(query),
    ...options,
  });
}

/**
 * Whether a film slug is free.
 *
 * Disabled on an empty slug so a half-typed title does not ask the database on every keystroke;
 * the form debounces on top of that.
 */
export function useSlugAvailable(
  slug: string,
  exceptId?: string,
  options?: Options<boolean>,
): UseQueryResult<boolean, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.admin.slug(slug, exceptId),
    queryFn: () => api.isSlugAvailable(slug, exceptId),
    enabled: slug !== "",
    ...options,
  });
}

/**
 * One profile.
 *
 * Chrome that has to know a role — "is there an Admin link in this header?" — reads it here
 * rather than from a server prop, because signing in is a client-side navigation and Next reuses
 * shared layouts across those: a server-rendered answer would stay signed-out until the next full
 * reload. It decides what is *drawn*; `requireAdmin()` on the server decides what is *reachable*.
 */
export function useProfile(
  userId: string | null,
  options?: Options<Profile | null>,
): UseQueryResult<Profile | null, Error> {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.profile.detail(userId ?? "anonymous"),
    queryFn: () => (userId === null ? Promise.resolve(null) : api.getProfile(userId)),
    enabled: userId !== null,
    ...options,
  });
}
