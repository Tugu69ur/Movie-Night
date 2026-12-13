"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AdminLink } from "@/components/layout/admin-link";
import { BrandMark } from "@/components/layout/brand-mark";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

/**
 * The viewer's primary navigation.
 *
 * One list, two layouts: a horizontal strip under the header on a phone, and a fixed sidebar
 * once there is room — the streaming-app pattern, where the catalogue is a place you stay
 * rather than a row of links you pass through. It is the only `nav` named "Main", so the admin
 * specs keep a single target.
 */
export function SiteNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className={cn(
        "z-30 border-b border-border/50 bg-ground",
        "lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[15.5rem] lg:flex-col lg:border-r lg:border-b-0 lg:px-3 lg:py-6",
      )}
    >
      <Link href={routes.home()} className="mb-8 hidden px-3 lg:inline-flex">
        <BrandMark />
      </Link>

      <ul className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:py-0">
        <NavItem href={routes.home()} label="Home" active={pathname === "/"}>
          <HomeIcon />
        </NavItem>
        <NavItem
          href={routes.categories()}
          label="Categories"
          active={pathname === "/categories" || pathname.startsWith("/category/")}
        >
          <GridIcon />
        </NavItem>
        <NavItem
          href={routes.favorites()}
          label="Favourites"
          active={pathname === "/favorites"}
        >
          <HeartIcon />
        </NavItem>
        <NavItem href={routes.pricing()} label="Багцууд" active={pathname === "/pricing"}>
          <PlansIcon />
        </NavItem>
        <AdminLink className={navItemClass(false)} />
      </ul>
    </nav>
  );
}

function NavItem({
  href,
  label,
  active,
  children,
}: {
  href: Route;
  label: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <li className="shrink-0">
      <Link href={href} aria-current={active ? "page" : undefined} className={navItemClass(active)}>
        <span className={cn("text-ink-faint", active && "text-accent")} aria-hidden="true">
          {children}
        </span>
        {label}
      </Link>
    </li>
  );
}

export function navItemClass(active: boolean): string {
  return cn(
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors",
    active ? "bg-accent/15 text-ink" : "text-ink-muted hover:bg-surface hover:text-ink",
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px]"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function HomeIcon() {
  return (
    <Icon>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />
    </Icon>
  );
}

function GridIcon() {
  return (
    <Icon>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </Icon>
  );
}

function HeartIcon() {
  return (
    <Icon>
      <path d="M12 20s-7-4.35-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.65-7 9-7 9Z" />
    </Icon>
  );
}

function PlansIcon() {
  return (
    <Icon>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18" />
    </Icon>
  );
}
