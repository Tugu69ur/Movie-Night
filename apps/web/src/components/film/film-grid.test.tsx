import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FilmGrid } from "./film-grid";
import { filmSummary } from "@/test/fixtures";

/**
 * The grid's whole job in the heading tree is to sit directly under a page `h1` — `/search` and
 * `/category/[slug]` both render results with no section heading above them. `FilmCard` handles the
 * element itself; this pins the default so a new caller does not have to remember.
 */
describe("FilmGrid", () => {
  it("defaults its cards to h2, because both callers render straight after the page h1", () => {
    render(<FilmGrid films={[filmSummary(), filmSummary({ slug: "salt-flats" })]} />);
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings).toHaveLength(2);
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
  });

  it("can be dropped into an h2-parented section, for a rail", () => {
    render(<FilmGrid films={[filmSummary()]} headingLevel="h3" />);
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("links every film exactly once", () => {
    render(<FilmGrid films={[filmSummary(), filmSummary({ slug: "salt-flats" })]} />);
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });
});
