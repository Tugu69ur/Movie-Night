"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRecordFilmView, useSaveWatchProgress, VIEW_THRESHOLD_SECONDS } from "@movienight/api";
import { PlayGlyph } from "@/components/film/film-card";
import { useViewer } from "@/components/providers";
import { cn } from "@/lib/cn";
import { getSessionId } from "@/lib/session-id";

/** How often playback position is written back, in seconds of media time. */
const SAVE_INTERVAL_SECONDS = 10;
/** Below this, a resume point is noise; within this of the end, it is a replay. */
const RESUME_EDGE_SECONDS = 15;

export interface FilmPlayerProps {
  filmId: string;
  title: string;
  /** The HLS manifest, resolved through the `VideoProvider` on the server. */
  src: string;
  posterUrl: string | null;
  /** Where this viewer left off, in seconds. `0` for anonymous viewers and first plays. */
  startAt?: number;
}

/**
 * The film player.
 *
 * **Native controls, on purpose.** The brief asks for play/pause, seek, volume, fullscreen and
 * captions; the browser's own control bar provides all five, already keyboard-operable, already
 * localised, already labelled for a screen reader, and already wired to the platform's
 * picture-in-picture and captions menus. A hand-built control bar would re-implement each of
 * those and get at least one of them wrong. What this component adds is the part the browser has
 * no opinion about: the HLS attachment, the poster-and-play-affordance state before first play,
 * and watch progress.
 *
 * HLS is loaded through `hls.js` only where the browser cannot play a manifest itself — Safari
 * and iOS play it natively, and attaching hls.js there is both wasteful and worse.
 */
export function FilmPlayer({ filmId, title, src, posterUrl, startAt = 0 }: FilmPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);

  const viewer = useViewer();
  // The hook is built unconditionally — hooks cannot be conditional — but `save()` below never
  // fires without a viewer, so the empty id is never sent anywhere.
  const saveProgress = useSaveWatchProgress(viewer?.id ?? "");
  const { mutate } = saveProgress;

  // View counting is anonymous-friendly: anyone may watch, so anyone may register a view. The
  // database re-checks the 30 seconds and the once-per-session rule, so nothing here is trusted.
  const recordView = useRecordFilmView();
  const { mutate: reportView } = recordView;

  /** Seconds of actual playback this mount has seen, and whether it has been reported. */
  const watched = useRef(0);
  const reported = useRef(false);

  /** The last position written, so a paused player does not re-send the same second forever. */
  const lastSaved = useRef(startAt);

  const save = useCallback(
    (position: number, completed: boolean) => {
      if (viewer === null) return;
      const seconds = Math.max(0, Math.floor(position));
      if (!completed && Math.abs(seconds - lastSaved.current) < 1) return;
      lastSaved.current = seconds;
      mutate({ film_id: filmId, position_seconds: seconds, completed });
    },
    [filmId, mutate, viewer],
  );

  // ── HLS attachment ──────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (video === null) return;

    if (video.canPlayType("application/vnd.apple.mpegurl") !== "") {
      video.src = src;
      return;
    }

    let destroy: (() => void) | undefined;
    let cancelled = false;

    void import("hls.js").then(({ default: Hls }) => {
      if (cancelled || videoRef.current === null) return;
      if (!Hls.isSupported()) {
        setFailed(true);
        return;
      }

      const hls = new Hls({ enableWorker: true });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        // Only a fatal error is worth telling the viewer about; hls.js recovers from the rest.
        if (data.fatal) setFailed(true);
      });
      hls.loadSource(src);
      hls.attachMedia(videoRef.current);
      destroy = () => hls.destroy();
    });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [src]);

  // ── resume point ────────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (video === null || startAt <= 0) return;

    const seek = () => {
      // Do not drop someone two seconds from the credits back into the credits.
      if (video.duration > 0 && startAt < video.duration - RESUME_EDGE_SECONDS) {
        video.currentTime = startAt;
      }
    };

    if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true });

    return () => video.removeEventListener("loadedmetadata", seek);
  }, [startAt]);

  // ── watch progress ──────────────────────────────────────────────────────────
  useEffect(() => {
    const video = videoRef.current;
    if (video === null || viewer === null) return;

    let lastTick = video.currentTime;

    const onTimeUpdate = () => {
      // `timeupdate` fires 4–66 times a second. Debouncing on media time rather than wall time
      // means a seek does not trigger a write and a stalled buffer does not either.
      if (Math.abs(video.currentTime - lastTick) < SAVE_INTERVAL_SECONDS) return;
      lastTick = video.currentTime;
      save(video.currentTime, false);
    };

    const onPause = () => save(video.currentTime, false);
    const onEnded = () => save(video.duration > 0 ? video.duration : video.currentTime, true);

    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);

    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      // The unmount flush the brief asks for: navigating away mid-film is the common case, and
      // without this the last ten seconds of every session are lost.
      if (video.currentTime > 0 && !video.ended) save(video.currentTime, false);
    };
  }, [save, viewer]);

  // ── view counting ───────────────────────────────────────────────────────────
  //
  // Separate from watch progress because it applies to everyone: anonymous visitors watch by
  // design (docs/PLAN.md §1), so they register views too. Progress is the thing an account buys.
  useEffect(() => {
    const video = videoRef.current;
    if (video === null) return;

    let last = video.currentTime;

    const onTimeUpdate = () => {
      const delta = video.currentTime - last;
      last = video.currentTime;

      // Only forward, only small steps: a seek produces a jump, and counting it would let
      // anyone earn a view by dragging the scrubber. This measures playback, not position.
      if (delta <= 0 || delta > 2) return;
      watched.current += delta;

      if (reported.current || watched.current < VIEW_THRESHOLD_SECONDS) return;

      const sessionId = getSessionId();
      if (sessionId === null) return;

      // Once per mount. The database enforces once per session across mounts and tabs, and
      // re-checks the threshold, so this flag is a courtesy to the network rather than the rule.
      reported.current = true;
      reportView({
        film_id: filmId,
        session_id: sessionId,
        watched_seconds: Math.floor(watched.current),
      });
    };

    video.addEventListener("timeupdate", onTimeUpdate);
    return () => video.removeEventListener("timeupdate", onTimeUpdate);
  }, [filmId, reportView]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-black">
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        poster={posterUrl ?? undefined}
        aria-label={`${title} — video player`}
        onPlay={() => setStarted(true)}
        className="h-full w-full"
      >
        Your browser cannot play HTML video.
      </video>

      {/* The pre-roll affordance. Removed from the tree once playback starts so it can never
          swallow a click on the control bar. */}
      {!started && !failed ? (
        <button
          type="button"
          onClick={() => void videoRef.current?.play()}
          className={cn(
            "group absolute inset-0 flex items-center justify-center bg-ground/35 transition-colors",
            "hover:bg-ground/20",
          )}
        >
          <span className="sr-only">Play {title}</span>
          <span className="flex h-16 w-16 items-center justify-center rounded-pill bg-accent text-accent-ink transition-transform duration-300 group-hover:scale-105">
            <PlayGlyph className="h-6 w-6 translate-x-0.5" />
          </span>
        </button>
      ) : null}

      {failed ? (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ground/90 px-6 text-center"
        >
          <p className="font-display text-section font-semibold">This film would not load.</p>
          <p className="text-sm text-ink-muted">
            The stream could not be reached. Try again in a moment.
          </p>
        </div>
      ) : null}
    </div>
  );
}
