import type { VideoProvider as VideoProviderName, VideoStatus } from "@movienight/types";

/**
 * The seam between the product and whoever is hosting the video this month.
 *
 * `films.video_provider` records which implementation produced a row's ids, so swapping
 * providers is per-film and incremental rather than a big-bang migration. UI never imports an
 * implementation — it asks for the interface.
 *
 * Video bytes never pass through our servers (CLAUDE.md rule 6): the browser uploads straight to
 * `uploadUrl`, and playback is the provider's HLS manifest.
 */
export interface VideoAsset {
  assetId: string;
  status: VideoStatus;
  playbackId: string | null;
  durationSeconds: number | null;
}

export interface CreateUploadInput {
  /** Where the provider should send the browser back to. Optional: not every provider uses it. */
  corsOrigin?: string;
  /** Free-form reference we can correlate with a film row when the webhook arrives. */
  reference?: string;
}

export interface DirectUpload {
  uploadUrl: string;
  assetId: string;
}

/** A normalised provider webhook. `null` from `verifyWebhook` means "not ours, or not authentic". */
export interface WebhookEvent {
  type: "asset.ready" | "asset.errored" | "upload.cancelled" | "unknown";
  assetId: string | null;
  playbackId: string | null;
  durationSeconds: number | null;
}

export interface VideoProvider {
  readonly name: VideoProviderName;
  createDirectUpload(input: CreateUploadInput): Promise<DirectUpload>;
  getAsset(assetId: string): Promise<VideoAsset>;
  /** The HLS manifest URL. Synchronous: it is a URL template, not a network call. */
  getPlaybackUrl(playbackId: string): string;
  getThumbnailUrl(playbackId: string, atSeconds: number): string;
  verifyWebhook(rawBody: string, headers: Headers): WebhookEvent | null;
  deleteAsset(assetId: string): Promise<void>;
}
