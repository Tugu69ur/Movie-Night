import Link from "next/link";
import type { Route } from "next";
import type { Plan } from "@/lib/plans";
import { formatMoney, perMonthMnt, planDurationLabel, savingsPercent } from "@/lib/plans";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * One duration on the price ladder.
 *
 * The card is a `li`, not a section, and the call to action is the only thing in it that goes
 * anywhere — so a keyboard reaches each tier exactly once. The duration is the `h2` because the
 * page `h1` is the only thing above it; that keeps the heading order unbroken without the card
 * needing to know where it was rendered.
 *
 * ## The featured card is allowed a ring
 *
 * `--color-border` is documented as a hairline that carries meaning and never a box around a card,
 * and this is a box around a card. It is here because the ring is the one thing telling a viewer
 * which tier to pick, at a glance, from across a room — and burying that in a text badge alone
 * means the recommendation is invisible to anyone scanning rather than reading. The badge carries
 * the same information in text, so the ring is reinforcement and never the only channel.
 */
export function PlanCard({
  plan,
  featured,
  ctaLabel,
  href,
  className,
}: {
  plan: Plan;
  featured: boolean;
  ctaLabel: string;
  href: Route;
  className?: string;
}) {
  const months = planDurationLabel(plan);
  const saves = savingsPercent(plan);

  return (
    <div
      className={cn(
        "flex h-full flex-col rounded-card p-7 transition-colors",
        featured ? "bg-surface-raised ring-1 ring-accent" : "bg-surface",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-section font-semibold text-ink">{months}</h2>
        {featured ? (
          <span className="rounded-pill bg-accent px-2.5 py-1 text-[0.625rem] font-bold tracking-widest text-accent-ink uppercase">
            Хамгийн хэмнэлттэй
          </span>
        ) : null}
      </div>

      <p className="mt-6 flex items-baseline gap-2">
        <span className="font-display text-title font-bold text-ink">
          {formatMoney(plan.priceMnt)}
        </span>
        <span className="text-sm text-ink-muted">нийт</span>
      </p>

      {/*
        The per-month rate is the number that makes the ladder legible — it is what falls as the
        window grows. The saving is stated as a percentage rather than as money because the saving
        is per month while the price is per window, and mixing the two units is how a discount gets
        misread.
      */}
      <p className="mt-1.5 text-sm text-ink-muted">{formatMoney(perMonthMnt(plan))} / сар</p>

      <p className="mt-4 min-h-5 text-xs font-semibold tracking-wide uppercase">
        {saves > 0 ? (
          <span className="text-ink-faint">Сарын төлбөрөөс {saves}% хэмнэнэ</span>
        ) : (
          // The baseline plan has no saving, so it carries the base rate here instead of a gap —
          // three cards with one blank column reads as a rendering fault rather than a design.
          <span className="text-ink-faint">Үндсэн үнэ</span>
        )}
      </p>

      <Link
        href={href}
        className={buttonClasses(featured ? "accent" : "surface", "lg", "mt-7 w-full")}
      >
        {ctaLabel}
        <span className="sr-only"> — {months}</span>
      </Link>
    </div>
  );
}
