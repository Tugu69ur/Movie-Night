"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import type { Category, FilmSort, FilmStatus } from "@movienight/types";
import { routes } from "@/lib/routes";

const CONTROL =
  "h-9 rounded-pill bg-surface-raised px-3.5 text-sm text-ink transition-colors hover:bg-surface-hover disabled:opacity-60";

export interface AdminFilterState {
  status: FilmStatus | undefined;
  category: string | undefined;
  q: string;
  sort: FilmSort;
}

/**
 * Status, category and title search for the films table.
 *
 * Every control writes to the URL rather than to local state, for the same reason the viewer's
 * sort does: a filtered table is a place, and a place has to survive a reload, a share and the
 * back button. Changing any filter resets to page 1 — page 3 of "all films" is not page 3 of
 * "drafts only".
 *
 * The search box is debounced and only navigates when the text actually changed, so typing does
 * not push nine entries onto the history stack.
 */
export function AdminFilmFilters({
  categories,
  state,
}: {
  categories: readonly Category[];
  state: AdminFilterState;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(state.q);
  const statusId = useId();
  const categoryId = useId();
  const searchId = useId();

  const go = (next: Partial<AdminFilterState>) => {
    const merged = { ...state, ...next };
    startTransition(() => {
      router.push(
        routes.adminFilms({
          status: merged.status,
          category: merged.category,
          q: merged.q,
          sort: merged.sort,
          page: 1,
        }),
      );
    });
  };

  // The URL is the source of truth: a back-button navigation has to be able to overwrite what
  // was typed here, or the box and the table start disagreeing about what is being shown.
  useEffect(() => {
    setText(state.q);
  }, [state.q]);

  useEffect(() => {
    if (text === state.q) return;
    const timer = setTimeout(() => {
      go({ q: text });
    }, 350);
    return () => {
      clearTimeout(timer);
    };
    // `go` closes over `state` and would re-create this timer on every render if listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, state.q]);

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="flex items-center gap-2.5">
        <label htmlFor={searchId} className="sr-only">
          Search films by title
        </label>
        <input
          id={searchId}
          type="search"
          value={text}
          disabled={pending}
          placeholder="Search titles"
          onChange={(event) => {
            setText(event.target.value);
          }}
          className={`${CONTROL} w-56 placeholder:text-ink-faint`}
        />
      </div>

      <div className="flex items-center gap-2.5">
        <label
          htmlFor={statusId}
          className="text-xs font-medium tracking-wide text-ink-faint uppercase"
        >
          Status
        </label>
        <select
          id={statusId}
          value={state.status ?? ""}
          disabled={pending}
          onChange={(event) => {
            const value = event.target.value;
            go({ status: value === "" ? undefined : (value as FilmStatus) });
          }}
          className={CONTROL}
        >
          <option value="">All</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      <div className="flex items-center gap-2.5">
        <label
          htmlFor={categoryId}
          className="text-xs font-medium tracking-wide text-ink-faint uppercase"
        >
          Category
        </label>
        <select
          id={categoryId}
          value={state.category ?? ""}
          disabled={pending}
          onChange={(event) => {
            const value = event.target.value;
            go({ category: value === "" ? undefined : value });
          }}
          className={CONTROL}
        >
          <option value="">All</option>
          {categories.map((category) => (
            <option key={category.id} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
