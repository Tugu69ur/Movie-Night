import { BrandMark } from "@/components/layout/brand-mark";
import { Container } from "@/components/ui/container";

/** A calm sign-in layout with a short product introduction beside the form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="grid min-h-[calc(100vh-12rem)] items-center gap-10 py-10 md:grid-cols-[minmax(0,1fr)_minmax(20rem,0.8fr)] md:gap-16 md:py-16">
      <aside className="hidden max-w-xl md:block">
        <BrandMark className="text-2xl" />
        <p className="mt-8 text-sm font-bold tracking-[0.18em] text-accent uppercase">
          Short films. Big feelings.
        </p>
        <h2 className="mt-4 font-display text-[clamp(2.5rem,5vw,4rem)] leading-[1.02] font-extrabold tracking-[-0.04em] text-balance">
          Save your place in every story.
        </h2>
        <p className="mt-5 max-w-md text-base leading-relaxed text-ink-muted">
          Watch without an account. Sign in when you want your favourites and progress to follow
          you.
        </p>
        <div
          aria-hidden="true"
          className="mt-10 h-1 w-24 rounded-pill bg-accent shadow-[0_0_30px_rgb(240_180_41_/_0.45)]"
        />
      </aside>
      <div className="mx-auto w-full max-w-md rounded-card border border-white/[0.08] bg-surface/85 p-6 shadow-[0_28px_90px_rgb(0_0_0_/_0.5)] backdrop-blur-xl sm:p-9">
        {children}
      </div>
    </Container>
  );
}
