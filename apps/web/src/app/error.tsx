"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

/**
 * The root error boundary.
 *
 * This exists because `(viewer)/error.tsx` is a *descendant* boundary and cannot catch an error
 * thrown by an ancestor. `RootLayout` awaits `getViewer()`, which reaches PostgREST and the auth
 * endpoint, and a backend outage throws there — before any page component runs, so the viewer
 * boundary was never entered and the visitor got Next's unstyled default error page instead of
 * something in the site's own voice.
 *
 * `global-error.tsx` is the last resort: it replaces the whole document, `html` and `body`
 * included, which is why it does not render `Container` or the site chrome.
 *
 * An error boundary rather than a `try/catch` in the layout body, deliberately. `layout.tsx`
 * documents why — a catch there would also swallow the dynamic-render signal `cookies()` raises
 * during a build and quietly mark the site static. This file is handled by Next's own runtime and
 * never runs during prerender, so it costs that signal nothing.
 *
 * `error.message` is not rendered. A failure here is usually an `ApiError` naming a query and a
 * column, which belongs in a log rather than on screen.
 */
export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <p className="text-xs font-bold tracking-[0.2em] text-accent uppercase">Something broke</p>
      <h1 className="font-display text-title font-semibold text-balance">
        This page could not be loaded.
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-ink-muted">
        The catalogue did not answer. Trying again usually sorts it; if it does not, the service is
        having a worse day than you are.
      </p>
      <Button variant="accent" onClick={reset} className="mt-2">
        Try again
      </Button>
    </Container>
  );
}
