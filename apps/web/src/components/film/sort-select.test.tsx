import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SortSelect } from "./sort-select";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

describe("SortSelect", () => {
  beforeEach(() => {
    push.mockClear();
  });

  it("is labelled, so the control is reachable by name", () => {
    render(<SortSelect slug="drama" value="newest" />);
    expect(screen.getByLabelText("Эрэмбэлэх")).toHaveValue("newest");
  });

  it("navigates to the chosen sort", async () => {
    render(<SortSelect slug="drama" value="newest" />);
    await userEvent.selectOptions(screen.getByLabelText("Эрэмбэлэх"), "most_viewed");
    expect(push).toHaveBeenCalledWith("/category/drama?sort=most_viewed");
  });

  it("returns to page 1, because page 4 of one sort is not page 4 of another", async () => {
    render(<SortSelect slug="drama" value="most_viewed" />);
    await userEvent.selectOptions(screen.getByLabelText("Эрэмбэлэх"), "title_asc");
    expect(push).toHaveBeenCalledWith("/category/drama?sort=title_asc");
  });

  it("offers the four sorts the brief names", () => {
    render(<SortSelect slug="drama" value="newest" />);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Шинээр нэмэгдсэн",
      "Нэрээр А–Я",
      "Их үзсэн",
      "Тохируулсан дараалал",
    ]);
  });
});
