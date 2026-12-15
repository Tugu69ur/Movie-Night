import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { routes } from "@/lib/routes";
import { readAuthError, readNext } from "@/lib/search-params";
import type { RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: "Бүртгүүлэх",
  description: "Бүртгэлээрээ үзэж байсан киногоо үргэлжлүүлэн үзээрэй.",
  robots: { index: false, follow: false },
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const next = readNext(params);
  const authError = readAuthError(params);

  return (
    <>
      <h1 className="font-display text-title font-bold text-balance">Бүртгэл үүсгэх</h1>
      <p className="mt-3 mb-8 text-sm leading-relaxed text-ink-muted">
        Бүртгэл тань үзэж байсан хэсгийг хадгалж, дуртай кинонуудаа жагсаахад тусална. Кино үзэхэд
        бүртгэл шаардлагагүй.
      </p>

      <AuthForm mode="signup" next={next} authError={authError} />

      <p className="mt-8 text-sm text-ink-muted">
        Бүртгэлтэй юу?{" "}
        <Link href={routes.login(next ?? undefined)} className="font-medium text-accent">
          Нэвтрэх
        </Link>
      </p>
    </>
  );
}
