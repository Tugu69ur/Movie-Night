"use client";

import { useId, useRef, useState } from "react";
import { describeError } from "@movienight/api";
import type { VideoStatus } from "@movienight/types";
import { Button } from "@/components/ui/button";
import { getVideoProvider } from "@/lib/video";
import { Field } from "./field";

export interface VideoValue {
  assetId: string | null;
  playbackId: string | null;
  status: VideoStatus;
}

/**
 * Attaches a video to a film.
 *
 * The bytes go browser → provider and never touch the Next.js server (CLAUDE.md rule 6): the
 * provider hands back a direct-upload URL, the browser PUTs to it, and only the resulting ids are
 * saved on the row.
 *
 * The stub provider is the one case that cannot do that. Its upload URL is deliberately
 * unroutable — "there is nowhere for the bytes to go, which is the one thing this stub cannot
 * pretend about" — so PUTting to it would fail by design and look like a bug. The stub path
 * therefore records the asset id and polls, and says plainly on screen that nothing was
 * transferred. When Mux lands in Phase 6, `lib/video.ts` returns a different provider and the
 * real branch below is the one that runs, unchanged.
 */
export function VideoUploadField({
  slug,
  value,
  onChange,
}: {
  slug: string;
  value: VideoValue;
  onChange: (next: VideoValue) => void;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const provider = getVideoProvider();
  const isStub = provider.name === "stub";

  const attach = async (file: File) => {
    setError(undefined);
    setBusy(true);
    setProgress(null);

    try {
      const upload = await provider.createDirectUpload({
        reference: slug === "" ? undefined : slug,
        corsOrigin: window.location.origin,
      });

      if (!isStub) {
        await putWithProgress(upload.uploadUrl, file, setProgress);
      }

      onChange({ assetId: upload.assetId, playbackId: null, status: "processing" });

      const asset = await pollUntilSettled(upload.assetId);
      onChange({ assetId: asset.assetId, playbackId: asset.playbackId, status: asset.status });
    } catch (cause) {
      setError(describeError(cause, "The upload failed."));
      onChange({ assetId: null, playbackId: null, status: "errored" });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  /**
   * Polls until the asset is out of `processing`, or gives up.
   *
   * Bounded rather than open-ended: an asset that never settles is a provider problem, and a
   * form that polls forever is how a tab ends up making requests all afternoon.
   */
  const pollUntilSettled = async (assetId: string) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      const asset = await provider.getAsset(assetId);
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
        isStub
          ? "The stub provider accepts no bytes — it records an asset id and reports it ready, and the player falls back to the shared test stream. Real uploads start with Mux in Phase 6."
          : "The file uploads straight to the video provider; it never passes through this server."
      }
    >
      <div className="space-y-2">
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept="video/*"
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

          <VideoStatusLabel busy={busy} progress={progress} value={value} />
        </div>

        {value.assetId === null ? null : (
          <p className="font-mono text-xs break-all text-ink-faint">{value.assetId}</p>
        )}
      </div>
    </Field>
  );
}

function VideoStatusLabel({
  busy,
  progress,
  value,
}: {
  busy: boolean;
  progress: number | null;
  value: VideoValue;
}) {
  if (busy) {
    return (
      <span className="text-sm text-ink-muted">
        {progress === null ? "Processing…" : `Uploading… ${String(Math.round(progress))}%`}
      </span>
    );
  }
  if (value.assetId === null) return <span className="text-sm text-ink-faint">No video</span>;
  if (value.status === "ready") return <span className="text-sm text-ink-muted">Ready</span>;
  if (value.status === "errored") return <span className="text-sm text-danger">Failed</span>;
  return <span className="text-sm text-ink-muted">Processing</span>;
}

/** A PUT with upload progress. `fetch` cannot report it, which is the only reason this is XHR. */
function putWithProgress(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress((event.loaded / event.total) * 100);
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
