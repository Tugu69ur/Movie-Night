import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Poster } from "@/components/film/poster";
import { getServerContext } from "@/lib/api";
import { routes } from "@/lib/routes";
import { formatRuntime } from "@movienight/format";

interface SeriesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SeriesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { api } = await getServerContext();
  const episodes = await api.getSeriesEpisodes(slug);
  const first = episodes[0];
  if (first === undefined) return { title: "Цуврал олдсонгүй" };
  return {
    title: first.series_title ?? first.title,
    description: `${episodes.length} ангитай богино драм`,
  };
}

export default async function SeriesPage({ params }: SeriesPageProps) {
  const { slug } = await params;
  const { api } = await getServerContext();
  const episodes = await api.getSeriesEpisodes(slug);
  const first = episodes[0];
  if (first === undefined) notFound();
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
              {episodes.length} анги · Анги бүр 3–5 минут. Дуусмагц дараагийн анги автоматаар
              нээгдэнэ.
            </p>
            <Link
              href={routes.film(first.slug)}
              className="mt-6 inline-flex rounded-pill bg-accent px-5 py-2.5 text-sm font-bold text-accent-ink"
            >
              1-р ангиас эхлэх
            </Link>
          </div>
        </div>

        <section className="mt-12">
          <h2 className="font-display text-section font-semibold">Ангиуд</h2>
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
                      {episode.episode_number}-р анги
                    </p>
                    <h3 className="mt-1 truncate font-display font-semibold text-ink">
                      {episode.title}
                    </h3>
                    <p className="mt-1 text-xs text-ink-faint">
                      {formatRuntime(episode.runtime_seconds)}
                    </p>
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
