/**
 * Phase 7: the rate limiter, seen from the client package.
 *
 * The database is where the limit lives — `packages/api` never counts anything — so what these
 * assert is the seam: that a limited call comes back as `ApiError { code: "rate_limited" }`
 * rather than as an opaque `query_failed`, and that search still behaves like search when it is
 * nowhere near the limit.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestClient, type TestClient } from "./pglite-client";
import { listFilms } from "../src/films";
import { searchFilmIds } from "../src/search";
import { isApiError, ApiError } from "../src/errors";

let client: TestClient;

beforeAll(async () => {
  client = await createTestClient();
  await client.actAs("anon");
});

afterAll(async () => {
  await client.close();
});

/**
 * Runs `fn` with the role reset.
 *
 * `api_rate_limits` grants nothing to `anon` or `authenticated` — that is the point of it, since
 * a client that could clear its own counters would have no rate limit — so the harness has to
 * step out of the caller's role to touch it, and step back in afterwards.
 */
async function asOwner(fn: () => Promise<void>): Promise<void> {
  await client.db.exec("reset role");
  try {
    await fn();
  } finally {
    await client.actAs("anon");
  }
}

/** Fills a bucket for the shared 'local' actor the harness runs as. */
async function burn(bucket: string, hits: number): Promise<void> {
  await asOwner(async () => {
    await client.db.query("delete from public.api_rate_limits where bucket = $1", [bucket]);
    for (let i = 0; i < hits; i += 1) {
      await client.db.query("select public.enforce_rate_limit($1, $2, 60)", [bucket, hits]);
    }
  });
}

async function clear(bucket: string): Promise<void> {
  await asOwner(async () => {
    await client.db.query("delete from public.api_rate_limits where bucket = $1", [bucket]);
  });
}

/** A limit named in SQL, so the test cannot drift from the migration. */
async function limitOf(name: string): Promise<number> {
  const result = await client.db.query<{ n: number }>(`select public.${name}() as n`);
  const row = result.rows[0];
  if (row === undefined) throw new Error(`no such limit function: ${name}`);
  return row.n;
}

describe("searchFilmIds", () => {
  it("returns matching ids, best match first", async () => {
    await clear("search");
    const ids = await searchFilmIds(client.supabase, "tram");
    expect(ids).not.toBeNull();
    expect(ids?.length).toBeGreaterThan(0);
  });

  it("returns null — not an empty list — when nothing in the input is searchable", async () => {
    await clear("search");
    // The distinction matters: `null` leaves the list unfiltered, `[]` empties it.
    expect(await searchFilmIds(client.supabase, "!!! &&")).toBeNull();
  });

  it("returns an empty list when the query is well formed and matches nothing", async () => {
    await clear("search");
    expect(await searchFilmIds(client.supabase, "zzzznothinghere")).toEqual([]);
  });

  it("honours the cap it is given", async () => {
    await clear("search");
    const ids = await searchFilmIds(client.supabase, "the", 2);
    expect(ids?.length).toBeLessThanOrEqual(2);
  });
});

describe("rate limiting", () => {
  it("surfaces a full search bucket as ApiError { code: 'rate_limited' }", async () => {
    await burn("search", await limitOf("rate_limit_searches_per_minute"));

    const error = await searchFilmIds(client.supabase, "tram").catch((thrown: unknown) => thrown);

    expect(isApiError(error)).toBe(true);
    expect((error as ApiError).code).toBe("rate_limited");
    await clear("search");
  });

  it("stops a search-driven listFilms rather than silently returning everything", async () => {
    await burn("search", await limitOf("rate_limit_searches_per_minute"));

    // The failure mode this guards against: a swallowed limiter error turning a rejected search
    // into an unfiltered catalogue listing, which looks like a working page of wrong results.
    const error = await listFilms(client.supabase, { search: "tram" }).catch(
      (thrown: unknown) => thrown,
    );

    expect(isApiError(error)).toBe(true);
    expect((error as ApiError).code).toBe("rate_limited");
    await clear("search");
  });

  it("lets a list with no search term through a full search bucket", async () => {
    await burn("search", await limitOf("rate_limit_searches_per_minute"));

    const page = await listFilms(client.supabase, { sort: "newest", pageSize: 3 });
    expect(page.items.length).toBe(3);
    await clear("search");
  });
});
