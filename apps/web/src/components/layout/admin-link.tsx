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
export function AdminLink({ className }: { className?: string }) {
  const viewer = useViewer();
  const { data: profile } = useProfile(viewer?.id ?? null, { staleTime: 5 * 60_000 });

  if (profile?.role !== "admin") return null;

  return (
    <li className="shrink-0">
      <Link
        href={routes.admin()}
        className={
          className ?? "text-sm font-medium text-ink-muted transition-colors hover:text-ink"
        }
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[18px] w-[18px] text-ink-faint"
          aria-hidden="true"
        >
          <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" />
        </svg>
        Админ
      </Link>
    </li>
  );
}
