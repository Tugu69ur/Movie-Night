/**
 * A per-tab-session identifier, for view counting.
 *
 * `sessionStorage`, not `localStorage`: "once per session" is the rule (docs/PLAN.md §6), and a
 * localStorage id would make a film countable exactly once per browser, forever. It is not a
 * security control — the database enforces the 30-second rule and the uniqueness — it is what
 * lets an honest client say "this is still the same sitting".
 *
 * Returns `null` where there is no storage at all (server render, or a browser with storage
 * disabled). Callers skip reporting rather than inventing an id, because an id minted fresh on
 * every call would count a view per page load, which is the exact thing being avoided.
 */
const KEY = "movienight:session-id";

export function getSessionId(): string | null {
  if (typeof window === "undefined") return null;

  try {
    const existing = window.sessionStorage.getItem(KEY);
    if (existing !== null && existing !== "") return existing;

    const id = crypto.randomUUID();
    window.sessionStorage.setItem(KEY, id);
    return id;
  } catch {
    // Private mode and locked-down browsers throw on access rather than returning null.
    return null;
  }
}
