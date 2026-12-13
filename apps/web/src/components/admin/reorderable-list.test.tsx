import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReorderableList } from "./reorderable-list";

const LABEL = "Test order";

const ITEMS = [
  { id: "a", label: "Drama" },
  { id: "b", label: "Comedy" },
  { id: "c", label: "Thriller" },
];

describe("ReorderableList", () => {
  it("reorders from the keyboard, not only by dragging", async () => {
    const onReorder = vi.fn();
    const user = userEvent.setup();
    render(<ReorderableList items={ITEMS} label={LABEL} onReorder={onReorder} />);

    await user.click(screen.getByRole("button", { name: "Comedy дээш зөөх" }));

    expect(onReorder).toHaveBeenCalledWith(["b", "a", "c"]);
  });

  it("names each move button after its row, so a list of them is not three identical labels", () => {
    render(<ReorderableList items={ITEMS} label={LABEL} onReorder={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Drama доош зөөх" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thriller дээш зөөх" })).toBeInTheDocument();
  });

  it("disables the moves that would fall off either end", () => {
    render(<ReorderableList items={ITEMS} label={LABEL} onReorder={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Drama дээш зөөх" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Thriller доош зөөх" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Comedy дээш зөөх" })).toBeEnabled();
  });

  it("moves the row on screen before the write is acknowledged", async () => {
    const user = userEvent.setup();
    render(<ReorderableList items={ITEMS} label={LABEL} onReorder={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Thriller дээш зөөх" }));

    const labels = screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(labels[1]).toContain("Thriller");
    expect(labels[2]).toContain("Comedy");
  });

  it("adopts a parent rollback rather than keeping its own optimistic order", () => {
    const { rerender } = render(
      <ReorderableList items={ITEMS} label={LABEL} onReorder={vi.fn()} />,
    );
    const reversed = [...ITEMS].reverse();

    rerender(<ReorderableList items={reversed} label={LABEL} onReorder={vi.fn()} />);

    const labels = screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(labels[0]).toContain("Thriller");
  });

  it("says so when there is nothing to order", () => {
    render(<ReorderableList items={[]} label={LABEL} onReorder={vi.fn()} />);
    expect(screen.getByText("Одоогоор жагсаалт хоосон байна.")).toBeInTheDocument();
  });
});
