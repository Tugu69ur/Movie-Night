import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { routes } from "@/lib/routes";
import { readAuthError, readNext } from "@/lib/search-params";
import type { RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Нэвтрэх",
  description: "Нэвтэрч үзэж байсан киногоо үргэлжлүүлэн үзээрэй.",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const next = readNext(params);
  const authError = readAuthError(params);

  return (
    <>
      <h1 className="font-display text-title font-bold text-balance">Тавтай морил</h1>
      <p className="mt-3 mb-8 text-sm leading-relaxed text-ink-muted">
        Үзэж байсан газраасаа үргэлжлүүлэхийн тулд нэвтэрнэ үү. Бүртгэлгүйгээр кино үзэх боломжтой.
      </p>

      <AuthForm mode="login" next={next} authError={authError} />

      <p className="mt-8 text-sm text-ink-muted">
        Бүртгэлгүй юу?{" "}
        <Link href={routes.signup(next ?? undefined)} className="font-medium text-accent">
          Бүртгүүлэх
        </Link>
      </p>
    </>
  );
}
