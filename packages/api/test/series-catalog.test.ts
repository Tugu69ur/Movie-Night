import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listFilms } from "../src/films";
import { createTestClient, type TestClient } from "./pglite-client";

let client: TestClient;

beforeAll(async () => {
  client = await createTestClient();
  await client.actAs("anon");
}, 180_000);

afterAll(async () => {
  await client.close();
});

describe("series catalogue entries", () => {
  it("groups episodes before pagination and keeps curated totals accurate", async () => {
    const seriesSlug = "catalog-test-series";

    try {
      await client.actAs("service_role");
      await client.db.query(
        `insert into public.films
          (title, slug, series_title, series_slug, episode_number, status, video_status)
         values
          ('Catalog test — 1-р анги', 'catalog-test-series-01', 'Catalog test', $1, 1, 'published', 'ready'),
          ('Catalog test — 2-р анги', 'catalog-test-series-02', 'Catalog test', $1, 2, 'published', 'ready'),
          ('Catalog test — 3-р анги', 'catalog-test-series-03', 'Catalog test', $1, 3, 'published', 'ready')`,
        [seriesSlug],
      );
      await client.db.query(
        `insert into public.film_categories (film_id, category_id, position)
         select id, (select id from public.categories where slug = 'drama'), 100 + episode_number
         from public.films where series_slug = $1`,
        [seriesSlug],
      );
      await client.actAs("anon");

      const catalogue = await listFilms(client.supabase, { groupSeries: true, pageSize: 100 });
      const seriesEntries = catalogue.items.filter((film) => film.series_slug === seriesSlug);
      expect(seriesEntries.map((film) => film.episode_number)).toEqual([1]);
      expect(catalogue.total).toBe(13);

      const curated = await listFilms(client.supabase, {
        categorySlug: "drama",
        sort: "curated",
        groupSeries: true,
        pageSize: 100,
      });
      expect(
        curated.items
          .filter((film) => film.series_slug === seriesSlug)
          .map((film) => film.episode_number),
      ).toEqual([1]);
      expect(curated.total).toBe(5);
    } finally {
      await client.actAs("service_role");
      await client.db.query("delete from public.films where series_slug = $1", [seriesSlug]);
      await client.actAs("anon");
    }
  });
});
