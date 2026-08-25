/**
 * Turns whatever a viewer typed into a `to_tsquery` string.
 *
 * The catalogue already has a `search_vector` generated column with a GIN index (Phase 1), so
 * search runs against full text rather than the naive `ILIKE` the Phase 3 brief sketched — see
 * the deviation note in docs/PLAN.md. Weighting comes from the column: title A, director and
 * cast B, synopsis C.
 *
 * The last term gets a `:*` prefix match so search-as-you-type finds "The Last Tram" from
 * "tra". Everything that is not a word character is dropped rather than escaped: `to_tsquery`
 * takes an operator language, and letting user input reach it unfiltered is a syntax error at
 * best.
 */
export function buildTsQuery(input: string): string | null {
  const terms = input
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 0);

  if (terms.length === 0) return null;

  return terms.map((term, index) => (index === terms.length - 1 ? `${term}:*` : term)).join(" & ");
}
