import {
  createBunnyVideoProvider,
  createStubVideoProvider,
  type VideoProvider,
} from "@movienight/api";
import { videoProviderSchema, type VideoProvider as VideoProviderName } from "@movienight/types";
import { clientEnv } from "./env";

/**
 * One of the two modules in `apps/web` allowed to name a `VideoProvider` implementation. The other
 * is `video.server.ts`, which holds the credentials.
 *
 * Everything else — pages, the player, the admin upload form — asks for the interface. That is the
 * only reason the abstraction is worth having, and it is why the enum is a set of names rather
 * than a single setting.
 *
 * The split is by capability, not by convenience. Playback is a URL template over a GUID, so the
 * browser can derive it with no key at all; uploading is a signed request, so it has to be minted
 * on the server. One instance of each, one job each.
 */
const providers: Partial<Record<VideoProviderName, VideoProvider>> = {};

/** The provider named by a film row. Unknown names fall back to the stub rather than throwing. */
export function getVideoProvider(name: VideoProviderName = "stub"): VideoProvider {
  const known = providers[name];
  if (known !== undefined) return known;

  // Only the CDN hostname, which is public — never a key. Without it the provider falls back to the
  // global `cdn.bunnycdn.net/Assets` layout, and a library served from its own pull zone 403s on
  // every one of those URLs, which reads as a broken video rather than a missing variable.
  let cdnBase: string | undefined;
  try {
    cdnBase = clientEnv().bunnyCdnBaseUrl;
  } catch {
    // A deployment with no Supabase env cannot render anyway; the throw belongs to whoever needed
    // it, and this is only asked for a hostname.
  }

  const created =
    name === "bunny"
      ? createBunnyVideoProvider(cdnBase === undefined ? {} : { cdnBase })
      : createStubVideoProvider();
  providers[name] = created;
  return created;
}

/** Whether a deployment uploads real video, which is what the admin form's copy turns on. */
export function isRealVideoProvider(name: VideoProviderName): boolean {
  return name === "bunny";
}

/** Narrows a raw column to a provider name, so an unmigrated row cannot crash the player. */
export function videoProviderName(value: string | null | undefined): VideoProviderName {
  const parsed = videoProviderSchema.safeParse(value);
  return parsed.success ? parsed.data : "stub";
}

/**
 * What the player should load, or `null` when the asset is not playable yet.
 *
 * The provider comes off the row rather than off the environment, which is what lets a catalogue
 * hold stub films and Bunny films at once — the seeded 14 are stub, and a mixed catalogue is the
 * normal state during a migration rather than a mistake.
 */
export function playbackUrlFor(film: {
  playback_id: string | null;
  video_status: string;
  video_provider?: string | null;
}): string | null {
  if (film.playback_id === null || film.video_status !== "ready") return null;
  return getVideoProvider(videoProviderName(film.video_provider)).getPlaybackUrl(film.playback_id);
}

/** A public still supplied by the video host when no custom poster has been uploaded yet. */
export function thumbnailUrlFor(film: {
  playback_id?: string | null;
  video_status?: string;
  video_provider?: string | null;
}): string | null {
  if (
    film.playback_id === null ||
    film.playback_id === undefined ||
    film.video_status !== "ready"
  ) {
    return null;
  }
  return getVideoProvider(videoProviderName(film.video_provider)).getThumbnailUrl(
    film.playback_id,
    0,
  );
}
