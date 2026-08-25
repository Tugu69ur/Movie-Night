import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  try {
    return await updateSession(request);
  } catch {
    // No Supabase environment configured. The catalogue is anonymous-first, so letting the
    // request through to a page that renders its own error beats a blank 500 from the edge.
    return NextResponse.next({ request });
  }
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image files. Running the refresh on a poster request
     * would rotate the session once per card on a 24-item grid.
     */
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
