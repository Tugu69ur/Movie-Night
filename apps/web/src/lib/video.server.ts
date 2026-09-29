import "server-only";

import {
  createBunnyVideoProvider,
  createStubVideoProvider,
  type VideoProvider,
} from "@movienight/api";
import type { VideoProvider as VideoProviderName } from "@movienight/types";
import { serverEnv } from "./env";
import { videoProviderName } from "./video";

/**
 * The credentialed half of the provider seam, and the second of `apps/web`'s two modules allowed
 * to name an implementation.
 *
 * Every method that talks to a video provider's API needs a key, and a key in a Client Component
 * is a key in the browser (CLAUDE.md rule 5). So the split is not "server file versus client file"
 * for tidiness — it is that `createDirectUpload`, `getAsset`, `deleteAsset` and `verifyWebhook`
 * live here and nowhere else, behind a route handler, while `lib/video.ts` keeps only the two URL
 * templates that need nothing.
 */
let cached: VideoProvider | null = null;

/**
 * The provider this deployment uploads through.
 *
 * A deployment that names `bunny` without a key is a misconfiguration, and it fails here with a
 * sentence rather than four lines later inside the provider's own guard.
 */
export function getServerVideoProvider(): VideoProvider {
  if (cached !== null) return cached;

  const env = serverEnv();
  const name = getConfiguredVideoProvider();

  if (name === "bunny" && (env.bunnyApiKey === undefined || env.bunnyLibraryId === undefined)) {
    throw new Error(
      "VIDEO_PROVIDER=bunny needs BUNNY_API_KEY and BUNNY_LIBRARY_ID. Set them in " +
        "apps/web/.env.local, or set VIDEO_PROVIDER=stub to keep using the test stream.",
    );
  }

  cached =
    name === "bunny"
      ? createBunnyVideoProvider({
          accessKey: env.bunnyApiKey,
          readOnlyKey: env.bunnyReadOnlyKey,
          libraryId: env.bunnyLibraryId,
          ...(env.bunnyCdnBaseUrl === undefined ? {} : { cdnBase: env.bunnyCdnBaseUrl }),
        })
      : createStubVideoProvider();

  return cached;
}

/**
 * The configured provider's *name*, without validating the rest of the server environment.
 *
 * A page needs this to label the upload form and to pre-fill a new film's `video_provider`, and
 * `serverEnv()` is too heavy a tool for that: it insists on `SUPABASE_SERVICE_ROLE_KEY`, which a
 * local fixture run does not have. Reading the one variable and falling back to `stub` for
 * anything unrecognised means a misconfigured deployment shows the stub's honest warning instead
 * of taking an admin page down.
 */
export function getConfiguredVideoProvider(): VideoProviderName {
  return videoProviderName(process.env.VIDEO_PROVIDER);
}

/**
 * The webhook signing key, or `null` when the deployment has none.
 *
 * Bunny signs webhooks with the library's read-only key, so a deployment that only uploads and
 * never receives webhooks does not need to set it — and `verifyWebhook` returns `null` for
 * everything without it, which is the right answer: an unverifiable event is not an event.
 */
export function getWebhookSecret(): string | null {
  return serverEnv().bunnyReadOnlyKey ?? null;
}
