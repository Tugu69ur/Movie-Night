import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Poster art, or a typographic stand-in when a film has none.
 *
 * `alt=""` is deliberate: every poster in this product sits next to its own visible title, so
 * an alt text would make a screen reader announce the same film twice. The fallback carries the
 * title instead, because there it is the only thing on screen.
 */
export function Poster({
  src,
  title,
  sizes,
  priority = false,
  className,
}: {
  src: string | null;
  title: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (src === null) return <PosterFallback title={title} className={className} />;

  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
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
