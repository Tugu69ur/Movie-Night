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
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
  const bytes = await readBytes(request);
  if (bytes === null || bytes.length === 0) return null;
  const text = bytes.toString("utf8");
  if (text === "") return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The request body as bytes.
 *
 * Separate from `readBody` because that one is JSON-only: it runs the buffer through `JSON.parse`
 * and returns `null` on anything unparseable, which is the correct answer for a PostgREST payload
 * and the wrong one for a JPEG. Reusing it for storage uploads meant the handler stored `null` and
 * then threw on `null.length`, taking the whole fixture down — so an image upload was a denial of
 * service, not a failed request.
 */
async function readBytes(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return null;
  return Buffer.concat(chunks);
}

// ── boot ───────────────────────────────────────────────────────────────────────

const fixtureDataPath = process.env.MOVIENIGHT_FIXTURE_DATA_DIR?.trim();
const FIXTURE_DATA_DIR =
  fixtureDataPath === undefined || fixtureDataPath === ""
    ? join(dirname(fileURLToPath(import.meta.url)), "..", ".pgdata", "fixture")
    : resolve(fixtureDataPath);
const FIXTURE_STORAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", ".pgdata", "storage");
const WEB_ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "web", ".env.local");
const db = await createSeededDb(
  (message) => console.warn(`${ansi.dim}  ${message}${ansi.reset}`),
  FIXTURE_DATA_DIR,
);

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
 * A memory cache backed by `.pgdata/storage`. The database is persistent in development, so local
 * artwork must survive a fixture restart too; otherwise a published film keeps a path to an image
 * that silently turns into a placeholder after every restart.
 */
const storedObjects = new Map();

function objectKey(bucket, path) {
  return `${bucket}/${path}`;
}

function objectFile(bucket, path) {
  // Storage paths originate from the app, but do not let a malformed HTTP request escape its root.
  const safe = path.split("/").filter((part) => part !== "" && part !== "." && part !== "..");
  return join(FIXTURE_STORAGE_DIR, bucket, ...safe);
}

function contentTypeFor(path) {
  const extension = path.split(".").pop()?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "avif") return "image/avif";
  return "application/octet-stream";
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
async function handleStorage(_request, response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/public/".length));
  const [bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0)
    return send(response, 404, { message: "not found" });

  const stored = storedObjects.get(objectKey(bucket, rest.join("/")));
  if (stored !== undefined) return sendBytes(response, 200, stored.body, stored.contentType);

  const file = objectFile(bucket, rest.join("/"));
  if (existsSync(file)) return sendBytes(response, 200, readFileSync(file), contentTypeFor(file));

  const bunnyThumbnail = await bunnyThumbnailFor(bucket, rest.join("/"));
  if (bunnyThumbnail !== null) {
    try {
      const upstream = await fetch(bunnyThumbnail);
      if (upstream.ok) {
        const body = Buffer.from(await upstream.arrayBuffer());
        const contentType = upstream.headers.get("content-type") ?? "image/jpeg";
        const generated = { body, contentType, uploadedAt: new Date().toISOString() };
        storedObjects.set(objectKey(bucket, rest.join("/")), generated);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, body);
        return sendBytes(response, 200, body, contentType);
      }
    } catch {
      // The generated artwork below remains a usable fallback if the CDN is temporarily offline.
    }
  }

  return sendBytes(
    response,
    200,
    Buffer.from(posterSvg(rest.join("/")), "utf8"),
    "image/svg+xml; charset=utf-8",
  );
}

/**
 * An uploaded Bunny film should still have useful art before an editor chooses custom artwork.
 * This applies only to paths with no local object: real Poster/Backdrop uploads always win.
 */
async function bunnyThumbnailFor(bucket, path) {
  if (bucket !== "posters" && bucket !== "backdrops") return null;

  const column = bucket === "posters" ? "poster_path" : "backdrop_path";
  const result = await serialise(() =>
    db.query(
      `select playback_id from films
       where ${column} = $1 and video_provider = 'bunny' and video_status = 'ready'
         and playback_id is not null
       limit 1`,
      [path],
    ),
  );
  const playbackId = result.rows[0]?.playback_id;
  if (typeof playbackId !== "string") return null;

  // The CDN hostname is public. Only read this one non-secret value from the web app's local env.
  const env = existsSync(WEB_ENV_FILE) ? readFileSync(WEB_ENV_FILE, "utf8") : "";
  const configured = /^NEXT_PUBLIC_BUNNY_CDN_BASE_URL=(.+)$/m.exec(env)?.[1]?.trim();
  const cdnBase = configured?.replace(/^['"]|['"]$/g, "") ?? "https://cdn.bunnycdn.net/Assets";
  return `${cdnBase.replace(/\/$/, "")}/${encodeURIComponent(playbackId)}/thumbnail.jpg`;
}

/**
 * `GET /storage/v1/object/list/{bucket}?prefix=…`
 *
 * `seed-artwork.mjs` calls this to decide whether a file is already there before uploading, so an
 * empty list is a legitimate answer that must not be an error — without it every run re-uploads
 * 24 files and `--force` stops meaning anything.
 */
/**
 * `POST /storage/v1/object/list/{bucket}` with a JSON body — `prefix`, `search`, `limit`, `offset`,
 * `sortOrder`.
 *
 * Not a GET, and the folder is not in the path. supabase-js's `list(bucket, folder, options)`
 * POSTs `{prefix, search, limit, offset, sortOrder}` to the bucket's own URL, so reading a `prefix`
 * query parameter answered every folder listing with the bucket root — which made
 * `seed-artwork.mjs` re-upload all 26 files on every run and made `--force` mean nothing.
 *
 * An empty list is a legitimate answer, never an error: this is exactly how `exists()` learns a
 * file is already there.
 */
async function handleStorageList(request, response, url) {
  const bucket = decodeURIComponent(url.pathname.slice("/storage/v1/object/list/".length));
  const options = (await readBody(request)) ?? {};
  const raw = typeof options.prefix === "string" ? options.prefix : "";
  const prefix = raw === "" ? "" : raw.endsWith("/") ? raw : `${raw}/`;
  const search = typeof options.search === "string" ? options.search : "";
  const descending = options.sortOrder?.order === "desc";

  const entries = [];
  const folders = new Set();
  for (const [key, value] of storedObjects) {
    const cut = key.indexOf("/");
    const entryBucket = key.slice(0, cut);
    const entryPath = key.slice(cut + 1);
    if (entryBucket !== bucket || !entryPath.startsWith(prefix)) continue;

    const relative = entryPath.slice(prefix.length);
    const innerSlash = relative.indexOf("/");
    // Deeper than the requested folder — report the folder, not the leaf, so a client walking a
    // prefix tree does not see phantom files at the wrong depth.
    if (innerSlash !== -1) {
      folders.add(relative.slice(0, innerSlash));
      continue;
    }

    entries.push({
      name: relative,
      id: key,
      bucket_id: bucket,
      updated_at: value.uploadedAt,
      created_at: value.uploadedAt,
      last_accessed_at: value.uploadedAt,
      metadata: { mimetype: value.contentType, size: value.body.length, cacheControl: "3600" },
    });
  }

  for (const folder of folders) {
    entries.push({
      name: folder,
      id: null,
      bucket_id: bucket,
      metadata: { mimetype: null, size: 0 },
    });
  }

  entries.sort((a, b) =>
    descending ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name),
  );
  // `search` is applied server-side by the real service; doing it here keeps the client from
  // having to know that, and `seed-artwork` relies on the filtered result.
  const matched = search === "" ? entries : entries.filter((entry) => entry.name.includes(search));

  const offset = Number(options.offset ?? 0);
  const limit = Number(options.limit ?? matched.length);
  return send(
    response,
    200,
    matched.slice(offset, limit === matched.length ? undefined : offset + limit),
  );
}

/** `POST|PUT /storage/v1/object/{bucket}/{path}` — `x-upsert: true` overwrites, otherwise it 409s. */
async function handleStorageWrite(request, response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  const [bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0)
    return send(response, 404, { message: "not found" });

  const objectPath = rest.join("/");
  const key = objectKey(bucket, objectPath);
  if (request.headers["x-upsert"] !== "true" && storedObjects.has(key)) {
    return send(response, 409, { message: "The resource already exists", error: "Duplicate" });
  }

  const body = await readBytes(request);
  if (body === null) return send(response, 400, { message: "empty upload" });

  const requestContentType = String(request.headers["content-type"] ?? "application/octet-stream");
  const uploaded = multipartFile(body, requestContentType);
  const stored = {
    body: uploaded?.body ?? body,
    contentType: uploaded?.contentType ?? requestContentType,
    uploadedAt: new Date().toISOString(),
  };
  storedObjects.set(key, stored);
  const file = objectFile(bucket, objectPath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, stored.body);

  return send(response, 200, { Key: objectPath, Path: objectPath });
}

/**
 * Supabase Storage can send browser Files as multipart/form-data. The fixture only needs the
 * single uploaded file, but storing the whole MIME envelope makes an image URL return
 * `multipart/form-data` and browsers quite reasonably refuse to render it as artwork.
 */
function multipartFile(body, requestContentType) {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(requestContentType);
  const boundary = match?.[1] ?? match?.[2];
  if (boundary === undefined) return null;

  const marker = Buffer.from(`--${boundary}`);
  const headerEnd = Buffer.from("\r\n\r\n");
  let cursor = 0;

  while (true) {
    const boundaryAt = body.indexOf(marker, cursor);
    if (boundaryAt === -1) return null;

    // `--boundary--` closes the form. Every ordinary part starts after its trailing CRLF.
    const partAt = boundaryAt + marker.length;
    if (body.subarray(partAt, partAt + 2).equals(Buffer.from("--"))) return null;
    const contentAt = partAt + 2;
    const nextBoundary = body.indexOf(marker, contentAt);
    if (nextBoundary === -1) return null;

    const part = body.subarray(contentAt, nextBoundary - 2);
    const headersAt = part.indexOf(headerEnd);
    if (headersAt !== -1) {
      const headers = part.subarray(0, headersAt).toString("utf8");
      // Supabase sends cacheControl before the file. Only the part with a filename is artwork.
      if (/\bfilename=/i.test(headers)) {
        const type = /\r\ncontent-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim();
        return {
          body: part.subarray(headersAt + headerEnd.length),
          contentType: type ?? "application/octet-stream",
        };
      }
    }

    cursor = nextBoundary;
  }
}

/** `DELETE /storage/v1/object/{bucket}/{path}` — removes the object and any parent folders. */
function handleStorageDelete(response, url) {
  const path = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  const [bucket, ...rest] = path.split("/");
  if (bucket === undefined || rest.length === 0)
    return send(response, 404, { message: "not found" });

  const objectPath = rest.join("/");
  const key = objectKey(bucket, objectPath);
  const existed = storedObjects.delete(key);
  const file = objectFile(bucket, objectPath);
  const persisted = existsSync(file);
  if (persisted) unlinkSync(file);
  if (!existed && !persisted)
    return send(response, 404, { message: "The resource does not exist" });

  return send(response, 200, { message: "Successfully deleted" });
}

/**
 * Runs an async handler so one bad request cannot take the fixture down.
 *
 * Every handler here is `void`-ed, which discards its promise. A rejection with no handler is an
 * unhandled rejection, and Node exits on that — so a single malformed request used to kill the
 * process and take every page to a 500 with it. `handleRest` already had this wrapped by hand;
 * this is the same guard, applied uniformly.
 */
function guard(handler) {
  return (...args) =>
    Promise.resolve(handler(...args)).catch((error) => {
      console.warn(`${ansi.red}  request failed${ansi.reset}  ${error?.stack ?? error}`);
      send(args[1], 500, { message: String(error?.message ?? error), code: "P0001" });
    });
}

// ── server ─────────────────────────────────────────────────────────────────────

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);

  if (request.method === "OPTIONS") return send(response, 204, null);
  if (url.pathname === "/health") return send(response, 200, { status: "ok" });
  if (url.pathname.startsWith("/rest/v1/rpc/"))
    return void guard(handleRpc)(request, response, url);
  if (url.pathname.startsWith("/rest/v1/")) return void guard(handleRest)(request, response, url);
  if (url.pathname.startsWith("/auth/v1")) return void guard(handleAuth)(request, response, url);
  if (url.pathname.startsWith("/storage/v1/object/public/")) {
    return void guard(handleStorage)(request, response, url);
  }
  if (url.pathname.startsWith("/storage/v1/object/list/")) {
    return void guard(handleStorageList)(request, response, url);
  }
  if (url.pathname.startsWith("/storage/v1/object/")) {
    if (request.method === "DELETE") return handleStorageDelete(response, url);
    if (request.method === "POST" || request.method === "PUT") {
      return void guard(handleStorageWrite)(request, response, url);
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
