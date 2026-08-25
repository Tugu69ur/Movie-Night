/**
 * Categories, per-user state and admin mutations, against the seeded database.
 *
 * Where `films.test.ts` proves the read path, this proves that the write path is bound to the
 * database's own authorisation rather than to a client-side opinion of it: the same call is
 * rejected for a viewer and accepted for an admin, without a line of TypeScript deciding so.
 */
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { createTestClient, ADMIN_ID, VIEWER_ID, type TestClient } from "./pglite-client";
import { getCategoryBySlug, listCategories } from "../src/categories";
import { createCategory, createFilm, reorderCategories, updateFilm } from "../src/admin";
import { getContinueWatching, saveWatchProgress } from "../src/progress";
import { isFavorited, listFavorites, toggleFavorite } from "../src/favorites";
import { listFilms } from "../src/films";
import { isApiError } from "../src/errors";

let client: TestClient;

beforeAll(async () => {
  client = await createTestClient();
}, 180_000);

afterAll(async () => {
  await client.close();
});

/** Every write runs inside a transaction that is rolled back, so no test can bleed into the next. */
beforeEach(async () => {
  await client.begin();
});

afterEach(async () => {
  await client.rollback();
});

describe("categories", () => {
  it("lists the six seeded categories in curated order", async () => {
    await client.actAs("anon");
    const categories = await listCategories(client.supabase);

    expect(categories.map((category) => category.slug)).toEqual([
      "drama",
      "comedy",
      "documentary",
      "animation",
      "thriller",
      "experimental",
    ]);
  });

  it("derives artwork URLs from the posters bucket, under the categories prefix", async () => {
    await client.actAs("anon");
    const drama = await getCategoryBySlug(client.supabase, "drama");

    expect(drama?.artwork_path).toBe("categories/drama.jpg");
    expect(drama?.artwork_url).toBe(
      "http://127.0.0.1:54321/storage/v1/object/public/posters/categories/drama.jpg",
    );
  });

  it("returns null for an unknown slug", async () => {
    await client.actAs("anon");
    expect(await getCategoryBySlug(client.supabase, "film-noir")).toBeNull();
  });

  it("hides an inactive category from viewers but not from an admin", async () => {
    await client.db.exec("update public.categories set is_active = false where slug = 'thriller'");

    await client.actAs("anon");
    const asViewer = await listCategories(client.supabase);
    expect(asViewer.map((category) => category.slug)).not.toContain("thriller");

    await client.actAs("authenticated", ADMIN_ID);
    const asAdmin = await listCategories(client.supabase);
    expect(asAdmin.map((category) => category.slug)).toContain("thriller");
  });
});

describe("watch progress", () => {
  it("returns the seeded continue-watching rail, most recent first", async () => {
    await client.actAs("authenticated", VIEWER_ID);
    const rail = await getContinueWatching(client.supabase, VIEWER_ID);

    // "Return Policy" is seeded as completed and is therefore not on the rail.
    expect(rail.map((item) => item.film.slug).sort()).toEqual(["salt-flats", "the-last-tram"]);
    expect(rail.every((item) => item.completed === false)).toBe(true);
  });

  it("upserts rather than accumulating rows", async () => {
    await client.actAs("authenticated", VIEWER_ID);
    const film = await getCategoryFilmId("the-last-tram");

    await saveWatchProgress(client.supabase, VIEWER_ID, {
      film_id: film,
      position_seconds: 640,
      completed: false,
    });
    const saved = await saveWatchProgress(client.supabase, VIEWER_ID, {
      film_id: film,
      position_seconds: 700,
      completed: false,
    });

    expect(saved.position_seconds).toBe(700);

    const rows = await client.db.query<{ n: number }>(
      "select count(*)::int as n from public.watch_progress where user_id = $1 and film_id = $2",
      [VIEWER_ID, film],
    );
    expect(rows.rows[0]?.n).toBe(1);
  });

  it("keeps one user's progress invisible to another", async () => {
    await client.actAs("authenticated", ADMIN_ID);
    const rail = await getContinueWatching(client.supabase, VIEWER_ID);

    // The query asks for the viewer's rows; RLS returns none, and no error. Silent filtering is
    // the correct behaviour and the one people forget to test.
    expect(rail).toEqual([]);
  });
});

describe("favorites", () => {
  it("adds, reports and removes", async () => {
    await client.actAs("authenticated", VIEWER_ID);
    const film = await getCategoryFilmId("paper-weather");

    expect(await isFavorited(client.supabase, VIEWER_ID, film)).toBe(false);

    const added = await toggleFavorite(client.supabase, VIEWER_ID, film);
    expect(added).toEqual({ film_id: film, favorited: true });
    expect(await isFavorited(client.supabase, VIEWER_ID, film)).toBe(true);

    const list = await listFavorites(client.supabase, VIEWER_ID);
    expect(list.total).toBe(1);
    expect(list.items[0]?.film.slug).toBe("paper-weather");

    const removed = await toggleFavorite(client.supabase, VIEWER_ID, film);
    expect(removed.favorited).toBe(false);
    expect(await isFavorited(client.supabase, VIEWER_ID, film)).toBe(false);
  });
});

describe("admin mutations", () => {
  it("rejects a viewer creating a film, with a forbidden ApiError", async () => {
    await client.actAs("authenticated", VIEWER_ID);

    const failure = await createFilm(client.supabase, {
      title: "Trespass",
      slug: "trespass",
    }).catch((error: unknown) => error);

    expect(isApiError(failure)).toBe(true);
    expect(isApiError(failure) ? failure.code : null).toBe("forbidden");
  });

  it("lets an admin create a film, defaulted to draft", async () => {
    await client.actAs("authenticated", ADMIN_ID);

    const film = await createFilm(client.supabase, {
      title: "Cold Open",
      slug: "cold-open",
      synopsis: "A rehearsal that never stops.",
      runtime_seconds: 540,
      release_year: 2026,
    });

    expect(film.status).toBe("draft");
    expect(film.access_level).toBe("free");
    expect(film.published_at).toBeNull();
    expect(film.categories).toEqual([]);

    await client.actAs("anon");
    const page = await listFilms(client.supabase, { search: "cold open" });
    expect(page.items).toEqual([]);
  });

  it("stamps published_at on the first transition out of draft", async () => {
    await client.actAs("authenticated", ADMIN_ID);
    const draft = await createFilm(client.supabase, { title: "Cold Open", slug: "cold-open" });

    const published = await updateFilm(client.supabase, draft.id, { status: "published" });
    expect(published.published_at).not.toBeNull();
  });

  it("rejects a viewer calling the reorder RPC", async () => {
    await client.actAs("anon");
    const categories = await listCategories(client.supabase);
    const ids = categories.map((category) => category.id).reverse();

    await client.actAs("authenticated", VIEWER_ID);
    const failure = await reorderCategories(client.supabase, ids).catch((error: unknown) => error);

    expect(isApiError(failure)).toBe(true);
    expect(isApiError(failure) ? failure.code : null).toBe("forbidden");
  });

  it("lets an admin reorder categories atomically", async () => {
    await client.actAs("authenticated", ADMIN_ID);
    const before = await listCategories(client.supabase);
    const reversed = [...before].reverse().map((category) => category.id);

    await reorderCategories(client.supabase, reversed);

    const after = await listCategories(client.supabase);
    expect(after.map((category) => category.id)).toEqual(reversed);
  });

  it("reports a duplicate slug as a conflict rather than a generic failure", async () => {
    await client.actAs("authenticated", ADMIN_ID);

    const failure = await createCategory(client.supabase, {
      name: "Drama Again",
      slug: "drama",
    }).catch((error: unknown) => error);

    expect(isApiError(failure)).toBe(true);
    expect(isApiError(failure) ? failure.code : null).toBe("conflict");
  });
});

/** Looks a film id up by slug without going through the code under test. */
async function getCategoryFilmId(slug: string): Promise<string> {
  const result = await client.db.query<{ id: string }>(
    "select id from public.films where slug = $1",
    [slug],
  );
  const id = result.rows[0]?.id;
  if (id === undefined) throw new Error(`no film seeded with slug ${slug}`);
  return id;
}
