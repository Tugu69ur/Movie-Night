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

  // Where this viewer left off. Anonymous viewers watch from the start — progress is one of the
  // two things an account buys (docs/PLAN.md §1).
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

  return (
    <article className="grid min-h-dvh grid-cols-1 bg-ground lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(25rem,29vw)] lg:overflow-hidden">
      <section className="relative flex h-[68dvh] min-h-[28rem] items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,_#292526_0%,_#171719_68%,_#101014_100%)] p-4 lg:h-dvh lg:min-h-0 lg:p-6">
        <Link
          href={routes.home()}
          aria-label="Нүүр хуудас руу буцах"
          className="absolute left-5 top-5 z-20 flex size-12 items-center justify-center rounded-2xl bg-white/10 text-2xl text-white backdrop-blur transition hover:bg-white/20 focus-visible:outline-white"
        >
          <span aria-hidden="true">←</span>
        </Link>
        {playbackUrl !== null ? (
          <FilmPlayer
            filmId={film.id}
            title={film.title}
            src={playbackUrl}
            posterUrl={film.backdrop_url ?? film.poster_url}
            startAt={progress?.completed === false ? progress.position_seconds : 0}
            orientation={film.episode_number === null ? "landscape" : "portrait"}
            nextEpisodeHref={nextEpisode === null ? undefined : routes.film(nextEpisode.slug)}
          />
        ) : (
          <UnavailablePanel
            status={film.video_status}
            portrait={film.episode_number !== null}
          />
        )}
      </section>

      <aside className="min-h-0 overflow-y-auto border-t border-white/[0.07] bg-[#090a10] px-5 pb-10 pt-6 sm:px-7 lg:h-dvh lg:border-l lg:border-t-0 lg:px-7 lg:pt-8">
        <nav aria-label="Байршил" className="mb-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
          <Link href={routes.home()} className="hover:text-ink">Нүүр</Link>
          <span aria-hidden="true">/</span>
          {film.categories[0] ? (
            <>
              <Link href={routes.category(film.categories[0].slug)} className="hover:text-ink">{film.categories[0].name}</Link>
              <span aria-hidden="true">/</span>
            </>
          ) : null}
          <span className="text-ink-faint">{film.series_title ?? film.title}</span>
          {film.episode_number !== null ? <span aria-current="page" className="basis-full text-ink">{film.episode_number}-р анги</span> : null}
        </nav>

        <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-balance sm:text-3xl">
          {film.series_title ?? film.title}
          {film.episode_number !== null ? ` — ${film.episode_number}-р анги` : ""}
        </h1>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ink-muted">
          <span className="inline-flex items-center gap-2" aria-label={`${formatCount(film.view_count, "mn")} удаа үзсэн`}>
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-current"><path d="M4 2.8c0-.6.7-.9 1.2-.6l8 4.8a1.2 1.2 0 0 1 0 2l-8 4.8c-.5.3-1.2 0-1.2-.6V2.8Z" /></svg>
            {formatCount(film.view_count, "mn")}
          </span>
          <span className="inline-flex items-center gap-2" aria-label={`${formatCount(film.favorite_count, "mn")} хадгалсан`}>
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-current text-gold"><path d="m8 1.2 2.05 4.16 4.59.67-3.32 3.24.78 4.57L8 11.68l-4.1 2.16.78-4.57L1.36 6.03l4.59-.67L8 1.2Z" /></svg>
            {formatCount(film.favorite_count, "mn")}
          </span>
        </div>
        <p className="mt-2 text-sm text-ink-faint">
          {metaLine([formatRuntime(film.runtime_seconds, "mn"), film.release_year])}
        </p>
        <div className="mt-4"><FavoriteButton filmId={film.id} title={film.title} /></div>

        <section className="mt-7">
          <h2 className="text-base font-semibold">Товч агуулга</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">{film.synopsis ?? ""}</p>
        </section>

        {film.categories.length > 0 ? (
          <ul className="mt-5 flex flex-wrap gap-2">
            {film.categories.map((category) => (
              <li key={category.id}><Chip href={routes.category(category.slug)}>{category.name}</Chip></li>
            ))}
          </ul>
        ) : null}

        {film.director !== null || film.cast_members.length > 0 ? (
          <dl className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {film.director !== null ? <Fact label="Найруулагч" value={film.director} /> : null}
            {film.cast_members.length > 0 ? <Fact label="Дүрүүдэд" value={film.cast_members.join(", ")} /> : null}
          </dl>
        ) : null}

        {viewer === null ? (
          <p className="mt-6 flex flex-wrap items-center gap-3 rounded-card bg-surface px-4 py-3 text-sm text-ink-muted">
            Нэвтэрч үзсэн хэсгээ хадгалаарай.
            <Link href={routes.signup(routes.film(film.slug))} className={buttonClasses("accent", "sm")}>Бүртгүүлэх</Link>
          </p>
        ) : null}

        {film.series_slug !== null ? (
          <div className="mt-10">
            <SeriesEpisodeList episodes={episodes} currentEpisodeId={film.id} />
          </div>
        ) : null}

        {related.length > 0 ? (
          <section className="mt-10 border-t border-white/[0.07] pt-6">
            <h2 className="text-sm font-semibold text-ink-muted">Төстэй кинонууд</h2>
            <ul className="mt-3 space-y-3">
              {related.slice(0, 4).map((other) => (
                <li key={other.id}>
                  <Link href={routes.film(other.slug)} className="block rounded-lg bg-surface px-4 py-3 text-sm font-medium transition hover:bg-surface-raised">{other.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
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
function UnavailablePanel({ status, portrait }: { status: string; portrait?: boolean }) {
  const copy =
    status === "processing"
      ? "Кино бэлтгэгдэж байна. Удахгүй үзэх боломжтой болно."
      : "Энэ кинонд үзэх видео одоогоор алга.";

  return (
    <div className={`flex ${portrait ? "aspect-[9/16] h-[calc(68dvh-2rem)] lg:h-[calc(100dvh-2rem)]" : "aspect-video w-full"} flex-col items-center justify-center gap-2 rounded-card bg-surface text-center`}>
      <p className="font-display text-section font-semibold">Үзэхэд бэлэн болоогүй байна</p>
      <p className="max-w-sm px-6 text-sm text-ink-muted">{copy}</p>
    </div>
  );
}
