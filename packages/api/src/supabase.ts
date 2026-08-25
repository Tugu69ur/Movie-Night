import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "./errors";

/**
 * The client this package is handed.
 *
 * It is deliberately the untyped `SupabaseClient`: generated database types need
 * `supabase gen types`, which needs a running database, and this package must build on a
 * machine that has neither. Zod is the type boundary instead — every row is parsed before it
 * leaves a query function, so a wrong column name fails loudly at runtime with a message that
 * names the query, rather than quietly typing itself as `any`.
 *
 * Regenerate `packages/types/src/database.ts` with `pnpm db:types` once Docker or a hosted
 * branch is available and this alias can take the generic.
 */
export type MovieNightClient = SupabaseClient;

/** Unwraps a PostgREST result, converting its error into an `ApiError`. */
export function unwrap<T>(
  result: { data: T | null; error: PostgrestError | null },
  context: string,
): T {
  if (result.error !== null) throw ApiError.fromPostgrest(result.error, context);
  if (result.data === null) {
    throw new ApiError("not_found", `${context}: no data returned`);
  }
  return result.data;
}

/** Unwraps a result whose `null` data means "no such row" rather than a failure. */
export function unwrapMaybe<T>(
  result: { data: T | null; error: PostgrestError | null },
  context: string,
): T | null {
  if (result.error !== null) throw ApiError.fromPostgrest(result.error, context);
  return result.data;
}

/** Unwraps a counted list query, where PostgREST reports `count` alongside the rows. */
export function unwrapList(
  result: { data: unknown[] | null; error: PostgrestError | null; count?: number | null },
  context: string,
): { rows: unknown[]; count: number } {
  if (result.error !== null) throw ApiError.fromPostgrest(result.error, context);
  return { rows: result.data ?? [], count: result.count ?? 0 };
}

/** Unwraps a write that returns nothing useful, such as an RPC declared `returns void`. */
export function unwrapVoid(result: { error: PostgrestError | null }, context: string): void {
  if (result.error !== null) throw ApiError.fromPostgrest(result.error, context);
}
