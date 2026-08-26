"use client";

import Link from "next/link";
import { useProfile } from "@movienight/api";
import { useViewer } from "@/components/providers";
import { routes } from "@/lib/routes";

/**
 * The "Admin" entry in the main nav, for admins.
 *
 * A client component for the same reason the account area is one: signing in is a client-side
 * navigation, Next reuses shared layouts across those, and a server-rendered header would keep
 * saying "signed out" until the next full reload. Reading the role through `useViewer()` plus a
 * cached profile query is what makes the link appear the moment the session does.
 *
 * Its absence protects nothing. `requireAdmin()` runs on the server for every `/admin` route and
 * redirects a viewer who types the URL — this only decides whether the door is *signposted*.
 */
export function AdminLink() {
  const viewer = useViewer();
  const { data: profile } = useProfile(viewer?.id ?? null, { staleTime: 5 * 60_000 });

  if (profile?.role !== "admin") return null;

  return (
    <li>
      <Link
        href={routes.admin()}
        className="text-sm font-medium text-ink-muted transition-colors hover:text-ink"
      >
        Admin
      </Link>
    </li>
  );
}
