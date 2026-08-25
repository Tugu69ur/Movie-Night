import type {
  CreateUploadInput,
  DirectUpload,
  VideoAsset,
  VideoProvider,
  WebhookEvent,
} from "./provider";

/**
 * The provider that carries the product through Phase 5.
 *
 * It serves a real, public HLS stream so the player is exercised against genuine manifests and
 * segments rather than a placeholder that hides every buffering bug until Mux lands. Uploads are
 * accepted and immediately reported ready — there is nowhere for the bytes to go, which is the
 * one thing this stub cannot pretend about.
 */
const DEFAULT_STREAM = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";

export interface StubVideoProviderOptions {
  /** The manifest every playback id resolves to. Overridable so tests need no network at all. */
  streamUrl?: string;
  thumbnailUrl?: string;
}

export function createStubVideoProvider(options: StubVideoProviderOptions = {}): VideoProvider {
  const streamUrl = options.streamUrl ?? DEFAULT_STREAM;
  const thumbnailUrl = options.thumbnailUrl ?? "https://placehold.co/1280x720/0B0B0F/F0B429.png";

  return {
    name: "stub",

    createDirectUpload(input: CreateUploadInput): Promise<DirectUpload> {
      const assetId = `stub-${input.reference ?? Math.random().toString(36).slice(2, 10)}`;
      // The URL is deliberately unroutable: a caller that actually PUTs to it should fail loudly
      // rather than believe an upload succeeded.
      return Promise.resolve({ uploadUrl: `https://upload.invalid/${assetId}`, assetId });
    },

    getAsset(assetId: string): Promise<VideoAsset> {
      return Promise.resolve({
        assetId,
        status: "ready",
        playbackId: assetId,
        durationSeconds: null,
      });
    },

    getPlaybackUrl(): string {
      return streamUrl;
    },

    getThumbnailUrl(): string {
      return thumbnailUrl;
    },

    verifyWebhook(): WebhookEvent | null {
      // Nothing signs these, so nothing may be trusted from them.
      return null;
    },

    deleteAsset(): Promise<void> {
      return Promise.resolve();
    },
  };
}
