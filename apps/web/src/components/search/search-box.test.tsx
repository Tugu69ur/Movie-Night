import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchBox } from "./search-box";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

/**
 * `fireEvent` rather than `user-event` here: user-event schedules its own waits, and pairing
 * that with fake timers deadlocks — it waits for a timer only the test can advance. Typing is
 * not what is under test; the debounce is.
 */
function type(value: string) {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
}

async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("SearchBox", () => {
  beforeEach(() => {
    replace.mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a pause before navigating, so a fast typist sends one query", async () => {
    render(<SearchBox query="" />);

    type("t");
    type("tr");
    type("tra");
    type("tram");
    await tick(200);
    expect(replace).not.toHaveBeenCalled();

    await tick(100);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/search?q=tram");
  });

  it("does not navigate when the typed value already matches the URL", async () => {
    render(<SearchBox query="tram" />);
    await tick(1000);
    expect(replace).not.toHaveBeenCalled();
  });

  it("trims, so a trailing space is not a different search", async () => {
    render(<SearchBox query="" />);
    type("  tram  ");
    await tick(300);
    expect(replace).toHaveBeenCalledWith("/search?q=tram");
  });

  it("navigates back to the bare search page when the box is cleared", async () => {
    render(<SearchBox query="tram" />);
    type("");
    await tick(300);
    expect(replace).toHaveBeenCalledWith("/search");
  });
});
