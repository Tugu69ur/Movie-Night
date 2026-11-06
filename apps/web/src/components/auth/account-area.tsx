"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useViewer } from "@/components/providers";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import { routes } from "@/lib/routes";
import { describeError } from "@movienight/api";
import { viewerLabel } from "@movienight/format";

/**
 * The header's account controls.
 *
 * A Client Component, unlike the rest of the header, because signing in is a client-side
 * navigation and Next reuses the root layout across those — a server-rendered account area
 * would still be offering "Sign up" to somebody who had just signed in. It reads the same
 * context the server seeded, so there is no signed-out flash on first paint.
 */
export function AccountArea() {
  const viewer = useViewer();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (viewer === null) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href={routes.login()}
          className="hidden text-sm font-medium text-ink-muted transition-colors hover:text-ink sm:inline"
        >
          Sign in
        </Link>
        <Link href={routes.signup()} className={buttonClasses("accent", "sm")}>
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Link
        href={routes.favorites()}
        className="text-sm font-medium text-ink-muted transition-colors hover:text-ink"
      >
        Favourites
      </Link>
      <span className="hidden text-sm text-ink-muted sm:inline">
        <span className="sr-only">Signed in as </span>
        {viewerLabel(viewer.email)}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(undefined);
          // `router.refresh()` is the important half: the page was server-rendered as the
          // previous session, and clearing the cookie alone leaves all of it on screen.
          //
          // `.catch` is not optional here. Without it a failed sign-out was an unhandled rejection,
          // `.finally` re-enabled the button, and the viewer was told nothing at all while their
          // session stayed live — the button simply appeared to blink. `describeError` keeps the
          // message in the shared vocabulary rather than surfacing the raw `AuthError`.
          void getSupabaseBrowserClient()
            .auth.signOut()
            .then(() => router.refresh())
            .catch((cause) => setError(describeError(cause, "Could not sign you out.")))
            .finally(() => setBusy(false));
        }}
        className="text-sm font-medium text-ink-muted transition-colors hover:text-ink disabled:opacity-60"
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {/* `role="status"` rather than `role="alert"`: this is the result of a deliberate click, so
          it should be announced politely rather than interrupting whatever is being read. */}
      {error !== undefined ? (
        <span role="status" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
