import { createStubVideoProvider, type VideoProvider } from "@movienight/api";

/**
 * The one module in `apps/web` allowed to name a `VideoProvider` implementation.
 *
 * Everything else — pages, the player, the Phase 4 upload form — asks for the interface. When
 * `MuxVideoProvider` lands in Phase 6 the swap happens here and nowhere else, which is the only
 * reason the abstraction is worth having.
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
