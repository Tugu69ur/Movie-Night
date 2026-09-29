import "server-only";

import { NextResponse } from "next/server";
import { authoriseAdminRequest } from "@/lib/admin";
import { getServerVideoProvider } from "@/lib/video.server";

/**
 * `GET /api/video/status?assetId=…` — what the upload form polls while Bunny transcodes.
 *
 * Polling rather than waiting on a webhook because the form is open and the admin is watching it.
 * The webhook is what makes a film become playable *after* the form is gone; this is what makes
 * the label say "Processing" turn into "Ready" while they are still on the page.
 *
 * The provider is asked, not the database. Our row says `processing` because that is what we wrote
 * at upload time, and Bunny is the only party that knows when the encode finished.
 */
export const runtime = "nodejs";

/** Bunny GUIDs are uuids. Anything else is a malformed request, not a lookup that will 404. */
const ASSET_ID = /^[A-Za-z0-9-]{1,64}$/;

export async function GET(request: Request): Promise<NextResponse> {
  const authorised = await authoriseAdminRequest();
  if (!authorised.ok) {
    return NextResponse.json({ error: "Not allowed." }, { status: authorised.status });
  }

  const assetId = new URL(request.url).searchParams.get("assetId") ?? "";
  if (!ASSET_ID.test(assetId)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const asset = await getServerVideoProvider().getAsset(assetId);
    return NextResponse.json(asset);
  } catch (cause) {
    console.error("getAsset failed", cause);
    return NextResponse.json({ error: "The provider could not be reached." }, { status: 502 });
  }
}
