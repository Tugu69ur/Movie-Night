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
  const lockedIds = new Set(episodes.slice(-5).map((episode) => episode.id));

  return (
    <section className="mt-4 rounded-card border border-white/[0.07] bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-section font-bold">Ангиуд</h2>
        <div className="flex items-center gap-2 text-sm">
          {pageCount > 1 ? (
            <>
              {Array.from({ length: pageCount }, (_, index) => {
                const start = index * PAGE_SIZE + 1;
                const end = Math.min((index + 1) * PAGE_SIZE, episodes.length);
                return (
                  <button key={index} type="button" onClick={() => setPage(index)} aria-pressed={page === index} className={rangeClass(page === index)}>
                    {start}–{end}
                  </button>
                );
              })}
            </>
          ) : <span className="text-ink-faint">Нийт {episodes.length} анги</span>}
        </div>
      </div>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,2.75rem))] gap-1.5">
        {visible.map((episode) => (
          <li key={episode.id}>
            {lockedIds.has(episode.id) ? (
              <button type="button" onClick={() => setLockedEpisode(episode)} aria-label={`${episode.episode_number}-р анги түгжээтэй, үзэх эрх авах`} className="relative flex size-11 items-center justify-center rounded-md border border-white/[0.08] bg-ground text-sm font-bold text-ink-muted transition hover:border-accent/50 hover:text-accent">
                {episode.episode_number}
                <LockIcon />
              </button>
            ) : (
              <Link href={routes.film(episode.slug)} aria-current={episode.id === currentEpisodeId ? "page" : undefined} aria-label={`${episode.episode_number}-р анги үзэх`} className={`relative flex size-11 items-center justify-center rounded-md border text-sm font-bold transition ${episode.id === currentEpisodeId ? "border-accent bg-accent text-accent-ink" : "border-white/[0.08] bg-ground text-ink hover:border-accent/50 hover:bg-accent hover:text-accent-ink"}`}>
                {episode.episode_number}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {lockedEpisode !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setLockedEpisode(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="episode-paywall-title" className="w-full max-w-md rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl">
            <div className="flex size-11 items-center justify-center rounded-full bg-accent/10 text-accent"><LockIcon large /></div>
            <h3 id="episode-paywall-title" className="mt-4 font-display text-section font-bold">Энэ анги төлбөртэй</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{lockedEpisode.episode_number}-р ангийг үзэхийн тулд үзэх эрхээ сонгоорой.</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setLockedEpisode(null)} className="rounded-pill border border-white/10 px-4 py-2 text-sm font-semibold text-ink-muted hover:text-ink">Хаах</button>
              <Link href={routes.pricing()} className="rounded-pill bg-accent px-4 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong">Үзэх эрх авах</Link>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function LockIcon({ large = false }: { large?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={large ? "size-5" : "absolute right-1 top-1 size-3"} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

function rangeClass(active: boolean) {
  return `rounded-md px-3 py-1.5 font-semibold transition ${active ? "bg-accent text-accent-ink" : "bg-surface text-ink-muted hover:text-ink"}`;
}
