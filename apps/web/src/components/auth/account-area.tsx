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

/** Header account controls, kept client-side to react immediately to sign-in state changes. */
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
          Нэвтрэх
        </Link>
        <Link href={routes.signup()} className={buttonClasses("accent", "sm")}>
          Бүртгүүлэх
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-sm text-ink-muted sm:inline">
        <span className="sr-only">Нэвтэрсэн хэрэглэгч: </span>
        {viewerLabel(viewer.email, "mn")}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(undefined);
          void getSupabaseBrowserClient()
            .auth.signOut()
            .then(() => router.refresh())
            .catch((cause) => setError(describeError(cause, "Системээс гарч чадсангүй.", "mn")))
            .finally(() => setBusy(false));
        }}
        className="text-sm font-medium text-ink-muted transition-colors hover:text-ink disabled:opacity-60"
      >
        {busy ? "Гарч байна…" : "Гарах"}
      </button>
      {error !== undefined ? (
        <span role="status" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function Field({
  id,
  name,
  type,
  label,
  autoComplete,
  error,
}: {
  id: string;
  name: string;
  type: string;
  label: string;
  autoComplete: string;
  error: string | undefined;
}) {
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-medium text-ink-muted">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        className="h-12 w-full rounded-card border border-border/70 bg-surface-raised px-4 text-sm text-ink outline-none transition-all placeholder:text-ink-faint focus:border-accent/70 focus:ring-2 focus:ring-accent/10 aria-[invalid=true]:border-danger/70"
      />
      {error !== undefined ? (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
