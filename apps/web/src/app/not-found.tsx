import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { routes } from "@/lib/routes";

export default function NotFound() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">404</p>
      <h1 className="font-display text-title font-semibold text-balance">There is no film here.</h1>
      <p className="max-w-md text-sm leading-relaxed text-ink-muted">
        The link may be old, or the film may have been unpublished. The catalogue is still where you
        left it.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <Link href={routes.home()} className={buttonClasses("accent", "md")}>
          Back to home
        </Link>
        <Link href={routes.categories()} className={buttonClasses("surface", "md")}>
          Browse categories
        </Link>
      </div>
    </Container>
  );
}
