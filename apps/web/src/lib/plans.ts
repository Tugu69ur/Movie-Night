/**
 * The price ladder — the single source of truth for what a plan costs.
 *
 * Everything else on the pricing page is derived. Change a number in `PLANS` and the total, the
 * per-month rate, the savings percentage and the "best value" badge all follow, so the page cannot
 * end up advertising a discount that does not exist. `plans.test.ts` enforces the shape of the
 * ladder itself: prices are whole cents, and each longer plan is strictly cheaper per month than
 * the one before it. That second rule is the entire reason the tiers exist, so it is a test rather
 * than a convention.
 *
 * ## One-time, not recurring
 *
 * These are prepaid windows, not auto-renewing subscriptions: one payment buys N months of access
 * and then the entitlement simply expires. For a catalogue this size, a recurring charge mostly
 * buys chargebacks and refund handling on the exact people who liked the product enough to pay.
 * `entitlements` is written as `granted_at` + `expires_at` rather than as a Stripe subscription id,
 * which is what makes expiry a `now() > expires_at` comparison and nothing else.
 *
 * Moving to auto-renewing later is a Stripe-side setting plus the copy on this page — no change to
 * the data model, because the entitlement row is written either way.
 *
 * ## Currency
 *
 * Pinned to an explicit locale rather than the browser's. `Intl.NumberFormat` with no locale gives
 * the server and the browser different formats for the same number, which is a hydration mismatch;
 * these values render in a server component and hydrate into a client tree, so the locale cannot be
 * left to the environment. Change both fields together.
 */
export const PRICING = {
  currency: "MNT",
  locale: "mn-MN",
} as const;

export interface Plan {
  /** Stable key used in URLs and by the checkout route. Never derive it from the label. */
  id: string;
  /** Length of the access window in months. */
  months: number;
  /** What the viewer pays, in whole Mongolian tögrög. */
  priceMnt: number;
}

/**
 * Cheapest first, so the cheapest-per-month plan is last and reads as the natural endpoint of the
 * row. `FEATURED_PLAN_ID` names it explicitly rather than taking `PLANS.length - 1`, so reordering
 * the array cannot silently move the badge to a plan that is not actually the best deal.
 */
export const PLANS: readonly Plan[] = [
  { id: "1m", months: 1, priceMnt: 32_400 },
  { id: "3m", months: 3, priceMnt: 82_700 },
  { id: "6m", months: 6, priceMnt: 140_200 },
];

/** The plan the page pushes. Checked against the arithmetic in `plans.test.ts`. */
export const FEATURED_PLAN_ID = "6m";

/**
 * What every plan grants. Deliberately identical across tiers: the tiers differ in how long access
 * lasts, not in what it opens. Copy that implied a longer plan unlocked more would be a lie, and
 * "more" is exactly the thing a viewer checks first.
 */
export const FEATURES: readonly string[] = [
  "Access to the full catalogue, including members-only films",
  "Watch in your browser — no downloads or installs",
  "Pick up where you left off on any signed-in device",
  "One-time payment. Access ends when your plan expires.",
];

export function planById(id: string): Plan | undefined {
  return PLANS.find((plan) => plan.id === id);
}

/** The cheapest per month, rounded to whole cents. Rounding is display-only. */
export function perMonthMnt(plan: Plan): number {
  return Math.round(plan.priceMnt / plan.months);
}

/**
 * The reference rate every discount is measured against: what a single month costs per month. A
 * plan that saved against anything else would be a discount on a discount.
 */
export function baselinePerMonthMnt(): number {
  const shortest = PLANS.reduce((best, plan) => (plan.months < best.months ? plan : best));
  return perMonthMnt(shortest);
}

/** Whole percent, rounded. `0` for the baseline plan — "Save 0%" is not a thing to print. */
export function savingsPercent(plan: Plan): number {
  const baseline = baselinePerMonthMnt();
  if (baseline <= 0) return 0;
  return Math.max(0, Math.round(((baseline - perMonthMnt(plan)) / baseline) * 100));
}

export function formatMoney(mnt: number): string {
  // Zero fraction digits on both bounds. The tögrög has no minor unit — there is no such thing
  // as half a tögrög — so `Intl` would already default to this for MNT, and setting it explicitly
  // means the rule holds for whichever currency `PRICING` names next.
  return new Intl.NumberFormat(PRICING.locale, {
    style: "currency",
    currency: PRICING.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(mnt);
}

/** The duration a viewer reads first, so it gets its own helper. */
export function planDurationLabel(plan: Plan): string {
  return `${plan.months} ${plan.months === 1 ? "month" : "months"}`;
}
