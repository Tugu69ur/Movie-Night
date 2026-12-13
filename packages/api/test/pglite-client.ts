/**
 * A PostgREST-shaped Supabase client backed by PGlite.
 *
 * Docker is not installed on this machine (docs/PLAN.md §9.2), so `supabase start` cannot run
 * here and there is no PostgREST to talk to. PGlite is genuine Postgres compiled to WASM, and
 * Phase 1 already proves RLS against it; this adds the thin layer that PostgREST would normally
 * provide, so the *real* query functions in `src/` run against the *real* migrations and seed.
 *
 * What that buys: sort order, null placement, tiebreakers, offset pagination, full-text search
 * and Zod parsing are all exercised against actual Postgres semantics rather than a mock's
 * opinion of them.
 *
 * What it does not cover: PostgREST's own URL grammar, and embedded-resource selects. The query
 * functions deliberately avoid embeds (see `listFilms`), so the untested surface is the part
 * this package does not use. The pgTAP suite remains canonical for policy behaviour.
 */
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { MovieNightClient } from "../src/supabase";

const REPO_ROOT = join(process.cwd(), "..", "..");
const MIGRATIONS_DIR = join(REPO_ROOT, "supabase", "migrations");
const SEED_FILE = join(REPO_ROOT, "supabase", "seed.sql");

export const ADMIN_ID = "a0000000-0000-4000-8000-000000000001";
export const VIEWER_ID = "a0000000-0000-4000-8000-000000000002";

/** The project URL a real client would hold. Only ever used to build public Storage URLs. */
const SUPABASE_URL = "http://127.0.0.1:54321";

/**
 * What GoTrue and PostgREST put in place before a request runs. Mirrors
 * `scripts/lib/local-db.mjs`, which the Phase 1 proofs use — kept as its own copy because that
 * file is plain JS run by node, and this one has to typecheck inside the package.
 */
const SUPABASE_SHIM = `
create extension if not exists pgcrypto;

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema if not exists auth;
create schema if not exists storage;

create table auth.users (
  instance_id        uuid,
  id                 uuid primary key,
  aud                text,
  role               text,
  email              text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data  jsonb,
  raw_user_meta_data jsonb,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now(),
  -- Present only so supabase/seed.sql applies unchanged; real GoTrue scans these into a Go
  -- string and rejects NULL. Kept in step with the same block in scripts/lib/local-db.mjs.
  confirmation_token     text default '',
  recovery_token         text default '',
  email_change_token_new text default '',
  email_change           text default ''
);

create or replace function auth.uid() returns uuid
language sql stable as $shim$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub', '')::uuid;
$shim$;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  created_at timestamptz not null default now()
);

create table storage.objects (
  id bigserial primary key,
  bucket_id text references storage.buckets (id),
  name text not null,
  owner uuid,
  created_at timestamptz not null default now()
);

alter table storage.objects enable row level security;

grant usage on schema auth, storage to anon, authenticated, service_role;
grant select on storage.objects to anon, authenticated;
grant insert, update, delete on storage.objects to authenticated;
`;

type Filter =
  | { kind: "eq"; column: string; value: unknown }
  | { kind: "in"; column: string; values: readonly string[] }
  | { kind: "fts"; column: string; query: string; config: string }
  | { kind: "series-entry" };

interface Order {
  column: string;
  ascending: boolean;
  nullsFirst: boolean | undefined;
}

interface Result<T> {
  data: T;
  error: { message: string; code: string; details: string; hint: string } | null;
  count: number | null;
}

function fail(error: unknown): Result<null> {
  const message = error instanceof Error ? error.message : String(error);
  return {
    data: null,
    error: { message, code: sqlstateOf(error), details: "", hint: "" },
    count: null,
  };
}

/** PGlite reports SQLSTATE on the error itself or on its `cause`, depending on the path. */
function sqlstateOf(error: unknown): string {
  const candidates = [error, (error as { cause?: unknown } | null)?.cause];
  for (const candidate of candidates) {
    if (typeof candidate === "object" && candidate !== null && "code" in candidate) {
      const code = (candidate as { code: unknown }).code;
      if (typeof code === "string") return code;
    }
  }
  return "unknown";
}

/**
 * The builder. Thenable rather than a promise, so a chain only runs when it is awaited —
 * exactly how `PostgrestFilterBuilder` behaves, and what lets `listFilms` build a query up
 * across several `if` statements before executing it.
 */
class QueryBuilder implements PromiseLike<Result<unknown>> {
  private readonly filters: Filter[] = [];
  private readonly orders: Order[] = [];
  private columns = "*";
  private wantsCount = false;
  private rowMode: "many" | "single" | "maybe" = "many";
  private offset: number | null = null;
  private rowLimit: number | null = null;
  private returning = false;

  constructor(
    private readonly db: PGlite,
    private readonly table: string,
    private readonly operation: "select" | "insert" | "update" | "delete" | "upsert",
    private readonly payload: unknown = null,
    private readonly onConflict: string | null = null,
  ) {}

  select(columns = "*", options?: { count?: "exact" }): this {
    this.columns = columns;
    this.returning = true;
    if (options?.count === "exact") this.wantsCount = true;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ kind: "eq", column, value });
    return this;
  }

  in(column: string, values: readonly string[]): this {
    this.filters.push({ kind: "in", column, values });
    return this;
  }

  or(filters: string): this {
    if (filters !== "series_slug.is.null,episode_number.eq.1") {
      throw new Error(`Unsupported OR filter: ${filters}`);
    }
    this.filters.push({ kind: "series-entry" });
    return this;
  }

  textSearch(column: string, query: string, options?: { config?: string }): this {
    this.filters.push({ kind: "fts", column, query, config: options?.config ?? "english" });
    return this;
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }): this {
    this.orders.push({
      column,
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst,
    });
    return this;
  }

  range(from: number, to: number): this {
    this.offset = from;
    this.rowLimit = to - from + 1;
    return this;
  }

  limit(count: number): this {
    this.rowLimit = count;
    return this;
  }

  single(): this {
    this.rowMode = "single";
    return this;
  }

  maybeSingle(): this {
    this.rowMode = "maybe";
    return this;
  }

  then<TResult1 = Result<unknown>, TResult2 = never>(
    onfulfilled?: ((value: Result<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }

  private whereClause(params: unknown[]): string {
    const clauses = this.filters.map((filter) => {
      switch (filter.kind) {
        case "eq":
          params.push(filter.value);
          return `${filter.column} = $${params.length}`;
        case "in":
          // Cast both sides to text: the same helper filters uuid and text columns.
          params.push([...filter.values]);
          return `${filter.column}::text = any($${params.length}::text[])`;
        case "fts":
          params.push(filter.query);
          return `${filter.column} @@ to_tsquery('${filter.config}', $${params.length})`;
        case "series-entry":
          return "(series_slug is null or episode_number = 1)";
      }
    });
    return clauses.length === 0 ? "" : ` where ${clauses.join(" and ")}`;
  }

  private orderClause(): string {
    if (this.orders.length === 0) return "";
    const parts = this.orders.map((order) => {
      const direction = order.ascending ? "asc" : "desc";
      const nulls =
        order.nullsFirst === undefined ? "" : order.nullsFirst ? " nulls first" : " nulls last";
      return `${order.column} ${direction}${nulls}`;
    });
    return ` order by ${parts.join(", ")}`;
  }

  private limitClause(): string {
    const limit = this.rowLimit === null ? "" : ` limit ${this.rowLimit}`;
    const offset = this.offset === null || this.offset === 0 ? "" : ` offset ${this.offset}`;
    return `${limit}${offset}`;
  }

  private async run(): Promise<Result<unknown>> {
    try {
      return await this.execute();
    } catch (error) {
      return fail(error);
    }
  }

  private async execute(): Promise<Result<unknown>> {
    const params: unknown[] = [];
    const where = this.whereClause(params);

    // row_to_json makes PGlite serialise exactly as PostgREST does: timestamps with an offset,
    // int8 as a number, text[] as a JSON array. Without it the schemas would be parsing
    // node-postgres' JS values, which is not what a real client ever sees.
    //
    // Ordering and paging are applied *outside* the projection rather than inside it, so the
    // result order is a property of this statement rather than of how the planner happened to
    // feed the subquery. Every ordering column in this package is also a selected one.
    let wrapped: string;
    if (this.operation === "select") {
      const inner = `select ${this.columns} from public.${this.table}${where}`;
      wrapped = `select row_to_json(q) as row from (${inner}) q${this.orderClause()}${this.limitClause()}`;
    } else {
      // A data-modifying statement is only legal inside a CTE, never inside a plain subquery.
      let writing: string;
      switch (this.operation) {
        case "delete":
          writing = `delete from public.${this.table}${where}${this.returningClause()}`;
          break;
        case "insert":
        case "upsert": {
          const { text, values } = this.insertStatement(params.length);
          params.push(...values);
          writing = text;
          break;
        }
        case "update": {
          const { text, values } = this.updateStatement(params.length, where);
          params.push(...values);
          writing = text;
          break;
        }
      }
      wrapped = `with written as (${writing}) select row_to_json(q) as row from written q`;
    }

    const rows = (await this.db.query<{ row: unknown }>(wrapped, params)).rows.map(
      (entry) => entry.row,
    );

    const count = this.wantsCount ? await this.exactCount() : null;

    if (this.rowMode === "single" || this.rowMode === "maybe") {
      const first = rows[0];
      if (first === undefined) {
        if (this.rowMode === "maybe") return { data: null, error: null, count };
        return {
          data: null,
          error: {
            message: "JSON object requested, multiple (or no) rows returned",
            code: "PGRST116",
            details: "",
            hint: "",
          },
          count,
        };
      }
      return { data: first, error: null, count };
    }

    return { data: rows, error: null, count };
  }

  private returningClause(): string {
    return this.returning ? ` returning ${this.columns}` : " returning *";
  }

  private insertStatement(paramOffset: number): { text: string; values: unknown[] } {
    const records = Array.isArray(this.payload) ? this.payload : [this.payload];
    const columns = [...new Set(records.flatMap((record) => Object.keys(asRecord(record))))];
    const values: unknown[] = [];

    const tuples = records.map((record) => {
      const entries = asRecord(record);
      const placeholders = columns.map((column) => {
        values.push(entries[column] ?? null);
        return `$${paramOffset + values.length}`;
      });
      return `(${placeholders.join(", ")})`;
    });

    const conflict =
      this.operation === "upsert" && this.onConflict !== null
        ? ` on conflict (${this.onConflict}) do update set ${columns
            .map((column) => `${column} = excluded.${column}`)
            .join(", ")}`
        : "";

    return {
      text: `insert into public.${this.table} (${columns.join(", ")}) values ${tuples.join(", ")}${conflict}${this.returningClause()}`,
      values,
    };
  }

  private updateStatement(paramOffset: number, where: string): { text: string; values: unknown[] } {
    const entries = Object.entries(asRecord(this.payload));
    const values: unknown[] = [];
    const assignments = entries.map(([column, value]) => {
      values.push(value);
      return `${column} = $${paramOffset + values.length}`;
    });

    return {
      text: `update public.${this.table} set ${assignments.join(", ")}${where}${this.returningClause()}`,
      values,
    };
  }

  private async exactCount(): Promise<number> {
    const params: unknown[] = [];
    const where = this.whereClause(params);
    const result = await this.db.query<{ n: number }>(
      `select count(*)::int as n from public.${this.table}${where}`,
      params,
    );
    return result.rows[0]?.n ?? 0;
  }
}

/**
 * Undefined keys are dropped, exactly as `JSON.stringify` drops them on the way to PostgREST.
 * Keeping them would turn "leave this column alone" into "set it to null", which is the sort of
 * difference between a test double and the real thing that costs an afternoon.
 */
function asRecord(value: unknown): Record<string, unknown> {
  const record = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(record).filter(([, entry]) => entry !== undefined));
}

/** The client the query functions receive. Structurally a Supabase client, as far as they use it. */
export interface TestClient {
  supabase: MovieNightClient;
  db: PGlite;
  /** Switches the connection's role and JWT claims, the way a new request would. */
  actAs(role: "anon" | "authenticated" | "service_role", userId?: string): Promise<void>;
  begin(): Promise<void>;
  rollback(): Promise<void>;
  close(): Promise<void>;
}

/** Boots Postgres, applies the shim, every migration in order, and the seed. */
export async function createTestClient(): Promise<TestClient> {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_SHIM);

  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(join(MIGRATIONS_DIR, file), "utf8"));
  }
  await db.exec(await readFile(SEED_FILE, "utf8"));

  const client = {
    from(table: string) {
      return {
        select: (columns?: string, options?: { count?: "exact" }) =>
          new QueryBuilder(db, table, "select").select(columns, options),
        insert: (payload: unknown) => new QueryBuilder(db, table, "insert", payload),
        upsert: (payload: unknown, options?: { onConflict?: string }) =>
          new QueryBuilder(db, table, "upsert", payload, options?.onConflict ?? null),
        update: (payload: unknown) => new QueryBuilder(db, table, "update", payload),
        delete: () => new QueryBuilder(db, table, "delete"),
      };
    },

    async rpc(name: string, args: Record<string, unknown> = {}) {
      const names = Object.keys(args);
      const params = names.map((key) => args[key]);
      const call = names.map((key, index) => `${key} => $${index + 1}`).join(", ");
      try {
        // PostgREST returns the function's value as the body, so a `returns void` RPC answers
        // `null` and `search_film_ids` answers its array. Returning a flat `null` here made
        // every scalar-returning RPC look like it had produced nothing.
        const result = await db.query<{ value: unknown }>(
          `select public.${name}(${call}) as value`,
          params,
        );
        return { data: result.rows[0]?.value ?? null, error: null, count: null };
      } catch (error) {
        return fail(error);
      }
    },

    storage: {
      from(bucket: string) {
        return {
          getPublicUrl(path: string) {
            return {
              data: { publicUrl: `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}` },
            };
          },
        };
      },
    },
  };

  return {
    // The shape above is everything `packages/api` touches; the cast is the price of not
    // depending on a live PostgREST to get a nominally-correct SupabaseClient.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- structural test double
    supabase: client as any as MovieNightClient,
    db,
    async actAs(role, userId) {
      await db.exec("reset role");
      const claims = userId === undefined ? { role } : { sub: userId, role };
      await db.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify(claims),
      ]);
      await db.exec(`set role ${role}`);
    },
    begin: () => db.exec("begin").then(() => undefined),
    rollback: () => db.exec("rollback").then(() => undefined),
    close: () => db.close(),
  };
}
