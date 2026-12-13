"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Viewer chrome sits beside a fixed sidebar. Admin and auth stay full-width: a catalogue
 * nav next to the desk, or beside a sign-in card, reads as the wrong product.
 */
export function AppShell({
  header,
  nav,
  footer,
  children,
}: {
  header: ReactNode;
  nav: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const bare =
    pathname.startsWith("/admin") || pathname === "/login" || pathname === "/signup";

  return (
    <div className={cn("flex min-h-screen flex-1 flex-col", !bare && "lg:pl-[15.5rem]")}>
      {header}
      {bare ? null : nav}
      <main id="main" className="relative z-[1] flex-1">
        {children}
      </main>
      {footer}
    </div>
  );
}
