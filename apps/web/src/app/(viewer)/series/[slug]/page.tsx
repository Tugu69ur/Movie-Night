import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Poster } from "@/components/film/poster";
import { getServerContext } from "@/lib/api";
import { routes } from "@/lib/routes";
import { SeriesEpisodeList } from "@/components/film/series-episode-list";
import { formatCount } from "@movienight/format";

interface SeriesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SeriesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { api } = await getServerContext();
  const episodes = await api.getSeriesEpisodes(slug);
  const first = episodes[0];
  if (first === undefined) return { title: "Цуврал олдсонгүй" };
  const firstDetails = await api.getFilmBySlug(first.slug);
  return {
    title: first.series_title ?? first.title,
    description: `${episodes.length} богино драмын анги`,
    openGraph: {
      type: "video.tv_show",
      title: first.series_title ?? first.title,
      description: firstDetails?.synopsis ?? `${episodes.length} богино драмын анги`,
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
  const freeEpisodeCount = episodes.filter((episode) => episode.access_level === "free").length;
  const totalViews = episodes.reduce((total, episode) => total + episode.view_count, 0);

  return (
    <main className="pb-20">
      <Container className="pt-8 sm:pt-12">
        <div className="grid gap-6 rounded-2xl border border-white/[0.08] bg-surface p-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8 sm:p-8">
          <div className="relative mx-auto aspect-2/3 w-full max-w-[12rem] overflow-hidden rounded-xl bg-surface-raised">
            <Poster src={first.poster_url} title={title} sizes="192px" />
          </div>
          <div className="flex min-w-0 flex-col justify-center">
            <h1 className="font-display text-title font-extrabold tracking-tight text-balance">{title}</h1>
            <p className="mt-3 text-sm text-ink-muted">
              {formatCount(totalViews, "mn")} үзэлт · {episodes.length} анги
              {freeEpisodeCount > 0 ? ` · Эхний ${freeEpisodeCount} анги үнэгүй` : ""}
            </p>
            <p className="mt-2 text-xs font-bold tracking-wide text-accent uppercase">HD</p>
            {firstDetails?.synopsis ? <p className="mt-4 max-w-prose text-prose text-ink-muted">{firstDetails.synopsis}</p> : null}
            <Link href={routes.film(first.slug)} className="mt-5 inline-flex w-fit items-center gap-2 rounded-pill bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-ink transition hover:bg-accent-strong">
              <span aria-hidden="true">▶</span> Эхний ангийг үзэх
            </Link>
          </div>
        </div>
        <SeriesEpisodeList episodes={episodes} />
      </Container>
    </main>
  );
}
