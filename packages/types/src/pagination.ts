import { z } from "zod";

/**
 * Offset pagination, everywhere (docs/PLAN.md §8.4). `total` is an exact count rather than an
 * estimate because admin tables need jump-to-page, which is the whole reason offset won.
 */
export const pageMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().nonnegative(),
  pageCount: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});

export type PageMeta = z.infer<typeof pageMetaSchema>;

/** A page of `T` plus its meta. Generic, so it is built by a function rather than declared. */
export interface Paginated<T> extends PageMeta {
  items: T[];
}

/** Builds the `Paginated` envelope from a page of rows and an exact total. */
export function paginated<T>(
  items: T[],
  page: number,
  pageSize: number,
  total: number,
): Paginated<T> {
  const pageCount = Math.ceil(total / pageSize);
  return { items, page, pageSize, total, pageCount, hasMore: page < pageCount };
}

/** Postgres `.range()` bounds for a 1-based page. Inclusive at both ends, as PostgREST expects. */
export function rangeFor(page: number, pageSize: number): { from: number; to: number } {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}
