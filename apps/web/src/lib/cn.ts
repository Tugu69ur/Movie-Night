/**
 * Joins class names, dropping anything falsy.
 *
 * Deliberately not `clsx` + `tailwind-merge`: nothing here builds conflicting utility sets from
 * two directions, so a 6-line join is the whole requirement and two more dependencies are not.
 */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values
    .filter((value): value is string => typeof value === "string" && value !== "")
    .join(" ");
}
