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
      className="relative flex w-full min-w-0 items-center lg:max-w-xl"
    >
      <label htmlFor={id} className="sr-only">
        Кино хайх
      </label>
      <SearchGlyph className="pointer-events-none absolute left-3 h-4 w-4 text-ink-faint" />
      <input
        id={id}
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Кино хайх"
        autoComplete="off"
        className="h-10 w-full min-w-0 rounded-pill border border-white/[0.09] bg-surface/85 pr-4 pl-10 text-sm text-ink transition-colors outline-none placeholder:text-ink-faint hover:border-white/20 hover:bg-surface-raised focus:border-accent/60 focus:bg-surface-raised md:h-11"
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
