import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlanCard } from "./plan-card";
import { PLANS } from "@/lib/plans";

const sixMonths = PLANS[2]!;
const oneMonth = PLANS[0]!;

function renderCard(overrides: Partial<Parameters<typeof PlanCard>[0]> = {}) {
  return render(
    <ul>
      <li>
        <PlanCard
          plan={sixMonths}
          featured={false}
          ctaLabel="Get access"
          href="/pricing"
          {...overrides}
        />
      </li>
    </ul>,
  );
}

describe("PlanCard", () => {
  it("leads with the duration as an h2, since the page h1 is the only thing above it", () => {
    renderCard({ plan: sixMonths });
    expect(screen.getByRole("heading", { level: 2, name: "6 months" })).toBeInTheDocument();
  });

  it("shows the total and the per-month rate, because only one of them explains the ladder", () => {
    renderCard({ plan: sixMonths });
    expect(screen.getByText(/140,200/)).toBeInTheDocument();
    expect(screen.getByText(/23,367\s*\/\s*month/)).toBeInTheDocument();
  });

  it("states the saving as a percentage against a single month", () => {
    renderCard({ plan: sixMonths });
    expect(screen.getByText(/28%/)).toBeInTheDocument();
    expect(screen.getByText(/save.*vs\. monthly/i)).toBeInTheDocument();
  });

  // A blank column where the badge would be reads as a broken card, not as "no discount here".
  it("shows the base price on the plan that has no saving", () => {
    renderCard({ plan: oneMonth });
    expect(screen.getByText("Standard rate")).toBeInTheDocument();
    expect(screen.queryByText(/save.*vs\. monthly/i)).not.toBeInTheDocument();
  });

  it("badges only the featured plan", () => {
    const { unmount } = renderCard({ featured: true });
    expect(screen.getByText("Best value")).toBeInTheDocument();
    unmount();

    renderCard({ featured: false });
    expect(screen.queryByText("Best value")).not.toBeInTheDocument();
  });

  it("puts the duration in the call to action's accessible name", () => {
    renderCard({ plan: sixMonths, ctaLabel: "Get access" });
    // Without this the three cards present three identically named links and a screen reader user
    // hears the same label three times with nothing to tell them apart.
    const link = screen.getByRole("link");
    expect(link).toHaveAccessibleName(/get access/i);
    expect(link).toHaveAccessibleName(/6 months/i);
    expect(link).toHaveAttribute("href", "/pricing");
  });

  it("is one link per card", () => {
    renderCard();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
