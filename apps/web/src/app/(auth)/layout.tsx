import { Container } from "@/components/ui/container";

/** A narrow, centred column. Auth is the one place the catalogue's width works against it. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="flex min-h-[70vh] items-center justify-center py-16">
      <div className="w-full max-w-sm rounded-card border border-border/60 bg-surface/80 p-8 shadow-[0_24px_80px_rgb(0_0_0_/_0.45)] backdrop-blur-md">
        {children}
      </div>
    </Container>
  );
}
