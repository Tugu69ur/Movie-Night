/**
 * The parts with no database in them: key construction, the search query builder, the pagination
 * envelope, and the error mapping. Fast, and they run everywhere — including where PGlite cannot.
 */
import { describe, expect, it } from "vitest";
import { PostgrestError } from "@supabase/supabase-js";
import { paginated, rangeFor } from "@movienight/types";
import { filmQueryKey, queryKeys } from "../src/keys";
import { buildTsQuery } from "../src/search";
import { ApiError, isApiError } from "../src/errors";
import { createStubVideoProvider } from "../src/video/stub";

describe("queryKeys", () => {
  it("namespaces everything under one root so a global invalidation is possible", () => {
    expect(queryKeys.films.detail("salt-flats")).toEqual([
      "movienight",
      "films",
      "detail",
      "salt-flats",
    ]);
    expect(queryKeys.categories.list()).toEqual(["movienight", "categories", "list"]);
  });

  it("normalises a film query so equivalent requests share one cache entry", () => {
    const a = filmQueryKey({ sort: "newest", page: 1, search: undefined });
    const b = filmQueryKey({ page: 1, sort: "newest" });

    expect(a).toEqual(b);
    expect(Object.keys(a)).toEqual(["page", "sort"]);
  });
});

describe("buildTsQuery", () => {
  it("ANDs the terms and prefix-matches the last one", () => {
    expect(buildTsQuery("night shift choir")).toBe("night & shift & choir:*");
  });

  it("drops punctuation rather than passing it to the tsquery parser", () => {
    // to_tsquery takes an operator language; unfiltered input is a syntax error at best.
    expect(buildTsQuery("low tide, every day!")).toBe("low & tide & every & day:*");
    expect(buildTsQuery("  ' | & ! ( ) ")).toBeNull();
  });

  it("returns null for an empty search rather than a query matching everything", () => {
    expect(buildTsQuery("")).toBeNull();
  });
});

describe("pagination", () => {
  it("computes inclusive PostgREST range bounds", () => {
    expect(rangeFor(1, 24)).toEqual({ from: 0, to: 23 });
    expect(rangeFor(3, 10)).toEqual({ from: 20, to: 29 });
  });

  it("reports hasMore from the exact total", () => {
    expect(paginated([1, 2], 1, 2, 5)).toMatchObject({ pageCount: 3, hasMore: true });
    expect(paginated([5], 3, 2, 5)).toMatchObject({ pageCount: 3, hasMore: false });
    expect(paginated([], 1, 24, 0)).toMatchObject({ pageCount: 0, hasMore: false });
  });
});

describe("ApiError", () => {
  it("keeps the original failure as its cause", () => {
    const cause = new Error("connection reset");
    const error = new ApiError("query_failed", "listFilms failed", cause);

    expect(isApiError(error)).toBe(true);
    expect(error.cause).toBe(cause);
    expect(isApiError(new Error("something else"))).toBe(false);
  });

  it("maps PostgREST codes onto the vocabulary callers branch on", () => {
    const denied = new PostgrestError({
      message: "new row violates row-level security policy",
      details: "",
      hint: "",
      code: "42501",
    });
    const missing = new PostgrestError({
      message: "JSON object requested",
      details: "",
      hint: "",
      code: "PGRST116",
    });

    expect(ApiError.fromPostgrest(denied, "createFilm").code).toBe("forbidden");
    expect(ApiError.fromPostgrest(missing, "getFilmById").code).toBe("not_found");
  });
});

describe("the stub video provider", () => {
  it("serves a real HLS manifest so the player is exercised before Mux lands", () => {
    const provider = createStubVideoProvider();

    expect(provider.name).toBe("stub");
    expect(provider.getPlaybackUrl("anything")).toMatch(/\.m3u8$/);
  });

  it("trusts nothing from an unsigned webhook", () => {
    const provider = createStubVideoProvider();
    expect(provider.verifyWebhook("{}", new Headers())).toBeNull();
  });
});
