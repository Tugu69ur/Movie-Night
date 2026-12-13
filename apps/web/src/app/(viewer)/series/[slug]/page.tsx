import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Poster } from "@/components/film/poster";
import { getServerContext } from "@/lib/api";
import { routes } from "@/lib/routes";

interface SeriesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SeriesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { api } = await getServerContext();
  const episodes = await api.getSeriesEpisodes(slug);
  const first = episodes[0];
  if (first === undefined) return { title: "Series not found" };
  const firstDetails = await api.getFilmBySlug(first.slug);
  return {
    title: first.series_title ?? first.title,
    description: `${episodes.length} short-drama episodes`,
    openGraph: {
      type: "video.tv_show",
      title: first.series_title ?? first.title,
      description: firstDetails?.synopsis ?? `${episodes.length} short-drama episodes`,
      images: first.poster_url === null ? undefined : [first.poster_url],
    },
  };
}

export default async function SeriesPage({ params }: SeriesPageProps) {
  const { slug } = await params;
  const { api } = await getServerContext();
  const episodes = await api.getSeriesEpisodes(slug);
  const first = episodes[0];
  if (first === undefined) notFound();
  const firstDetails = await api.getFilmBySlug(first.slug);
  const title = first.series_title ?? first.title;

  return (
    <main className="pb-20">
      <Container className="pt-12">
        <div className="relative overflow-hidden rounded-card bg-surface px-6 py-10 sm:px-10">
          {first.poster_url !== null ? (
            <div className="absolute inset-0 opacity-20">
              <Poster src={first.poster_url} title={title} sizes="100vw" />
            </div>
          ) : null}
          <div className="relative max-w-2xl">
            <p className="text-sm font-semibold tracking-widest text-accent uppercase">
              Short drama
            </p>
            <h1 className="mt-3 font-display text-title font-bold text-balance">{title}</h1>
            <p className="mt-4 text-prose text-ink-muted">
              {episodes.length} episodes · the next episode starts automatically.
            </p>
            {firstDetails?.synopsis ? (
              <p className="mt-4 max-w-prose text-sm leading-relaxed text-ink-muted">
                {firstDetails.synopsis}
              </p>
            ) : null}
            <Link
              href={routes.film(first.slug)}
              className="mt-6 inline-flex rounded-pill bg-accent px-5 py-2.5 text-sm font-bold text-accent-ink"
            >
              Start watching
            </Link>
          </div>
        </div>

        <section className="mt-12">
          <h2 className="font-display text-section font-semibold">Episodes</h2>
          <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {episodes.map((episode) => (
              <li key={episode.id}>
                <Link
                  href={routes.film(episode.slug)}
                  className="flex items-center gap-4 rounded-card bg-surface p-3 transition-colors hover:bg-surface-raised"
                >
                  <div className="relative h-20 w-14 shrink-0 overflow-hidden rounded bg-surface-raised">
                    <Poster src={episode.poster_url} title={episode.title} sizes="56px" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold tracking-widest text-accent uppercase">
                      Episode {episode.episode_number}
                    </p>
                    <h3 className="mt-1 truncate font-display font-semibold text-ink">
                      Play episode {episode.episode_number}
                    </h3>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </Container>
    </main>
  );
}
