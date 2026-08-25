import { cn } from "@/lib/cn";

/** A loading placeholder. `aria-hidden` because a screen reader gets the live region instead. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton rounded-card", className)} />;
}

/** The card-shaped skeleton a poster grid or rail shows while its page streams in. */
export function PosterSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <Skeleton className="aspect-2/3 w-full" />
      <Skeleton className="h-4 w-4/5 rounded-sm" />
      <Skeleton className="h-3 w-2/5 rounded-sm" />
    </div>
  );
}
