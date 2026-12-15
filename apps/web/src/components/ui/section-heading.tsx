
import type { Route } from "next";
import Link from "next/link";

export function SectionHeading({
  title,
  href,
  linkLabel = "Бүгдийг үзэх",
}: {
  title: string;
  href?: Route;
  linkLabel?: string;
}) {
  return (
    <div className="mb-5 flex items-center justify-between gap-4">
      <h2 className="flex min-w-0 items-center gap-3 font-display text-section font-extrabold tracking-tight text-ink">
        <span
          aria-hidden="true"
          className="h-6 w-[3px] shrink-0 rounded-full bg-accent shadow-[0_0_12px_rgb(230_49_62_/_0.45)]"
        />
        <span className="truncate">{title}</span>
      </h2>

      {href !== undefined && (
        <Link
          href={href}
          className="
            group flex shrink-0 items-center gap-2
            text-[0.7rem] font-semibold tracking-wide
            text-ink-muted transition-colors duration-300
            hover:text-accent
          "
        >
          {linkLabel}
          <span
            aria-hidden="true"
            className="
              text-base transition-transform duration-300
              group-hover:translate-x-1
            "
          >
            →
          </span>
          <span className="sr-only">: {title}</span>
        </Link>
      )}
    </div>
  );
}
