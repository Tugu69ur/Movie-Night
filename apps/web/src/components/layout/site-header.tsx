import type { Route } from "next";
import Link from "next/link";
import { AccountArea } from "@/components/auth/account-area";
import { SearchField } from "@/components/search/search-field";
import { Container } from "@/components/ui/container";
import { AdminLink } from "./admin-link";
import { routes } from "@/lib/routes";

/**
 * The site chrome. Neutral by design — the accent colour belongs to the play affordance and to
 * focus, and a header that competes with poster art is the fastest way to lose "poster-forward".
 *
 * `AdminLink` is a client component rather than a server check here: signing in is a client-side
 * navigation, and Next reuses this layout across those — a role resolved on the server would stay
 * stale until the next full reload.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-ground/85 backdrop-blur-md">
      <Container className="flex h-16 items-center gap-3 sm:gap-8">
        <Link href={routes.home()} className="flex shrink-0 items-baseline gap-2">
          <span className="font-display text-[1.0625rem] font-bold tracking-tight text-ink">
            Movie Night
          </span>
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-pill bg-accent" />
        </Link>

        <nav aria-label="Main" className="hidden sm:block">
          <ul className="flex items-center gap-6">
            <li>
              <HeaderLink href={routes.home()}>Home</HeaderLink>
            </li>
            <li>
              <HeaderLink href={routes.categories()}>Categories</HeaderLink>
            </li>
            <li>
              <HeaderLink href={routes.pricing()}>Багцууд</HeaderLink>
            </li>
            <AdminLink />
          </ul>
        </nav>

        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-3 sm:gap-5">
          <SearchField />
          <AccountArea />
        </div>
      </Container>
    </header>
  );
}

function HeaderLink({ href, children }: { href: Route; children: string }) {
  return (
    <Link
      href={href}
      className="text-sm font-medium text-ink-muted transition-colors hover:text-ink"
    >
      {children}
    </Link>
  );
}
