import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Route } from "next";
import type { PageMeta } from "@movienight/types";
import { Pagination, pageWindow } from "./pagination";

const meta = (overrides: Partial<PageMeta> = {}): PageMeta => ({
  page: 1,
  pageSize: 24,
  total: 100,
  pageCount: 5,
  hasMore: true,
  ...overrides,
});

const hrefFor = (page: number) => `/category/drama?page=${page}` as Route;

describe("pageWindow", () => {
  it("lists every page when there are few enough to fit", () => {
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps the first and last page reachable from the middle", () => {
    expect(pageWindow(7, 20)).toEqual([1, null, 6, 7, 8, null, 20]);
  });

  it("does not print an ellipsis for a single skipped page", () => {
    expect(pageWindow(3, 9)).toEqual([1, 2, 3, 4, null, 9]);
  });
});

describe("Pagination", () => {
  it("renders nothing when there is only one page", () => {
    const { container } = render(<Pagination meta={meta({ pageCount: 1 })} hrefFor={hrefFor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marks the current page for assistive technology", () => {
    render(<Pagination meta={meta({ page: 3 })} hrefFor={hrefFor} />);
    expect(screen.getByRole("link", { name: "3-р хуудас" })).toHaveAttribute("aria-current", "page");
  });

  it("does not put an unusable step in the tab order", () => {
    render(<Pagination meta={meta({ page: 1 })} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link", { name: "Өмнөх хуудас" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Дараагийн хуудас" })).toBeInTheDocument();
  });

  it("stops offering a next page at the end of the list", () => {
    render(<Pagination meta={meta({ page: 5, hasMore: false })} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link", { name: "Дараагийн хуудас" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Өмнөх хуудас" })).toHaveAttribute(
      "href",
      "/category/drama?page=4",
    );
  });
});
