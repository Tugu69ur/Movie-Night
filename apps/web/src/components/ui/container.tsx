import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * The page gutter. One component so the hero, a rail and a grid all line up on the same left
 * edge — the thing that makes generous spacing read as deliberate rather than as drift.
 */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto w-full max-w-[92rem] px-5 sm:px-8 lg:px-12", className)}>
      {children}
    </div>
  );
}
