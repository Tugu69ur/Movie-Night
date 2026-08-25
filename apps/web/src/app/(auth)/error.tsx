"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AuthError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col gap-4 text-center">
      <h1 className="font-display text-title font-semibold text-balance">
        Sign-in is unavailable.
      </h1>
      <p className="text-sm leading-relaxed text-ink-muted">
        The account service did not answer. Browsing and watching still work without an account.
      </p>
      <Button variant="accent" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
