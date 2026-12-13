import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmPlayer } from "@/components/player/film-player";
import { Poster } from "@/components/film/poster";
import { FavoriteButton } from "@/components/film/favorite-button";
import { FilmCard } from "@/components/film/film-card";
import { SectionHeading } from "@/components/ui/section-heading";
import { Chip } from "@/components/ui/chip";
import { Container } from "@/components/ui/container";
import { buttonClasses } from "@/components/ui/button";
import { getServerContext } from "@/lib/api";
import { formatCount, formatRuntime, metaLine } from "@movienight/format";
import { routes } from "@/lib/routes";
import { playbackUrlFor } from "@/lib/video";

interface FilmPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: FilmPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { api } = await getServerContext();
  const film = await api.getFilmBySlug(slug);

  if (film === null) return { title: "Film not found" };

  const description =
    film.synopsis ?? metaLine([film.release_year, formatRuntime(film.runtime_seconds)]);
  const image = film.backdrop_url ?? film.poster_url;

  return {
    title: film.title,
    description,
    openGraph: {
      type: "video.movie",
      title: film.title,
      description,
      images: image === null ? undefined : [image],
    },
  };
}

export default async function FilmPage({ params }: FilmPageProps) {
  const { slug } = await params;
  const { api, viewer } = await getServerContext();

  const film = await api.getFilmBySlug(slug);
  if (film === null) notFound();

  // Where this viewer left off. Anonymous viewers watch from the start — progress is one of the
  // two things an account buys (docs/PLAN.md §1).
  const progress = viewer === null ? null : await api.getWatchProgress(viewer.id, film.id);
  const [related, episodes] = await Promise.all([
    api.getRelatedFilms(film.id, 5),
    film.series_slug === null ? Promise.resolve([]) : api.getSeriesEpisodes(film.series_slug),
  ]);
  const episodeIndex = episodes.findIndex((episode) => episode.id === film.id);
  const previousEpisode = episodeIndex > 0 ? (episodes[episodeIndex - 1] ?? null) : null;
  const nextEpisode =
    episodeIndex >= 0 && episodeIndex < episodes.length - 1
      ? (episodes[episodeIndex + 1] ?? null)
      : null;
  const playbackUrl = playbackUrlFor(film);

  return (
    <article className="pb-20">
      <Container className="pt-8">
        {playbackUrl !== null ? (
          <FilmPlayer
            filmId={film.id}
            title={film.title}
            src={playbackUrl}
            posterUrl={film.backdrop_url ?? film.poster_url}
            startAt={progress?.completed === false ? progress.position_seconds : 0}
            nextEpisodeHref={nextEpisode === null ? undefined : routes.film(nextEpisode.slug)}
          />
        ) : (
          <UnavailablePanel status={film.video_status} />
        )}

        {film.series_slug !== null ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface px-4 py-3 text-sm">
            <Link
              href={routes.series(film.series_slug)}
              className="font-semibold text-accent hover:underline"
            >
              {film.series_title} бүх анги ({episodes.length})
            </Link>
            <div className="flex gap-2">
              {previousEpisode !== null ? (
                <Link
                  href={routes.film(previousEpisode.slug)}
                  className={buttonClasses("surface", "sm")}
                >
                  Өмнөх анги
                </Link>
              ) : null}
              {nextEpisode !== null ? (
                <Link
                  href={routes.film(nextEpisode.slug)}
                  className={buttonClasses("accent", "sm")}
                >
                  Дараагийн анги
                </Link>
              ) : (
                <span className="self-center text-ink-faint">Сүүлийн анги</span>
              )}
            </div>
          </div>
        ) : null}
      </Container>

      <Container className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <h1 className="font-display text-title font-extrabold tracking-tight text-balance">
            {film.title}
          </h1>

          {film.episode_number !== null ? (
            <p className="mt-2 text-sm font-semibold tracking-wide text-accent">
              {film.series_title} · {film.episode_number}-р анги
            </p>
          ) : null}

          <p className="mt-3 text-sm text-ink-faint">
            {metaLine([
              film.release_year,
              formatRuntime(film.runtime_seconds),
              film.language === null ? null : film.language.toUpperCase(),
              `${formatCount(film.view_count)} views`,
            ])}
          </p>

          <div className="mt-6">
            <FavoriteButton filmId={film.id} title={film.title} />
          </div>

          {film.categories.length > 0 ? (
            <ul className="mt-6 flex flex-wrap gap-2">
              {film.categories.map((category) => (
                <li key={category.id}>
                  <Chip href={routes.category(category.slug)}>{category.name}</Chip>
                </li>
              ))}
            </ul>
          ) : null}

          {film.synopsis !== null ? (
            <p className="mt-8 max-w-prose text-prose text-ink-muted">{film.synopsis}</p>
          ) : null}

          <dl className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {film.director !== null ? <Fact label="Director" value={film.director} /> : null}
            {film.cast_members.length > 0 ? (
              <Fact label="Cast" value={film.cast_members.join(", ")} />
            ) : null}
          </dl>

          {viewer === null ? (
            <p className="mt-12 flex flex-wrap items-center gap-4 rounded-card bg-surface px-6 py-5 text-sm text-ink-muted">
              Sign in and Movie Night remembers where you stopped.
              <Link
                href={routes.signup(routes.film(film.slug))}
                className={buttonClasses("accent", "sm")}
              >
                Create an account
              </Link>
            </p>
          ) : null}
        </div>

        <aside>
          <div className="poster-glow relative mx-auto aspect-2/3 w-full max-w-[18rem] overflow-hidden rounded-card bg-surface-raised lg:mx-0">
            <Poster
              src={film.poster_url}
              title={film.title}
              sizes="(min-width: 1024px) 18rem, 60vw"
            />
          </div>
        </aside>
      </Container>

      {related.length > 0 ? (
        <Container className="mt-20">
          <SectionHeading title="More like this" />
          <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
            {related.map((other) => (
              <li key={other.id}>
                <FilmCard film={other} />
              </li>
            ))}
          </ul>
        </Container>
      ) : null}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-ink-faint uppercase">{label}</dt>
      <dd className="mt-1.5 text-sm leading-relaxed text-ink">{value}</dd>
    </div>
  );
}

/**
 * What a film looks like before its asset is ready. Distinct from an error: nothing has gone
 * wrong, the video simply is not playable yet, and saying so beats a broken player.
 */
function UnavailablePanel({ status }: { status: string }) {
  const copy =
    status === "processing"
      ? "This film is still being processed. It will be watchable shortly."
      : "This film has no playable video yet.";

  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-card bg-surface text-center">
      <p className="font-display text-section font-semibold">Not ready to play</p>
      <p className="max-w-sm px-6 text-sm text-ink-muted">{copy}</p>
    </div>
  );
}
