/**
 * Enum parity: the Zod enums in this file's neighbour must equal the SQL `CHECK` lists.
 *
 * The database stores closed sets as `text` + `CHECK` rather than Postgres `ENUM` types, which
 * buys migration freedom at the cost of two lists that can silently drift apart. This test is
 * the thing that stops them, so it reads the real migration SQL rather than a copy of it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  accessLevelSchema,
  bucketSchema,
  filmStatusSchema,
  roleSchema,
  videoProviderSchema,
  videoStatusSchema,
} from "./enums";

const MIGRATIONS_DIR = join(process.cwd(), "..", "..", "supabase", "migrations");

function migrationSql(): string {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => readFileSync(join(MIGRATIONS_DIR, file), "utf8"))
    .join("\n");
}

/**
 * Pulls every `check (<column> in ('a', 'b'))` list out of the schema, keyed by column.
 * Range checks such as `check (runtime_seconds > 0)` do not match and are correctly ignored.
 */
function checkListsByColumn(sql: string): Map<string, string[]> {
  const lists = new Map<string, string[]>();
  const pattern = /check\s*\(\s*(\w+)\s+in\s*\(([^)]*)\)\s*\)/gi;

  for (const match of sql.matchAll(pattern)) {
    const column = match[1];
    const values = match[2];
    if (column === undefined || values === undefined) continue;
    lists.set(
      column,
      [...values.matchAll(/'([^']*)'/g)].flatMap((value) =>
        value[1] === undefined ? [] : [value[1]],
      ),
    );
  }
  return lists;
}

describe("zod enums match the SQL CHECK constraints", () => {
  const checks = checkListsByColumn(migrationSql());

  const cases: ReadonlyArray<readonly [string, readonly string[]]> = [
    ["role", roleSchema.options],
    ["status", filmStatusSchema.options],
    ["video_status", videoStatusSchema.options],
    ["video_provider", videoProviderSchema.options],
    ["access_level", accessLevelSchema.options],
  ];

  it("finds every constrained column in the migrations", () => {
    expect([...checks.keys()].sort()).toEqual(
      ["access_level", "role", "status", "video_provider", "video_status"].sort(),
    );
  });

  it.each(cases)("%s", (column, members) => {
    // Order matters as documentation, not as semantics, so both sides are compared sorted.
    expect(checks.get(column)?.slice().sort()).toEqual(members.slice().sort());
  });
});

describe("storage buckets match the SQL", () => {
  it("declares exactly the buckets the storage migration creates", () => {
    const sql = migrationSql();
    const inserted = [...sql.matchAll(/\(\s*'([a-z]+)'\s*,\s*'\1'\s*,\s*true\s*\)/g)].flatMap(
      (match) => (match[1] === undefined ? [] : [match[1]]),
    );

    expect(new Set(inserted)).toEqual(new Set(bucketSchema.options));
  });
});
