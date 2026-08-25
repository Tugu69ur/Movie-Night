import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { routes } from "@/lib/routes";
import { readNext } from "@/lib/search-params";
import type { RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Create an account",
  description: "An account remembers where you stopped watching.",
  robots: { index: false, follow: false },
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const next = readNext(await searchParams);

  return (
    <>
      <h1 className="font-display text-title font-bold text-balance">Create an account</h1>
      <p className="mt-3 mb-8 text-sm leading-relaxed text-ink-muted">
        Accounts exist for one reason: so Movie Night remembers where you stopped. Nothing is gated
        behind one.
      </p>

      <AuthForm mode="signup" next={next} />

      <p className="mt-8 text-sm text-ink-muted">
        Already have one?{" "}
        <Link href={routes.login(next ?? undefined)} className="font-medium text-accent">
          Sign in
        </Link>
      </p>
    </>
  );
}
