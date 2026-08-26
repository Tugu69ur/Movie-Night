"use client";

import { useEffect, useRef } from "react";
import { Button } from "./button";

/**
 * A destructive-action confirmation.
 *
 * Built on the native `<dialog>` opened with `showModal()`, which supplies the focus trap, the
 * Escape handler, the inert background and the `aria-modal` semantics. Every one of those is a
 * thing a hand-rolled overlay gets subtly wrong, and getting them wrong strands a keyboard user
 * behind a dialog they cannot leave.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="max-w-sm rounded-card bg-surface p-0 text-ink backdrop:bg-ground/70 open:block"
    >
      <div className="space-y-4 p-6">
        <h2 className="font-display text-section font-semibold">{title}</h2>
        <p className="text-sm leading-relaxed text-ink-muted">{body}</p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="accent"
            size="sm"
            onClick={onConfirm}
            disabled={busy}
            className="bg-danger text-ink hover:bg-danger/80"
          >
            {busy ? "Working…" : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
