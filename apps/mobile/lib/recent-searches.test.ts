import { act, renderHook } from "@testing-library/react-native";
import { clearSearches, useRecentSearches } from "./recent-searches";

/**
 * Driven through the hook rather than a test-only export of the module's internals: the hook is
 * what the app uses, and a backdoor getter would let the store pass these tests while the
 * `useSyncExternalStore` wiring — the part that actually re-renders the screen — was broken.
 *
 * `renderHook` and every `act` are awaited. Both are async in RNTL 14 — destructuring
 * `renderHook`'s promise yields an undefined `result`, and a bare `act` produces overlapping act
 * scopes; each reads like a broken store rather than a broken test.
 *
 * The store is module state, so each test starts by emptying it; otherwise the order they run in
 * decides whether they pass.
 */
beforeEach(async () => {
  await act(async () => {
    clearSearches();
  });
});

describe("useRecentSearches", () => {
  it("keeps the most recent term first", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      result.current.remember("tram");
      result.current.remember("salt");
    });

    expect(result.current.recent).toEqual(["salt", "tram"]);
  });

  it("de-dupes case-insensitively rather than filling up with one term", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      result.current.remember("Tram");
      result.current.remember("tram");
      result.current.remember("TRAM");
    });

    expect(result.current.recent).toEqual(["TRAM"]);
  });

  it("ignores blank input, so an empty box never becomes a recent search", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      result.current.remember("   ");
      result.current.remember("");
    });

    expect(result.current.recent).toEqual([]);
  });

  it("trims what it stores", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      result.current.remember("  tram  ");
    });

    expect(result.current.recent).toEqual(["tram"]);
  });

  it("caps the list at six, dropping the oldest", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      for (const term of ["a", "b", "c", "d", "e", "f", "g"]) result.current.remember(term);
    });

    expect(result.current.recent).toHaveLength(6);
    expect(result.current.recent[0]).toBe("g");
    expect(result.current.recent).not.toContain("a");
  });

  it("clears", async () => {
    const { result } = await renderHook(() => useRecentSearches());

    await act(async () => {
      result.current.remember("tram");
    });
    await act(async () => {
      result.current.clear();
    });

    expect(result.current.recent).toEqual([]);
  });
});
