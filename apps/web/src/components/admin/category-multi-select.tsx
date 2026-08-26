"use client";

import type { Category } from "@movienight/types";
import { cn } from "@/lib/cn";

/**
 * Which categories a film belongs to.
 *
 * A `fieldset` of real checkboxes rather than a custom multi-select widget: six to a dozen
 * options fit on screen, and a native checkbox is already keyboard-operable, already announced
 * with its state, and already understood by every assistive technology — none of which a div
 * with `role="option"` gets for free.
 *
 * Order is preserved as clicked, because `setFilmCategories` turns the array into
 * `film_categories.position` and the first category chosen is the one an admin means first.
 */
export function CategoryMultiSelect({
  categories,
  value,
  onChange,
  error,
}: {
  categories: readonly Category[];
  value: readonly string[];
  onChange: (next: string[]) => void;
  error?: string;
}) {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((current) => current !== id) : [...value, id]);
  };

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold tracking-wide text-ink-faint uppercase">
        Categories
      </legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {categories.map((category) => {
          const checked = value.includes(category.id);
          return (
            <label
              key={category.id}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-pill px-3.5 py-1.5 text-sm transition-colors",
                checked
                  ? "bg-accent/15 text-accent"
                  : "bg-surface-raised text-ink-muted hover:bg-surface-hover",
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => {
                  toggle(category.id);
                }}
                className="size-3.5 accent-accent"
              />
              {category.name}
            </label>
          );
        })}
      </div>
      {error !== undefined ? <p className="text-xs text-danger">{error}</p> : null}
    </fieldset>
  );
}
