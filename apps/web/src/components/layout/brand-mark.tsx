import { cn } from "@/lib/cn";

/** Wordmark. The play tile is the same accent as the rest of the chrome. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-ink shadow-[0_6px_16px_rgb(240_180_41_/_0.4)]"
      >
        <svg viewBox="0 0 12 14" fill="currentColor" className="h-3 w-3 translate-x-px">
          <path d="M11.5 6.13a1 1 0 0 1 0 1.74l-9.5 5.5A1 1 0 0 1 .5 12.5v-11A1 1 0 0 1 2 .63l9.5 5.5Z" />
        </svg>
      </span>
      <span className="font-display text-[1.05rem] font-extrabold tracking-tight text-ink">
        Movie<span className="text-accent">Night</span>
      </span>
    </span>
  );
}
