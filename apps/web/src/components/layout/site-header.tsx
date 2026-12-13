"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountArea } from "@/components/auth/account-area";
import { BrandMark } from "@/components/layout/brand-mark";
import { SearchField } from "@/components/search/search-field";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

/**
 * The top bar. Navigation lives in `SiteNav` — this row is the brand (until the sidebar
 * takes it), the search field, and the account. A solid bar, like a player chrome: the hero
 * starts underneath it rather than showing through it.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const sidebar =
    !pathname.startsWith("/admin") && pathname !== "/login" && pathname !== "/signup";

  return (
    <header className="sticky top-0 z-40 border-b border-border/50 bg-ground/95 backdrop-blur-xl">
      <Container className="grid h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(12rem,36rem)_minmax(0,1fr)] lg:gap-6">
        <div className="justify-self-start">
          <Link href={routes.home()} className={cn("inline-flex", sidebar && "lg:hidden")}>
            <BrandMark />
          </Link>
        </div>

        <SearchField />

        <div className="justify-self-end">
          <AccountArea />
        </div>
      </Container>
    </header>
  );
}
