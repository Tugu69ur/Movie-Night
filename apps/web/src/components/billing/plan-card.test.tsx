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
          ctaLabel="Худалдаанд авах"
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
    expect(screen.getByRole("heading", { level: 2, name: "6 сар" })).toBeInTheDocument();
  });

  it("shows the total and the per-month rate, because only one of them explains the ladder", () => {
    renderCard({ plan: sixMonths });
    expect(screen.getByText(/140,200/)).toBeInTheDocument();
    // Scoped past a bare "сар": the duration heading contains that word too, and matching it here
    // would pass on the title alone without ever checking the rate.
    expect(screen.getByText(/23,367\s*\/\s*сар/)).toBeInTheDocument();
  });

  it("states the saving as a percentage against a single month", () => {
    renderCard({ plan: sixMonths });
    expect(screen.getByText(/28%/)).toBeInTheDocument();
    expect(screen.getByText(/хэмнэнэ/)).toBeInTheDocument();
  });

  // A blank column where the badge would be reads as a broken card, not as "no discount here".
  it("shows the base price on the plan that has no saving", () => {
    renderCard({ plan: oneMonth });
    expect(screen.getByText("Суурь үнэ")).toBeInTheDocument();
    expect(screen.queryByText(/хэмнэнэ/)).not.toBeInTheDocument();
  });

  it("badges only the featured plan", () => {
    const { unmount } = renderCard({ featured: true });
    expect(screen.getByText("Хамгийн ашигтай")).toBeInTheDocument();
    unmount();

    renderCard({ featured: false });
    expect(screen.queryByText("Хамгийн ашигтай")).not.toBeInTheDocument();
  });

  it("puts the duration in the call to action's accessible name", () => {
    renderCard({ plan: sixMonths, ctaLabel: "Худалдаанд авах" });
    // Without this the three cards present three identically named links and a screen reader user
    // hears the same label three times with nothing to tell them apart.
    const link = screen.getByRole("link");
    expect(link).toHaveAccessibleName(/худалдаанд авах/i);
    expect(link).toHaveAccessibleName(/6 сар/i);
    expect(link).toHaveAttribute("href", "/pricing");
  });

  it("is one link per card", () => {
    renderCard();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
