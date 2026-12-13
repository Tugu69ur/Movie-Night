import type { Metadata } from "next";
import { PlanCard } from "@/components/billing/plan-card";
import { Container } from "@/components/ui/container";
import { FEATURES, PLANS, FEATURED_PLAN_ID } from "@/lib/plans";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Plans",
  description: "Choose a one-time plan to unlock the full film catalogue.",
};

/**
 * The price ladder.
 *
 * Deliberately not a database read. Plans are a product decision in `lib/plans.ts`, not inventory,
 * and pricing that arrives per-request is pricing that can disagree with itself between the hero,
 * the cards and the checkout session. Prices are whole cents in code; the currency a viewer is
 * charged in is Stripe's problem, set once in the dashboard.
 */
export default function PricingPage() {
  return (
    <Container className="py-10 sm:py-14">
      <header className="mx-auto mb-12 max-w-2xl text-center">
        <p className="mb-3 text-xs font-bold tracking-[0.18em] text-accent uppercase">
          Simple, one-time plans
        </p>
        <h1 className="font-display text-title font-bold text-balance">Choose how long to watch</h1>
        <p className="mt-4 text-prose text-ink-muted">
          Unlock the full catalogue with one payment. No auto-renewal. Longer plans cost less per
          month.
        </p>
      </header>

      <ul className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
        {PLANS.map((plan) => (
          <li key={plan.id} className="h-full">
            <PlanCard
              plan={plan}
              featured={plan.id === FEATURED_PLAN_ID}
              ctaLabel="Get access"
              // Sign-up is the only step in front of a purchase. An entitlement hangs off a user
              // id, and there is no user id until somebody has one — so the ladder's job is to get
              // someone to the door, not to fake a checkout that is not wired yet. `next` puts them
              // back here afterwards.
              href={routes.signup(routes.pricing())}
            />
          </li>
        ))}
      </ul>

      {/*
        What a plan includes sits below the ladder rather than inside each card. It is identical for
        every tier — the tiers differ in duration, not in access — and repeating it three times would
        imply a longer plan opened more, which is the first thing a viewer would then check.
      */}
      <section aria-labelledby="every-plan" className="mt-16">
        <h2 id="every-plan" className="font-display text-section font-semibold text-ink">
          Every plan includes
        </h2>
        <ul className="mt-5 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <li key={feature} className="flex items-start gap-3 text-sm text-ink-muted">
              <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
              {feature}
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10 max-w-2xl text-sm leading-relaxed text-ink-faint">
        Access is tied to your account, so you can continue watching on any device where you’re
        signed in.
      </p>
    </Container>
  );
}
