"use client";

import Link from "next/link";
import { useState } from "react";
import type { FilmSummary } from "@movienight/types";
import { routes } from "@/lib/routes";

const PAGE_SIZE = 30;

export function SeriesEpisodeList({
  episodes,
  currentEpisodeId,
}: {
  episodes: FilmSummary[];
  currentEpisodeId?: string;
}) {
  const [page, setPage] = useState(0);
  const pageCount = Math.ceil(episodes.length / PAGE_SIZE);
  const visible = episodes.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const [lockedEpisode, setLockedEpisode] = useState<FilmSummary | null>(null);
  const rangeStart = page * PAGE_SIZE + 1;
  const rangeEnd = Math.min((page + 1) * PAGE_SIZE, episodes.length);

  return (
    <section className="rounded-2xl border border-white/[0.07] bg-surface/90 p-4 shadow-[0_18px_55px_rgb(0_0_0_/_0.2)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
        <div>
          <h2 className="font-display text-section font-bold">Ангиуд</h2>
          <p className="mt-1 text-xs text-ink-faint">
            {rangeStart}–{rangeEnd} / {episodes.length}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {pageCount > 1 ? (
            <>
              {Array.from({ length: pageCount }, (_, index) => {
                const start = index * PAGE_SIZE + 1;
                const end = Math.min((index + 1) * PAGE_SIZE, episodes.length);
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setPage(index)}
                    aria-pressed={page === index}
                    className={rangeClass(page === index)}
                  >
                    {start}–{end}
                  </button>
                );
              })}
            </>
          ) : (
            <span className="rounded-pill bg-ground px-3 py-1.5 text-xs font-medium text-ink-muted">
              Нийт {episodes.length} анги
            </span>
          )}
        </div>
      </div>
      <ol className="grid grid-cols-6 gap-1.5">
        {visible.map((episode) => (
          <li key={episode.id}>
            {episode.access_level !== "free" ? (
              <button
                type="button"
                onClick={() => setLockedEpisode(episode)}
                aria-label={`${episode.episode_number}-р анги түгжээтэй, үзэх эрх авах`}
                className="relative flex aspect-square w-full items-center justify-center rounded-xl border border-white/[0.07] bg-ground text-sm font-bold text-ink-muted transition hover:border-gold/40 hover:bg-surface-hover hover:text-gold"
              >
                {episode.episode_number}
                <LockIcon />
              </button>
            ) : (
              <Link
                href={routes.film(episode.slug)}
                aria-current={episode.id === currentEpisodeId ? "page" : undefined}
                aria-label={`${episode.episode_number}-р анги үзэх${episode.id === currentEpisodeId ? ", одоо үзэж байна" : ""}`}
                className={`relative flex aspect-square w-full items-center justify-center rounded-xl border text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 ${episode.id === currentEpisodeId ? "border-accent/60 bg-accent/10 text-accent shadow-[0_8px_24px_rgb(255_71_87_/_0.14)] ring-1 ring-accent/20" : "border-white/[0.07] bg-ground text-ink hover:border-accent/40 hover:bg-surface-hover"}`}
              >
                {episode.id === currentEpisodeId ? <PlayingMark /> : episode.episode_number}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {lockedEpisode !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLockedEpisode(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="episode-paywall-title"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl"
          >
            <div className="flex size-11 items-center justify-center rounded-full bg-accent/10 text-accent">
              <LockIcon large />
            </div>
            <h3 id="episode-paywall-title" className="mt-4 font-display text-section font-bold">
              Энэ анги төлбөртэй
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {lockedEpisode.episode_number}-р ангийг үзэхийн тулд үзэх эрхээ сонгоорой.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setLockedEpisode(null)}
                className="rounded-pill border border-white/10 px-4 py-2 text-sm font-semibold text-ink-muted hover:text-ink"
              >
                Хаах
              </button>
              <Link
                href={routes.pricing()}
                className="rounded-pill bg-accent px-4 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong"
              >
                Үзэх эрх авах
              </Link>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function LockIcon({ large = false }: { large?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={large ? "size-5" : "absolute right-1.5 top-1.5 size-3 text-gold"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function PlayingMark() {
  return (
    <span aria-hidden="true" className="flex h-4 items-end gap-0.5">
      <span className="h-2 w-0.5 rounded-full bg-accent" />
      <span className="h-4 w-0.5 rounded-full bg-accent" />
      <span className="h-2.5 w-0.5 rounded-full bg-accent" />
      <span className="h-3.5 w-0.5 rounded-full bg-accent" />
    </span>
  );
}

function rangeClass(active: boolean) {
  return `rounded-md px-3 py-1.5 font-semibold transition ${active ? "bg-accent text-accent-ink" : "bg-surface text-ink-muted hover:text-ink"}`;
}
