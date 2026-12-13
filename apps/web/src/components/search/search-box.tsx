"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchGlyph } from "@/components/search/search-field";
import { routes } from "@/lib/routes";

/** Long enough that a fast typist sends one query, short enough to feel live. */
const DEBOUNCE_MS = 250;

/**
 * The search page's input: debounced, and it drives the URL rather than local state.
 *
 * `router.replace` rather than `push` so a search does not leave twenty history entries behind
 * it, and a transition rather than a bare navigation so the previous results stay on screen
 * while the next ones load instead of flashing an empty page between keystrokes.
 *
 * The URL is the single source of truth: server-rendered results, a shareable link and a
 * working back button all fall out of that, and none of them survive keeping the query in state.
 */
export function SearchBox({ query }: { query: string }) {
  const router = useRouter();
  const [value, setValue] = useState(query);
  const [pending, startTransition] = useTransition();
  const id = useId();

  useEffect(() => {
    if (value.trim() === query) return;
    const timer = setTimeout(() => {
      startTransition(() => router.replace(routes.search(value.trim())));
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, query, router]);

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        Киноны нэр, найруулагч, жүжигчин эсвэл товч агуулгаар хайх
      </label>
      <SearchGlyph className="pointer-events-none absolute top-1/2 left-5 h-5 w-5 -translate-y-1/2 text-ink-faint" />
      <input
        id={id}
        type="search"
        name="q"
        value={value}
        autoFocus
        autoComplete="off"
        aria-busy={pending}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Кино хайх"
        className="h-14 w-full rounded-pill border border-border/70 bg-surface pr-5 pl-14 font-display text-lg text-ink placeholder:text-ink-faint focus:border-accent/40"
      />
    </div>
  );
}
