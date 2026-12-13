/**
 * @movienight/format — display formatting shared by web and mobile.
 *
 * Kept out of components so a runtime rendered as "14 min" in a card and in a detail header
 * cannot drift into "14m" on one of them — and kept out of the apps so it cannot drift between
 * web and mobile either, which is the same failure one level up.
 *
 * Runtime-agnostic on purpose: no `next/*`, no `react-native`, no React at all. These are pure
 * functions over primitives, which is why they can be shared at all.
 */

export type DisplayLocale = "en" | "mn";

/** `840` → `"14 min"` or `"14 мин"`. Anything over an hour includes both units. */
export function formatRuntime(seconds: number | null, locale: DisplayLocale = "en"): string | null {
  if (seconds === null || seconds <= 0) return null;
  const minutes = Math.round(seconds / 60);
  const minuteLabel = locale === "mn" ? "мин" : "min";
  const hourLabel = locale === "mn" ? "цаг" : "h";
  if (minutes < 60) return `${minutes} ${minuteLabel}`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0
    ? `${hours} ${hourLabel}`
    : `${hours} ${hourLabel} ${remainder} ${minuteLabel}`;
}

/** `1842` → `"1,842"`. Fixed to en-US so server and client render the same string. */
export function formatCount(value: number, locale: DisplayLocale = "en"): string {
  return new Intl.NumberFormat(locale === "mn" ? "mn-MN" : "en-US").format(value);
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
export function formatDate(iso: string, locale: DisplayLocale = "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "mn" ? "mn-MN" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * The label shown in an account menu. Emails are long; the local part is enough.
 *
 * Takes the email rather than a `Viewer` so this package needs no dependency on the schemas —
 * both apps call it as `viewerLabel(viewer.email)`.
 */
export function viewerLabel(email: string | null, locale: DisplayLocale = "en"): string {
  if (email === null) return locale === "mn" ? "Аккаунт" : "Account";
  const [local] = email.split("@");
  return local === undefined || local === "" ? email : local;
}
