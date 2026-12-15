import { NextResponse, type NextRequest } from "next/server";
import { readAuthMode, readOAuthCallbackParams, readNext } from "@/lib/search-params";
import { routes, safeNext } from "@/lib/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawParams = {
    next: params.get("next") ?? undefined,
    mode: params.get("mode") ?? undefined,
    code: params.get("code") ?? undefined,
    error: params.get("error") ?? undefined,
  };
  const next = safeNext(readNext(rawParams));
  const mode = readAuthMode(rawParams);
  const callback = readOAuthCallbackParams(rawParams);

  if (callback.providerError !== undefined || callback.code === undefined) {
    return redirectToAuthError(request, mode, next);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(callback.code);

  if (error !== null) {
    console.error("OAuth callback code exchange failed", error);
    return redirectToAuthError(request, mode, next);
  }

  return NextResponse.redirect(new URL(next, request.url));
}

function redirectToAuthError(
  request: NextRequest,
  mode: "login" | "signup",
  next: ReturnType<typeof safeNext>,
) {
  const destination = mode === "signup" ? routes.signup(next) : routes.login(next);
  const url = new URL(destination, request.url);
  url.searchParams.set("authError", "oauth_failed");
  return NextResponse.redirect(url);
}
