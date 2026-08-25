/**
 * A local Postgres for scripts that must not depend on Docker.
 *
 * PGlite is genuine Postgres compiled to WASM. Roles, SET ROLE, RLS, triggers and
 * SECURITY DEFINER all behave as they do on the server, which is what makes it a valid
 * place to prove policy behaviour.
 *
 * This module supplies only what Supabase itself would provide at runtime — the auth and
 * storage schemas, auth.uid(), and the three client roles. Everything in supabase/migrations
 * and supabase/seed.sql is applied unmodified; nothing is skipped or rewritten.
 */

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS_DIR = "supabase/migrations";
const SEED_FILE = "supabase/seed.sql";

export const ADMIN_ID = "a0000000-0000-4000-8000-000000000001";
export const VIEWER_ID = "a0000000-0000-4000-8000-000000000002";
export const STRANGER_ID = "a0000000-0000-4000-8000-000000000009";

/** Emulates what Supabase's GoTrue and PostgREST put in place before a request runs. */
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
  updated_at         timestamptz default now()
);

create or replace function auth.uid() returns uuid
language sql stable as $shim$
  -- The empty-string guard matters: an unset GUC reads back as '' and ''::json throws.
  -- Supabase's real auth.uid() guards it the same way.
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

/**
 * Boots Postgres, applies the shim, every migration in order, and the seed.
 * @param {(message: string) => void} [log] called once per applied file
 */
export async function createSeededDb(log = () => {}) {
  const db = await PGlite.create({ extensions: { pgcrypto } });

  await db.exec(SUPABASE_SHIM);
  log("supabase shim applied (auth, storage, roles)");

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(join(MIGRATIONS_DIR, file), "utf8"));
    log(`applied ${file}`);
  }

  await db.exec(await readFile(SEED_FILE, "utf8"));
  log("applied seed.sql");

  return db;
}

/**
 * Runs `fn` with the connection acting as `role`, optionally as a specific signed-in user.
 * Always rolls back, so callers cannot leak state into the next assertion.
 */
export async function as(db, role, userId, fn) {
  await db.exec("begin");
  try {
    const claims = userId
      ? JSON.stringify({ sub: userId, role })
      : JSON.stringify({ role: "anon" });
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await db.exec(`set local role ${role}`);
    return await fn();
  } finally {
    await db.exec("rollback");
  }
}

export const ansi = {
  green: "[32m",
  red: "[31m",
  yellow: "[33m",
  dim: "[2m",
  bold: "[1m",
  reset: "[0m",
};
