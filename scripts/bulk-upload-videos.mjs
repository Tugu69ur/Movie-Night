/**
 * Uploads a folder of videos to Bunny Stream and gives each one a film row.
 *
 * This is the answer to "I have thirty files in a folder and no admin panel patience" — the admin
 * form is right for one film at a time, and this is right for a folder. Both end up at the same
 * place: a `films` row with `video_provider = 'bunny'`, a `video_asset_id`, and a `playback_id`
 * once Bunny has transcoded it.
 *
 * Usage:
 *   pnpm seed:video                                   # CapCut's default export folder
 *   pnpm seed:video -- --dir="D:\clips" --posters     # somewhere else, with poster frames
 *   pnpm seed:video -- --dry-run                      # say what would happen, upload nothing
 *   pnpm seed:video -- --publish                      # publish each film instead of drafting it
 *   pnpm seed:video -- --force                        # re-upload films that already have video
 *
 * Environment:
 *   BUNNY_API_KEY, BUNNY_LIBRARY_ID      required — from bunny.net → Stream → your library
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   required unless it is the local stack
 *
 * Secrets are read from the environment and never accepted as flags, so they cannot end up in a
 * shell history file (CLAUDE.md rule 5). Everything here runs on the developer's machine rather
 * than on a server, which is why the file bytes go out through the account key directly — the rule
 * that video never passes through our servers is about the deployed app, and a CLI on your laptop
 * is not it.
 *
 * ## Re-running is safe
 *
 * A folder of exports gets re-exported. The slug is derived from the filename, so a second run
 * finds the film the first one created and skips it once it is `ready`. Anything left in
 * `processing` or `errored` is uploaded again, which is what repairs a run that was interrupted
 * part-way through. That is what makes this usable on a folder of fifty rather than a script you run
 * exactly once and then fear.
 */

import { createReadStream, existsSync } from "node:fs";
import { readFile, readdir, rm, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

/** `scripts/fixture-server.mjs`'s default port, which is what `pnpm dev:fixture` binds. */
const LOCAL_URL = "http://127.0.0.1:54329";
const LOCAL_SERVICE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
  "eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0." +
  "EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const ansi = {
  green: "[32m",
  red: "[31m",
  yellow: "[33m",
  dim: "[2m",
  bold: "[1m",
  cyan: "[36m",
  reset: "[0m",
};

/** CapCut writes here on Windows; it is the folder this script exists for. */
const DEFAULT_DIR = join(process.env.LOCALAPPDATA ?? tmpdir(), "CapCut", "Videos");

const API_BASE = "https://video.bunnycdn.com";
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".m4v", ".webm", ".mkv"]);

/** The only protocol version Bunny's TUS endpoint speaks. */
const TUS_VERSION = "1.0.0";

/** Chunk size for the PATCH loop. 5MiB is what the admin form's browser uploader uses. */
const CHUNK_BYTES = 5 * 1024 * 1024;

/** How long to wait for Bunny to finish transcoding before giving up on a file. */
const TRANSCODE_TIMEOUT_MS = 30 * 60 * 1000;
const POLL_INTERVAL_MS = 5000;

/** `Bunny Stream → Video Library → API key` and the library id from the same page. */
const bunnyKey = process.env.BUNNY_API_KEY;
const bunnyLibrary = process.env.BUNNY_LIBRARY_ID;

// Same local-stack fallback as `seed-artwork.mjs`, so both seed scripts behave alike. The key is the
// Supabase CLI's fixed demo service-role JWT — identical on every machine and not a secret.
/**
 * Is this the local stack?
 *
 * Compared by host rather than by string equality, because `127.0.0.1:54329` and `localhost:54329`
 * are the same server and an equality test quietly treats the second one as a hosted project — which
 * then demands a service-role key that does not exist and fails with a message about the dashboard.
 * The fixture and the Supabase CLI differ in port too, so neither is hard-coded as the only answer.
 */
function isLocal(target) {
  try {
    const host = new URL(target).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  } catch {
    return false;
  }
}

const url = process.env.SUPABASE_URL ?? LOCAL_URL;
const serviceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? (isLocal(url) ? LOCAL_SERVICE_KEY : undefined);

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const hit = args.find((value) => value.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const has = (name) => args.includes(`--${name}`);

const dir = resolve(flag("dir", DEFAULT_DIR));
const dryRun = has("dry-run");
const force = has("force");
const publish = has("publish");
const withPosters = has("posters");

if (bunnyKey === undefined || bunnyLibrary === undefined) {
  console.error(
    `${ansi.red}BUNNY_API_KEY and BUNNY_LIBRARY_ID are required.${ansi.reset}\n` +
      `  bunny.net → Stream → your video library → API key. Add them to apps/web/.env.local\n` +
      `  (and to your shell) so both this script and the site see the same values.\n`,
  );
  process.exit(1);
}

if (serviceKey === undefined) {
  console.error(
    `${ansi.red}SUPABASE_SERVICE_ROLE_KEY is required.${ansi.reset}\n` +
      `  Supabase dashboard → Project Settings → API → service_role.\n` +
      `  This script writes film rows, and RLS only lets admins — a human, with a session.\n`,
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

/** Bunny's `VideoModelStatus`. Only 4 is playable; everything else is still in the pipeline. */
const FINISHED = 4;
const FAILED = new Set([5, 6]);

async function main() {
  if (!existsSync(dir)) {
    console.error(`${ansi.red}No such folder:${ansi.reset} ${dir}`);
    process.exit(1);
  }

  const files = (await readdir(dir))
    .filter((name) => VIDEO_EXTENSIONS.has(extname(name).toLowerCase()))
    .sort();

  if (files.length === 0) {
    console.error(`${ansi.yellow}No video files in${ansi.reset} ${dir}`);
    return;
  }

  const hasFfmpeg = await ffmpegAvailable();
  if (withPosters && !hasFfmpeg) {
    console.warn(
      `${ansi.yellow}ffmpeg is not on PATH, so no poster frames will be generated.${ansi.reset}\n` +
        `  Install it with: winget install --id Gyan.FFmpeg\n`,
    );
  }

  console.log(
    `${ansi.bold}${String(files.length)} video(s)${ansi.reset} in ${dir}\n` +
      `${ansi.dim}posters: ${withPosters ? (hasFfmpeg ? "yes" : "no (ffmpeg missing)") : "no"}${ansi.reset}` +
      `${publish ? ` · ${ansi.dim}publishing${ansi.reset}` : ""}` +
      `${dryRun ? ` · ${ansi.yellow}dry run, nothing will be uploaded${ansi.reset}` : ""}\n`,
  );

  const existing = await existingFilms();
  const results = [];

  // Prove the insert works *before* any Bunny object exists. Creating a video and then failing the
  // film insert leaves a 0-byte asset in the library that no row points at and nothing cleans up,
  // which is exactly what happened on a local fixture whose RLS refuses a service-role write. One
  // rolled-back probe row answers the question without leaving anything behind.
  try {
    await preflightWrite();
  } catch (cause) {
    console.error(
      `${ansi.red}This database will not accept the film rows this script writes.${ansi.reset}\n` +
        `  ${cause instanceof Error ? cause.message : String(cause)}\n` +
        `  ${ansi.dim}Nothing was uploaded. Fix the database and run it again.${ansi.reset}\n`,
    );
    process.exit(1);
  }

  for (const [index, name] of files.entries()) {
    const label = `${String(index + 1).padStart(2, " ")}/${files.length} ${name}`;
    const slug = slugify(basename(name, extname(name)));

    try {
      const known = existing.get(slug);
      // Only a `ready` film is finished. `processing` is written *before* the bytes are sent, so a
      // film in that state is either still uploading — in which case this process is a second run
      // racing the first — or was abandoned when a previous run was killed. Both are fixed by
      // uploading again, and the row is overwritten with the new asset id, so re-running is the
      // repair. Skipping on `video_asset_id !== null` alone would leave those films unplayable
      // forever, and the only way out would be `--force` on the whole folder.
      if (known !== undefined && known.video_status === "ready" && !force) {
        console.log(
          `${label}\n  ${ansi.dim}skip — already uploaded as "${known.title}"${ansi.reset}`,
        );
        results.push({ name, slug, outcome: "skipped" });
        continue;
      }

      if (dryRun) {
        console.log(
          `${label}\n  ${ansi.dim}would ${known === undefined ? "create" : "update"} "${slug}" and upload${ansi.reset}`,
        );
        results.push({ name, slug, outcome: "planned" });
        continue;
      }

      results.push({ name, slug, outcome: await upload({ label, name, slug, known }) });
    } catch (cause) {
      console.error(
        `  ${ansi.red}failed:${ansi.reset} ${cause instanceof Error ? cause.message : cause}`,
      );
      results.push({ name, slug, outcome: "failed" });
    }
  }

  report(results);
}

/**
 * Uploads one file and writes the film row that points at it.
 *
 * The row is written *twice* on purpose. The first write carries the asset id and `processing`, so
 * a film exists and is findable the moment its bytes are on their way; the second carries the
 * playback id once Bunny has transcoded. A row that only appeared at the end would leave a film
 * invisible for the whole encode and lost if this process were killed halfway.
 */
async function upload({ label, name, slug, known }) {
  const path = join(dir, name);
  const { size } = await stat(path);
  const title = titleFrom(slug);

  process.stdout.write(`${label}\n  ${ansi.dim}${formatBytes(size)} → Bunny${ansi.reset}\n`);

  const video = await bunny(`/library/${bunnyLibrary}/videos`, {
    method: "POST",
    body: JSON.stringify({ title }),
  });

  const filmId = known?.id ?? (await createFilm({ title, slug }));
  await writeVideo(filmId, {
    video_provider: "bunny",
    video_asset_id: video.guid,
    playback_id: null,
    video_status: "processing",
  });

  await tusUpload(video.guid, path, {
    title,
    onProgress: (uploaded) => {
      process.stdout.write(
        `\r  ${ansi.dim}${formatBytes(uploaded)} / ${formatBytes(size)}${ansi.reset}   `,
      );
    },
  });
  process.stdout.write("\r");

  if (withPosters && hasFfmpegGlobal) {
    await attachPoster(filmId, slug, path);
  }

  console.log(`  ${ansi.dim}transcoding, waiting for Bunny…${ansi.reset}`);
  const settled = await waitForTranscode(video.guid);

  await writeVideo(filmId, {
    video_status: settled.status,
    playback_id: settled.playbackId,
  });

  const outcome = settled.status === "ready" ? "uploaded" : `bunny said ${settled.status}`;
  const colour = settled.status === "ready" ? ansi.green : ansi.yellow;
  console.log(`  ${colour}${settled.status}${ansi.reset}  ${ansi.dim}/film/${slug}${ansi.reset}`);

  return outcome;
}

/**
 * Proves `films` is writable, and cleans up after itself.
 *
 * Reads are not a substitute: the local fixture answers a `select` as `anon` and still refuses the
 * insert, so the failure only appears on the write. A single row inserted and then deleted is the
 * cheapest honest check — cheaper than discovering it after a 135MB upload, and cheaper than
 * leaving a stranded Bunny asset behind.
 */
async function preflightWrite() {
  const slug = `__seed-video-preflight-${String(Date.now())}`;

  const { data, error } = await supabase
    .from("films")
    .insert({ title: "seed-video preflight", slug, status: "draft" })
    .select("id")
    .single();

  if (error !== null) {
    throw new Error(`The insert was refused: ${error.message}`);
  }

  // A preflight that cannot clean up is worse than none — it leaves a row the catalogue has to
  // hide — so a failure here is fatal rather than a warning.
  const { error: cleanup } = await supabase.from("films").delete().eq("id", data.id);
  if (cleanup !== null) {
    throw new Error(
      `The insert worked but the cleanup was refused: ${cleanup.message}\n` +
        `  Delete the film with slug "${slug}" by hand.`,
    );
  }
}

async function createFilm({ title, slug }) {
  const { data, error } = await supabase
    .from("films")
    .insert({
      title,
      slug,
      synopsis: null,
      cast_members: [],
      video_provider: "bunny",
      video_asset_id: null,
      playback_id: null,
      video_status: "processing",
      status: publish ? "published" : "draft",
      published_at: publish ? new Date().toISOString() : null,
      access_level: "free",
      is_featured: false,
    })
    .select("id")
    .single();

  if (error !== null) {
    throw new Error(`could not create the film row: ${error.message}`);
  }
  return data.id;
}

async function writeVideo(filmId, patch) {
  const { error } = await supabase.from("films").update(patch).eq("id", filmId);
  if (error !== null) throw new Error(`could not update the film row: ${error.message}`);
}

/**
 * Polls Bunny until the encode settles.
 *
 * Bounded at half an hour. A 135MB CapCut export encodes in a minute or two; half an hour is not a
 * tight deadline, it is a promise that this script terminates rather than sitting on a folder
 * forever if a library is misconfigured.
 */
async function waitForTranscode(assetId) {
  const deadline = Date.now() + TRANSCODE_TIMEOUT_MS;

  for (;;) {
    const video = await bunny(`/library/${bunnyLibrary}/videos/${assetId}`, { method: "GET" });

    if (video.status === FINISHED) return { status: "ready", playbackId: assetId };
    if (FAILED.has(video.status)) return { status: "errored", playbackId: null };
    if (Date.now() > deadline) return { status: "errored", playbackId: null };

    await new Promise((resolve_) => setTimeout(resolve_, POLL_INTERVAL_MS));
  }
}

/**
 * Grabs a frame ten seconds in and uploads it as the film's poster.
 *
 * Ten seconds rather than zero because the first frame of an export is very often a black frame or
 * a title card that has not faded in yet. Files shorter than that fall back to the first second.
 *
 * The path matches the convention `seed:artwork` writes, so a re-run of that script leaves these
 * alone rather than overwriting them.
 */
async function attachPoster(filmId, slug, videoPath) {
  const target = join(tmpdir(), `movienight-${slug}-${Date.now()}.jpg`);

  try {
    const { duration } = await probeDuration(videoPath);
    const at = Math.min(10, Math.max(1, Math.floor(duration) - 1));

    await run("ffmpeg", [
      "-loglevel",
      "error",
      "-ss",
      String(at),
      "-i",
      videoPath,
      "-frames:v",
      "1",
      "-q:v",
      "3",
      "-y",
      target,
    ]);

    const bytes = await readFile(target);
    const path = `films/${slug}.jpg`;
    const { error } = await supabase.storage
      .from("posters")
      .upload(path, bytes, { contentType: "image/jpeg", upsert: true });

    if (error !== null) throw new Error(error.message);

    const { error: updateError } = await supabase
      .from("films")
      .update({ poster_path: path })
      .eq("id", filmId);
    if (updateError !== null) throw new Error(updateError.message);

    console.log(`  ${ansi.dim}poster → ${path}${ansi.reset}`);
  } catch (cause) {
    // A missing poster is a cosmetic problem and the initials fallback covers it, so this warns
    // rather than failing an upload that has already succeeded.
    console.warn(
      `  ${ansi.yellow}no poster:${ansi.reset} ${cause instanceof Error ? cause.message : cause}`,
    );
  } finally {
    await rm(target, { force: true });
  }
}

let hasFfmpegGlobal = false;

/**
 * Whether ffmpeg can be run at all, cached.
 *
 * `shell: true` is what makes this work on Windows, where `ffmpeg` is `ffmpeg.exe` and PATH
 * resolution for a bare name is the shell's job rather than Node's.
 */
async function ffmpegAvailable() {
  hasFfmpegGlobal = await new Promise((resolve_) => {
    const child = spawn("ffmpeg", ["-version"], { stdio: "ignore", shell: true });
    child.on("error", () => {
      resolve_(false);
    });
    child.on("close", (code) => {
      resolve_(code === 0);
    });
  });
  return hasFfmpegGlobal;
}

/** ffprobe alongside ffmpeg. Returns 0 seconds when it is missing, which the caller copes with. */
async function probeDuration(videoPath) {
  return new Promise((resolve_) => {
    const child = spawn(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        videoPath,
      ],
      { stdio: ["ignore", "pipe", "ignore"], shell: true },
    );

    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
    });
    child.on("error", () => {
      resolve_({ duration: 0 });
    });
    child.on("close", () => {
      const duration = Number.parseFloat(out.trim());
      resolve_({ duration: Number.isFinite(duration) ? duration : 0 });
    });
  });
}

function run(command, commandArgs) {
  return new Promise((resolve_, reject) => {
    const child = spawn(command, commandArgs, { stdio: "ignore", shell: true });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve_();
      else reject(new Error(`${command} exited with ${code}`));
    });
  });
}

/** A JSON Bunny call. The account key is the `AccessKey` header, not a bearer token. */
async function bunny(path, init) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: init.method,
    ...(init.body === undefined ? {} : { body: init.body }),
    // Without `Content-Type` Bunny answers a JSON POST with 415, which names neither the missing
    // header nor the endpoint. `Accept` is not a substitute — it describes the response, not the body.
    headers: {
      Accept: "application/json",
      AccessKey: bunnyKey,
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
  });

  if (!response.ok) {
    throw new Error(`Bunny returned ${response.status} for ${init.method} ${path}`);
  }
  return response.json();
}

/**
 * Uploads a file to an existing Bunny video object over TUS, in resumable chunks.
 *
 * Why TUS and not the documented `PUT /library/{id}/videos/{guid}`: that PUT answers
 * `{"success":true,"message":"OK"}` even when nothing is stored — a 135MB file came back `200` and
 * left the asset at `storageSize: 0`, `status: 2` with no `playbackId`, four minutes later. TUS is
 * the endpoint Bunny points at its own docs for anything over 2GB or on a flaky connection, and it
 * is the one `packages/api`'s `BunnyVideoProvider` already signs for, so this script and the admin
 * form speak the same protocol.
 *
 * Three details are not obvious and each one fails loudly rather than silently:
 *
 *  - `Location` comes back **relative** (`/tusupload/<id>`), so it is resolved against the API base.
 *  - The auth headers are required on **every** PATCH, not only on the creation POST. Bunny
 *    re-validates `AuthorizationExpire` per request, and a PATCH without `LibraryId` is refused with
 *    `Library ID missing or invalid` — a message that looks like a config problem, not a header one.
 *  - Progress comes from the server's `Upload-Offset` response header, not from bytes read locally,
 *    so a retried chunk cannot over-report.
 */
async function tusUpload(videoId, filePath, { title, onProgress }) {
  const { size } = await stat(filePath);
  const expires = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
  const signature = createHash("sha256")
    .update(`${bunnyLibrary}${bunnyKey}${expires}${videoId}`)
    .digest("hex");

  const auth = {
    AuthorizationSignature: signature,
    AuthorizationExpire: String(expires),
    VideoId: videoId,
    LibraryId: String(bunnyLibrary),
  };

  // TUS metadata values are base64 so a title with a comma or a space cannot corrupt the header.
  const metadata = [
    `filetype ${Buffer.from("video/mp4").toString("base64")}`,
    `title ${Buffer.from(title).toString("base64")}`,
  ].join(",");

  const created = await fetch(`${API_BASE}/tusupload`, {
    method: "POST",
    headers: {
      ...auth,
      "Tus-Resumable": TUS_VERSION,
      "Upload-Length": String(size),
      "Upload-Metadata": metadata,
    },
  });

  if (!created.ok) {
    throw new Error(`Bunny returned ${created.status} starting a TUS upload for ${title}`);
  }

  const location = created.headers.get("location");
  if (location === null) {
    throw new Error(`Bunny accepted a TUS upload for ${title} but sent no Location header`);
  }
  const uploadUrl = new URL(location, API_BASE);

  const source = createReadStream(filePath, { highWaterMark: CHUNK_BYTES });
  let offset = 0;

  for await (const chunk of source) {
    const response = await fetch(uploadUrl, {
      method: "PATCH",
      headers: {
        ...auth,
        "Tus-Resumable": TUS_VERSION,
        "Upload-Offset": String(offset),
        "Content-Type": "application/offset+octet-stream",
      },
      body: chunk,
      duplex: "half",
    });

    if (!response.ok) {
      throw new Error(
        `Bunny returned ${response.status} for a TUS chunk of ${basename(filePath)} at offset ${offset}`,
      );
    }

    const reported = Number(response.headers.get("upload-offset"));
    if (!Number.isFinite(reported)) {
      throw new Error(`Bunny sent no Upload-Offset for a TUS chunk of ${basename(filePath)}`);
    }
    offset = reported;
    onProgress(offset);
  }

  if (offset !== size) {
    throw new Error(
      `Bunny accepted ${String(offset)} of ${String(size)} bytes for ${basename(filePath)}`,
    );
  }
}

/** Existing films by slug, so a second run can tell "already uploaded" from "not yet". */
async function existingFilms() {
  const { data, error } = await supabase
    .from("films")
    .select("id,title,slug,video_asset_id,video_status")
    .limit(1000);

  if (error !== null) {
    console.error(`${ansi.red}could not read films:${ansi.reset} ${error.message}`);
    process.exit(1);
  }

  return new Map((data ?? []).map((film) => [film.slug, film]));
}

function report(results) {
  const tally = new Map();
  for (const result of results) {
    tally.set(result.outcome, (tally.get(result.outcome) ?? 0) + 1);
  }

  console.log(`\n${ansi.bold}Summary${ansi.reset}`);
  for (const [outcome, count] of tally) {
    const colour = outcome === "failed" ? ansi.red : outcome === "uploaded" ? ansi.green : ansi.dim;
    console.log(`  ${colour}${String(count).padStart(3)}${ansi.reset}  ${outcome}`);
  }

  const failed = results.filter((result) => result.outcome === "failed");
  if (failed.length > 0) {
    console.log(
      `\n${ansi.yellow}${String(failed.length)} file(s) did not make it.${ansi.reset} ` +
        `Re-run the same command — anything already uploaded is skipped.\n`,
    );
  }
}

/**
 * `0917-the-short-film` → `0917-the-short-film`.
 *
 * The slug is the filename, lowercased, because it is stable across runs and two exports of the
 * same film will not collide by accident. CapCut's own date-prefixed names come through as-is,
 * which is ugly in a URL and trivially renameable in the admin form.
 */
function slugify(name) {
  return name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The human title a row starts with. Refined in the admin form, never used as the key. */
function titleFrom(slug) {
  return slug
    .split("-")
    .filter((word) => word !== "")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatBytes(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

main().catch((cause) => {
  console.error(`${ansi.red}${cause instanceof Error ? cause.stack : cause}${ansi.reset}`);
  process.exit(1);
});
