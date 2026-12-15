import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "./auth-form";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  auth: {
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signInWithOAuth: vi.fn(),
    signInWithOtp: vi.fn(),
    verifyOtp: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("@/lib/supabase/browser", () => ({
  getSupabaseBrowserClient: () => ({ auth: mocks.auth }),
}));

describe("AuthForm alternative sign-in methods", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not send an SMS for an invalid phone number", async () => {
    render(<AuthForm mode="login" next={null} />);

    fireEvent.change(screen.getByLabelText("Утасны дугаар"), {
      target: { value: "99112233" },
    });
    fireEvent.click(screen.getByRole("button", { name: "SMS код авах" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("улсын кодтой");
    expect(mocks.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("sends an OTP, verifies it, and returns to the safe next path", async () => {
    mocks.auth.signInWithOtp.mockResolvedValue({ error: null });
    mocks.auth.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    render(<AuthForm mode="login" next="/favorites" />);

    fireEvent.change(screen.getByLabelText("Утасны дугаар"), {
      target: { value: "+976 9911 2233" },
    });
    fireEvent.click(screen.getByRole("button", { name: "SMS код авах" }));

    const code = await screen.findByLabelText("Баталгаажуулах код");
    expect(mocks.auth.signInWithOtp).toHaveBeenCalledWith({
      phone: "+97699112233",
      options: { shouldCreateUser: true },
    });

    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Баталгаажуулах" }));

    await waitFor(() => {
      expect(mocks.auth.verifyOtp).toHaveBeenCalledWith({
        phone: "+97699112233",
        token: "123456",
        type: "sms",
      });
      expect(mocks.replace).toHaveBeenCalledWith("/favorites");
    });
  });

  it("starts Google OAuth with the callback and return path", async () => {
    mocks.auth.signInWithOAuth.mockResolvedValue({ error: null });
    render(<AuthForm mode="signup" next="/film/proofreader" />);

    fireEvent.click(screen.getByRole("button", { name: "Google" }));

    await waitFor(() => {
      expect(mocks.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: expect.stringContaining(
            "/auth/callback?next=%2Ffilm%2Fproofreader&mode=signup",
          ),
        },
      });
    });
  });
});
