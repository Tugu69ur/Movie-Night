import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Poster } from "@/components/film/poster";
import { getServerContext } from "@/lib/api";
import { routes } from "@/lib/routes";
import { SeriesEpisodeList } from "@/components/film/series-episode-list";
import { formatCount } from "@movienight/format";
import { Container } from "@/components/ui/container";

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

  const backdrop = firstDetails?.backdrop_url ?? first.poster_url;

  return (
    <main className="pb-16">
      <header className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <Poster
            src={backdrop}
            title={title}
            sizes="100vw"
            className="scale-[1.04] object-cover object-[center_35%] opacity-40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ground via-ground/65 to-ground/20"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-ground/90 via-ground/55 to-ground/15"
          />
        </div>

        <Container className="grid min-h-[27rem] grid-cols-[6.5rem_minmax(0,1fr)] items-end gap-5 pb-9 pt-24 sm:min-h-[34rem] sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-9 sm:pb-14 sm:pt-28">
          <div className="poster-glow relative aspect-2/3 w-full overflow-hidden rounded-xl bg-surface-raised ring-1 ring-white/15 sm:rounded-2xl">
            <Poster
              src={first.poster_url}
              title={title}
              sizes="(min-width: 640px) 192px, 104px"
              priority
            />
          </div>

          <div className="min-w-0 pb-0.5 sm:pb-1">
            <p className="mb-3 inline-flex items-center gap-2 rounded-pill border border-accent/30 bg-ground/55 px-3 py-1.5 text-[0.65rem] font-bold tracking-[0.16em] text-accent uppercase backdrop-blur-md">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-accent shadow-[0_0_12px_var(--color-accent)]"
              />
              Богино цуврал
            </p>
            <h1 className="font-[family-name:var(--font-editorial)] text-[clamp(1.8rem,5vw,3.75rem)] font-semibold italic leading-[0.98] tracking-[-0.035em] text-balance text-ink">
              {title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-white/75 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <PlayIcon /> {formatCount(totalViews, "mn")} үзэлт
              </span>
              <span>{episodes.length} анги</span>
              {freeEpisodeCount > 0 ? (
                <span className="text-gold">Эхний {freeEpisodeCount} анги үнэгүй</span>
              ) : null}
            </div>
            {firstDetails?.categories.length ? (
              <ul className="mt-4 hidden flex-wrap gap-2 sm:flex">
                {firstDetails.categories.slice(0, 3).map((category) => (
                  <li key={category.id}>
                    <Link
                      href={routes.category(category.slug)}
                      className="rounded-pill border border-white/15 bg-ground/40 px-3 py-1 text-xs font-medium text-ink backdrop-blur-sm transition hover:border-accent/50 hover:text-accent"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            {firstDetails?.synopsis ? (
              <p className="mt-4 hidden max-w-2xl line-clamp-3 text-sm leading-6 text-white/75 sm:block sm:text-base">
                {firstDetails.synopsis}
              </p>
            ) : null}
            <Link
              href={routes.film(first.slug)}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-pill bg-accent px-5 py-2.5 text-sm font-extrabold text-accent-ink shadow-[0_10px_30px_rgb(255_71_87_/_0.25)] transition hover:-translate-y-0.5 hover:bg-accent-strong sm:mt-7"
            >
              <PlayIcon /> Эхний ангийг үзэх
            </Link>
          </div>
        </Container>
      </header>

      <Container className="relative z-10 -mt-5">
        <SeriesEpisodeList episodes={episodes} />
      </Container>
    </main>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 fill-current">
      <path d="M4 2.8c0-.6.7-.9 1.2-.6l8 4.8a1.2 1.2 0 0 1 0 2l-8 4.8c-.5.3-1.2 0-1.2-.6V2.8Z" />
    </svg>
  );
}
