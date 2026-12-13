/**
 * The parts with no database in them: key construction, the search query builder, the pagination
 * envelope, and the error mapping. Fast, and they run everywhere — including where PGlite cannot.
 */
import { describe, expect, it } from "vitest";
import { PostgrestError } from "@supabase/supabase-js";
import { paginated, rangeFor } from "@movienight/types";
import { filmQueryKey, queryKeys } from "../src/keys";
import { buildTsQuery } from "../src/search";
import { ApiError, describeError, isApiError, isOfflineError } from "../src/errors";
import { createStubVideoProvider } from "../src/video/stub";
import { inProgress, watchedRatio } from "../src/progress";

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

describe("continue-watching bounds", () => {
  const item = (positionSeconds: number, runtime: number | null, completed = false) => ({
    completed,
    position_seconds: positionSeconds,
    film: { runtime_seconds: runtime },
  });

  it("keeps a film the viewer is genuinely part-way through", () => {
    expect(inProgress(item(300, 900))).toBe(true);
    expect(watchedRatio(item(300, 900))).toBeCloseTo(1 / 3);
  });

  it("drops one barely started, so an accidental tap does not colonise the rail", () => {
    // 4% — under the 5% floor.
    expect(inProgress(item(36, 900))).toBe(false);
  });

  it("drops one effectively finished, even when nothing marked it complete", () => {
    // 96% — over the 95% ceiling. Credits are not something to resume into.
    expect(inProgress(item(864, 900))).toBe(false);
  });

  it("treats the boundaries themselves as in progress", () => {
    expect(inProgress(item(45, 900))).toBe(true);
    expect(inProgress(item(855, 900))).toBe(true);
  });

  it("respects the completed flag regardless of position", () => {
    expect(inProgress(item(300, 900, true))).toBe(false);
  });

  it("keeps a started film whose runtime is unknown rather than losing it to missing metadata", () => {
    expect(watchedRatio(item(300, null))).toBeNull();
    expect(inProgress(item(300, null))).toBe(true);
    expect(inProgress(item(0, null))).toBe(false);
  });

  it("does not divide by a nonsense runtime", () => {
    expect(watchedRatio(item(300, 0))).toBeNull();
  });
});

describe("isOfflineError", () => {
  it("recognises the bare TypeError each engine throws for a request that never left", () => {
    expect(isOfflineError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isOfflineError(new TypeError("Load failed"))).toBe(true);
    expect(isOfflineError(new TypeError("Network request failed"))).toBe(true);
  });

  it("looks through the cause, because ApiError wraps whatever it was handed", () => {
    const wrapped = new ApiError(
      "query_failed",
      "listFilms: failed",
      new TypeError("fetch failed"),
    );
    expect(isOfflineError(wrapped)).toBe(true);
  });

  it("does not mistake a server-side failure for a lost connection", () => {
    expect(isOfflineError(new ApiError("forbidden", "createFilm: denied"))).toBe(false);
    expect(isOfflineError(new Error("column does not exist"))).toBe(false);
    expect(isOfflineError("not an error at all")).toBe(false);
  });
});

describe("describeError", () => {
  it("gives each ApiError code its own sentence", () => {
    expect(describeError(new ApiError("rate_limited", "searchFilmIds: too fast"))).toMatch(
      /too many requests/i,
    );
    expect(describeError(new ApiError("forbidden", "createFilm: denied"))).toMatch(/permission/i);
    expect(describeError(new ApiError("conflict", "createFilm: duplicate"))).toMatch(
      /already exists/i,
    );
  });

  it("never leaks the internal message, which names a query and sometimes a column", () => {
    const message = describeError(
      new ApiError("invalid_response", "listFilms: films.poster_path expected string"),
    );
    expect(message).not.toContain("poster_path");
    expect(message).not.toContain("listFilms");
  });

  it("prefers offline over the code, because that is the actionable half", () => {
    const wrapped = new ApiError("query_failed", "listFilms: failed", new TypeError("Load failed"));
    expect(describeError(wrapped)).toMatch(/offline/i);
  });

  it("falls back to the caller's own wording for anything it does not recognise", () => {
    expect(describeError(new Error("boom"), "The save failed.")).toBe("The save failed.");
    expect(describeError(new ApiError("query_failed", "x"), "The save failed.")).toBe(
      "The save failed.",
    );
  });

  it("returns Mongolian viewer-facing messages when requested", () => {
    expect(describeError(new ApiError("forbidden", "internal message"), "Алдаа.", "mn")).toBe(
      "Танд энэ үйлдлийг хийх эрх байхгүй.",
    );
    expect(
      describeError(
        new ApiError("query_failed", "internal message", new TypeError("fetch failed")),
        "Алдаа.",
        "mn",
      ),
    ).toContain("Интернэт холболтгүй байна.");
  });
});
