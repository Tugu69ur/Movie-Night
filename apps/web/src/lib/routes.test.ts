import { describe, expect, it } from "vitest";
import { routes, safeNext } from "./routes";

describe("routes.category", () => {
  it("omits the defaults so the canonical URL has no query string", () => {
    expect(routes.category("drama")).toBe("/category/drama");
    expect(routes.category("drama", { sort: "newest", page: 1 })).toBe("/category/drama");
  });

  it("carries a non-default sort and page", () => {
    expect(routes.category("drama", { sort: "most_viewed", page: 3 })).toBe(
      "/category/drama?sort=most_viewed&page=3",
    );
  });

  it("encodes the slug", () => {
    expect(routes.category("a b")).toBe("/category/a%20b");
  });
});

describe("routes.search", () => {
  it("drops an empty query", () => {
    expect(routes.search("")).toBe("/search");
    expect(routes.search()).toBe("/search");
  });

  describe("routes.authCallback", () => {
    it("preserves the safe destination and auth flow", () => {
      expect(routes.authCallback("/film/proofreader", "signup")).toBe(
        "/auth/callback?next=%2Ffilm%2Fproofreader&mode=signup",
      );
    });
  });

  it("encodes the query and keeps the page", () => {
    expect(routes.search("the last tram", 2)).toBe("/search?q=the+last+tram&page=2");
  });
});

describe("routes.pricing", () => {
  it("is a viewer route, reachable before an account exists", () => {
    expect(routes.pricing()).toBe("/pricing");
  });

  // The ladder's call to action sends someone to sign up and back. A `next` that survives the
  // round trip is what makes the flow feel like one step instead of two.
  it("round-trips through signup without losing itself", () => {
    expect(routes.signup(routes.pricing())).toBe("/signup?next=%2Fpricing");
  });

  it("produces a next value safeNext would accept", () => {
    const next = new URL(routes.signup(routes.pricing()), "http://x").searchParams.get("next");
    expect(safeNext(next)).toBe("/pricing");
  });
});

describe("safeNext", () => {
  it("keeps a same-origin path", () => {
    expect(safeNext("/film/the-last-tram")).toBe("/film/the-last-tram");
  });

  it("refuses anything that could leave the origin", () => {
    // `//host` is an absolute URL wearing a path's clothes; the rest are the obvious attempts.
    expect(safeNext("//evil.example/steal")).toBe("/");
    expect(safeNext("/\\evil.example/steal")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("javascript:alert(1)")).toBe("/");
    expect(safeNext(null)).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});

describe("routes.adminFilms", () => {
  it("is the bare path when nothing is filtered", () => {
    expect(routes.adminFilms()).toBe("/admin/films");
    expect(routes.adminFilms({ sort: "newest", page: 1, q: "" })).toBe("/admin/films");
  });

  it("carries each filter that is actually set", () => {
    expect(routes.adminFilms({ status: "draft", category: "drama", q: "tram", page: 2 })).toBe(
      "/admin/films?status=draft&category=drama&q=tram&page=2",
    );
  });

  it("encodes an id into the edit path", () => {
    expect(routes.adminFilmEdit("a b")).toBe("/admin/films/a%20b/edit");
  });
});
