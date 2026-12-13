"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A horizontally scrolling rail with real overflow affordances.
 *
 * The arrows are an addition to the scrollbar, never a replacement: the track stays visible and
 * scroll-snapped, and the buttons are hidden from assistive technology because they duplicate
 * navigation the list already provides to a keyboard.
 *
 * `children` are server-rendered cards passed straight through — this component owns scrolling
 * and nothing else, so a rail of films and a rail of continue-watching cards share it.
 */
export function FilmRail({ children, label }: { children: ReactNode; label: string }) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (track === null) return;
    // 2px of slack: sub-pixel layout makes an exactly-scrolled-to-the-end track report 0.5px left.
    setOverflow({
      start: track.scrollLeft > 2,
      end: track.scrollLeft + track.clientWidth < track.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    measure();
    const track = trackRef.current;
    if (track === null) return;

    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  const scrollBy = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (track === null) return;
    track.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <ul
        ref={trackRef}
        onScroll={measure}
        aria-label={label}
        className="rail-scroll -mx-1 flex snap-x gap-4 overflow-x-auto px-1 pt-2 pb-5 sm:gap-5"
      >
        {children}
      </ul>

      <RailButton side="start" hidden={!overflow.start} onClick={() => scrollBy(-1)} />
      <RailButton side="end" hidden={!overflow.end} onClick={() => scrollBy(1)} />
    </div>
  );
}

function RailButton({
  side,
  hidden,
  onClick,
}: {
  side: "start" | "end";
  hidden: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className={cn(
        "absolute top-[38%] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-pill",
        "bg-ground/80 text-ink shadow-[0_8px_30px_rgb(0_0_0_/_0.5)] backdrop-blur-md transition-opacity hover:bg-surface-hover lg:flex",
        side === "start" ? "-left-3" : "-right-3",
        hidden ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <span aria-hidden="true">{side === "start" ? "‹" : "›"}</span>
    </button>
  );
}
