import type { VideoStatus } from "@movienight/types";
import type {
  CreateUploadInput,
  DirectUpload,
  VideoAsset,
  VideoProvider,
  WebhookEvent,
} from "./provider";
import { constantTimeEqual, hmacSha256Hex, sha256Hex } from "./sha256";

/**
 * Bunny Stream — the real provider.
 *
 * Everything the product needs from a video host is here: a resumable direct upload so the bytes
 * never touch the Next.js server (CLAUDE.md rule 6), a status poll, an HLS manifest template, and
 * a signed webhook. What is deliberately absent is any file storage in this app — Bunny transcodes
 * to HLS on ingest and the row keeps two opaque ids.
 *
 * ## Two keys, and why
 *
 * Bunny issues a full account key and a read-only key. The account key creates video objects and
 * signs uploads, so it is a server-only secret. The read-only key is what Bunny signs webhooks
 * with, so it is a server-only secret too — but a different one, and a deployment that only ever
 * reads should be able to run without holding the first.
 *
 * ## Runtime
 *
 * `verifyWebhook` is synchronous by contract, and the digest it needs cannot come from
 * `node:crypto` (Metro bundles this package) or from `crypto.subtle` (async). `./sha256` is a
 * dependency-free stand-in, checked against the RFC vectors in `test/sha256.test.ts`.
 */
const DEFAULT_API_BASE = "https://video.bunnycdn.com";
const TUS_PATH = "/tusupload";

/** Bunny's global Stream CDN, used when a library has no pull zone of its own. */
const DEFAULT_CDN_BASE = "https://cdn.bunnycdn.net/Assets";

/**
 * `VideoModelStatus` from Bunny's API reference. Nine states, of which four are "keep waiting".
 *
 * The mapping is a whitelist rather than a blacklist: a status added to Bunny's enum after this
 * was written must resolve to `processing`, never to `ready`, because a film that is not
 * transcoded has no HLS manifest and the player would fail on a URL Bunny would 404.
 */
const STATUS: Readonly<Record<number, VideoStatus>> = {
  0: "processing", // Created   — the object exists, no bytes yet
  1: "processing", // Uploaded  — bytes are down, encoding has not started
  2: "processing", // Processing — preview and format details
  3: "processing", // Transcoding
  4: "ready", // Finished   — the manifest is live
  5: "errored", // Error      — encoding failed
  6: "errored", // UploadFailed
  7: "processing", // JitSegmenting
  8: "processing", // JitPlaylistsCreated
};

const FINISHED = 4;

/** TUS 1.0.0 is the only protocol version Bunny's endpoint speaks. */
const TUS_VERSION = "1.0.0";

/** Presigned upload grants are valid for a day; the signature is cheap to re-mint. */
const SIGNATURE_TTL_SECONDS = 24 * 60 * 60;

export interface BunnyVideoProviderOptions {
  /**
   * The full account key. Required for `createDirectUpload`, `getAsset` and `deleteAsset`, and
   * therefore required on any deployment that actually uploads. Playback needs no key at all.
   */
  accessKey?: string;
  /** The read-only key, which is Bunny's webhook signing secret. Needed only by `verifyWebhook`. */
  readOnlyKey?: string;
  libraryId?: number;
  /** Override for tests and for regional hosts. */
  apiBase?: string;
  /** Override for a library served from its own pull zone. See `BUNNY_CDN_BASE_URL`. */
  cdnBase?: string;
  /** Injected so the test suite needs no network. Defaults to global `fetch`. */
  fetch?: typeof fetch;
  /** Injected so the test suite is not at the mercy of the wall clock. */
  now?: () => number;
}

/** What Bunny returns for a video object. Only the fields this provider reads are typed. */
interface BunnyVideo {
  guid: string;
  status: number;
  length: number;
}

export function createBunnyVideoProvider(options: BunnyVideoProviderOptions = {}): VideoProvider {
  const apiBase = options.apiBase ?? DEFAULT_API_BASE;
  const cdnBase = options.cdnBase ?? DEFAULT_CDN_BASE;
  const doFetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => Date.now());

  /**
   * A guard rather than an assertion: `lib/video.ts` builds a credential-free instance for the
   * browser, where only the two URL templates are ever called. Throwing at construction would
   * make the same module unusable on both sides of the boundary.
   */
  function credentials(): { accessKey: string; libraryId: number } {
    if (options.accessKey === undefined || options.libraryId === undefined) {
      throw new Error(
        "This Bunny operation needs a server-side access key. Only getPlaybackUrl and " +
          "getThumbnailUrl work without credentials.",
      );
    }
    return { accessKey: options.accessKey, libraryId: options.libraryId };
  }

  async function bunny<T>(path: string, init: { method: string; body?: string }): Promise<T> {
    const { accessKey } = credentials();
    const response = await doFetch(`${apiBase}${path}`, {
      method: init.method,
      ...(init.body === undefined ? {} : { body: init.body }),
      // `Content-Type` is only right when there is a body, and it is not optional. Bunny answers a
      // JSON POST without it with `415 Unsupported Media Type`, which names neither the missing
      // header nor the endpoint. `Accept` alone is the classic way to miss this: it describes what
      // the client wants back, not what the body is.
      headers: {
        Accept: "application/json",
        AccessKey: accessKey,
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
    });

    if (!response.ok) {
      // Bunny's body is the useful part of the failure and it is not ours, so it is summarised
      // rather than parsed — the caller turns this into a viewer-safe sentence.
      throw new Error(`Bunny Stream returned ${String(response.status)} for ${path}.`);
    }

    // DELETE answers 204 with no body, and `json()` on an empty body throws rather than returning
    // null. Returning `undefined` is honest: those callers discard the value anyway.
    if (response.status === 204) return undefined as T;

    return (await response.json()) as T;
  }

  return {
    name: "bunny",

    /**
     * Creates the video object, then signs a resumable upload for it.
     *
     * The order is Bunny's: the TUS endpoint authenticates against a GUID that must already
     * exist, so there is nothing to upload *to* until the object is created. The signature is
     * HMAC-free by design — it is a plain SHA-256 over library, key, expiry and video id, which
     * is why it is minted here and never recomputed on the client.
     */
    async createDirectUpload(input: CreateUploadInput): Promise<DirectUpload> {
      const { accessKey, libraryId } = credentials();
      const title = input.reference ?? "Untitled";

      const video = await bunny<BunnyVideo>(`/library/${String(libraryId)}/videos`, {
        method: "POST",
        body: JSON.stringify({ title }),
      });

      const expiration = Math.floor(now() / 1000) + SIGNATURE_TTL_SECONDS;

      return {
        uploadUrl: `${apiBase}${TUS_PATH}`,
        assetId: video.guid,
        protocol: "tus",
        headers: {
          "Tus-Resumable": TUS_VERSION,
          AuthorizationSignature: sha256Hex(
            `${String(libraryId)}${accessKey}${String(expiration)}${video.guid}`,
          ),
          AuthorizationExpire: String(expiration),
          VideoId: video.guid,
          LibraryId: String(libraryId),
        },
        metadata: { filetype: "video/mp4", title },
      };
    },

    /**
     * Bunny uses one GUID for API identity, playback id and TUS upload, so the asset id and the
     * playback id are the same string. `playbackId` stays null until the encode finishes, which is
     * what stops a half-transcoded film from being marked playable.
     */
    async getAsset(assetId: string): Promise<VideoAsset> {
      const { libraryId } = credentials();
      const video = await bunny<BunnyVideo>(
        `/library/${String(libraryId)}/videos/${encodeURIComponent(assetId)}`,
        { method: "GET" },
      );

      return {
        assetId: video.guid,
        status: STATUS[video.status] ?? "processing",
        playbackId: video.status === FINISHED ? video.guid : null,
        durationSeconds: typeof video.length === "number" ? video.length : null,
      };
    },

    /**
     * A template, not a network call — the interface requires it to be synchronous, and a manifest
     * URL is derivable from a playback id.
     *
     * The file is `playlist.m3u8`. `manifest.m3u8` is what a couple of blog posts and most HLS
     * tooling call a manifest generically, but Bunny names it `playlist.m3u8` in both the global-CDN
     * and pull-zone layouts, and a wrong name here is a 404 that looks like a broken video rather
     * than a typo: `https://{pull_zone}.b-cdn.net/{video_id}/playlist.m3u8`.
     */
    getPlaybackUrl(playbackId: string): string {
      return `${cdnBase}/${encodeURIComponent(playbackId)}/playlist.m3u8`;
    },

    /**
     * `atSeconds` is unused. Bunny's `thumbnail.jpg` is one cover frame per asset; per-timestamp
     * thumbnails are the multi-resolution "seek sprite" endpoint, which is a different product and a
     * URL that a scrub bar on this player does not currently request.
     */
    getThumbnailUrl(playbackId: string): string {
      return `${cdnBase}/${encodeURIComponent(playbackId)}/thumbnail.jpg`;
    },

    /**
     * Verifies Bunny's HMAC-SHA256 over the *raw* body and normalises the payload.
     *
     * Returns `null` for anything that is not an authentic event for a video this app can act on,
     * which is the interface's stated contract ("not ours, or not authentic"). That includes an
     * unknown signature version, so a future Bunny v2 cannot be silently accepted by v1 code.
     */
    verifyWebhook(rawBody: string, headers: Headers): WebhookEvent | null {
      if (options.readOnlyKey === undefined) return null;
      if (headers.get("X-BunnyStream-Signature-Version") !== "v1") return null;
      if (headers.get("X-BunnyStream-Signature-Algorithm") !== "hmac-sha256") return null;

      const provided = headers.get("X-BunnyStream-Signature");
      if (provided === null) return null;
      if (!constantTimeEqual(hmacSha256Hex(options.readOnlyKey, rawBody), provided.toLowerCase())) {
        return null;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        return null;
      }
      if (typeof parsed !== "object" || parsed === null) return null;

      // Bunny wraps the video in a `Video` property, but a library can be configured to post the
      // bare object, and a version skew here should not silently look like an unsigned request.
      const container = parsed as Record<string, unknown>;
      const candidate = container["Video"] ?? container;
      if (typeof candidate !== "object" || candidate === null) return null;

      const video = candidate as Record<string, unknown>;
      const guid = video["guid"];
      const status = video["status"];
      if (typeof guid !== "string" || guid === "") return null;
      if (typeof status !== "number") return null;

      const length = video["length"];
      const mapped = STATUS[status] ?? "processing";

      return {
        type:
          mapped === "ready" ? "asset.ready" : mapped === "errored" ? "asset.errored" : "unknown",
        assetId: guid,
        playbackId: status === FINISHED ? guid : null,
        durationSeconds: typeof length === "number" ? length : null,
      };
    },

    async deleteAsset(assetId: string): Promise<void> {
      const { libraryId } = credentials();
      await bunny(`/library/${String(libraryId)}/videos/${encodeURIComponent(assetId)}`, {
        method: "DELETE",
      });
    },
  };
}

/** Exported so the upload field can reject a file the provider will not accept anyway. */
export const BUNNY_VIDEO_MIME_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

/**
 * Bunny accepts far larger uploads, but a 135MB CapCut export is already a short film at delivery
 * quality and a 4GB file is a mistake rather than a film. Checked before the first byte moves so
 * the admin is told immediately instead of after an hour of uploading.
 */
export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
