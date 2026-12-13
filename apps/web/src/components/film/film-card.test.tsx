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
    expect(screen.getByText("2024 · 14 мин")).toBeInTheDocument();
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
    expect(screen.getByText("Ноорог")).toBeInTheDocument();
  });

  it("does not badge a published film", () => {
    render(<FilmCard film={filmSummary()} />);
    expect(screen.queryByText("Ноорог")).not.toBeInTheDocument();
  });

  // `heading-order` is axe `best-practice`, not `wcag2aa`, so it is invisible to the specs the
  // project gates on. These two tests are what keeps the card honest instead.
  it("renders an h3 by default, for the home rails that sit under an h2 section heading", () => {
    render(<FilmCard film={filmSummary()} />);
    expect(screen.getByRole("heading", { level: 3, name: "The Last Tram" })).toBeInTheDocument();
  });

  it("can render an h2 for grids that follow the page h1 directly", () => {
    render(<FilmCard film={filmSummary()} headingLevel="h2" />);
    expect(screen.getByRole("heading", { level: 2, name: "The Last Tram" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("still names the film once when the level changes", () => {
    render(<FilmCard film={filmSummary()} headingLevel="h2" />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByAltText("The Last Tram")).not.toBeInTheDocument();
  });
});
