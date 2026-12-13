"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import {
  describeError,
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  objectPathFor,
  useUploadImage,
} from "@movienight/api";
import type { Bucket } from "@movienight/types";
import { Button } from "@/components/ui/button";
import { Field } from "./field";

const ACCEPT = IMAGE_MIME_TYPES.join(",");

/**
 * Poster / backdrop upload with a local preview.
 *
 * The file goes browser → Supabase Storage; the form only ever holds the returned *path*, which
 * is what the row stores (docs/PLAN.md §5). Type and size are checked here so a 40 MB TIFF is
 * refused before it crosses the wire, and again by `uploadImage` — the client check is courtesy,
 * the server check is the rule.
 *
 * The progress indicator is indeterminate rather than a percentage: `supabase-js`'s storage
 * upload exposes no progress events, and the alternatives — a raw XHR against the storage REST
 * endpoint, or an `onProgress` callback threaded through `packages/api` — would either bypass the
 * data layer or put a browser-only API into a package that mobile and Node both import
 * (CLAUDE.md rule 4). At a 5 MB ceiling the bar would be finished before it was read.
 */
export function ImageUploadField({
  label,
  bucket,
  kind,
  slug,
  value,
  previewUrl,
  onChange,
  hint,
  blurb = "JPEG, PNG, WebP эсвэл AVIF. 5 MB хүртэл.",
}: {
  label: string;
  bucket: Bucket;
  kind: "films" | "categories";
  slug: string;
  value: string | null;
  previewUrl: string | null;
  onChange: (path: string | null, url: string | null) => void;
  hint?: string;
  blurb?: string;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const upload = useUploadImage();

  const shown = localPreview ?? previewUrl;

  const handle = (file: File | undefined) => {
    if (file === undefined) return;
    setError(undefined);

    if (!IMAGE_MIME_TYPES.some((type) => type === file.type)) {
      setError("JPEG, PNG, WebP эсвэл AVIF зураг сонгоно уу.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError(`Файлын хэмжээ ${(file.size / 1024 / 1024).toFixed(1)} MB байна. Дээд хэмжээ 5 MB.`);
      return;
    }
    if (slug === "") {
      setError("Эхлээд киноны URL хаягийг оруулна уу. Энэ нь байршуулсан файлын нэр болно.");
      return;
    }

    // Shown immediately so the admin sees their choice before the round trip finishes.
    setLocalPreview(URL.createObjectURL(file));

    upload.mutate(
      { bucket, path: objectPathFor(kind, slug, file.name), file },
      {
        onSuccess: (result) => {
          onChange(result.path, result.url);
        },
        onError: (cause) => {
          setLocalPreview(null);
          setError(describeError(cause, "Зураг байршуулж чадсангүй.", "mn"));
        },
      },
    );
  };

  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <div className="flex items-start gap-4">
        <span className="relative block h-32 w-[5.5rem] shrink-0 overflow-hidden rounded-card bg-surface-raised">
          {shown === null ? (
            <span className="flex h-full w-full items-center justify-center text-xs text-ink-faint">
              Зураггүй
            </span>
          ) : (
            // A blob: preview cannot go through the optimiser, and an uploaded poster is already
            // sized for this box, so both render unoptimised rather than branching on the URL.
            <Image src={shown} alt="" fill sizes="88px" unoptimized className="object-cover" />
          )}
          {upload.isPending ? (
            <span className="absolute inset-0 flex items-center justify-center bg-ground/70 text-xs font-semibold text-ink">
              Байршуулж байна…
            </span>
          ) : null}
        </span>

        <div className="space-y-2">
          <input
            id={id}
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            onChange={(event) => {
              handle(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button
            variant="surface"
            size="sm"
            disabled={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {value === null ? "Зураг сонгох" : "Солих"}
          </Button>
          {value === null ? null : (
            <Button
              variant="ghost"
              size="sm"
              disabled={upload.isPending}
              onClick={() => {
                setLocalPreview(null);
                onChange(null, null);
              }}
              className="ml-2"
            >
              Арилгах
            </Button>
          )}
          <p className="max-w-xs text-xs text-ink-faint">{blurb}</p>
        </div>
      </div>
    </Field>
  );
}
