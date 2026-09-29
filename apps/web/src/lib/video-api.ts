import { z } from "zod";
import type { DirectUpload, VideoAsset } from "@movienight/api";
import { videoStatusSchema } from "@movienight/types";

/**
 * The browser's half of the video upload protocol.
 *
 * Every call here crosses to a route handler rather than to a provider, because the provider's
 * credentials are server-side and a browser holding a Bunny account key is a compromised account
 * key (CLAUDE.md rule 5). The handlers exist only to mint a signature; the bytes never come back
 * through them.
 *
 * Responses are parsed with Zod like every other boundary (CLAUDE.md rule 2). A route handler that
 * started returning an error object with a 200 — a real failure mode once a try/catch slips — would
 * otherwise reach `uploadWithTus` as an object with no `uploadUrl` in it and fail four frames later
 * with a message about `Location`.
 */
const ENDPOINTS = {
  upload: "/api/video/upload",
  status: "/api/video/status",
} as const;

/** Mirrors `DirectUpload` on the wire, with `protocol` defaulted the way the server sends it. */
const directUploadSchema = z.object({
  uploadUrl: z.url(),
  assetId: z.string().min(1),
  protocol: z.enum(["put", "tus"]).default("put"),
  headers: z.record(z.string(), z.string()).optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

const videoAssetSchema = z.object({
  assetId: z.string().min(1),
  status: videoStatusSchema,
  playbackId: z.string().nullable(),
  durationSeconds: z.number().nullable(),
});

/** A handler's own error, which is deliberately short and says nothing about the internals. */
class VideoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "VideoApiError";
  }
}

/**
 * Parses a handler response, or turns its failure into a `VideoApiError`.
 *
 * Generic over the schema rather than over a type: an object schema's `z.output` and the resolved
 * `T` of `z.ZodType<T>` are not the same thing in Zod 4, so the explicit form infers the parsed
 * type from the schema itself and cannot drift from it.
 */
async function read<S extends z.ZodType>(response: Response, schema: S): Promise<z.output<S>> {
  if (!response.ok) {
    throw new VideoApiError(await safeMessage(response), response.status);
  }
  return schema.parse(await response.json());
}

/**
 * The server's sentence when there is one, and a neutral fallback when there is not.
 *
 * A 500 from a route handler arrives as Next's HTML error page, and `response.json()` on that
 * throws — which would replace a readable "the upload could not be started" with a parse error.
 */
async function safeMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const message = z.object({ error: z.string() }).safeParse(body);
    return message.success ? message.data.error : "The upload could not be started.";
  } catch {
    return "The upload could not be started.";
  }
}

/** Asks the server for a signed destination for `file`. */
export async function requestDirectUpload(reference: string): Promise<DirectUpload> {
  const response = await fetch(ENDPOINTS.upload, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reference === "" ? {} : { reference }),
  });

  return read(response, directUploadSchema);
}

/** Asks the provider what state an upload is in. Polled while a film is being encoded. */
export async function fetchVideoStatus(assetId: string): Promise<VideoAsset> {
  const response = await fetch(`${ENDPOINTS.status}?assetId=${encodeURIComponent(assetId)}`);
  return read(response, videoAssetSchema);
}

export { VideoApiError };
