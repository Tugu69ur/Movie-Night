import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FilmPlayer } from "@/components/player/film-player";
import { FavoriteButton } from "@/components/film/favorite-button";
import { SeriesEpisodeList } from "@/components/film/series-episode-list";
import { Chip } from "@/components/ui/chip";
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

  if (film === null) return { title: "Кино олдсонгүй" };

  const description =
    film.synopsis ?? metaLine([film.release_year, formatRuntime(film.runtime_seconds, "mn")]);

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

  const progress = viewer === null ? null : await api.getWatchProgress(viewer.id, film.id);

  const [related, episodes] = await Promise.all([
    api.getRelatedFilms(film.id, 5),
    film.series_slug === null ? Promise.resolve([]) : api.getSeriesEpisodes(film.series_slug),
  ]);

  const episodeIndex = episodes.findIndex((episode) => episode.id === film.id);

  const nextEpisode =
    episodeIndex >= 0 && episodeIndex < episodes.length - 1
      ? (episodes[episodeIndex + 1] ?? null)
      : null;

  const playbackUrl = playbackUrlFor(film);
  const isEpisode = film.episode_number !== null;
  const displayTitle = film.series_title ?? film.title;

  return (
    <article className="grid min-h-dvh grid-cols-1 bg-ground lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(24rem,29vw)] lg:overflow-hidden">
      {/* Player area */}
      <section className="relative flex min-h-[50dvh] items-center justify-center overflow-hidden bg-[#08080c] p-3 sm:min-h-[60dvh] sm:p-5 lg:h-dvh lg:min-h-0 lg:p-7">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_#252125_0%,_#141317_48%,_#08080c_100%)]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/40 to-transparent" />

        <Link
          href={routes.home()}
          aria-label="Нүүр хуудас руу буцах"
          className="absolute left-4 top-4 z-30 flex size-10 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-xl text-white backdrop-blur-md transition hover:border-white/20 hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:left-6 sm:top-6 sm:size-11"
        >
          <span aria-hidden="true">←</span>
        </Link>

        <div className="relative z-10 flex w-full items-center justify-center">
          {playbackUrl !== null ? (
            <FilmPlayer
              filmId={film.id}
              title={film.title}
              src={playbackUrl}
              posterUrl={film.backdrop_url ?? film.poster_url}
              startAt={progress?.completed === false ? progress.position_seconds : 0}
              orientation={isEpisode ? "portrait" : "landscape"}
              nextEpisodeHref={nextEpisode === null ? undefined : routes.film(nextEpisode.slug)}
            />
          ) : (
            <UnavailablePanel status={film.video_status} portrait={isEpisode} />
          )}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/30 to-transparent" />
      </section>

      {/* Information sidebar */}
      <aside className="min-h-0 border-t border-white/[0.06] bg-[#0b0b10] lg:h-dvh lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div className="px-5 pb-12 pt-6 sm:px-7 sm:pt-8 lg:px-7 lg:pb-10">
          {/* Breadcrumb */}
          <nav
            aria-label="Байршил"
            className="mb-7 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs font-medium text-ink-faint"
          >
            <Link href={routes.home()} className="transition hover:text-ink">
              Нүүр
            </Link>

            <span aria-hidden="true" className="text-white/20">
              /
            </span>

            {film.categories[0] && (
              <>
                <Link
                  href={routes.category(film.categories[0].slug)}
                  className="transition hover:text-ink"
                >
                  {film.categories[0].name}
                </Link>
                <span aria-hidden="true" className="text-white/20">
                  /
                </span>
              </>
            )}

            <span className="text-ink-muted">{displayTitle}</span>

            {isEpisode && (
              <span aria-current="page" className="basis-full pt-1 text-accent">
                {film.episode_number}-р анги
              </span>
            )}
          </nav>

          {/* Title */}
          <header>
            {isEpisode && (
              <p className="mb-2 max-w-full text-base font-semibold leading-snug tracking-tight text-accent sm:text-lg">
                {displayTitle}
              </p>
            )}

            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-balance text-ink sm:text-3xl">
              {isEpisode ? `${film.episode_number}-р анги` : film.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-ink-muted">
              <span
                className="inline-flex items-center gap-2"
                aria-label={`${formatCount(film.view_count, "mn")} удаа үзсэн`}
              >
                <PlayIcon />
                {formatCount(film.view_count, "mn")} үзэлт
              </span>

              <span
                className="inline-flex items-center gap-2"
                aria-label={`${formatCount(film.favorite_count, "mn")} хадгалсан`}
              >
                <StarIcon />
                {formatCount(film.favorite_count, "mn")}
              </span>
            </div>

            <p className="mt-2 text-xs text-ink-faint">
              {metaLine([formatRuntime(film.runtime_seconds, "mn"), film.release_year])}
            </p>

            <div className="mt-5">
              <FavoriteButton filmId={film.id} title={film.title} />
            </div>
          </header>

          {/* Synopsis */}
          {film.synopsis && (
            <section className="mt-8">
              <SectionTitle>Товч агуулга</SectionTitle>
              <p className="mt-3 text-sm leading-7 text-ink-muted">{film.synopsis}</p>
            </section>
          )}

          {/* Categories */}
          {film.categories.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {film.categories.map((category) => (
                <li key={category.id}>
                  <Chip href={routes.category(category.slug)}>{category.name}</Chip>
                </li>
              ))}
            </ul>
          )}

          {/* Film details */}
          {(film.director !== null || film.cast_members.length > 0) && (
            <dl className="mt-7 grid grid-cols-1 gap-5 border-t border-white/[0.06] pt-6 sm:grid-cols-2">
              {film.director !== null && <Fact label="Найруулагч" value={film.director} />}

              {film.cast_members.length > 0 && (
                <Fact label="Дүрүүдэд" value={film.cast_members.join(", ")} />
              )}
            </dl>
          )}

          {/* Sign up prompt */}
          {viewer === null && (
            <div className="mt-7 rounded-xl border border-white/[0.06] bg-surface p-4">
              <p className="text-sm font-semibold text-ink">Үзсэн хэсгээ хадгалаарай</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Бүртгэлтэй хэрэглэгч үзсэн хэсгээ үргэлжлүүлэн үзэх боломжтой.
              </p>

              <Link
                href={routes.signup(routes.film(film.slug))}
                className={`${buttonClasses("accent", "sm")} mt-3`}
              >
                Бүртгүүлэх
              </Link>
            </div>
          )}

          {/* Series episodes */}
          {film.series_slug !== null && (
            <div className="mt-9">
              <SeriesEpisodeList episodes={episodes} currentEpisodeId={film.id} />
            </div>
          )}

          {/* Related films */}
          {related.length > 0 && (
            <section className="mt-10 border-t border-white/[0.06] pt-7">
              <SectionTitle>Төстэй кинонууд</SectionTitle>

              <ul className="mt-4 space-y-2">
                {related.slice(0, 4).map((other) => (
                  <li key={other.id}>
                    <Link
                      href={routes.film(other.slug)}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-transparent bg-surface/70 px-4 py-3 transition hover:border-white/[0.06] hover:bg-surface"
                    >
                      <span className="min-w-0 truncate text-sm font-medium text-ink-muted transition group-hover:text-ink">
                        {other.title}
                      </span>

                      <span className="shrink-0 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-accent">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>
    </article>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-sm font-bold text-ink">
      <span className="h-4 w-1 rounded-full bg-accent" />
      {children}
    </h2>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">{label}</dt>
      <dd className="mt-2 text-sm leading-relaxed text-ink-muted">{value}</dd>
    </div>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 fill-current">
      <path d="M4 2.8c0-.6.7-.9 1.2-.6l8 4.8a1.2 1.2 0 0 1 0 2l-8 4.8c-.5.3-1.2 0-1.2-.6V2.8Z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 fill-gold">
      <path d="m8 1.2 2.05 4.16 4.59.67-3.32 3.24.78 4.57L8 11.68l-4.1 2.16.78-4.57L1.36 6.03l4.59-.67L8 1.2Z" />
    </svg>
  );
}

function UnavailablePanel({ status, portrait }: { status: string; portrait?: boolean }) {
  const copy =
    status === "processing"
      ? "Кино бэлтгэгдэж байна. Удахгүй үзэх боломжтой болно."
      : "Энэ кинонд үзэх видео одоогоор алга.";

  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.06] bg-surface px-6 text-center ${
        portrait
          ? "aspect-[9/16] h-[calc(60dvh-2rem)] max-h-[850px] lg:h-[calc(100dvh-3.5rem)]"
          : "aspect-video w-full"
      }`}
    >
      <div className="flex size-12 items-center justify-center rounded-2xl bg-accent/[0.08] text-accent">
        <PlayIcon />
      </div>

      <p className="font-display text-lg font-bold text-ink">Үзэхэд бэлэн болоогүй байна</p>

      <p className="max-w-sm text-sm leading-relaxed text-ink-muted">{copy}</p>
    </div>
  );
}
