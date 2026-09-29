/**
 * A local stand-in for Supabase, for a machine with no Docker (docs/PLAN.md §9.2).
 *
 * It speaks the three protocols the app actually uses — PostgREST, GoTrue and public Storage —
 * over the same PGlite database the Phase 1 proofs run against: the real migrations, the real
 * seed, real roles and live RLS. The web app talks to it through an ordinary `supabase-js`
 * client pointed at this origin, so there is no fixture switch anywhere in `apps/web`. Swap
 * `NEXT_PUBLIC_SUPABASE_URL` for a real project and nothing in the app changes.
 *
 * That is the point: this replaces the *server*, never the client. What it therefore does
 * exercise, which the Phase 2 test double could not (§8.8), is PostgREST's URL grammar —
 * every filter, sort and page the app builds is parsed back out of a real query string here.
 *
 * It is a development and end-to-end fixture. It is not a Supabase implementation: no realtime,
 * no email, no storage writes, and tokens are signed with a constant everyone can read.
 *
 *   node scripts/fixture-server.mjs [--port 54329]
 */

import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { as, ansi, createSeededDb } from "./lib/local-db.mjs";
import {
  buildCount,
  buildDelete,
  buildInsert,
  buildSelect,
  buildUpdate,
  withReturning,
} from "./lib/fixture-sql.mjs";

const DEFAULT_PORT = 54329;
/** Not a secret, and deliberately obvious about it. Nothing outside a dev box accepts it. */
const JWT_SECRET = "movienight-local-fixture-secret";
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

const port = readPort(process.argv.slice(2));

// ── JWT ────────────────────────────────────────────────────────────────────────

const b64url = (value) => Buffer.from(value).toString("base64url");

/**
 * A structurally real HS256 token.
 *
 * `auth-js` decodes the access token to read its expiry before deciding to refresh, so an
 * opaque string would break the client long before any signature was checked.
 */
function signJwt(payload) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

function readJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

// ── request context ────────────────────────────────────────────────────────────

/**
 * Who is asking.
 *
 * Anything that is not a session token this server issued is anonymous — including the anon
 * key itself, which is exactly how a real project behaves.
 */
function callerOf(request) {
  const header = request.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (token === null) return { role: "anon", userId: null };

  const claims = readJwt(token);
  if (claims === null) return { role: "anon", userId: null };
  if (typeof claims.exp === "number" && claims.exp * 1000 < Date.now()) {
    return { role: "anon", userId: null, expired: true };
  }

  // `sub` is deliberately not required. A service-role key is a machine identity and carries no
  // user: the local demo JWT is `{"iss","role","exp"}` with no `sub` at all, so demanding one here
  // silently downgraded every service-role call to `anon` and RLS refused the write. `role` is the
  // claim that actually decides access, and `sub` only ever names a human to act as.
  const userId = typeof claims.sub === "string" ? claims.sub : null;
  const role = claims.role === "service_role" ? "service_role" : "authenticated";
  return { role, userId };
}

function send(response, status, body, headers = {}) {
  const payload = body === null ? "" : JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    // Without this, a preflight only ever clears GET, HEAD and POST: those are CORS-safelisted
    // methods, which the Fetch spec lets through when Access-Control-Allow-Methods is absent.
    // PATCH and DELETE are not, so every browser-side update and delete failed as an opaque
    // "TypeError: Failed to fetch". Nothing before the admin panel issued either from the client.
    "access-control-allow-methods": "GET, HEAD, POST, PATCH, DELETE, OPTIONS",
    "access-control-expose-headers": "content-range, content-location",
    ...headers,
  });
  response.end(payload);
}

/** PostgREST's error envelope, so `ApiError.fromPostgrest` sees what it expects. */
function sendPgError(response, error) {
  const code = error?.cause?.code ?? error?.code ?? "P0001";
  const status = code === "42501" ? 403 : code === "23505" ? 409 : 400;
  send(response, status, {
    message: String(error?.message ?? error),
    code: typeof code === "string" ? code : "P0001",
    details: "",
    hint: "",
  });
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return null;
  const text = Buffer.concat(chunks).toString("utf8");
  if (text === "") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ── boot ───────────────────────────────────────────────────────────────────────

const db = await createSeededDb((message) => console.warn(`${ansi.dim}  ${message}${ansi.reset}`));

/**
 * PGlite is one connection, so requests are serialised.
 *
 * A real Postgres would run them concurrently; the observable difference at fixture scale is
 * latency, and the alternative is a connection pool this file has no business owning.
 */
let queue = Promise.resolve();
function serialise(work) {
  const result = queue.then(work, work);
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/** Runs `fn` inside a transaction that has already assumed the caller's role. Always rolls back
 *  reads; commits writes. `as()` from the Phase 1 harness rolls back unconditionally, which is
 *  right for a proof and wrong for a server, so the write path opens its own transaction. */
function readAs(caller, fn) {
  return serialise(() => as(db, caller.role, caller.userId, fn));
}

function writeAs(caller, fn) {
  return serialise(async () => {
    await db.exec("begin");
    try {
      const claims =
        caller.userId === null
          ? JSON.stringify({ role: "anon" })
          : JSON.stringify({ sub: caller.userId, role: caller.role });
      await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await db.exec(`set local role ${caller.role}`);
      const result = await fn();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  });
}

/** Service-role work the server itself does — reading auth.users to sign someone in. */
function asService(fn) {
  return serialise(async () => {
    await db.exec("begin");
    try {
      const result = await fn();
      await db.exec("commit");
      return result;
    } catch (error) {
      await db.exec("rollback");
      throw error;
    }
  });
}

// ── PostgREST ──────────────────────────────────────────────────────────────────

async function handleRest(request, response, url) {
  const table = url.pathname.slice("/rest/v1/".length);
  const prefer = request.headers.prefer ?? "";
  const wantsCount = prefer.includes("count=exact");
  const wantsRows = request.method === "GET" || prefer.includes("return=representation");
  const caller = callerOf(request);

  if (table === "" || table.includes("/")) {
    return send(response, 404, { message: `no such resource: ${table}`, code: "PGRST205" });
  }

  try {
    if (request.method === "GET" || request.method === "HEAD") {
      const { rows, count } = await readAs(caller, async () => {
        const statement = buildSelect(table, url.searchParams);
        const result = await db.query(statement.text, statement.params);
        let total = null;
        if (wantsCount) {
          const counting = buildCount(table, url.searchParams);
          const counted = await db.query(counting.text, counting.params);
          total = counted.rows[0]?.n ?? 0;
        }
        return { rows: result.rows.map((entry) => entry.row), count: total };
      });

      const headers = {};
      if (wantsCount) {
        const from = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
        const to = rows.length === 0 ? from : from + rows.length - 1;
        headers["content-range"] = `${from}-${to}/${count}`;
      }

      // PostgREST answers HEAD with the headers and an empty body, which is the whole point of
      // supabase-js's `head: true`: the count rides in `content-range` and no rows are sent. The
      // dashboard's three film counts are the only caller, and without this they fell through to
      // the write switch and came back as `unsupported method: HEAD`.
      if (request.method === "HEAD") return send(response, 200, null, headers);

      // `single()` asks for one object rather than an array, and 406s when that is not what
      // the query produced. `maybeSingle()` no longer sets this header — it counts rows itself.
      if ((request.headers.accept ?? "").includes("application/vnd.pgrst.object+json")) {
        if (rows.length !== 1) {
          return send(response, 406, {
            message: "JSON object requested, multiple (or no) rows returned",
            code: "PGRST116",
            details: `Results contain ${rows.length} rows`,
            hint: "",
          });
        }
        return send(response, 200, rows[0], headers);
      }

      return send(response, 200, rows, headers);
    }

    const body = await readBody(request);
    const rows = await writeAs(caller, async () => {
      let statement;
      switch (request.method) {
        case "POST":
          statement = buildInsert(table, url.searchParams, body ?? {}, prefer);
          break;
        case "PATCH":
          statement = buildUpdate(table, url.searchParams, body ?? {});
          break;
        case "DELETE":
          statement = buildDelete(table, url.searchParams);
          break;
        default:
          throw new Error(`unsupported method: ${request.method}`);
      }

      if (!wantsRows) {
        await db.query(statement.text, statement.params);
        return [];
      }

      const returning = withReturning(statement, url.searchParams);
      const result = await db.query(returning.text, returning.params);
      return result.rows.map((entry) => entry.row);
    });

    if (!wantsRows) return send(response, 204, null);
    if ((request.headers.accept ?? "").includes("application/vnd.pgrst.object+json")) {
      if (rows.length !== 1) {
        return send(response, 406, {
          message: "JSON object requested, multiple (or no) rows returned",
          code: "PGRST116",
          details: `Results contain ${rows.length} rows`,
          hint: "",
        });
      }
      return send(response, 201, rows[0]);
    }
    return send(response, 201, rows);
  } catch (error) {
    return sendPgError(response, error);
  }
}

async function handleRpc(request, response, url) {
  const name = url.pathname.slice("/rest/v1/rpc/".length);
  const caller = callerOf(request);
  const args = (await readBody(request)) ?? {};
  const names = Object.keys(args);
  const call = names.map((key, index) => `${key} => $${index + 1}`).join(", ");

  try {
    const rows = await writeAs(caller, async () => {
      const result = await db.query(
        `select public.${name}(${call}) as value`,
        names.map((key) => args[key]),
      );
      return result.rows;
    });
    // A `returns void` function comes back as a single null, which PostgREST renders as `null`.
    const value = rows[0]?.value;
    return send(response, 200, value === undefined ? null : value);
  } catch (error) {
    return sendPgError(response, error);
  }
}

// ── GoTrue ─────────────────────────────────────────────────────────────────────

const refreshTokens = new Map();

function sessionFor(user) {
  const now = Math.floor(Date.now() / 1000);
  const accessToken = signJwt({
    sub: user.id,
    email: user.email,
    aud: "authenticated",
    role: "authenticated",
    iat: now,
    exp: now + ACCESS_TOKEN_TTL_SECONDS,
    session_id: randomUUID(),
  });
  const refreshToken = randomUUID().replace(/-/g, "");
  refreshTokens.set(refreshToken, user.id);

  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    expires_at: now + ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    user: userPayload(user),
  };
}

function userPayload(user) {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    email_confirmed_at: user.email_confirmed_at,
    phone: "",
    confirmed_at: user.email_confirmed_at,
    last_sign_in_at: new Date().toISOString(),
    app_metadata: user.raw_app_meta_data ?? { provider: "email", providers: ["email"] },
    user_metadata: user.raw_user_meta_data ?? {},
    identities: [],
    created_at: user.created_at,
    updated_at: user.updated_at,
    is_anonymous: false,
  };
}

const USER_COLUMNS =
  "id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at";

function authError(response, status, message, code) {
  return send(response, status, { code: status, error_code: code, msg: message, message });
}

async function handleAuth(request, response, url) {
  const path = url.pathname.slice("/auth/v1".length);

  if (path === "/user" && request.method === "GET") {
    const caller = callerOf(request);
    if (caller.userId === null) {
      return authError(response, 401, "invalid claim: missing sub claim", "bad_jwt");
    }
    const found = await asService(() =>
      db.query(`select ${USER_COLUMNS} from auth.users where id = $1`, [caller.userId]),
    );
    const user = found.rows[0];
    if (user === undefined) return authError(response, 404, "User not found", "user_not_found");
    return send(response, 200, userPayload(user));
  }

  if (path === "/token" && request.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    const body = (await readBody(request)) ?? {};

    if (grant === "password") {
      const found = await asService(() =>
        db.query(
          `select ${USER_COLUMNS} from auth.users
            where email = $1 and encrypted_password = crypt($2, encrypted_password)`,
          [String(body.email ?? "").toLowerCase(), String(body.password ?? "")],
        ),
      );
      const user = found.rows[0];
      if (user === undefined) {
        return authError(response, 400, "Invalid login credentials", "invalid_credentials");
      }
      return send(response, 200, sessionFor(user));
    }

    if (grant === "refresh_token") {
      const userId = refreshTokens.get(String(body.refresh_token ?? ""));
      if (userId === undefined) {
        return authError(response, 400, "Invalid Refresh Token", "refresh_token_not_found");
      }
      refreshTokens.delete(String(body.refresh_token));
      const found = await asService(() =>
        db.query(`select ${USER_COLUMNS} from auth.users where id = $1`, [userId]),
      );
      return send(response, 200, sessionFor(found.rows[0]));
    }

    return authError(response, 400, `unsupported grant_type: ${grant}`, "validation_failed");
  }

  if (path === "/signup" && request.method === "POST") {
    const body = (await readBody(request)) ?? {};
    const email = String(body.email ?? "").toLowerCase();
    const password = String(body.password ?? "");
    if (email === "" || password.length < 6) {
      return authError(response, 422, "Password should be at least 6 characters", "weak_password");
    }

    try {
      // The signup trigger builds the profile, hard-coding role 'viewer'. Nothing here may
      // pass a role through: `raw_user_meta_data` is attacker-controlled by definition.
      const created = await asService(() =>
        db.query(
          `insert into auth.users (
             instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
             raw_app_meta_data, raw_user_meta_data, created_at, updated_at
           ) values (
             '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated',
             'authenticated', $1, crypt($2, gen_salt('bf')), now(),
             '{"provider":"email","providers":["email"]}', $3::jsonb, now(), now()
           ) returning ${USER_COLUMNS}`,
          [email, password, JSON.stringify(body.data ?? {})],
        ),
      );
      return send(response, 200, sessionFor(created.rows[0]));
    } catch (error) {
      if ((error?.cause?.code ?? error?.code) === "23505") {
        return authError(response, 422, "User already registered", "user_already_exists");
      }
      return authError(response, 500, String(error?.message ?? error), "unexpected_failure");
    }
  }

  if (path === "/logout" && request.method === "POST") {
    return send(response, 204, null);
  }

  if (path === "/settings" && request.method === "GET") {
    return send(response, 200, { external: {}, disable_signup: false, mailer_autoconfirm: true });
  }

  return authError(response, 404, `no such auth route: ${path}`, "not_found");
}

// ── Storage ────────────────────────────────────────────────────────────────────

const PALETTE = [
  ["#1f2a44", "#4c3b6e"],
  ["#3a2140", "#6d3550"],
  ["#12313a", "#2f6d63"],
  ["#3b2a17", "#7a5326"],
  ["#241f3a", "#4b3f7c"],
  ["#301b1b", "#71383a"],
];

function hashOf(value) {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.codePointAt(0)) % 100000;
  return hash;
}

/**
 * Stand-in artwork.
 *
 * Nothing has uploaded a poster yet — the seed stores paths, not files — so a real project
 * would 404 here too. Rendering a deterministic card from the object path keeps the catalogue
 * legible while the design is being judged, and disappears the moment Phase 4 uploads a real
 * poster to a real bucket.
 */
function posterSvg(path) {
  const name = (path.split("/").pop() ?? path).replace(/\.[a-z0-9]+$/i, "");
  const label = name
    .replace(/-bd$/, "")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  const [from, to] = PALETTE[hashOf(path) % PALETTE.length];
  const initials = label
    .split(" ")
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <circle cx="320" cy="120" r="180" fill="#F0B429" opacity="0.07"/>
  <text x="40" y="320" font-family="Georgia, serif" font-size="150" font-weight="700"
        fill="#F4F4F5" opacity="0.16">${initials}</text>
  <text x="40" y="540" font-family="Helvetica, Arial, sans-serif" font-size="30"
        font-weight="600" fill="#F4F4F5" opacity="0.9">${label}</text>
</svg>`;
}

/**
 * Objects that were genuinely uploaded, keyed `${bucket}/${path}`.
 *
 * The fixture's read path synthesises artwork for any path it is asked for, which is what keeps the
 * seeded catalogue legible — but it is a lie about what exists, and `pnpm seed:artwork` discovered
 * that the hard way: every one of its 24 uploads failed with "no route for
 * /storage/v1/object/posters/…". A documented command that cannot run against the default local
 * backend is a bug, not a known limitation, so the write side is here too.
 *
 * In memory, on purpose. It has to survive nothing: `pnpm db:reset` is the reset for this stack, and
 * a fixture that wrote to disk would leave a `posters/` tree behind that outlives the database and
 * makes the next reset look like it half-worked.
 */
const storedObjects = new Map();

function objectKey(bucket, path) {
  return `${bucket}/${path}`;
}

/** A byte-exact reply. `send` is for the JSON envelope; this is for image bytes. */
function sendBytes(response, status, body, contentType) {
  response.writeHead(status, {
    "content-type": contentType,
    "content-length": body.length,
    "cache-control": "public, max-age=3600",
    "access-control-allow-origin": "*",
  });
  if (response.req.method === "HEAD") response.end();
  else response.end(body);
}

/**
 * A stored object if one was uploaded, otherwise a generated card.
 *
 * The fallback is why the 13 seeded films render art with nothing in the buckets. It only applies
 * to paths nothing has written, so a real upload always wins.
 */
function handleStorage(response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/public/".length));
  const [, bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0) return send(response, 404, { message: "not found" });

  const stored = storedObjects.get(objectKey(bucket, rest.join("/")));
  if (stored !== undefined) return sendBytes(response, 200, stored.body, stored.contentType);

  return sendBytes(
    response,
    200,
    Buffer.from(posterSvg(rest.join("/")), "utf8"),
    "image/svg+xml; charset=utf-8",
  );
}

/**
 * `GET /storage/v1/object/list/{bucket}?prefix=…`
 *
 * `seed-artwork.mjs` calls this to decide whether a file is already there before uploading, so an
 * empty list is a legitimate answer that must not be an error — without it every run re-uploads
 * 24 files and `--force` stops meaning anything.
 */
function handleStorageList(response, url) {
  const bucket = decodeURIComponent(url.pathname.slice("/storage/v1/object/list/".length));
  const prefix = url.searchParams.get("prefix") ?? "";

  const entries = [];
  for (const [key, value] of storedObjects) {
    const [entryBucket, entryPath] = [key.slice(0, key.indexOf("/")), key.slice(key.indexOf("/") + 1)];
    if (entryBucket !== bucket || !entryPath.startsWith(prefix)) continue;
    entries.push({
      name: entryPath.slice(prefix.length),
      id: key,
      bucket_id: bucket,
      updated_at: value.uploadedAt,
      created_at: value.uploadedAt,
      last_accessed_at: value.uploadedAt,
      metadata: { mimetype: value.contentType, size: value.body.length, cacheControl: "3600" },
    });
  }

  // Directories, as the real listing returns them, so a client walking a prefix sees folders too.
  const folders = new Set();
  for (const entry of entries) {
    const slash = entry.name.indexOf("/");
    if (slash !== -1) folders.add(entry.name.slice(0, slash));
  }
  for (const folder of folders) {
    entries.push({ name: folder, id: null, bucket_id: bucket, metadata: { mimetype: null, size: 0 } });
  }

  return send(response, 200, entries);
}

/** `POST|PUT /storage/v1/object/{bucket}/{path}` — `x-upsert: true` overwrites, otherwise it 409s. */
async function handleStorageWrite(request, response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  const [, bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0) return send(response, 404, { message: "not found" });

  const objectPath = rest.join("/");
  const key = objectKey(bucket, objectPath);
  if (request.headers["x-upsert"] !== "true" && storedObjects.has(key)) {
    return send(response, 409, { message: "The resource already exists", error: "Duplicate" });
  }

  const body = await readBody(request);
  const contentType = String(request.headers["content-type"] ?? "application/octet-stream");
  storedObjects.set(key, { body, contentType, uploadedAt: new Date().toISOString() });

  return send(response, 200, { Key: objectPath, Path: objectPath });
}

/** `DELETE /storage/v1/object/{bucket}/{path}` — removes the object and any parent folders. */
function handleStorageDelete(response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  const [, bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0) return send(response, 404, { message: "not found" });

  const objectPath = rest.join("/");
  const key = objectKey(bucket, objectPath);
  const existed = storedObjects.delete(key);
  if (!existed) return send(response, 404, { message: "The resource does not exist" });

  return send(response, 200, { message: "Successfully deleted" });
}


// ── server ─────────────────────────────────────────────────────────────────────

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);

  if (request.method === "OPTIONS") return send(response, 204, null);
  if (url.pathname === "/health") return send(response, 200, { status: "ok" });
  if (url.pathname.startsWith("/rest/v1/rpc/")) return void handleRpc(request, response, url);
  if (url.pathname.startsWith("/rest/v1/")) return void handleRest(request, response, url);
  if (url.pathname.startsWith("/auth/v1")) return void handleAuth(request, response, url);
  if (url.pathname.startsWith("/storage/v1/object/public/")) return handleStorage(response, url);
  if (url.pathname.startsWith("/storage/v1/object/list/")) return handleStorageList(response, url);
  if (url.pathname.startsWith("/storage/v1/object/")) {
    if (request.method === "DELETE") return handleStorageDelete(response, url);
    if (request.method === "POST" || request.method === "PUT") {
      return void handleStorageWrite(request, response, url);
    }
  }

  return send(response, 404, { message: `no route for ${url.pathname}` });
});

server.listen(port, "127.0.0.1", () => {
  console.warn(
    `${ansi.green}${ansi.bold}fixture supabase${ansi.reset} listening on ` +
      `${ansi.bold}http://127.0.0.1:${port}${ansi.reset}  ${ansi.dim}(PGlite · real migrations · real seed · live RLS)${ansi.reset}`,
  );
});

function readPort(argv) {
  const index = argv.indexOf("--port");
  if (index !== -1 && argv[index + 1] !== undefined) return Number.parseInt(argv[index + 1], 10);
  if (process.env.FIXTURE_PORT !== undefined) return Number.parseInt(process.env.FIXTURE_PORT, 10);
  return DEFAULT_PORT;
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close();
    void db.close().then(() => process.exit(0));
  });
}
