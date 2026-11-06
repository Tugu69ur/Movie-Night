import { filmSummarySchema, type FilmSummary } from "@movienight/types";

/**
 * Test films, built through the real schema.
 *
 * Parsing the fixture rather than casting it means a schema change breaks these tests loudly
 * instead of letting component tests keep passing against a shape the database no longer returns.
 */
export function filmSummary(overrides: Partial<FilmSummary> = {}): FilmSummary {
  return filmSummarySchema.parse({
    id: "4f23bbd7-8e0c-4687-9056-1b11273f9865",
    slug: "the-last-tram",
    title: "The Last Tram",
    poster_path: "films/the-last-tram.jpg",
    poster_url: "https://example.supabase.co/storage/v1/object/public/posters/the-last-tram.jpg",
    runtime_seconds: 840,
    release_year: 2024,
    view_count: 1842,
    is_featured: true,
    status: "published",
    access_level: "free",
    published_at: "2024-05-01T00:00:00.000Z",
    // A standalone film, so every series field is null. The read schema requires these keys to be
    // present rather than merely permitted, because `FILM_SUMMARY_COLUMNS` always selects them and
    // PostgREST therefore always returns them — a missing key would mean the query changed, not
    // that the film has no series. `overrides` still wins, so a test can make this a real episode.
    series_title: null,
    series_slug: null,
    episode_number: null,
    ...overrides,
  });
}
