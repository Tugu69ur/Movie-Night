/**
 * Phase 2 acceptance: `listFilms` sorting, filtering and pagination against the seeded database.
 *
 * These run the real query functions against the real migrations and the real seed, through the
 * PostgREST-shaped PGlite client in `pglite-client.ts`. Nothing here is mocked: RLS is live, so
 * "anon sees twelve films" is a policy result, not a fixture.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestClient, ADMIN_ID, VIEWER_ID, type TestClient } from "./pglite-client";
import { getFeaturedFilms, getFilmBySlug, getRelatedFilms, listFilms } from "../src/films";
import { isApiError } from "../src/errors";

/**
 * The seed inserts all twelve published films in one statement, so the `published_at` trigger
 * stamps them with an identical `now()`. That is fine for the RLS proofs and useless for a date
 * sort, so the dates are spread here — deliberately not in title or view-count order, otherwise
 * a broken `newest` would still pass by coincidence.
 */
const PUBLICATION_DATES: ReadonlyArray<readonly [string, string]> = [
  ["do-not-disturb-4b", "2025-09-13"],
  ["return-policy", "2025-06-05"],
  ["paper-weather", "2025-04-02"],
  ["proofreader", "2025-01-19"],
  ["ninety-seconds-of-silence", "2024-09-30"],
  ["thirteen-frames", "2024-08-17"],
  ["low-tide-every-day", "2024-05-21"],
  ["the-last-tram", "2024-03-11"],
  ["grandmother-machine", "2024-01-26"],
  ["the-night-shift-choir", "2023-11-08"],
  ["salt-flats", "2023-07-02"],
  ["the-understudy-waits", "2023-02-14"],
];

const NEWEST_FIRST = PUBLICATION_DATES.map(([slug]) => slug);

const BY_TITLE = [
  "do-not-disturb-4b",
  "grandmother-machine",
  "low-tide-every-day",
  "ninety-seconds-of-silence",
  "paper-weather",
  "proofreader",
  "return-policy",
  "salt-flats",
  "the-last-tram",
  "the-night-shift-choir",
  "the-understudy-waits",
  "thirteen-frames",
];

const BY_VIEWS = [
  "return-policy",
  "paper-weather",
  "proofreader",
  "do-not-disturb-4b",
  "the-last-tram",
  "the-night-shift-choir",
  "the-understudy-waits",
  "grandmother-machine",
  "salt-flats",
  "low-tide-every-day",
  "thirteen-frames",
  "ninety-seconds-of-silence",
];

let client: TestClient;

beforeAll(async () => {
  client = await createTestClient();

  for (const [slug, date] of PUBLICATION_DATES) {
    await client.db.query("update public.films set published_at = $1 where slug = $2", [
      `${date}T12:00:00Z`,
      slug,
    ]);
  }

  await client.actAs("anon");
}, 180_000);

afterAll(async () => {
  await client.close();
});

const slugs = (page: { items: Array<{ slug: string }> }) => page.items.map((film) => film.slug);

describe("listFilms — visibility", () => {
  it("shows an anonymous viewer the twelve published films and neither draft", async () => {
    const page = await listFilms(client.supabase, { pageSize: 100 });

    expect(page.total).toBe(12);
    expect(page.items).toHaveLength(12);
    expect(slugs(page)).not.toContain("unfinished-business");
    expect(page.items.every((film) => film.status === "published")).toBe(true);
  });

  it("derives a public poster URL from the stored path", async () => {
    const page = await listFilms(client.supabase, { pageSize: 100 });
    const film = page.items.find((entry) => entry.slug === "the-last-tram");

    expect(film?.poster_path).toBe("films/the-last-tram.jpg");
    expect(film?.poster_url).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/posters/films/the-last-tram.jpg",
    );
  });
});

describe("listFilms — the five sorts", () => {
  it("newest orders by publication date, descending", async () => {
    const page = await listFilms(client.supabase, { sort: "newest", pageSize: 100 });
    expect(slugs(page)).toEqual(NEWEST_FIRST);
  });

  it("oldest is the exact reverse", async () => {
    const page = await listFilms(client.supabase, { sort: "oldest", pageSize: 100 });
    expect(slugs(page)).toEqual([...NEWEST_FIRST].reverse());
  });

  it("title_asc orders alphabetically", async () => {
    const page = await listFilms(client.supabase, { sort: "title_asc", pageSize: 100 });
    expect(slugs(page)).toEqual(BY_TITLE);
  });

  it("most_viewed orders by view count, descending", async () => {
    const page = await listFilms(client.supabase, { sort: "most_viewed", pageSize: 100 });
    expect(slugs(page)).toEqual(BY_VIEWS);
  });

  it("curated follows film_categories.position and skips the invisible draft", async () => {
    const page = await listFilms(client.supabase, {
      categorySlug: "drama",
      sort: "curated",
      pageSize: 100,
    });

    // Positions 1-4 are published; position 5 is the draft "Unfinished Business", which RLS
    // hides at the join table — the leak the Phase 1 proof covers.
    expect(slugs(page)).toEqual([
      "the-last-tram",
      "salt-flats",
      "proofreader",
      "ninety-seconds-of-silence",
    ]);
    expect(page.total).toBe(4);
  });

  it("rejects curated without a category rather than quietly picking another order", async () => {
    const failure = await listFilms(client.supabase, { sort: "curated" }).catch(
      (error: unknown) => error,
    );

    expect(isApiError(failure)).toBe(true);
    expect(isApiError(failure) ? failure.code : null).toBe("invalid_request");
  });
});

describe("listFilms — filtering", () => {
  it("filters by category", async () => {
    const page = await listFilms(client.supabase, { categorySlug: "comedy", pageSize: 100 });

    expect(slugs(page).sort()).toEqual(["return-policy", "the-understudy-waits"]);
    expect(page.total).toBe(2);
  });

  it("returns an empty page for a category that does not exist", async () => {
    const page = await listFilms(client.supabase, { categorySlug: "film-noir" });

    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.hasMore).toBe(false);
  });

  it("searches titles", async () => {
    const page = await listFilms(client.supabase, { search: "tram" });
    expect(slugs(page)).toEqual(["the-last-tram"]);
  });

  it("searches synopses", async () => {
    const page = await listFilms(client.supabase, { search: "estranged sisters" });
    expect(slugs(page)).toEqual(["salt-flats"]);
  });

  it("prefix-matches the last term, so search-as-you-type works", async () => {
    const page = await listFilms(client.supabase, { search: "proofread" });
    expect(slugs(page)).toEqual(["proofreader"]);
  });

  it("never surfaces a draft through search", async () => {
    const page = await listFilms(client.supabase, { search: "unfinished" });
    expect(page.items).toEqual([]);
  });

  it("combines a category filter with a search", async () => {
    const page = await listFilms(client.supabase, { categorySlug: "drama", search: "night" });
    expect(slugs(page)).toEqual(["the-last-tram"]);
  });

  it("filters a curated list without losing an exact total", async () => {
    const page = await listFilms(client.supabase, {
      categorySlug: "drama",
      sort: "curated",
      search: "copy editor",
    });

    expect(slugs(page)).toEqual(["proofreader"]);
    expect(page.total).toBe(1);
  });
});

describe("listFilms — offset pagination", () => {
  it("pages through the catalogue without repeating or dropping a film", async () => {
    const first = await listFilms(client.supabase, { sort: "title_asc", page: 1, pageSize: 5 });
    const second = await listFilms(client.supabase, { sort: "title_asc", page: 2, pageSize: 5 });
    const third = await listFilms(client.supabase, { sort: "title_asc", page: 3, pageSize: 5 });

    expect(slugs(first)).toEqual(BY_TITLE.slice(0, 5));
    expect(slugs(second)).toEqual(BY_TITLE.slice(5, 10));
    expect(slugs(third)).toEqual(BY_TITLE.slice(10));

    const seen = [...slugs(first), ...slugs(second), ...slugs(third)];
    expect(new Set(seen).size).toBe(12);
  });

  it("reports meta the admin table can page with", async () => {
    const page = await listFilms(client.supabase, { page: 2, pageSize: 5 });

    expect(page).toMatchObject({ page: 2, pageSize: 5, total: 12, pageCount: 3, hasMore: true });
  });

  it("returns an empty page past the end rather than failing", async () => {
    const page = await listFilms(client.supabase, { page: 9, pageSize: 5 });

    expect(page.items).toEqual([]);
    expect(page.total).toBe(12);
    expect(page.hasMore).toBe(false);
  });

  it("keeps pages disjoint when the sort key ties across every row", async () => {
    // Every film published at the same instant is the case the `id` tiebreaker exists for:
    // without it Postgres is free to return ties in any order, and a row appears on both pages.
    await client.db.exec("begin");
    try {
      // The arrange needs to bypass RLS, so it runs before dropping back to anon.
      await client.db.exec("reset role");
      await client.db.exec(
        "update public.films set published_at = timestamptz '2024-06-01 00:00:00+00' " +
          "where status = 'published'",
      );
      await client.actAs("anon");

      const first = await listFilms(client.supabase, { sort: "newest", page: 1, pageSize: 6 });
      const second = await listFilms(client.supabase, { sort: "newest", page: 2, pageSize: 6 });
      const overlap = slugs(first).filter((slug) => slugs(second).includes(slug));

      expect(overlap).toEqual([]);
      expect(new Set([...slugs(first), ...slugs(second)]).size).toBe(12);
    } finally {
      await client.db.exec("rollback");
    }
  });
});

describe("getFilmBySlug", () => {
  it("returns the detail shape with its category chips in curated order", async () => {
    const film = await getFilmBySlug(client.supabase, "the-last-tram");

    expect(film?.title).toBe("The Last Tram");
    expect(film?.cast_members).toEqual(["Joan Ferrer", "Aina Roig"]);
    expect(film?.categories.map((category) => category.slug)).toEqual(["drama", "thriller"]);
    expect(film?.backdrop_url).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/backdrops/films/the-last-tram-bd.jpg",
    );
  });

  it("returns null for a draft when the caller is anonymous", async () => {
    expect(await getFilmBySlug(client.supabase, "unfinished-business")).toBeNull();
  });

  it("returns null for a slug that does not exist", async () => {
    expect(await getFilmBySlug(client.supabase, "nothing-here")).toBeNull();
  });
});

describe("getFeaturedFilms", () => {
  it("returns the featured films, newest first", async () => {
    const featured = await getFeaturedFilms(client.supabase);

    expect(featured.map((film) => film.slug)).toEqual([
      "proofreader",
      "the-last-tram",
      "the-night-shift-choir",
    ]);
  });
});

describe("as a signed-in viewer and as an admin", () => {
  it("shows a plain viewer exactly what anon sees", async () => {
    await client.actAs("authenticated", VIEWER_ID);
    try {
      const page = await listFilms(client.supabase, { pageSize: 100 });
      expect(page.total).toBe(12);
    } finally {
      await client.actAs("anon");
    }
  });

  it("shows an admin the drafts too, and lets them filter to just those", async () => {
    await client.actAs("authenticated", ADMIN_ID);
    try {
      const all = await listFilms(client.supabase, { pageSize: 100 });
      const drafts = await listFilms(client.supabase, { status: "draft", pageSize: 100 });

      expect(all.total).toBe(14);
      expect(slugs(drafts).sort()).toEqual(["unfinished-business", "working-title-two"]);
    } finally {
      await client.actAs("anon");
    }
  });
});

/**
 * Phase 6 acceptance: every sort correct at page 2 and beyond.
 *
 * The failure this guards against is specific. Offset pagination re-runs the query per page, so
 * any sort whose key ties across rows can return the same film on two pages and drop another
 * entirely — the row order within a tie is not stable between queries unless something breaks
 * it. Every sort therefore carries an `id` tiebreaker (docs/PLAN.md §8.4), and this is what
 * proves it: walking a list in small pages must reconstruct exactly the list fetched whole.
 *
 * `most_viewed` and `curated` are the ones that matter most — view counts collide readily, and
 * the seed gives several films the same `position`.
 */
describe("listFilms — page 2 and beyond, per sort", () => {
  const CASES = [
    { sort: "newest" as const, query: {} },
    { sort: "oldest" as const, query: {} },
    { sort: "title_asc" as const, query: {} },
    { sort: "most_viewed" as const, query: {} },
    // Curated only means anything inside a category, and refuses to run without one.
    { sort: "curated" as const, query: { categorySlug: "drama" } },
  ];

  for (const { sort, query } of CASES) {
    it(`${sort} paginates without dropping or repeating a film`, async () => {
      const whole = await listFilms(client.supabase, { ...query, sort, pageSize: 100 });
      const expected = slugs(whole);

      // Two per page, so a twelve-film list is six pages: enough that a wrong offset or an
      // unstable tie shows up rather than hiding inside a single page.
      const pageSize = 2;
      const collected: string[] = [];
      for (let page = 1; page <= Math.ceil(expected.length / pageSize); page += 1) {
        const slice = await listFilms(client.supabase, { ...query, sort, page, pageSize });
        expect(slice.page).toBe(page);
        collected.push(...slugs(slice));
      }

      expect(collected).toEqual(expected);
      expect(new Set(collected).size).toBe(expected.length);
    });
  }

  it("reports the same total on every page, so the pager cannot disagree with itself", async () => {
    for (let page = 1; page <= 6; page += 1) {
      const slice = await listFilms(client.supabase, { sort: "most_viewed", page, pageSize: 2 });
      expect(slice.total).toBe(12);
      expect(slice.pageCount).toBe(6);
      expect(slice.hasMore).toBe(page < 6);
    }
  });
});

describe("getRelatedFilms", () => {
  it("suggests films sharing a category, never the film itself", async () => {
    const tram = await getFilmBySlug(client.supabase, "the-last-tram");
    expect(tram).not.toBeNull();

    const related = await getRelatedFilms(client.supabase, tram?.id ?? "");

    expect(related.length).toBeGreaterThan(0);
    expect(related.map((film) => film.slug)).not.toContain("the-last-tram");

    // Drama's other published members. The draft in that category must not surface as a
    // recommendation — RLS filters the query, so this is a policy result, not a fixture.
    for (const film of related) {
      expect(film.status).toBe("published");
    }
  });

  it("ranks by view count, with a stable tiebreaker", async () => {
    const tram = await getFilmBySlug(client.supabase, "the-last-tram");
    const related = await getRelatedFilms(client.supabase, tram?.id ?? "");

    const counts = related.map((film) => film.view_count);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);

    // Asked twice, answered identically — the property offset pagination depends on.
    const again = await getRelatedFilms(client.supabase, tram?.id ?? "");
    expect(again.map((film) => film.id)).toEqual(related.map((film) => film.id));
  });

  it("honours the limit", async () => {
    const tram = await getFilmBySlug(client.supabase, "the-last-tram");
    const related = await getRelatedFilms(client.supabase, tram?.id ?? "", 2);

    expect(related).toHaveLength(2);
  });

  it("returns nothing for a film in no category, rather than dressing up popular films", async () => {
    // A uuid that matches no film has no memberships, which is the same code path.
    const related = await getRelatedFilms(client.supabase, "00000000-0000-0000-0000-000000000000");

    expect(related).toEqual([]);
  });
});
