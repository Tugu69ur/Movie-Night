/**
 * The Bunny provider against a scripted `fetch`.
 *
 * `fetch` is injected rather than intercepted, which is the same reason `StubVideoProviderOptions`
 * lets you override its stream URL: the provider is the unit, and a provider that can only be
 * tested by reaching bunny.net is a provider that gets tested on staging instead. Every assertion
 * here is about what the provider *sends* and how it *maps* what comes back, which is the whole
 * of its responsibility — Bunny's wire format is Bunny's problem, and the vectors below encode the
 * documented `VideoModelStatus` enum so a change on their side fails here rather than in a browser.
 */
import { describe, expect, it } from "vitest";
import { createBunnyVideoProvider } from "../src/video/bunny";
import { hmacSha256Hex, sha256Hex } from "../src/video/sha256";

const ACCESS_KEY = "test-access-key-0000";
const READ_ONLY_KEY = "test-read-only-key-000";
const LIBRARY_ID = 12345;
const GUID = "a1b2c3d4-0000-4000-8000-abcdefabcdef";

interface Call {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: string | undefined;
}

function scriptedFetch(reply: (call: Call) => Response): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const mock = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries((init?.headers ?? {}) as Record<string, string>)) {
      headers[key] = value;
    }
    const call: Call = {
      url: String(input),
      method: init?.method,
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    calls.push(call);
    return reply(call);
  }) as unknown as typeof fetch;

  return { fetch: mock, calls };
}

const json = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });

const providerWith = (fetchImpl: typeof fetch, now = () => 1_700_000_000_000) =>
  createBunnyVideoProvider({
    accessKey: ACCESS_KEY,
    readOnlyKey: READ_ONLY_KEY,
    libraryId: LIBRARY_ID,
    fetch: fetchImpl,
    now,
  });

describe("createBunnyVideoProvider identity and URLs", () => {
  it("is the bunny provider", () => {
    expect(createBunnyVideoProvider().name).toBe("bunny");
  });

  it("builds the HLS playlist from a pull zone, spelled the way Bunny spells it", () => {
    // https://bunny.net/docs/stream/storage-structure — the documented shape is
    // `https://{pull_zone}.b-cdn.net/{video_id}/playlist.m3u8`. Both halves of that are load-bearing:
    // `manifest.m3u8` is a generic name for an HLS manifest that Bunny does not use, and a wrong
    // file name is a 404 on every film rather than an error one film reports.
    const provider = createBunnyVideoProvider({ cdnBase: "https://vz-9ac10aa0-92d.b-cdn.net" });
    expect(provider.getPlaybackUrl(GUID)).toBe(
      `https://vz-9ac10aa0-92d.b-cdn.net/${GUID}/playlist.m3u8`,
    );
  });

  it("builds the playlist from the global CDN when no pull zone is configured", () => {
    expect(createBunnyVideoProvider().getPlaybackUrl(GUID)).toBe(
      `https://cdn.bunnycdn.net/Assets/${GUID}/playlist.m3u8`,
    );
  });

  it("escapes an id that would otherwise change the path", () => {
    expect(createBunnyVideoProvider().getPlaybackUrl("../../admin")).toContain(
      "..%2F..%2Fadmin",
    );
  });

  it("builds a thumbnail from the playback id", () => {
    // The documented name is `thumbnail.jpg`. `thumb.jpg` is a guess that looks plausible.
    const provider = createBunnyVideoProvider({ cdnBase: "https://vz-9ac10aa0-92d.b-cdn.net" });
    expect(provider.getThumbnailUrl(GUID, 30)).toBe(
      `https://vz-9ac10aa0-92d.b-cdn.net/${GUID}/thumbnail.jpg`,
    );
  });

  it("needs no credentials for a URL template", () => {
    // This is the browser's only access to the provider. A construction-time guard on the key
    // would make the same factory unusable in the module that renders the player.
    const provider = createBunnyVideoProvider();
    expect(provider.getPlaybackUrl(GUID)).toContain("playlist.m3u8");
    expect(provider.getThumbnailUrl(GUID, 0)).toContain("thumbnail.jpg");
  });

  it("refuses an operation that needs a key, and says why", async () => {
    const provider = createBunnyVideoProvider();
    await expect(provider.getAsset(GUID)).rejects.toThrow(/access key/);
  });
});

describe("createDirectUpload", () => {
  it("creates the video object first, then hands back a signed tus endpoint", async () => {
    const { fetch, calls } = scriptedFetch(() => json({ guid: GUID, status: 0, length: 0 }));
    const upload = await providerWith(fetch).createDirectUpload({ reference: "the-film" });

    expect(calls[0]?.url).toBe(`https://video.bunnycdn.com/library/${String(LIBRARY_ID)}/videos`);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.headers["AccessKey"]).toBe(ACCESS_KEY);
    expect(JSON.parse(calls[0]?.body ?? "{}")).toEqual({ title: "the-film" });

    expect(upload.assetId).toBe(GUID);
    expect(upload.uploadUrl).toBe("https://video.bunnycdn.com/tusupload");
    expect(upload.protocol).toBe("tus");
  });

  it("signs the upload with the library, key, expiry and video id in that order", async () => {
    const now = () => 1_700_000_000_000;
    const expiration = Math.floor(now() / 1000) + 24 * 60 * 60;
    const { fetch } = scriptedFetch(() => json({ guid: GUID, status: 0, length: 0 }));

    const upload = await providerWith(fetch, now).createDirectUpload({});

    // A bare SHA-256, not an HMAC — that is Bunny's scheme, and getting it wrong fails only at
    // the provider, so it is pinned here.
    expect(upload.headers?.["AuthorizationSignature"]).toBe(
      sha256Hex(`${String(LIBRARY_ID)}${ACCESS_KEY}${String(expiration)}${GUID}`),
    );
    expect(upload.headers?.["AuthorizationExpire"]).toBe(String(expiration));
    expect(upload.headers?.["VideoId"]).toBe(GUID);
    expect(upload.headers?.["LibraryId"]).toBe(String(LIBRARY_ID));
    expect(upload.headers?.["Tus-Resumable"]).toBe("1.0.0");
  });

  it("never puts the access key in anything the browser receives", async () => {
    const { fetch } = scriptedFetch(() => json({ guid: GUID, status: 0, length: 0 }));
    const upload = await providerWith(fetch).createDirectUpload({});

    const serialised = JSON.stringify({ ...upload, headers: upload.headers });
    expect(serialised).not.toContain(ACCESS_KEY);
  });

  it("falls back to a placeholder title when there is no reference", async () => {
    const { fetch, calls } = scriptedFetch(() => json({ guid: GUID, status: 0, length: 0 }));
    await providerWith(fetch).createDirectUpload({});
    expect(JSON.parse(calls[0]?.body ?? "{}")).toEqual({ title: "Untitled" });
  });

  it("surfaces a rejection from the provider as an error naming the status", async () => {
    const { fetch } = scriptedFetch(() => json({ message: "nope" }, 401));
    await expect(providerWith(fetch).createDirectUpload({})).rejects.toThrow(/401/);
  });
});

describe("getAsset status mapping", () => {
  const statusOf = async (status: number) => {
    const { fetch, calls } = scriptedFetch(() => json({ guid: GUID, status, length: 615 }));
    const asset = await providerWith(fetch).getAsset(GUID);
    expect(calls[0]?.url).toBe(
      `https://video.bunnycdn.com/library/${String(LIBRARY_ID)}/videos/${GUID}`,
    );
    expect(calls[0]?.method).toBe("GET");
    return asset;
  };

  it.each([
    [0, "processing"],
    [1, "processing"],
    [2, "processing"],
    [3, "processing"],
    [4, "ready"],
    [5, "errored"],
    [6, "errored"],
    [7, "processing"],
    [8, "processing"],
  ])("maps Bunny status %i to %s", async (bunny, expected) => {
    expect((await statusOf(bunny)).status).toBe(expected);
  });

  it("treats a status it has never seen as still processing, never ready", async () => {
    // A whitelist, not a blacklist: a new Bunny state has no HLS manifest behind it, and marking
    // a film ready is the one mistake that shows up as a broken player rather than a wait.
    expect((await statusOf(99)).status).toBe("processing");
    expect((await statusOf(99)).playbackId).toBeNull();
  });

  it("withholds the playback id until the encode is finished", async () => {
    expect((await statusOf(3)).playbackId).toBeNull();
    expect((await statusOf(4)).playbackId).toBe(GUID);
  });

  it("reports the duration Bunny measured, not the runtime the admin typed", async () => {
    expect((await statusOf(4)).durationSeconds).toBe(615);
  });

  it("survives a payload with no length", async () => {
    const { fetch } = scriptedFetch(() => json({ guid: GUID, status: 4 }));
    expect((await providerWith(fetch).getAsset(GUID)).durationSeconds).toBeNull();
  });
});

describe("verifyWebhook", () => {
  const sign = (body: string, key = READ_ONLY_KEY): Headers =>
    new Headers({
      "X-BunnyStream-Signature-Version": "v1",
      "X-BunnyStream-Signature-Algorithm": "hmac-sha256",
      "X-BunnyStream-Signature": hmacSha256Hex(key, body),
    });

  const body = JSON.stringify({ Event: "video.ready", Video: { guid: GUID, status: 4, length: 615 } });

  it("accepts a correctly signed event", () => {
    expect(providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(body, sign(body))).toEqual(
      { type: "asset.ready", assetId: GUID, playbackId: GUID, durationSeconds: 615 },
    );
  });

  it("accepts a library configured to post the bare video object", () => {
    const bare = JSON.stringify({ guid: GUID, status: 4, length: 90 });
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(bare, sign(bare)),
    ).toMatchObject({ type: "asset.ready", assetId: GUID });
  });

  it("rejects a body that was changed after signing", () => {
    const tampered = body.replace('"status":4', '"status":3');
    expect(providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(tampered, sign(body))).toBeNull();
  });

  it("rejects a signature made with a different key", () => {
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(body, sign(body, "other-key")),
    ).toBeNull();
  });

  it("rejects a signature version it does not implement", () => {
    const headers = sign(body);
    headers.set("X-BunnyStream-Signature-Version", "v2");
    expect(providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(body, headers)).toBeNull();
  });

  it("rejects an algorithm it does not implement", () => {
    const headers = sign(body);
    headers.set("X-BunnyStream-Signature-Algorithm", "hmac-sha512");
    expect(providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(body, headers)).toBeNull();
  });

  it("rejects a request with no signature header", () => {
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(body, new Headers()),
    ).toBeNull();
  });

  it("trusts nothing when no signing key is configured", () => {
    // Better to drop every webhook than to accept every webhook.
    const provider = createBunnyVideoProvider();
    expect(provider.verifyWebhook(body, sign(body))).toBeNull();
  });

  it("rejects a signed body that is not JSON", () => {
    const notJson = "not json at all";
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(notJson, sign(notJson)),
    ).toBeNull();
  });

  it("rejects a signed event with no usable video in it", () => {
    const empty = JSON.stringify({ Event: "video.ready" });
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(empty, sign(empty)),
    ).toBeNull();
  });

  it("normalises a transcoding event to unknown rather than pretending it is ready", () => {
    const processing = JSON.stringify({ Video: { guid: GUID, status: 3, length: 0 } });
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(processing, sign(processing)),
    ).toEqual({ type: "unknown", assetId: GUID, playbackId: null, durationSeconds: 0 });
  });

  it("normalises a failure to asset.errored", () => {
    const failed = JSON.stringify({ Video: { guid: GUID, status: 5 } });
    expect(
      providerWith(scriptedFetch(() => json({})).fetch).verifyWebhook(failed, sign(failed)),
    ).toMatchObject({ type: "asset.errored", playbackId: null });
  });
});

describe("deleteAsset", () => {
  it("deletes the object on the library", async () => {
    const { fetch, calls } = scriptedFetch(() => new Response(null, { status: 204 }));
    await providerWith(fetch).deleteAsset(GUID);

    expect(calls[0]?.method).toBe("DELETE");
    expect(calls[0]?.url).toBe(
      `https://video.bunnycdn.com/library/${String(LIBRARY_ID)}/videos/${GUID}`,
    );
  });

  it("reports a 404 rather than pretending the asset is gone", async () => {
    const { fetch } = scriptedFetch(() => json({ message: "not found" }, 404));
    await expect(providerWith(fetch).deleteAsset(GUID)).rejects.toThrow(/404/);
  });
});
