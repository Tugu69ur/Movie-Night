import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Every failure this package can produce, as a closed set. Callers branch on `code`; the
 * message is for humans and the `cause` keeps the original error for logs.
 */
export type ApiErrorCode =
  | "not_found"
  | "forbidden"
  | "conflict"
  | "rate_limited"
  | "invalid_request"
  | "invalid_response"
  | "query_failed";

export type ErrorLocale = "en" | "mn";

const ERROR_MESSAGES: Record<ErrorLocale, Partial<Record<ApiErrorCode, string>>> = {
  en: {
    not_found: "That is no longer there. It may have been removed while this page was open.",
    forbidden: "You do not have permission to do that.",
    conflict: "Something with those details already exists.",
    rate_limited: "Too many requests in a short time. Wait a moment and try again.",
    invalid_request: "Those details were rejected. Check the form and try again.",
    invalid_response: "The server sent something unexpected. This is a bug, not something you did.",
  },
  mn: {
    not_found: "Энэ мэдээлэл олдсонгүй. Хуудас нээлттэй байх үед устсан байж магадгүй.",
    forbidden: "Танд энэ үйлдлийг хийх эрх байхгүй.",
    conflict: "Ийм мэдээлэлтэй бүртгэл аль хэдийн байна.",
    rate_limited: "Хэт олон хүсэлт илгээлээ. Түр хүлээгээд дахин оролдоно уу.",
    invalid_request: "Оруулсан мэдээллийг хүлээн авсангүй. Шалгаж дахин оролдоно уу.",
    invalid_response: "Серверээс хүлээгдээгүй хариу ирлээ. Энэ нь таны буруу биш.",
  },
};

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
    // MN429 — a custom SQLSTATE raised by public.enforce_rate_limit(). Postgres reserves no
    // class for "too many requests", so the database picks one and this is the only place that
    // has to know which.
    case "MN429":
      return "rate_limited";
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

/**
 * Whether a failure is the network rather than the server.
 *
 * `fetch` rejects with a bare `TypeError` when the request never left the device, which is what
 * being offline looks like from inside an app: no status code, no body, nothing to parse. The
 * message differs by engine — "Failed to fetch" on Chromium, "Load failed" on WebKit, "Network
 * request failed" on React Native — so all three are named rather than matched loosely.
 */
export function isOfflineError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (!(error instanceof Error)) return false;

  const message = `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}`;
  return /failed to fetch|load failed|network request failed|networkerror|fetch failed/i.test(
    message,
  );
}

/**
 * A failure, said to a person.
 *
 * Both apps show these, so they live here rather than being written twice with two different
 * tones (CLAUDE.md rule 3). An `ApiError` message names a query and sometimes a column — useful
 * in a log, meaningless in a toast — so the code is what picks the sentence, and the original
 * error stays on `cause` for whoever is reading the console.
 */
export function describeError(
  error: unknown,
  fallback = "That did not work.",
  locale: ErrorLocale = "en",
): string {
  if (isOfflineError(error)) {
    return locale === "mn"
      ? "Интернэт холболтгүй байна. Холболт сэргэсний дараа дахин оролдоно уу."
      : "You appear to be offline. This will work again once you have a connection.";
  }

  if (!isApiError(error)) return fallback;
  return ERROR_MESSAGES[locale][error.code] ?? fallback;
}
