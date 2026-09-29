import {
  createBunnyVideoProvider,
  createStubVideoProvider,
  type VideoProvider,
} from "@movienight/api";
import { videoProviderSchema, type VideoProvider as VideoProviderName } from "@movienight/types";

/**
 * The mirror of `apps/web/src/lib/video.ts`, and for the same reason.
 *
 * The player screen asks for a URL, not for a provider. Note what is *absent*: there is no
 * credential here and no need for one. Playback is a URL template over a GUID, and Bunny's CDN is
 * public, so a phone derives a manifest URL with nothing secret — which is what keeps a
 * credential out of `expo-secure-store` and out of the app bundle.
 *
 * The provider comes off the film row, so a catalogue can hold stub films and Bunny films at once.
 */
const providers: Partial<Record<VideoProviderName, VideoProvider>> = {};

export function getVideoProvider(name: VideoProviderName = "stub"): VideoProvider {
  const known = providers[name];
  if (known !== undefined) return known;

  const created = name === "bunny" ? createBunnyVideoProvider() : createStubVideoProvider();
  providers[name] = created;
  return created;
}

/** Narrows a raw column to a provider name, so an unmigrated row cannot crash the player. */
export function videoProviderName(value: string | null | undefined): VideoProviderName {
  const parsed = videoProviderSchema.safeParse(value);
  return parsed.success ? parsed.data : "stub";
}

/** What the player should load, or `null` when the asset is not playable yet. */
export function playbackUrlFor(film: {
  playback_id: string | null;
  video_status: string;
  video_provider?: string | null;
}): string | null {
  if (film.playback_id === null || film.video_status !== "ready") return null;
  return getVideoProvider(videoProviderName(film.video_provider)).getPlaybackUrl(film.playback_id);
}
