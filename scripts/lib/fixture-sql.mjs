/**
 * The PostgREST half of the fixture server: URL grammar in, SQL out.
 *
 * Kept apart from the HTTP plumbing so it can be reasoned about — and tested — on its own.
 * Only the subset of PostgREST that `packages/api` actually emits is implemented; anything
 * else throws, loudly, rather than quietly returning the wrong rows.
 */

/** Params PostgREST reserves. Everything else in the query string is a filter. */
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

const OPERATORS = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};

/** `in.(a,b,c)` quotes any value containing a comma or a quote. Undo that. */
function unquote(value) {
  if (value.length > 1 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"');
  }
  return value;
}

/**
 * One `column=op.value` pair as a SQL fragment, pushing bind values onto `params`.
 *
 * Values stay parameters rather than literals: the column's own type drives the cast, so
 * `id=eq.<uuid>` compares uuid to uuid instead of forcing a text comparison that would skip
 * the index and, worse, accept a malformed id.
 */
function filterFragment(column, expression, params) {
  const fts = /^(pl|ph|w)?fts(?:\(([^)]+)\))?\.(.*)$/s.exec(expression);
  if (fts !== null) {
    const config = fts[2] ?? "english";
    params.push(fts[3]);
    return `${column} @@ to_tsquery('${config}', $${params.length})`;
  }

  const dot = expression.indexOf(".");
  if (dot === -1) throw new Error(`unsupported filter: ${column}=${expression}`);
  const op = expression.slice(0, dot);
  const value = expression.slice(dot + 1);

  if (op === "in") {
    const inner = value.replace(/^\(/, "").replace(/\)$/, "");
    const values = inner === "" ? [] : inner.split(",").map(unquote);
    // Cast both sides to text so one helper serves uuid, text and int columns alike.
    params.push(values);
    return `${column}::text = any($${params.length}::text[])`;
  }

  if (op === "is") {
    if (value === "null") return `${column} is null`;
    if (value === "true" || value === "false") return `${column} is ${value}`;
    throw new Error(`unsupported is filter: ${column}=is.${value}`);
  }

  const sql = OPERATORS[op];
  if (sql === undefined) throw new Error(`unsupported operator: ${column}=${expression}`);
  params.push(unquote(value));
  return `${column} ${sql} $${params.length}`;
}

/** `where` for a URL's non-reserved params. Returns `""` when there is nothing to filter on. */
export function whereClause(searchParams, params) {
  const clauses = [];
  for (const [key, expression] of searchParams.entries()) {
    if (RESERVED.has(key)) continue;
    clauses.push(filterFragment(key, expression, params));
  }
  return clauses.length === 0 ? "" : ` where ${clauses.join(" and ")}`;
}

/** `order=published_at.desc.nullslast,id.asc` → ` order by published_at desc nulls last, id asc`. */
export function orderClause(searchParams) {
  const terms = orderTerms(searchParams);
  return terms === "" ? "" : ` order by ${terms}`;
}

/** The sort terms alone, so the same list can drive both `order by` and a window's `over`. */
export function orderTerms(searchParams) {
  const raw = searchParams.get("order");
  if (raw === null || raw === "") return "";

  const parts = raw.split(",").map((term) => {
    const [column, ...modifiers] = term.split(".");
    const direction = modifiers.includes("desc") ? "desc" : "asc";
    const nulls = modifiers.includes("nullsfirst")
      ? " nulls first"
      : modifiers.includes("nullslast")
        ? " nulls last"
        : "";
    return `${column} ${direction}${nulls}`;
  });

  return parts.join(", ");
}

export function limitClause(searchParams) {
  const limit = searchParams.get("limit");
  const offset = searchParams.get("offset");
  const limitSql = limit === null ? "" : ` limit ${Number.parseInt(limit, 10)}`;
  const offsetSql = offset === null ? "" : ` offset ${Number.parseInt(offset, 10)}`;
  return `${limitSql}${offsetSql}`;
}

/** The projection. Embedded resources are not supported — `packages/api` never asks for one. */
export function selectClause(searchParams) {
  const select = searchParams.get("select");
  if (select === null || select === "" || select === "*") return "*";
  if (select.includes("(")) throw new Error(`embedded selects are not supported: ${select}`);
  return select
    .split(",")
    .map((column) => column.trim())
    .join(", ");
}

/**
 * A read, as one statement.
 *
 * Rows are serialised by Postgres rather than by node-postgres, so timestamps carry an offset,
 * `int8` arrives as a number and `text[]` as a JSON array — exactly what a browser talking to
 * real PostgREST would receive. `row_number()` carries the sort through the json projection:
 * a subquery's order is not something the outer select is obliged to preserve, and leaning on
 * it is how a page of results quietly unsorts itself once the table is big enough to hash-join.
 */
export function buildSelect(table, searchParams) {
  const params = [];
  const where = whereClause(searchParams, params);
  const terms = orderTerms(searchParams);
  // The window carries the same sort as the query. `row_number() over ()` would be assigned
  // before `order by` runs, which numbers the rows in whatever order the scan produced them.
  const window = terms === "" ? "over ()" : `over (order by ${terms})`;
  const order = orderClause(searchParams);
  const numbered = `select *, row_number() ${window} as __rn from public.${table}${where}${order}${limitClause(searchParams)}`;
  const projected = `select ${selectClause(searchParams)}, __rn from (${numbered}) src`;
  return {
    text: `select (to_jsonb(q) - '__rn')::json as row from (${projected}) q order by q.__rn`,
    params,
  };
}

/** `count=exact` reports the total before paging, so it is its own statement. */
export function buildCount(table, searchParams) {
  const params = [];
  const where = whereClause(searchParams, params);
  return { text: `select count(*)::int as n from public.${table}${where}`, params };
}

/** Undefined keys never reach the wire, so a JSON body cannot carry one. Null still can. */
function columnsOf(records) {
  return [...new Set(records.flatMap((record) => Object.keys(record)))];
}

export function buildInsert(table, searchParams, body, prefer) {
  const records = Array.isArray(body) ? body : [body];
  const columns = columnsOf(records);
  const params = [];

  const tuples = records.map((record) => {
    const placeholders = columns.map((column) => {
      params.push(record[column] ?? null);
      return `$${params.length}`;
    });
    return `(${placeholders.join(", ")})`;
  });

  const onConflict = searchParams.get("on_conflict");
  let conflict = "";
  if (onConflict !== null && prefer.includes("resolution=merge-duplicates")) {
    const assignments = columns.map((column) => `${column} = excluded.${column}`).join(", ");
    conflict = ` on conflict (${onConflict}) do update set ${assignments}`;
  } else if (onConflict !== null && prefer.includes("resolution=ignore-duplicates")) {
    conflict = ` on conflict (${onConflict}) do nothing`;
  }

  const text = `insert into public.${table} (${columns.join(", ")}) values ${tuples.join(", ")}${conflict}`;
  return { text, params };
}

export function buildUpdate(table, searchParams, body) {
  const params = [];
  const assignments = Object.entries(body).map(([column, value]) => {
    params.push(value);
    return `${column} = $${params.length}`;
  });
  const where = whereClause(searchParams, params);
  return { text: `update public.${table} set ${assignments.join(", ")}${where}`, params };
}

export function buildDelete(table, searchParams) {
  const params = [];
  const where = whereClause(searchParams, params);
  return { text: `delete from public.${table}${where}`, params };
}

/** Wraps a writing statement so it returns its rows the way PostgREST does. */
export function withReturning(statement, searchParams) {
  const columns = selectClause(searchParams);
  return {
    text: `with written as (${statement.text} returning *) select row_to_json(q) as row from (select ${columns} from written) q`,
    params: statement.params,
  };
}
