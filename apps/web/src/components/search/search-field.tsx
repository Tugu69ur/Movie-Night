"use client";

import Form from "next/form";
import { useId } from "react";
import { routes } from "@/lib/routes";

/**
 * The header's search entry point.
 *
 * A real `GET` form rather than an input wired to `router.push`: it submits without JavaScript,
 * the browser's own autofill and Enter handling apply, and `next/form` upgrades it to a
 * client-side navigation with prefetch when JS is available. The result lands on `/search?q=`,
 * which is a shareable URL rather than transient component state.
 */
export function SearchField({ defaultValue = "" }: { defaultValue?: string }) {
  const id = useId();

  return (
    <Form
      action={routes.search()}
      className="relative flex min-w-0 flex-1 items-center sm:max-w-56"
    >
      <label htmlFor={id} className="sr-only">
        Search films
      </label>
      <SearchGlyph className="pointer-events-none absolute left-3 h-4 w-4 text-ink-faint" />
      <input
        id={id}
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Search films"
        autoComplete="off"
        className="h-9 w-full min-w-0 rounded-pill bg-surface-raised pr-3.5 pl-9 text-sm text-ink transition-colors outline-none placeholder:text-ink-faint hover:bg-surface-hover focus:bg-surface-hover"
      />
    </Form>
  );
}

export function SearchGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      className={className}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5 14 14" strokeLinecap="round" />
    </svg>
  );
}
