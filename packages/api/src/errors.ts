import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Every failure this package can produce, as a closed set. Callers branch on `code`; the
 * message is for humans and the `cause` keeps the original error for logs.
 */
export type ApiErrorCode =
  "not_found" | "forbidden" | "conflict" | "invalid_request" | "invalid_response" | "query_failed";

/**
 * The one error type this package throws.
 *
 * `invalid_response` is the interesting one: it means the database returned a shape the Zod
 * schema rejected. Surfacing that at the boundary is the whole point — the alternative is
 * `undefined` turning up three components deep with nothing to say about where it came from.
 */
export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ApiError";
    this.code = code;
  }

  /** Maps the SQLSTATE-ish codes PostgREST returns onto this package's vocabulary. */
  static fromPostgrest(error: PostgrestError, context: string): ApiError {
    const code = postgrestCodeToApiCode(error.code);
    return new ApiError(code, `${context}: ${error.message}`, error);
  }
}

function postgrestCodeToApiCode(code: string | undefined): ApiErrorCode {
  switch (code) {
    // insufficient_privilege — an RLS policy or a function guard rejected the write.
    case "42501":
      return "forbidden";
    case "23505":
      return "conflict";
    // Foreign key violation: the row points at something that is not there.
    case "23503":
      return "invalid_request";
    // PostgREST's "no rows returned" for .single().
    case "PGRST116":
      return "not_found";
    default:
      return "query_failed";
  }
}

/** True when `error` is this package's error. Narrower and cheaper than `instanceof` chains. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
