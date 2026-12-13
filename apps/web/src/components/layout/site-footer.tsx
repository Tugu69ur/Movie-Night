import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";
import { Container } from "@/components/ui/container";
import { routes } from "@/lib/routes";

export function SiteFooter() {
  return (
    <footer className="relative z-[1] mt-20 border-t border-border/50 bg-ground">
      <Container className="grid gap-10 py-14 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <BrandMark className="text-xl" />
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink-faint">
            Short films, watched properly. Browse, pick something, press play.
          </p>
        </div>
        <nav aria-label="Footer">
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-ink-muted uppercase">
            Catalogue
          </p>
          <ul className="flex flex-col gap-2.5 text-sm text-ink-faint">
            <li>
              <Link href={routes.home()} className="transition-colors hover:text-ink">
                Home
              </Link>
            </li>
            <li>
              <Link href={routes.categories()} className="transition-colors hover:text-ink">
                Categories
              </Link>
            </li>
            <li>
              <Link href={routes.search()} className="transition-colors hover:text-ink">
                Search
              </Link>
            </li>
            <li>
              <Link href={routes.pricing()} className="transition-colors hover:text-ink">
                Багцууд
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-ink-muted uppercase">
            Account
          </p>
          <ul className="flex flex-col gap-2.5 text-sm text-ink-faint">
            <li>
              <Link href={routes.login()} className="transition-colors hover:text-ink">
                Sign in
              </Link>
            </li>
            <li>
              <Link href={routes.signup()} className="transition-colors hover:text-ink">
                Create an account
              </Link>
            </li>
          </ul>
        </div>
      </Container>
    </footer>
  );
}
