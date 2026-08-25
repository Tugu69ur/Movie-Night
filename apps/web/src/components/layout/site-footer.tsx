import Link from "next/link";
import { Container } from "@/components/ui/container";
import { routes } from "@/lib/routes";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border/60 py-10">
      <Container className="flex flex-col gap-4 text-sm text-ink-faint sm:flex-row sm:items-center sm:justify-between">
        <p>Movie Night — short films, watched properly.</p>
        <nav aria-label="Footer">
          <ul className="flex items-center gap-6">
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
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
