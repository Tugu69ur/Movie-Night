import type {
  Category,
  CategoryInput,
  CategoryUpdate,
  ContinueWatchingItem,
  FavoriteItem,
  FavoriteToggleResult,
  FilmDetail,
  FilmInput,
  FilmQuery,
  FilmSummary,
  FilmUpdate,
  FilmViewInput,
  Paginated,
  WatchProgress,
  WatchProgressInput,
} from "@movienight/types";
import type { MovieNightClient } from "./supabase";
import * as categories from "./categories";
import * as films from "./films";
import * as progress from "./progress";
import * as favorites from "./favorites";
import * as views from "./views";
import * as admin from "./admin";

/**
 * Everything the product can ask the database, bound to one caller-configured Supabase client.
 *
 * The client is injected, never constructed here: web passes a cookie-backed server client or a
 * browser client, mobile passes an `expo-secure-store`-backed one. The moment this package
 * builds its own, it needs to know about `next/headers` or `react-native`, Metro breaks, and
 * forking the data layer starts to look reasonable (CLAUDE.md rule 4).
 */
export interface ApiClient {
  readonly supabase: MovieNightClient;

  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  getCategoryById(id: string): Promise<Category | null>;

  listFilms(query?: FilmQuery): Promise<Paginated<FilmSummary>>;
  getFeaturedFilms(limit?: number): Promise<FilmSummary[]>;
  getFilmBySlug(slug: string): Promise<FilmDetail | null>;
  getFilmById(id: string): Promise<FilmDetail | null>;
  listFilmCategories(filmId: string): Promise<Category[]>;

  getContinueWatching(userId: string, limit?: number): Promise<ContinueWatchingItem[]>;
  getWatchProgress(userId: string, filmId: string): Promise<WatchProgress | null>;
  saveWatchProgress(userId: string, input: WatchProgressInput): Promise<WatchProgress>;

  listFavorites(userId: string, page?: number, pageSize?: number): Promise<Paginated<FavoriteItem>>;
  isFavorited(userId: string, filmId: string): Promise<boolean>;
  toggleFavorite(userId: string, filmId: string): Promise<FavoriteToggleResult>;

  recordFilmView(input: FilmViewInput): Promise<void>;

  createFilm(input: FilmInput): Promise<FilmDetail>;
  updateFilm(id: string, patch: FilmUpdate): Promise<FilmDetail>;
  deleteFilm(id: string): Promise<void>;
  setFilmCategories(
    filmId: string,
    assignments: ReadonlyArray<{ categoryId: string; position?: number }>,
  ): Promise<void>;
  reorderFilmsInCategory(categoryId: string, filmIds: readonly string[]): Promise<void>;
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, patch: CategoryUpdate): Promise<Category>;
  deleteCategory(id: string): Promise<void>;
  reorderCategories(categoryIds: readonly string[]): Promise<void>;
}

/** Binds every query and mutation to one client. */
export function createApiClient(supabase: MovieNightClient): ApiClient {
  return {
    supabase,

    listCategories: () => categories.listCategories(supabase),
    getCategoryBySlug: (slug) => categories.getCategoryBySlug(supabase, slug),
    getCategoryById: (id) => categories.getCategoryById(supabase, id),

    listFilms: (query) => films.listFilms(supabase, query),
    getFeaturedFilms: (limit) => films.getFeaturedFilms(supabase, limit),
    getFilmBySlug: (slug) => films.getFilmBySlug(supabase, slug),
    getFilmById: (id) => films.getFilmById(supabase, id),
    listFilmCategories: (filmId) => films.listFilmCategories(supabase, filmId),

    getContinueWatching: (userId, limit) => progress.getContinueWatching(supabase, userId, limit),
    getWatchProgress: (userId, filmId) => progress.getWatchProgress(supabase, userId, filmId),
    saveWatchProgress: (userId, input) => progress.saveWatchProgress(supabase, userId, input),

    listFavorites: (userId, page, pageSize) =>
      favorites.listFavorites(supabase, userId, page, pageSize),
    isFavorited: (userId, filmId) => favorites.isFavorited(supabase, userId, filmId),
    toggleFavorite: (userId, filmId) => favorites.toggleFavorite(supabase, userId, filmId),

    recordFilmView: (input) => views.recordFilmView(supabase, input),

    createFilm: (input) => admin.createFilm(supabase, input),
    updateFilm: (id, patch) => admin.updateFilm(supabase, id, patch),
    deleteFilm: (id) => admin.deleteFilm(supabase, id),
    setFilmCategories: (filmId, assignments) =>
      admin.setFilmCategories(supabase, filmId, assignments),
    reorderFilmsInCategory: (categoryId, filmIds) =>
      admin.reorderFilmsInCategory(supabase, categoryId, filmIds),
    createCategory: (input) => admin.createCategory(supabase, input),
    updateCategory: (id, patch) => admin.updateCategory(supabase, id, patch),
    deleteCategory: (id) => admin.deleteCategory(supabase, id),
    reorderCategories: (categoryIds) => admin.reorderCategories(supabase, categoryIds),
  };
}
