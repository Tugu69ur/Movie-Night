"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { filmSortSchema, type FilmSort } from "@movienight/types";
import { routes } from "@/lib/routes";

/**
 * The four sorts a category page offers, in the order the brief names them.
 *
 * `curated` is the join table's `position` and only means anything inside a category — which is
 * exactly where this control lives. `listFilms` rejects it elsewhere.
 */
const SORT_LABELS: ReadonlyArray<{ value: FilmSort; label: string }> = [
  { value: "newest", label: "Шинээр нэмэгдсэн" },
  { value: "title_asc", label: "Нэрээр А–Я" },
  { value: "most_viewed", label: "Их үзсэн" },
  { value: "curated", label: "Тохируулсан дараалал" },
];

/**
 * Changing the sort navigates rather than refetching in place: the sort is part of the URL, so
 * a viewer can share or bookmark it and the back button undoes it.
 *
 * The page resets to 1, because page 4 of "newest" has nothing to do with page 4 of "title A–Z".
 */
export function SortSelect({ slug, value }: { slug: string; value: FilmSort }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const id = useId();

  return (
    <div className="flex items-center gap-2.5">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-ink-faint uppercase">
        Эрэмбэлэх
      </label>
      <select
        id={id}
        value={value}
        disabled={pending}
        onChange={(event) => {
          const next = filmSortSchema.parse(event.target.value);
          startTransition(() => router.push(routes.category(slug, { sort: next, page: 1 })));
        }}
        className="h-9 rounded-pill bg-surface-raised px-3.5 text-sm text-ink transition-colors hover:bg-surface-hover disabled:opacity-60"
      >
        {SORT_LABELS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export { SORT_LABELS };
