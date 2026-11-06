"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Poster art, or a typographic stand-in when a film has none.
 *
 * `alt=""` is deliberate: every poster in this product sits next to its own visible title, so
 * an alt text would make a screen reader announce the same film twice. The fallback carries the
 * title instead, because there it is the only thing on screen.
 *
 * **Why this is a Client Component.** `poster_path` being set is a claim that art exists, not a
 * guarantee — the buckets were empty for six phases (docs/PLAN.md §9 item 8) and every card
 * rendered a broken-image icon rather than the perfectly good fallback sitting right there. A
 * missing object is a normal state for a catalogue whose art is uploaded separately from its
 * rows, so the only place that can notice is the browser, via `onError`. The cost is a very
 * small client boundary around the image; the card, the link and the text stay server-rendered.
 */
export function Poster({
  src,
  fallbackSrc = null,
  title,
  sizes,
  priority = false,
  className,
}: {
  src: string | null;
  /** Provider-generated artwork used when a film has no editor-uploaded image. */
  fallbackSrc?: string | null;
  title: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const [useFallback, setUseFallback] = useState(src === null);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  // A new film in the same slot — a rail paging, a grid re-sorting — must not inherit the
  // previous one's failure, so the flag resets when the source does.
  useEffect(() => {
    setUseFallback(src === null);
    setFallbackFailed(false);
  }, [src, fallbackSrc]);

  const activeSrc = useFallback ? fallbackSrc : src;
  if (activeSrc === null || fallbackFailed)
    return <PosterFallback title={title} className={className} />;

  return (
    <Image
      src={activeSrc}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      // Bunny thumbnails are already CDN images. Loading this one directly lets it keep working
      // when the local Next process has no outbound network permission.
      unoptimized={useFallback}
      onError={() => {
        if (!useFallback && fallbackSrc !== null) setUseFallback(true);
        else setFallbackFailed(true);
      }}
      className={cn("object-cover", className)}
    />
  );
}

/** Initials on a neutral ground. No colour: poster art is the only saturation on the page. */
export function PosterFallback({ title, className }: { title: string; className?: string }) {
  const initials = title
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex h-full w-full items-center justify-center bg-surface-raised",
        "font-display text-4xl font-bold text-ink-faint select-none",
        className,
      )}
    >
      {initials}
    </div>
  );
}
