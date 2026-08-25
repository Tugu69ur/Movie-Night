import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { clientEnv } from "@/lib/env";

/**
 * Refreshes the auth session on every request and writes the rotated cookies onto the response.
 *
 * Server Components cannot set cookies, so without this a refresh token rotates in memory and is
 * lost — which shows up as a viewer being silently signed out an hour later. The refreshed
 * response is returned, not a new one, so the `Set-Cookie` headers survive.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const env = clientEnv();
  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Responses that rotate auth cookies must never be cached by a CDN, or one viewer's
        // session token gets handed to the next.
        for (const [key, headerValue] of Object.entries(headers)) {
          response.headers.set(key, headerValue);
        }
      },
    },
  });

  // Touching the user is what triggers the refresh. The result is deliberately unused here:
  // pages read the session themselves, and middleware exists only to persist the rotation.
  await supabase.auth.getUser();

  return response;
}
