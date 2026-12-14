"use client";

import Link from "next/link";
import { AccountArea } from "@/components/auth/account-area";
import { BrandMark } from "@/components/layout/brand-mark";
import { SearchField } from "@/components/search/search-field";
import { Container } from "@/components/ui/container";
import { routes } from "@/lib/routes";

/** Compact brand, search, and account controls above the catalogue navigation. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ground/95 backdrop-blur-2xl">
      <Container className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-2 md:h-[4.5rem] md:grid-cols-[auto_minmax(12rem,1fr)_auto] md:items-center md:gap-8 md:py-0">
        <Link href={routes.home()} className="inline-flex items-center">
          <BrandMark />
        </Link>

        <div className="col-span-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-1">
          <SearchField />
        </div>

        <div className="col-start-2 row-start-1 justify-self-end md:col-start-3">
          <AccountArea />
        </div>
      </Container>
    </header>
  );
}
