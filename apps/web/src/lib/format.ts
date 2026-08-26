/**
 * Display formatting. Kept out of components so a runtime rendered as "14 min" in a card and in
 * a detail header cannot drift into "14m" on one of them.
 */

/** `840` → `"14 min"`. Anything over an hour reads `"1 h 12 min"`. */
export function formatRuntime(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`;
}

/** `1842` → `"1,842"`. Fixed to en-US so server and client render the same string. */
export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

/** `"0:00"` / `"12:04"` / `"1:02:04"`. The player's time display. */
export function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/** The dot-separated metadata line under a title, with empty parts dropped. */
export function metaLine(parts: Array<string | number | null | undefined>): string {
  return parts
    .filter((part): part is string | number => part !== null && part !== undefined && part !== "")
    .join(" · ");
}

/**
 * `"2026-08-25T13:52:00Z"` → `"25 Aug 2026"`.
 *
 * Fixed to en-GB and UTC so the server and the client render the same string. A date formatted
 * in the visitor's zone hydrates differently from the one the server sent, and React replaces
 * the node — which is how a table of timestamps starts flickering on every load.
 */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
