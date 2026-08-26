/**
 * Title → slug.
 *
 * Deliberately narrower than the database's `slugSchema` allows: it produces only what that
 * schema accepts, so a generated slug is always valid and the field starts life without an error
 * under it. An admin can still type something else — the form validates whatever ends up there.
 *
 * `normalize("NFKD")` splits accented letters into a base letter plus a combining mark, and the
 * mark is then stripped, so "Café Noir" becomes "cafe-noir" rather than losing the vowel.
 */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
