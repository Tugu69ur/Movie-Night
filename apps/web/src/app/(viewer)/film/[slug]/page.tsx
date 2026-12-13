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
      <Container className="max-w-7xl pt-5 sm:pt-8">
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
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-white/[0.07] bg-surface px-4 py-3 text-sm">
            <Link
              href={routes.series(film.series_slug)}
              className="font-semibold text-accent hover:underline"
            >
              All episodes · {film.series_title} ({episodes.length})
            </Link>
            <div className="flex gap-2">
              {previousEpisode !== null ? (
                <Link
                  href={routes.film(previousEpisode.slug)}
                  className={buttonClasses("surface", "sm")}
                >
                  Previous
                </Link>
              ) : null}
              {nextEpisode !== null ? (
                <Link
                  href={routes.film(nextEpisode.slug)}
                  className={buttonClasses("accent", "sm")}
                >
                  Next episode
                </Link>
              ) : (
                <span className="self-center text-ink-faint">Final episode</span>
              )}
            </div>
          </div>
        ) : null}
      </Container>

      <Container className="mt-8 grid grid-cols-1 items-start gap-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_15rem] lg:gap-10">
        <div className="rounded-2xl border border-white/[0.07] bg-surface/50 p-5 sm:p-8">
          <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
            Film details
          </p>
          <h1 className="font-display text-title font-extrabold tracking-tight text-balance">
            {film.title}
          </h1>

          {film.episode_number !== null ? (
            <p className="mt-2 text-sm font-semibold tracking-wide text-accent">
              {film.series_title} · Episode {film.episode_number}
            </p>
          ) : null}

          <p className="mt-3 text-sm text-ink-muted">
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
            <p className="mt-7 max-w-prose text-prose text-ink-muted">{film.synopsis}</p>
          ) : null}

          <dl className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {film.director !== null ? <Fact label="Director" value={film.director} /> : null}
            {film.cast_members.length > 0 ? (
              <Fact label="Cast" value={film.cast_members.join(", ")} />
            ) : null}
          </dl>

          {viewer === null ? (
            <p className="mt-10 flex flex-wrap items-center gap-4 rounded-card border border-white/[0.07] bg-ground/60 px-5 py-5 text-sm text-ink-muted">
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
          <div className="poster-glow relative mx-auto aspect-2/3 w-full max-w-[15rem] overflow-hidden rounded-card bg-surface-raised ring-1 ring-white/[0.08] lg:mx-0">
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
