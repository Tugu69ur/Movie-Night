/**
 * @movienight/api — the typed data layer shared by web and mobile.
 *
 * Runtime-agnostic by construction: it never constructs a Supabase client and never imports
 * `next/*` or `react-native` (CLAUDE.md rule 4, enforced by an eslint `no-restricted-imports`
 * rule). Callers pass their own configured client to `createApiClient`, or hand one to
 * `MovieNightProvider` and let the hooks find it.
 */
export { createApiClient, type ApiClient } from "./client";
export { MovieNightProvider, useApi, type MovieNightProviderProps } from "./context";
export {
  ApiError,
  describeError,
  isApiError,
  isOfflineError,
  type ApiErrorCode,
  type ErrorLocale,
} from "./errors";
export { queryKeys, filmQueryKey } from "./keys";
export {
  publicUrl,
  uploadImage,
  removeImage,
  objectPathFor,
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  type UploadedImage,
} from "./storage";
export { buildTsQuery, searchFilmIds, SEARCH_ID_LIMIT } from "./search";
export type { MovieNightClient } from "./supabase";

export * from "./categories";
export * from "./films";
export * from "./profiles";
export * from "./progress";
export * from "./favorites";
export * from "./views";
export * from "./admin";
export * from "./hooks";

export type {
  CreateUploadInput,
  DirectUpload,
  UploadProtocol,
  VideoAsset,
  VideoProvider,
  WebhookEvent,
} from "./video/provider";
export { createStubVideoProvider, type StubVideoProviderOptions } from "./video/stub";
export {
  createBunnyVideoProvider,
  BUNNY_VIDEO_MIME_TYPES,
  MAX_VIDEO_BYTES,
  type BunnyVideoProviderOptions,
} from "./video/bunny";
