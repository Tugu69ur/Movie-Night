
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
  const [lockedEpisode, setLockedEpisode] = useState<FilmSummary | null>(null);

  const pageCount = Math.ceil(episodes.length / PAGE_SIZE);
  const safePage = Math.min(page, Math.max(0, pageCount - 1));
  const visible = episodes.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE,
  );

  const rangeStart = episodes.length === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min((safePage + 1) * PAGE_SIZE, episodes.length);

  useEffect(() => {
    if (!lockedEpisode) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLockedEpisode(null);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [lockedEpisode]);

  return (
    <section className="rounded-2xl border border-white/[0.06] bg-surface/80 p-4 shadow-[0_18px_55px_rgb(0_0_0_/_0.16)] sm:p-5">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="h-5 w-1 rounded-full bg-accent" />
            <h2 className="font-display text-section font-bold text-ink">
              Ангиуд
            </h2>
            <span className="rounded-md bg-ground px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink-muted">
              {episodes.length}
            </span>
          </div>

          <p className="mt-1.5 pl-3.5 text-xs text-ink-faint">
            {episodes.length > 0
              ? `${rangeStart}–${rangeEnd} / ${episodes.length} анги`
              : "Одоогоор анги байхгүй"}
          </p>
        </div>

        {pageCount > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {Array.from({ length: pageCount }, (_, index) => {
              const start = index * PAGE_SIZE + 1;
              const end = Math.min((index + 1) * PAGE_SIZE, episodes.length);
              const active = safePage === index;

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setPage(index)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold tabular-nums transition-all duration-200 ${
                    active
                      ? "bg-accent text-accent-ink shadow-[0_4px_14px_rgb(255_71_87_/_0.16)]"
                      : "bg-ground text-ink-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  {start}–{end}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Episode grid */}
      {episodes.length > 0 ? (
        <ol className="grid grid-cols-5 gap-2 sm:grid-cols-6 sm:gap-2.5 md:grid-cols-8 lg:grid-cols-10">
          {visible.map((episode) => {
            const isCurrent = episode.id === currentEpisodeId;
            const isLocked = episode.access_level !== "free";

            return (
              <li key={episode.id}>
                {isLocked ? (
                  <button
                    type="button"
                    onClick={() => setLockedEpisode(episode)}
                    aria-label={`${episode.episode_number}-р анги түгжээтэй, үзэх эрх авах`}
                    className="group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.06] bg-ground text-sm font-bold text-ink-muted transition-all duration-200 hover:border-gold/30 hover:bg-gold/[0.06] hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  >
                    <span className="transition-transform duration-200 group-hover:-translate-y-0.5">
                      {episode.episode_number}
                    </span>
                    <span className="absolute right-1.5 top-1.5 text-gold/70 transition-colors group-hover:text-gold">
                      <LockIcon />
                    </span>
                  </button>
                ) : (
                  <Link
                    href={routes.film(episode.slug)}
                    aria-current={isCurrent ? "page" : undefined}
                    aria-label={`${episode.episode_number}-р анги үзэх${isCurrent ? ", одоо үзэж байна" : ""}`}
                    className={`group relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border text-sm font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${
                      isCurrent
                        ? "border-accent/50 bg-accent/[0.12] text-accent shadow-[0_4px_18px_rgb(255_71_87_/_0.10)]"
                        : "border-white/[0.06] bg-ground text-ink hover:-translate-y-0.5 hover:border-accent/40 hover:bg-accent/[0.06] hover:text-accent"
                    }`}
                  >
                    {isCurrent ? (
                      <>
                        <span className="absolute inset-0 bg-gradient-to-br from-accent/[0.08] to-transparent" />
                        <PlayingMark />
                      </>
                    ) : (
                      <span className="transition-transform duration-200 group-hover:scale-110">
                        {episode.episode_number}
                      </span>
                    )}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-ground/50 px-4 py-12 text-center">
          <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-surface text-ink-faint">
            <EpisodeIcon />
          </span>
          <p className="text-sm font-semibold text-ink-muted">
            Анги хараахан нэмэгдээгүй байна
          </p>
        </div>
      )}

      {/* Locked episode modal */}
      {lockedEpisode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLockedEpisode(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="episode-paywall-title"
            className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/[0.09] bg-surface shadow-[0_24px_90px_rgb(0_0_0_/_0.5)]"
          >
            <div className="p-6">
              <div className="flex size-12 items-center justify-center rounded-2xl border border-gold/15 bg-gold/[0.08] text-gold">
                <LockIcon large />
              </div>

              <h3
                id="episode-paywall-title"
                className="mt-5 font-display text-lg font-bold text-ink"
              >
                Энэ анги төлбөртэй
              </h3>

              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {lockedEpisode.episode_number}-р ангийг үзэхийн тулд үзэх
                эрхээ сонгоорой.
              </p>

              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setLockedEpisode(null)}
                  className="flex-1 rounded-xl border border-white/[0.08] bg-ground px-4 py-3 text-sm font-semibold text-ink-muted transition hover:bg-surface-hover hover:text-ink"
                >
                  Хаах
                </button>

                <Link
                  href={routes.pricing()}
                  className="flex-1 rounded-xl bg-accent px-4 py-3 text-center text-sm font-bold text-accent-ink transition hover:bg-accent-strong"
                >
                  Үзэх эрх авах
                </Link>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function LockIcon({ large = false }: { large?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={large ? "size-5" : "size-3"}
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
    <span
      aria-hidden="true"
      className="relative flex h-4 items-end gap-0.5"
    >
      <span className="h-2 w-0.5 rounded-full bg-accent" />
      <span className="h-4 w-0.5 rounded-full bg-accent" />
      <span className="h-2.5 w-0.5 rounded-full bg-accent" />
      <span className="h-3.5 w-0.5 rounded-full bg-accent" />
    </span>
  );
}

function EpisodeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </svg>
  );
}
