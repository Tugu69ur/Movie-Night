import { z } from "zod";
import { filmSortSchema, type FilmSort } from "@movienight/types";

/**
 * Query strings are a boundary, so Zod parses them (CLAUDE.md rule 2).
 *
 * Every schema here ends in `.catch()`: `?page=banana` is a bad link or a bored visitor, not an
 * exceptional condition, and answering it with page 1 is better than a 500. Rejecting loudly is
 * for data we produced; query strings are data anyone can type.
 */
export type RawSearchParams = Record<string, string | string[] | undefined>;

/** `?sort=a&sort=b` is legal HTTP. The first value wins, as PostgREST and Next both assume. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const pageSchema = z.coerce.number().int().min(1).max(10_000).catch(1);
const sortSchema = filmSortSchema.catch("newest");
const querySchema = z.string().trim().max(200).catch("");

export function readPage(params: RawSearchParams): number {
  return pageSchema.parse(first(params.page));
}

export function readSort(params: RawSearchParams): FilmSort {
  return sortSchema.parse(first(params.sort));
}

export function readQuery(params: RawSearchParams): string {
  return querySchema.parse(first(params.q));
}

/**
 * The post-sign-in return path, unvalidated here on purpose: `safeNext` in `lib/routes.ts` is
 * the one place that decides whether a path is safe to navigate to, and having two opinions
 * about that is how an open redirect gets in.
 */
export function readNext(params: RawSearchParams): string | null {
  return first(params.next) ?? null;
}
