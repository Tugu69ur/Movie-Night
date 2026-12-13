"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Keep the viewer catalogue in a centered, full-width layout. */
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
  const bare = pathname.startsWith("/admin") || pathname === "/login" || pathname === "/signup";

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      {header}
      {bare ? null : nav}
      <main id="main" className="relative z-[1] flex-1">
        {children}
      </main>
      {footer}
    </div>
  );
}
