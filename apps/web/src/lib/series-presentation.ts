import type { ApiClient } from "@movienight/api";
import type { FilmSummary } from "@movienight/types";

export async function getSeriesEpisodeCounts(
  api: ApiClient,
  films: FilmSummary[],
): Promise<ReadonlyMap<string, number>> {
  const slugs = [
    ...new Set(films.flatMap((film) => (film.series_slug === null ? [] : [film.series_slug]))),
  ];
  const counts = await Promise.all(
    slugs.map(async (slug) => [slug, (await api.getSeriesEpisodes(slug)).length] as const),
  );
  return new Map(counts);
}
