import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerVideoProvider } from "@/lib/video.server";
import { authoriseAdminRequest } from "@/lib/admin";

/**
 * `POST /api/video/upload` — the first of the app's route handlers.
 *
 * Its only job is to be the place a video-provider credential exists. The browser cannot hold the
 * Bunny account key, and a resumable upload needs a signature minted from it, so the browser asks
 * this route for somewhere to put the bytes and this route answers with a signed TUS endpoint. The
 * bytes then go browser → Bunny directly, never touching this server (CLAUDE.md rule 6).
 *
 * Nothing is returned here that the browser did not already have, or could not have derived: an
 * upload URL, a video GUID, and headers that are *signatures*. The access key itself appears in
 * none of them — `test/bunny.test.ts` asserts that, because the failure mode is a key leaking
 * into a network tab and nobody noticing for a month.
 */
export const runtime = "nodejs";

const bodySchema = z.object({
  /** The film's slug, which Bunny shows as the video's title in its own dashboard. */
  reference: z.string().max(200).optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const authorised = await authoriseAdminRequest();
  if (!authorised.ok) {
    return NextResponse.json({ error: "Not allowed." }, { status: authorised.status });
  }

  // A bad body is a 400 before anything is created, so a malformed request cannot leave an empty
  // video object sitting in the Bunny dashboard.
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const upload = await getServerVideoProvider().createDirectUpload({
      ...(parsed.data.reference === undefined ? {} : { reference: parsed.data.reference }),
    });

    return NextResponse.json(upload);
  } catch (cause) {
    // Deliberately opaque. The underlying message names a Bunny endpoint and can carry a key in a
    // query string; it belongs in the server log, not in a response body.
    console.error("createDirectUpload failed", cause);
    return NextResponse.json({ error: "The upload could not be started." }, { status: 502 });
  }
}

/** A body that is not JSON at all is a 400, not a crash. */
async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
