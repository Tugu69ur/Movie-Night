import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FilmCard } from "./film-card";
import { filmSummary } from "@/test/fixtures";

describe("series catalogue card", () => {
  it("links to the series page and shows the episode count instead of runtime", () => {
    render(
      <FilmCard
        film={filmSummary({
          series_title: "A Test Series",
          series_slug: "a-test-series",
          episode_number: 1,
        })}
        seriesCard
        episodeCount={10}
      />,
    );

    expect(screen.getByRole("link")).toHaveAttribute("href", "/series/a-test-series");
    expect(screen.getByRole("heading", { name: "A Test Series" })).toBeInTheDocument();
    expect(screen.getByText("2024 · 10 episodes")).toBeInTheDocument();
  });
});
