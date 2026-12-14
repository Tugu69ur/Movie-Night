"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useRecordFilmView, useSaveWatchProgress, VIEW_THRESHOLD_SECONDS } from "@movienight/api";
import { PlayGlyph } from "@/components/film/film-card";
import { useViewer } from "@/components/providers";
import { cn } from "@/lib/cn";
import { getSessionId } from "@/lib/session-id";

/** How often playback position is written back, in seconds of media time. */
const SAVE_INTERVAL_SECONDS = 10;
/** Below this, a resume point is noise; within this of the end, it is a replay. */
const RESUME_EDGE_SECONDS = 15;

/**
 * Calling `play()` is asynchronous. React can replace this player during navigation before the
 * browser has fulfilled that request, in which case the browser rejects it with AbortError. That
 * is expected cleanup, not a stream failure, and logging it makes a normal navigation look broken.
 */
function isInterruptedPlay(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export interface FilmPlayerProps {
  filmId: string;
  title: string;
  /** The HLS manifest, resolved through the `VideoProvider` on the server. */
  src: string;
  posterUrl: string | null;
  /** Where this viewer left off, in seconds. `0` for anonymous viewers and first plays. */
  startAt?: number;
  /** Fit short-form episodes into a portrait viewing stage. */
  orientation?: "landscape" | "portrait";
  /** The next episode's viewer URL. The player navigates when this video completes. */
  nextEpisodeHref?: string;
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
export function FilmPlayer({
  filmId,
  title,
  src,
  posterUrl,
  startAt = 0,
  orientation = "landscape",
  nextEpisodeHref,
}: FilmPlayerProps) {
  const router = useRouter();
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

    // `.catch` is load-bearing. This dynamic import is the code-split hls.js bundle, and a failed
    // chunk load — offline, or a redeploy that swaps the build hash mid-session — rejects it.
    // `void` discards that promise, so the rejection became unhandled and never reached
    // `setFailed`, which left the play overlay up over a permanently dead player and no error
    // anywhere. A viewer who went offline mid-navigation could not tell the film from a broken page.
    void import("hls.js")
      .then(({ default: Hls }) => {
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
      })
      .catch((cause) => {
        console.error("hls.js failed to load", cause);
        if (!cancelled) setFailed(true);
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

  // A short drama is designed to flow into the next 3–5 minute episode. Navigation happens
  // only after the browser's `ended` event, so a failed stream or a user pausing near the end
  // cannot skip an episode.
  useEffect(() => {
    const video = videoRef.current;
    if (video === null || nextEpisodeHref === undefined) return;

    const goToNextEpisode = () => router.push(nextEpisodeHref);
    video.addEventListener("ended", goToNextEpisode);
    return () => video.removeEventListener("ended", goToNextEpisode);
  }, [nextEpisodeHref, router]);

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
    // `bg-black`, not `bg-ground`: the ground token is `#0b0b10`, which is deliberately *not* pure
    // black, whereas a letterbox around a 16:9 frame inside a 16:9 box is meant to read as the
    // absence of image rather than as a near-black surface. Using the token here would tint the
    // bars a visible off-black against the video. This is the one deliberate exception to the
    // "no literal colours in components" rule.
    <div
      className={cn(
        "relative overflow-hidden bg-black shadow-[0_30px_80px_rgb(0_0_0_/_0.55)] ring-1 ring-white/5",
        orientation === "portrait"
          ? "aspect-[9/16] h-[calc(68dvh-2rem)] max-h-[calc(68dvh-2rem)] w-auto max-w-full rounded-2xl lg:h-[calc(100dvh-2rem)] lg:max-h-[calc(100dvh-2rem)]"
          : "aspect-video max-h-full w-full rounded-card",
      )}
    >
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        poster={posterUrl ?? undefined}
        aria-label={`${title} — видео тоглуулагч`}
        onPlay={() => setStarted(true)}
        className="h-full w-full object-contain"
      >
        Таны хөтөч энэ видеог тоглуулж чадахгүй байна.
      </video>

      {/* The pre-roll affordance. Removed from the tree once playback starts so it can never
          swallow a click on the control bar. */}
      {!started && !failed ? (
        <button
          type="button"
          // `play()` rejects whenever the browser refuses to start — an unplayable manifest, or an
          // autoplay policy. Discarding that promise left the overlay sitting there looking inert,
          // so a failed play was indistinguishable from a button that had not been pressed yet.
          onClick={() => {
            const video = videoRef.current;
            if (video === null) return;

            void video.play().catch((cause: unknown) => {
              // A route change or a source replacement can interrupt the request after the click.
              // The player is gone in that case, so there is no error state to show.
              if (isInterruptedPlay(cause)) return;
              console.error("playback was refused", cause);
              setFailed(true);
            });
          }}
          className={cn(
            "group absolute inset-0 flex items-center justify-center bg-ground/35 transition-colors",
            "hover:bg-ground/20",
          )}
        >
          <span className="sr-only">{title} киног тоглуулах</span>
          <span className="flex h-20 w-20 items-center justify-center rounded-pill bg-accent text-accent-ink shadow-[0_12px_40px_rgb(230_49_62_/_0.55)] transition-transform duration-300 group-hover:scale-105">
            <PlayGlyph className="h-6 w-6 translate-x-0.5" />
          </span>
        </button>
      ) : null}

      {failed ? (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ground/90 px-6 text-center"
        >
          <p className="font-display text-section font-semibold">Кино ачаалж чадсангүй.</p>
          <p className="text-sm text-ink-muted">
            Видео эх үүсвэрт холбогдож чадсангүй. Түр хүлээгээд дахин оролдоно уу.
          </p>
        </div>
      ) : null}
    </div>
  );
}
