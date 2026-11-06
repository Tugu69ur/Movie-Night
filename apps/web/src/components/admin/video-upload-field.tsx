"use client";

import { useId, useRef, useState } from "react";
import { describeError, MAX_VIDEO_BYTES } from "@movienight/api";
import { videoProviderSchema, type VideoStatus } from "@movienight/types";
import { Button } from "@/components/ui/button";
import { Field } from "./field";
import { fetchVideoStatus, requestDirectUpload } from "@/lib/video-api";
import { uploadWithPut, uploadWithTus } from "@/lib/tus-upload";

export interface VideoValue {
  assetId: string | null;
  playbackId: string | null;
  status: VideoStatus;
  /** Which provider produced these ids. Defaults to the row's existing value. */
  provider?: ReturnType<typeof videoProviderSchema.parse>;
}

/**
 * Attaches a video to a film.
 *
 * The bytes go browser → provider and never touch the Next.js server (CLAUDE.md rule 6). The only
 * thing that travels through the server is a *signature* — `/api/video/upload` mints a Bunny TUS
 * grant that expires in a day and carries no standing access, and the browser replays it. That is
 * why this component no longer calls `provider.createDirectUpload` itself: the method needs a
 * credential, and a credential in a Client Component is a credential in a network tab.
 *
 * So the flow is three steps, and the middle one is the file:
 *
 *   ask the route handler where to put it → TUS the bytes to Bunny → poll until it is transcoded
 *
 * The poll is bounded rather than open-ended. A film that never settles is a provider problem, and
 * a form that polls forever is how a tab ends up making requests all afternoon. A film saved as a
 * draft picks its status up later from the webhook, which is the path that works with this tab
 * closed.
 */
export function VideoUploadField({
  slug,
  value,
  provider = "stub",
  onChange,
}: {
  slug: string;
  value: VideoValue;
  provider?: ReturnType<typeof videoProviderSchema.parse>;
  onChange: (next: VideoValue) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [polling, setPolling] = useState(false);
  const [existingAssetId, setExistingAssetId] = useState("");

  const attach = async (file: File) => {
    setError(undefined);
    setBusy(true);
    setProgress(null);

    try {
      if (file.size > MAX_VIDEO_BYTES) {
        throw new Error(
          `That file is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_VIDEO_BYTES)}.`,
        );
      }

      const upload = await requestDirectUpload(slug);

      const send =
        upload.protocol === "tus"
          ? (onProgress: (bytes: number, total: number) => void) =>
              uploadWithTus(upload, file, ({ bytesSent, bytesTotal }) => {
                onProgress(bytesSent, bytesTotal);
              })
          : (onProgress: (bytes: number, total: number) => void) =>
              uploadWithPut(upload, file, ({ bytesSent, bytesTotal }) => {
                onProgress(bytesSent, bytesTotal);
              });

      await send((bytesSent, bytesTotal) => {
        setProgress(bytesTotal === 0 ? 0 : (bytesSent / bytesTotal) * 100);
      });

      // Written before the poll, and not after: the asset id is how a webhook, a later page load
      // and this form all find the same video, and a row saved mid-encode is the normal case. The
      // provider rides along here rather than waiting for the poll, because a film saved while the
      // encode is still running would otherwise be a Bunny asset id on a row claiming `stub` — a
      // film nothing can ever play, and one the webhook has no way to repair.
      onChange({ assetId: upload.assetId, playbackId: null, status: "processing", provider });

      setProgress(null);
      setPolling(true);
      const asset = await pollUntilSettled(upload.assetId);
      onChange({
        assetId: asset.assetId,
        playbackId: asset.playbackId,
        status: asset.status,
        provider,
      });
    } catch (cause) {
      setError(describeError(cause, "The upload failed."));
      onChange({ assetId: null, playbackId: null, status: "errored" });
    } finally {
      setBusy(false);
      setProgress(null);
      setPolling(false);
    }
  };

  /**
   * Bunny videos uploaded in its own dashboard already have a GUID. Looking that GUID up through
   * the authenticated status route lets an admin add it to the catalogue without uploading the
   * same video a second time.
   */
  const attachExisting = async () => {
    const assetId = existingAssetId.trim();
    if (assetId === "") {
      setError("Paste the Bunny video ID first.");
      return;
    }

    setError(undefined);
    setBusy(true);
    try {
      const asset = await fetchVideoStatus(assetId);
      onChange({
        assetId: asset.assetId,
        playbackId: asset.playbackId,
        status: asset.status,
        provider,
      });
      setExistingAssetId("");
    } catch (cause) {
      setError(describeError(cause, "That Bunny video could not be found."));
    } finally {
      setBusy(false);
    }
  };

  /** 40 attempts at 3s is two minutes, which is a generous encode for a short film. */
  const pollUntilSettled = async (assetId: string) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const asset = await fetchVideoStatus(assetId);
      if (asset.status !== "processing") return asset;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    throw new Error("The provider is still processing this video. Save as draft and check back.");
  };

  return (
    <Field
      id={id}
      label="Video"
      error={error}
      hint={
        provider === "stub"
          ? "This deployment has VIDEO_PROVIDER=stub, so uploads are not stored. Set VIDEO_PROVIDER=bunny with a Bunny library to attach real video."
          : "The file uploads straight to the video provider; it never passes through this server. MP4, MOV or WebM, up to 2 GB."
      }
    >
      <div className="space-y-2">
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file !== undefined) void attach(file);
          }}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="surface"
            size="sm"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {value.assetId === null ? "Attach video" : "Replace video"}
          </Button>

          <VideoStatusLabel busy={busy} polling={polling} progress={progress} value={value} />
        </div>

        {provider === "bunny" ? (
          <div className="flex flex-wrap items-end gap-3 rounded-card bg-surface p-3">
            <label className="min-w-64 flex-1 text-sm text-ink-muted">
              <span className="mb-1 block font-medium text-ink">Existing Bunny video ID</span>
              <input
                value={existingAssetId}
                disabled={busy}
                placeholder="Paste the Video ID from Bunny Stream"
                className="w-full rounded-card border border-border bg-ground px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-accent"
                onChange={(event) => {
                  setExistingAssetId(event.target.value);
                }}
              />
            </label>
            <Button
              type="button"
              variant="surface"
              size="sm"
              disabled={busy || existingAssetId.trim() === ""}
              onClick={() => {
                void attachExisting();
              }}
            >
              Use existing video
            </Button>
          </div>
        ) : null}

        {value.assetId === null ? null : (
          <p className="font-mono text-xs break-all text-ink-faint">{value.assetId}</p>
        )}
      </div>
    </Field>
  );
}

function VideoStatusLabel({
  busy,
  polling,
  progress,
  value,
}: {
  busy: boolean;
  polling: boolean;
  progress: number | null;
  value: VideoValue;
}) {
  if (busy && progress !== null) {
    return (
      <span className="text-sm text-ink-muted">Uploading… {String(Math.round(progress))}%</span>
    );
  }
  if (busy) return <span className="text-sm text-ink-muted">Uploading…</span>;
  if (polling) return <span className="text-sm text-ink-muted">Transcoding…</span>;
  if (value.assetId === null) return <span className="text-sm text-ink-faint">No video</span>;
  if (value.status === "ready") return <span className="text-sm text-ink-muted">Ready</span>;
  if (value.status === "errored") return <span className="text-sm text-danger">Failed</span>;
  return <span className="text-sm text-ink-muted">Processing</span>;
}

/** A byte count a person can judge, since the alternative is "2147483648". */
function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}
