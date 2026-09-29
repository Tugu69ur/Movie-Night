import "server-only";

import { NextResponse } from "next/server";
import { createApiClient, recordVideoEvent, type WebhookEvent } from "@movienight/api";
import type { VideoStatus } from "@movienight/types";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { getServerVideoProvider } from "@/lib/video.server";

/**
 * `POST /api/video/webhook` — Bunny telling us a video changed state.
 *
 * This is what makes a film playable once nobody is watching the upload form. Polling is a
 * courtesy to the admin who happens to still be on the page; this is the path that works on Monday
 * and matters on Tuesday morning, with a tab closed in between.
 *
 * Two things are deliberate here.
 *
 * The body is read as **text** and never parsed before verification. Bunny signs the exact bytes it
 * sent, so a `request.json()` followed by a re-serialisation changes whitespace and key order and
 * the signature stops matching — which is why most framework examples of this handler are wrong.
 *
 * And an unverified event is not a partially trusted event. `verifyWebhook` returns `null` for
 * anything not correctly signed, and that is a 401 with no further work done.
 */
export const runtime = "nodejs";

/**
 * Webhook types we act on.
 *
 * `WebhookEvent.type` is deliberately provider vocabulary, so translating it into the row's own
 * `video_status` is this handler's job rather than something the provider decides. `upload.cancelled`
 * and `unknown` map to `null`, meaning "no write": the film is still processing as far as the
 * database is concerned, and writing `errored` for a Bunny event we do not recognise would strand a
 * perfectly good upload.
 */
const STATUS: Partial<Record<WebhookEvent["type"], VideoStatus>> = {
  "asset.ready": "ready",
  "asset.errored": "errored",
};

export async function POST(request: Request): Promise<NextResponse> {
  const rawBody = await request.text();

  const event = getServerVideoProvider().verifyWebhook(rawBody, request.headers);
  if (event === null) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const status = STATUS[event.type];
  if (event.assetId === null || status === undefined) {
    return new NextResponse(null, { status: 204 });
  }

  try {
    // The service role, not a session: this caller is bunny.net, and `is_admin()` would refuse it.
    const api = createApiClient(createSupabaseServiceClient());
    const updated = await recordVideoEvent(api.supabase, {
      assetId: event.assetId,
      status,
      playbackId: event.playbackId,
    });

    // Zero rows is not an error and Bunny must not be told it is, or it retries a request that will
    // never succeed. It does mean Bunny is delivering events for videos this app does not own —
    // uploads made through bunny.net's own dashboard, typically — which is worth a line in the log
    // because the alternative reading is "my webhook URL is misconfigured".
    if (updated === 0) {
      console.warn("bunny webhook matched no film", event.type, event.assetId);
    }

    return new NextResponse(null, { status: 204 });
  } catch (cause) {
    // A 500 is the one answer that earns a retry: the write is worth repeating.
    console.error("recordVideoEvent failed", cause);
    return NextResponse.json({ error: "Could not be recorded." }, { status: 500 });
  }
}
