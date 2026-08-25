import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FilmCard } from "./film-card";
import { filmSummary } from "@/test/fixtures";

describe("FilmCard", () => {
  it("is one link for the whole card, not two", () => {
    render(<FilmCard film={filmSummary()} />);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/film/the-last-tram");
  });

  it("names the film once — the poster is decorative next to its own title", () => {
    render(<FilmCard film={filmSummary()} />);
    expect(screen.getByRole("heading", { name: "The Last Tram" })).toBeInTheDocument();
    expect(screen.queryByAltText("The Last Tram")).not.toBeInTheDocument();
  });

  it("shows year and runtime, formatted", () => {
    render(<FilmCard film={filmSummary()} />);
    expect(screen.getByText("2024 · 14 min")).toBeInTheDocument();
  });

  it("omits the meta line entirely when there is nothing to put in it", () => {
    render(<FilmCard film={filmSummary({ release_year: null, runtime_seconds: null })} />);
    expect(screen.queryByText(/·/)).not.toBeInTheDocument();
  });

  it("falls back to initials when a film has no poster", () => {
    render(<FilmCard film={filmSummary({ poster_path: null, poster_url: null })} />);
    expect(screen.getByText("TL")).toBeInTheDocument();
  });

  it("badges a draft, so an admin session cannot mistake one for published", () => {
    render(<FilmCard film={filmSummary({ status: "draft" })} />);
    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("does not badge a published film", () => {
    render(<FilmCard film={filmSummary()} />);
    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
  });
});
