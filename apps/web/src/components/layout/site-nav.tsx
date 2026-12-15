"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AdminLink } from "@/components/layout/admin-link";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

/** A compact, horizontal catalogue menu that stays usable on narrow screens. */
export function SiteNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Үндсэн цэс" className="border-b border-white/[0.06] bg-ground/80">
      <ul className="mx-auto flex w-full max-w-[88rem] gap-1 overflow-x-auto px-4 py-1.5 sm:px-6 sm:py-2 lg:px-8 2xl:px-10">
        <NavItem href={routes.home()} label="Нүүр" active={pathname === "/"}>
          <HomeIcon />
        </NavItem>
        <NavItem
          href={routes.categories()}
          label="Ангилал"
          active={pathname === "/categories" || pathname.startsWith("/category/")}
        >
          <GridIcon />
        </NavItem>
        <NavItem href={routes.favorites()} label="Хадгалсан" active={pathname === "/favorites"}>
          <HeartIcon />
        </NavItem>
        <NavItem href={routes.pricing()} label="Эрх авах" active={pathname === "/pricing"}>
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
        <span className="text-current" aria-hidden="true">
          {children}
        </span>
        {label}
      </Link>
    </li>
  );
}

export function navItemClass(active: boolean): string {
  return cn(
    "flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-[color,background-color,box-shadow,transform] duration-200 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm",
    active
      ? "bg-accent/10 text-accent shadow-[inset_0_0_0_1px_rgb(230_49_62_/_0.3)]"
      : "text-ink-muted hover:bg-white/[0.05] hover:text-ink",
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
