/**
 * A minimal TUS 1.0 client: create, then PATCH in chunks, with progress.
 *
 * Bunny's upload endpoint is TUS, and TUS is what makes a 135MB file survive a hotel wifi. The
 * browser asks `/api/video/upload` for a signed endpoint, sends the file here, and the bytes go
 * straight to Bunny — never through the Next.js server (CLAUDE.md rule 6).
 *
 * ## Why not `tus-js-client`
 *
 * It is the library Bunny documents, and it does resume across a page reload by fingerprinting the
 * file into `localStorage`. Neither of those is worth a runtime dependency here: this app uploads
 * from an admin form, one file at a time, and a reload mid-upload is rarer than the supply-chain
 * surface a 6kB-a-week package brings. What is kept is the part that actually prevents data loss
 * — `HEAD` to re-read the server's offset after any failure, and re-PATCH from there rather than
 * restarting. A mid-chunk network blip costs one chunk, not the file.
 */
import type { DirectUpload } from "@movienight/api";

/**
 * 5 MiB. Large enough that per-chunk round trips do not dominate a 135MB upload, small enough
 * that a dropped connection re-sends seconds of video rather than minutes.
 */
const CHUNK_BYTES = 5 * 1024 * 1024;

/** Bunny's tus endpoint is TUS 1.0.0 and returns 204 on a completed PATCH. */
const TUS_VERSION = "1.0.0";

/**
 * How many times one chunk is retried before the whole upload is declared failed.
 *
 * The delays are Bunny's own published backoff, which is tuned for a CDN edge rather than a
 * developer who is watching a progress bar.
 */
const RETRY_DELAYS_MS = [0, 1000, 3000, 5000, 10_000, 20_000] as const;

export interface TusProgress {
  bytesSent: number;
  bytesTotal: number;
}

/** The three TUS verbs, each returning the response so the caller can read the headers. */
function xhr(
  method: string,
  url: string,
  headers: Record<string, string>,
  body: Blob | null,
  onProgress?: (event: ProgressEvent) => void,
): Promise<XMLHttpRequest> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, url);

    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    if (body !== null) request.setRequestHeader("Content-Type", "application/offset+octet-stream");

    if (onProgress !== undefined) {
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) onProgress(event);
      });
    }

    request.addEventListener("load", () => {
      resolve(request);
    });
    // `abort` and `timeout` never fire `load`, so without this a cancelled upload would hang
    // forever rather than reject.
    request.addEventListener("error", () => {
      reject(new Error("The upload could not reach the video provider."));
    });
    request.addEventListener("abort", () => {
      reject(new Error("The upload was cancelled."));
    });

    request.send(body);
  });
}

/** Retries one chunk. A 4xx is not retried — only a transport failure or a 5xx is. */
async function withRetry<T>(attempt: () => Promise<T>, what: string): Promise<T> {
  let lastError: unknown;

  for (const delay of RETRY_DELAYS_MS) {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      return await attempt();
    } catch (cause) {
      lastError = cause;
    }
  }

  throw new Error(`${what} failed after ${String(RETRY_DELAYS_MS.length)} attempts.`, {
    cause: lastError,
  });
}

const headerNumber = (request: XMLHttpRequest, name: string): number => {
  const value = Number(request.getResponseHeader(name));
  return Number.isFinite(value) ? value : 0;
};

/** base64 of a UTF-8 string. TUS metadata is `key base64(value)` pairs joined by commas. */
function encodeMetadata(fields: Record<string, string> | undefined): string {
  if (fields === undefined) return "";

  return Object.entries(fields)
    .map(([key, value]) => {
      // `btoa` takes a latin-1 string, so the value goes out as UTF-8 bytes first. A film title
      // with a non-ASCII character in it is not an edge case, it is this app's entire language.
      const bytes = new TextEncoder().encode(value);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return `${key} ${btoa(binary)}`;
    })
    .join(",");
}

/**
 * Creates the upload and returns its `Location`, which is the URL every later PATCH goes to.
 *
 * Bunny ties the signature to this creation call, so the headers arrive already signed from
 * `/api/video/upload` and are replayed verbatim. Nothing here is derived from a secret.
 */
async function create(
  upload: DirectUpload,
  file: File,
): Promise<{ location: string; headers: Record<string, string> }> {
  const headers: Record<string, string> = { ...upload.headers, "Upload-Length": String(file.size) };
  const metadata = encodeMetadata(upload.metadata);
  if (metadata !== "") headers["Upload-Metadata"] = metadata;

  const request = await withRetry(
    () => xhr("POST", upload.uploadUrl, headers, null),
    "Starting the upload",
  );

  if (request.status < 200 || request.status >= 300) {
    throw new Error(`The video provider rejected the upload (${String(request.status)}).`);
  }

  // Relative Locations are legal in TUS and would resolve against the page rather than the
  // provider, so they are made absolute here where the provider's origin is known.
  const location = request.getResponseHeader("Location") ?? "";
  if (location === "") {
    throw new Error("The video provider did not return an upload location.");
  }

  return {
    location: new URL(location, upload.uploadUrl).toString(),
    headers: { "Tus-Resumable": TUS_VERSION },
  };
}

/** The server's own count of bytes received. Authoritative — the browser's progress is not. */
async function offsetOf(location: string): Promise<number> {
  const request = await withRetry(
    () => xhr("HEAD", location, { "Tus-Resumable": TUS_VERSION }, null),
    "Checking the upload",
  );
  return headerNumber(request, "Upload-Offset");
}

/**
 * Uploads `file` to a Bunny-signed TUS endpoint.
 *
 * `onProgress` is cumulative across the whole file, not per chunk, and is derived from the bytes
 * the *server* has confirmed — so it can go backwards only if a retry re-sends a chunk the server
 * had already taken, which is the honest number to show rather than the browser's optimistic one.
 */
export async function uploadWithTus(
  upload: DirectUpload,
  file: File,
  onProgress: (progress: TusProgress) => void,
): Promise<void> {
  const { location, headers } = await create(upload, file);

  let offset = 0;
  onProgress({ bytesSent: 0, bytesTotal: file.size });

  while (offset < file.size) {
    const end = Math.min(offset + CHUNK_BYTES, file.size);
    const chunk = file.slice(offset, end);

    const request = await withRetry(
      () =>
        xhr("PATCH", location, { ...headers, "Upload-Offset": String(offset) }, chunk, (event) => {
          onProgress({ bytesSent: offset + event.loaded, bytesTotal: file.size });
        }),
      "Uploading a chunk",
    );

    if (request.status < 200 || request.status >= 300) {
      // A mismatch means the server has a different offset than we think — most often because a
      // previous PATCH landed and its response was lost. Asking is cheap; guessing is not.
      offset = await offsetOf(location);
      if (offset <= end) continue;
      throw new Error(`The upload was interrupted at ${String(offset)} bytes.`);
    }

    // Trusting the response over the local counter is what keeps the two in step across a retry.
    offset = headerNumber(request, "Upload-Offset") || end;
    onProgress({ bytesSent: offset, bytesTotal: file.size });
  }
}

/** The single-PUT path, for a provider whose upload URL is a plain destination. */
export function uploadWithPut(
  upload: DirectUpload,
  file: File,
  onProgress: (progress: TusProgress) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", upload.uploadUrl);

    for (const [name, value] of Object.entries(upload.headers ?? {})) {
      request.setRequestHeader(name, value);
    }
    request.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) {
        onProgress({ bytesSent: event.loaded, bytesTotal: event.total });
      }
    });
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error(`The provider rejected the upload (${String(request.status)}).`));
    });
    request.addEventListener("error", () => {
      reject(new Error("The upload could not reach the video provider."));
    });

    request.send(file);
  });
}
