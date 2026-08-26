"use client";

import { useMutation, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import type {
  Bucket,
  Category,
  CategoryInput,
  CategoryUpdate,
  FavoriteToggleResult,
  FilmDetail,
  FilmInput,
  FilmUpdate,
  FilmViewInput,
  WatchProgress,
  WatchProgressInput,
} from "@movienight/types";
import { useApi } from "../context";
import { queryKeys } from "../keys";
import type { UploadedImage } from "../storage";

/**
 * Mutations, each invalidating the smallest set of keys that could now be stale.
 *
 * Invalidation is deliberately coarse at the `films.all()` level for admin writes: a film's
 * title change can move it in a `title_asc` list, in a curated rail and in a search result, and
 * enumerating those is a guessing game that goes wrong quietly. Viewer-facing mutations
 * (progress, favorites) invalidate precisely, because they run often.
 */

export function useSaveWatchProgress(
  userId: string,
): UseMutationResult<WatchProgress, Error, WatchProgressInput> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: WatchProgressInput) => api.saveWatchProgress(userId, input),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.progress.forFilm(userId, result.film_id),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.progress.continueWatching(userId),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.progress.history(userId) });
    },
  });
}

export function useToggleFavorite(
  userId: string,
): UseMutationResult<FavoriteToggleResult, Error, string> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (filmId: string) => api.toggleFavorite(userId, filmId),
    onSuccess: (result) => {
      queryClient.setQueryData(
        queryKeys.favorites.forFilm(userId, result.film_id),
        result.favorited,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites.list(userId) });
    },
  });
}

/**
 * Recording a view invalidates nothing.
 *
 * `films.view_count` moves, but re-fetching every open list to show a counter tick one higher is
 * a poor trade — the number is refreshed by the next natural navigation.
 */
export function useRecordFilmView(): UseMutationResult<void, Error, FilmViewInput> {
  const api = useApi();
  return useMutation({ mutationFn: (input: FilmViewInput) => api.recordFilmView(input) });
}

export function useCreateFilm(): UseMutationResult<FilmDetail, Error, FilmInput> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: FilmInput) => api.createFilm(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
    },
  });
}

export function useUpdateFilm(): UseMutationResult<
  FilmDetail,
  Error,
  { id: string; patch: FilmUpdate }
> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }) => api.updateFilm(id, patch),
    onSuccess: (film) => {
      queryClient.setQueryData(queryKeys.films.detail(film.slug), film);
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
    },
  });
}

export function useDeleteFilm(): UseMutationResult<void, Error, string> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.deleteFilm(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
    },
  });
}

export function useSetFilmCategories(): UseMutationResult<
  void,
  Error,
  { filmId: string; assignments: ReadonlyArray<{ categoryId: string; position?: number }> }
> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ filmId, assignments }) => api.setFilmCategories(filmId, assignments),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
    },
  });
}

export function useReorderFilmsInCategory(): UseMutationResult<
  void,
  Error,
  { categoryId: string; filmIds: readonly string[] }
> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ categoryId, filmIds }) => api.reorderFilmsInCategory(categoryId, filmIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
    },
  });
}

export function useCreateCategory(): UseMutationResult<Category, Error, CategoryInput> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CategoryInput) => api.createCategory(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
    },
  });
}

export function useUpdateCategory(): UseMutationResult<
  Category,
  Error,
  { id: string; patch: CategoryUpdate }
> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }) => api.updateCategory(id, patch),
    onSuccess: (category) => {
      queryClient.setQueryData(queryKeys.categories.detail(category.slug), category);
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
    },
  });
}

export function useDeleteCategory(): UseMutationResult<void, Error, string> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.deleteCategory(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.films.all() });
    },
  });
}

export function useReorderCategories(): UseMutationResult<void, Error, readonly string[]> {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (categoryIds: readonly string[]) => api.reorderCategories(categoryIds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
    },
  });
}

/**
 * Uploads one image to a bucket.
 *
 * Invalidates nothing: the row that will point at this path has not been saved yet, and the
 * form holds the returned path until it is. An upload that is never saved leaves an orphan in
 * the bucket, which is the cheaper of the two failure modes — the alternative is a row pointing
 * at an object that was rolled back.
 */
export function useUploadImage(): UseMutationResult<
  UploadedImage,
  Error,
  { bucket: Bucket; path: string; file: Blob }
> {
  const api = useApi();
  return useMutation({
    mutationFn: ({ bucket, path, file }) => api.uploadImage(bucket, path, file),
  });
}
