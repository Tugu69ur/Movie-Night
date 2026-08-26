import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { Container } from "@/components/ui/container";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin · Movie Night" },
  // The catalogue is meant to be indexed; the desk behind it is not.
  robots: { index: false, follow: false },
};

/**
 * The admin shell.
 *
 * `requireAdmin()` runs here so that no admin page ever flushes a shell to a viewer, and again
 * in each page — pages need the bound api client it returns, and a guard that only lives in a
 * layout is one `export const dynamic` away from being skipped.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();

  return (
    <Container className="py-10 sm:py-12">
      <AdminNav />
      <div className="mt-8 sm:mt-10">{children}</div>
    </Container>
  );
}
