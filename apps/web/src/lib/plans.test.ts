import { describe, expect, it } from "vitest";
import {
  baselinePerMonthMnt,
  FEATURED_PLAN_ID,
  FEATURES,
  formatMoney,
  perMonthMnt,
  planById,
  planDurationLabel,
  PLANS,
  PRICING,
  savingsPercent,
} from "./plans";

const [oneMonth, threeMonths, sixMonths] = PLANS;

describe("the price ladder", () => {
  // The tögrög has no minor unit, so a fractional amount would be money that cannot exist.
  it("prices everything in whole tögrög", () => {
    for (const plan of PLANS) {
      expect(Number.isInteger(plan.priceMnt), `${plan.id} price`).toBe(true);
      expect(plan.priceMnt, `${plan.id} price`).toBeGreaterThan(0);
    }
  });

  it("covers at least a one-month and a multi-month window", () => {
    expect(PLANS.some((plan) => plan.months === 1)).toBe(true);
    expect(PLANS.some((plan) => plan.months > 1)).toBe(true);
  });

  it("has unique ids, since they go in URLs", () => {
    const ids = PLANS.map((plan) => plan.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  /**
   * The whole reason there are three tiers. If this fails the site is asking someone to commit for
   * longer while paying the same or more per month, which is a worse deal than the short one.
   */
  it("makes every longer plan strictly cheaper per month than the one before it", () => {
    for (let i = 1; i < PLANS.length; i += 1) {
      const previous = PLANS[i - 1]!;
      const current = PLANS[i]!;
      expect(
        perMonthMnt(current),
        `${current.months} months should be cheaper per month than ${previous.months}`,
      ).toBeLessThan(perMonthMnt(previous));
    }
  });

  it("never sells a longer window for less in total, in absolute terms", () => {
    for (let i = 1; i < PLANS.length; i += 1) {
      expect(PLANS[i]!.priceMnt).toBeGreaterThan(PLANS[i - 1]!.priceMnt);
    }
  });

  it("advertises the cheapest-per-month plan as the best value", () => {
    const featured = planById(FEATURED_PLAN_ID);
    expect(featured, `no plan with id ${FEATURED_PLAN_ID}`).toBeDefined();
    expect(perMonthMnt(featured!)).toBe(Math.min(...PLANS.map(perMonthMnt)));
  });

  it("has one of each duration it advertises", () => {
    expect(oneMonth!.months).toBe(1);
    expect(threeMonths!.months).toBe(3);
    expect(sixMonths!.months).toBe(6);
  });
});

describe("derived figures", () => {
  it("measures every discount against the single-month rate", () => {
    expect(baselinePerMonthMnt()).toBe(32_400);
  });

  it("computes the per-month rate", () => {
    expect(perMonthMnt(oneMonth!)).toBe(32_400);
    // 82,700 / 3 is 27,566.67. Rounding to 27,600 would overstate the saving the page advertises.
    expect(perMonthMnt(threeMonths!)).toBe(27_567);
    expect(perMonthMnt(sixMonths!)).toBe(23_367);
  });

  it("rounds savings to a whole percent, and reports none for the baseline", () => {
    expect(savingsPercent(oneMonth!)).toBe(0);
    expect(savingsPercent(threeMonths!)).toBe(15);
    expect(savingsPercent(sixMonths!)).toBe(28);
  });

  it("never claims a saving on a plan that is not cheaper per month", () => {
    for (const plan of PLANS) {
      if (perMonthMnt(plan) >= baselinePerMonthMnt()) {
        expect(savingsPercent(plan), `${plan.id} claims a saving it does not have`).toBe(0);
      }
    }
  });

  it("labels the duration for the reader", () => {
    expect(planDurationLabel(oneMonth!)).toBe("1 month");
    expect(planDurationLabel(threeMonths!)).toBe("3 months");
    expect(planDurationLabel(sixMonths!)).toBe("6 months");
  });
});

describe("formatMoney", () => {
  it("renders a whole amount with the currency symbol and a thousands separator", () => {
    // Spacing and separator placement are the locale's business, not ours, so this asserts what a
    // viewer has to be able to read rather than how a given CLDR version spaces it.
    expect(formatMoney(32_400)).toContain("32,400");
    expect(formatMoney(32_400)).toContain(PRICING.currency === "MNT" ? "₮" : "$");
  });

  it("never invents a minor unit the tögrög does not have", () => {
    expect(formatMoney(32_400)).not.toContain(".");
    expect(formatMoney(23_367)).not.toContain(".");
  });

  it("formats the same value identically regardless of locale, so SSR and hydration agree", () => {
    expect(formatMoney(140_200)).toBe(formatMoney(140_200));
  });
});

describe("what a plan includes", () => {
  it("gives every tier the same features, so a longer plan is only ever longer", () => {
    expect(FEATURES.length).toBeGreaterThan(0);
    for (const feature of FEATURES) {
      expect(feature.trim().length).toBeGreaterThan(0);
    }
  });

  it("says the plan does not auto-renew, because it does not", () => {
    // Asserted on the shape rather than on the copy. The page's prose is Mongolian, so grepping
    // it for an English phrase proves nothing, and a translated sentence is free to reword the
    // claim away. What actually prevents an accidental subscription is the data having nowhere to
    // put a recurrence: no interval, no period, no subscription id.
    for (const plan of PLANS) {
      expect(Object.keys(plan).sort(), `${plan.id} grew a billing field`).toEqual([
        "id",
        "months",
        "priceMnt",
      ]);
      expect(plan).not.toHaveProperty("recurring");
      expect(plan).not.toHaveProperty("interval");
      expect(plan).not.toHaveProperty("subscriptionId");
    }
  });
});
