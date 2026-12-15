import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: { exchangeCodeForSession: vi.fn() },
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: mocks.auth }),
}));

import { GET } from "./route";

describe("OAuth callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exchanges the code and redirects to the safe return path", async () => {
    mocks.auth.exchangeCodeForSession.mockResolvedValue({ error: null });
    const request = new NextRequest(
      "http://localhost:3000/auth/callback?code=oauth-code&next=%2Ffavorites&mode=login",
    );

    const response = await GET(request);

    expect(mocks.auth.exchangeCodeForSession).toHaveBeenCalledWith("oauth-code");
    expect(response.headers.get("location")).toBe("http://localhost:3000/favorites");
  });

  it("returns OAuth failures to the matching auth form", async () => {
    const request = new NextRequest(
      "http://localhost:3000/auth/callback?error=access_denied&next=%2Ffilm%2Fproofreader&mode=signup",
    );

    const response = await GET(request);
    const location = new URL(response.headers.get("location") ?? "http://localhost:3000");

    expect(location.pathname).toBe("/signup");
    expect(location.searchParams.get("next")).toBe("/film/proofreader");
    expect(location.searchParams.get("authError")).toBe("oauth_failed");
    expect(mocks.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("rejects backslash-based external return paths", async () => {
    mocks.auth.exchangeCodeForSession.mockResolvedValue({ error: null });
    const request = new NextRequest(
      "http://localhost:3000/auth/callback?code=oauth-code&next=%2F%5Cevil.example",
    );

    const response = await GET(request);

    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });
});
