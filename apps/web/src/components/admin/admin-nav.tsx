"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

const LINKS = [
  { href: routes.admin(), label: "Хянах самбар", exact: true },
  { href: routes.adminFilms(), label: "Кино", exact: false },
  { href: routes.adminCategories(), label: "Ангилал", exact: false },
] as const;

/**
 * The admin sub-navigation.
 *
 * A client component only because the active link depends on the current path. `exact` exists
 * because `/admin` is a prefix of every other admin route, so a plain `startsWith` would light
 * up Dashboard on every page in the section.
 */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Админ цэс" className="border-b border-border">
      <ul className="flex gap-1">
        {LINKS.map((link) => {
          const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-11 items-center border-b-2 px-4 text-sm font-semibold transition-colors",
                  active
                    ? "border-accent text-ink"
                    : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
