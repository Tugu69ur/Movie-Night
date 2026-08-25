"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

/**
 * The viewer route group's error boundary.
 *
 * `error.message` is deliberately not rendered: a failure here is usually an `ApiError` naming a
 * query and a column, which is a debugging aid and not something to show a viewer. It goes to
 * the console, where the browser's own reporting can pick it up.
 */
export default function ViewerError({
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
