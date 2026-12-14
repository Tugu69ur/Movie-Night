import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(): NextResponse {
  const teamId = process.env.APPLE_TEAM_ID;
  if (teamId === undefined || !/^[A-Z0-9]{10}$/.test(teamId)) {
    return NextResponse.json({ error: "Universal Links are not configured." }, { status: 503 });
  }

  return NextResponse.json(
    {
      applinks: {
        apps: [],
        details: [
          {
            appIDs: [`${teamId}.com.movienight.app`],
            components: [{ "/": "/film/*" }, { "/": "/category/*" }],
          },
        ],
      },
    },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
