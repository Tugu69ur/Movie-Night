import type { FilmStatus } from "@movienight/types";
import { cn } from "@/lib/cn";

/**
 * Draft or published, as a chip.
 *
 * Status is carried by the word, not by the colour: the accent marks a published film, but a
 * reader who cannot tell the two greys apart still reads "Draft" (CLAUDE.md rule 8).
 */
export function StatusPill({ status, className }: { status: FilmStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-pill px-2.5 py-1 text-xs font-semibold",
        status === "published" ? "bg-accent/15 text-accent" : "bg-surface-hover text-ink-muted",
        className,
      )}
    >
      {status === "published" ? "Нийтэлсэн" : "Ноорог"}
    </span>
  );
}
