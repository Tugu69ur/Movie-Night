import { createStubVideoProvider, type VideoProvider } from "@movienight/api";

/**
 * The one module in `apps/mobile` allowed to name a `VideoProvider` implementation.
 *
 * The mirror of `apps/web/src/lib/video.ts`, and for the same reason: the player screen asks for
 * a URL, not for a provider. When `MuxVideoProvider` lands in Phase 6 there are exactly two
 * files to change across both apps.
 */
let provider: VideoProvider | null = null;

export function getVideoProvider(): VideoProvider {
  if (provider === null) provider = createStubVideoProvider();
  return provider;
}

/** What the player should load, or `null` when the asset is not playable yet. */
export function playbackUrlFor(film: {
  playback_id: string | null;
  video_status: string;
}): string | null {
  if (film.playback_id === null || film.video_status !== "ready") return null;
  return getVideoProvider().getPlaybackUrl(film.playback_id);
}
