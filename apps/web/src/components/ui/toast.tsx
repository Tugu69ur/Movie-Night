"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ToastTone = "success" | "error";

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Whatever just happened, said out loud.
 *
 * Throws when used outside the provider rather than returning a no-op: a save that silently
 * reports nothing is indistinguishable from a save that did not run, and finding that out at
 * runtime beats shipping it.
 */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (api === null) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}

let nextId = 0;

/**
 * The toast region.
 *
 * `role="status"` with `aria-live="polite"` so a screen reader hears "Saved" without having the
 * current sentence interrupted — an admin saving a form is not in an emergency. Errors stay put
 * until dismissed; successes clear themselves, because nobody needs to acknowledge good news.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId++;
      setToasts((current) => [...current, { id, tone, message }]);
      if (tone === "success") {
        setTimeout(() => {
          dismiss(id);
        }, 4000);
      }
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message: string) => {
        push("success", message);
      },
      error: (message: string) => {
        push("error", message);
      },
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex max-w-md items-start gap-3 rounded-card px-4 py-3 text-sm shadow-lg",
              toast.tone === "success"
                ? "bg-surface-raised text-ink"
                : "bg-surface-raised text-danger",
            )}
          >
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => {
                dismiss(toast.id);
              }}
              className="shrink-0 font-semibold text-ink-faint transition-colors hover:text-ink"
            >
              <span aria-hidden="true">×</span>
              <span className="sr-only">Dismiss</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
