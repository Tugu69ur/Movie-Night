import type { Metadata } from "next";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Холбоо барих",
  description: "8kino үйлчилгээ болон контентын эрхийн талаар холбоо барих.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <Container className="mx-auto max-w-3xl py-12 sm:py-20">
      <section className="space-y-5">
        <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">8kino</p>
        <h1 className="font-display text-4xl font-semibold text-ink">Холбоо барих</h1>
        <p className="text-sm leading-7 text-ink-muted">
          Нэвтрэх, үзэлт, нууцлал эсвэл киноны эрхийн асуудлаар Төгөлдөрт имэйл илгээнэ үү.
        </p>
        <a
          className="inline-flex rounded-pill bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90"
          href="mailto:tugit8833@gmail.com"
        >
          tugit8833@gmail.com
        </a>
      </section>
    </Container>
  );
}
