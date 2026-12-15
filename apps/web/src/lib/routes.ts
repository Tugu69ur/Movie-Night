import type { Route } from "next";
import type { FilmSort, FilmStatus } from "@movienight/types";

/**
 * Every internal href the viewer builds, in one place.
 *
 * `typedRoutes` checks literal hrefs, but it cannot check a path assembled with a query string at
 * runtime. Confining the assertion to this file means exactly one place has to be right, and a
 * renamed route breaks the four functions below rather than thirty call sites.
 */
const asRoute = (href: string): Route => href as Route;

export interface CategoryQuery {
  sort?: FilmSort;
  page?: number;
}

/** The admin films table's filter state, as it travels in the URL. */
export interface AdminFilmsQuery {
  status?: FilmStatus;
  category?: string;
  q?: string;
  sort?: FilmSort;
  page?: number;
}

export const routes = {
  home: (): Route => asRoute("/"),
  categories: (): Route => asRoute("/categories"),
  category: (slug: string, query: CategoryQuery = {}): Route => {
    const search = new URLSearchParams();
    if (query.sort !== undefined && query.sort !== "newest") search.set("sort", query.sort);
    if (query.page !== undefined && query.page > 1) search.set("page", String(query.page));
    const encoded = search.toString();
    const suffix = encoded === "" ? "" : `?${encoded}`;
    return asRoute(`/category/${encodeURIComponent(slug)}${suffix}`);
  },
  film: (slug: string): Route => asRoute(`/film/${encodeURIComponent(slug)}`),
  series: (slug: string): Route => asRoute(`/series/${encodeURIComponent(slug)}`),
  search: (query?: string, page?: number): Route => {
    const search = new URLSearchParams();
    if (query !== undefined && query !== "") search.set("q", query);
    if (page !== undefined && page > 1) search.set("page", String(page));
    const encoded = search.toString();
    return asRoute(encoded === "" ? "/search" : `/search?${encoded}`);
  },
  admin: (): Route => asRoute("/admin"),
  adminPeriod: (days: 7 | 30 | 90): Route => asRoute(`/admin?period=${days}`),
  adminFilms: (query: AdminFilmsQuery = {}): Route => {
    const search = new URLSearchParams();
    if (query.status !== undefined) search.set("status", query.status);
    if (query.category !== undefined && query.category !== "") {
      search.set("category", query.category);
    }
    if (query.q !== undefined && query.q !== "") search.set("q", query.q);
    if (query.sort !== undefined && query.sort !== "newest") search.set("sort", query.sort);
    if (query.page !== undefined && query.page > 1) search.set("page", String(query.page));
    const encoded = search.toString();
    return asRoute(encoded === "" ? "/admin/films" : `/admin/films?${encoded}`);
  },
  adminFilmNew: (): Route => asRoute("/admin/films/new"),
  adminFilmEdit: (id: string): Route => asRoute(`/admin/films/${encodeURIComponent(id)}/edit`),
  adminCategories: (): Route => asRoute("/admin/categories"),
  adminCategory: (id: string): Route => asRoute(`/admin/categories/${encodeURIComponent(id)}`),

  favorites: (): Route => asRoute("/favorites"),

  /**
   * The price ladder. Reached signed out from the header and from any locked film, so it is a
   * viewer route rather than an account page — an entitlement is attached to a user, and the user
   * does not exist yet at the point someone decides they want one.
   */
  pricing: (): Route => asRoute("/pricing"),

  login: (next?: string): Route =>
    asRoute(next === undefined ? "/login" : `/login?next=${encodeURIComponent(next)}`),
  signup: (next?: string): Route =>
    asRoute(next === undefined ? "/signup" : `/signup?next=${encodeURIComponent(next)}`),
  authCallback: (next: string, mode: "login" | "signup"): Route => {
    const search = new URLSearchParams({ next, mode });
    return asRoute(`/auth/callback?${search.toString()}`);
  },
} as const;

/**
 * A caller-supplied return path, or home.
 *
 * Only same-origin, path-shaped values are honoured: `?next=https://elsewhere.example` is an
 * open redirect handed to whoever writes the link, and refusing it costs one check. `//host` is
 * rejected too — a protocol-relative URL is an absolute one wearing a path's clothes.
 */
export function safeNext(next: string | null | undefined): Route {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) {
    return routes.home();
  }
  const parsed = new URL(next, "https://8kino.invalid");
  if (parsed.origin !== "https://8kino.invalid") return routes.home();
  return asRoute(`${parsed.pathname}${parsed.search}${parsed.hash}`);
}
