import { Container } from "@/components/ui/container";

/** A narrow, centred column. Auth is the one place the catalogue's width works against it. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Container className="flex min-h-[70vh] items-center justify-center py-16">
      <div className="w-full max-w-sm">{children}</div>
    </Container>
  );
}
