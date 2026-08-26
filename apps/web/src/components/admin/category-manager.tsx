"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  describeError,
  useCreateCategory,
  useDeleteCategory,
  useReorderCategories,
  useUpdateCategory,
} from "@movienight/api";
import { categoryInputSchema, type Category } from "@movienight/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { routes } from "@/lib/routes";
import { slugify } from "@/lib/slug";
import { Field, TextArea, TextInput } from "./field";
import { ReorderableList } from "./reorderable-list";

/**
 * Categories: create, edit, delete and order.
 *
 * The whole screen is one client component rather than a page per operation. A category is two
 * text fields and a position — routing to a dedicated form for that would cost a navigation to
 * change a word, and the ordering only makes sense next to the list it reorders.
 */
export function CategoryManager({ categories }: { categories: readonly Category[] }) {
  const router = useRouter();
  const toast = useToast();

  const [order, setOrder] = useState<readonly Category[]>(categories);
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const reorder = useReorderCategories();
  const remove = useDeleteCategory();

  useEffect(() => {
    setOrder(categories);
  }, [categories]);

  const byId = new Map(order.map((category) => [category.id, category]));

  // A new category belongs at the end of the list, not at the top: `sort_order` defaults to 0
  // in the schema, and 0 sorts first — so a create without this drops the newcomer above six
  // categories whose order someone deliberately arranged.
  const nextSortOrder =
    order.reduce((highest, category) => Math.max(highest, category.sort_order), 0) + 1;

  const handleReorder = (ids: string[]) => {
    const previous = order;
    // Applied locally first; the list has already moved on screen by the time this runs.
    setOrder(ids.flatMap((id) => (byId.get(id) === undefined ? [] : [byId.get(id) as Category])));

    reorder.mutate(ids, {
      onSuccess: () => {
        router.refresh();
      },
      onError: (cause) => {
        setOrder(previous);
        toast.error(describeError(cause, "The reorder failed."));
      },
    });
  };

  const confirmDelete = () => {
    if (deleting === null) return;
    const target = deleting;
    remove.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.name} deleted.`);
        setDeleting(null);
        router.refresh();
      },
      onError: (cause) => {
        toast.error(describeError(cause, "The delete failed."));
        setDeleting(null);
      },
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-muted">
          Drag a row, or use the arrows, to change the order viewers see. Saved as you go.
        </p>
        <Button
          variant="accent"
          size="md"
          onClick={() => {
            setEditing(null);
            setCreating(true);
          }}
        >
          New category
        </Button>
      </div>

      {creating ? (
        <CategoryForm
          nextSortOrder={nextSortOrder}
          onDone={() => {
            setCreating(false);
            router.refresh();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      ) : null}

      {editing === null ? null : (
        <CategoryForm
          category={editing}
          onDone={() => {
            setEditing(null);
            router.refresh();
          }}
          onCancel={() => {
            setEditing(null);
          }}
        />
      )}

      <ReorderableList
        items={order.map((category) => ({ id: category.id, label: category.name }))}
        label="Categories in display order"
        disabled={reorder.isPending}
        onReorder={handleReorder}
        renderMeta={(id) => {
          const category = byId.get(id);
          if (category === undefined) return null;
          return category.is_active ? category.slug : `${category.slug} · hidden`;
        }}
        renderActions={(id) => {
          const category = byId.get(id);
          if (category === undefined) return null;
          return (
            <>
              <Link
                href={routes.adminCategory(id)}
                className="rounded-pill px-2.5 py-1 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                Films
              </Link>
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditing(category);
                }}
                className="rounded-pill px-2.5 py-1 text-xs font-semibold text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleting(category);
                }}
                className="rounded-pill px-2.5 py-1 text-xs font-semibold text-ink-muted transition-colors hover:bg-danger/10 hover:text-danger"
              >
                Delete
              </button>
            </>
          );
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? "this category"}?`}
        body="Films stay; only their membership of this category goes. This cannot be undone."
        confirmLabel="Delete"
        busy={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => {
          setDeleting(null);
        }}
      />
    </div>
  );
}

/**
 * Create or edit one category.
 *
 * Plain state rather than `react-hook-form`: three fields, one of which is a checkbox. The film
 * form earns the resolver because it has twenty; here it would be ceremony. `categoryInputSchema`
 * still does the validating, so the rules are in the same place either way.
 */
function CategoryForm({
  category,
  nextSortOrder = 0,
  onDone,
  onCancel,
}: {
  category?: Category;
  nextSortOrder?: number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const create = useCreateCategory();
  const update = useUpdateCategory();

  const nameId = useId();
  const slugId = useId();
  const descriptionId = useId();

  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(category !== undefined);
  const [description, setDescription] = useState(category?.description ?? "");
  const [isActive, setIsActive] = useState(category?.is_active ?? true);
  const [error, setError] = useState<string | undefined>(undefined);

  const busy = create.isPending || update.isPending;
  const effectiveSlug = slugTouched ? slug : slugify(name);

  const submit = () => {
    setError(undefined);

    const parsed = categoryInputSchema.safeParse({
      name,
      slug: effectiveSlug,
      description: description.trim() === "" ? null : description,
      artwork_path: category?.artwork_path ?? null,
      sort_order: category?.sort_order ?? nextSortOrder,
      is_active: isActive,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the fields above.");
      return;
    }

    const done = {
      onSuccess: () => {
        toast.success(category === undefined ? `${name} created.` : `${name} saved.`);
        onDone();
      },
      onError: (cause: Error) => {
        toast.error(describeError(cause, "The save failed."));
      },
    };

    if (category === undefined) create.mutate(parsed.data, done);
    else update.mutate({ id: category.id, patch: parsed.data }, done);
  };

  return (
    <div className="space-y-5 rounded-card bg-surface p-5">
      <h2 className="font-display text-section font-semibold">
        {category === undefined ? "New category" : `Edit ${category.name}`}
      </h2>

      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Field id={nameId} label="Name" required>
          <TextInput
            id={nameId}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </Field>

        <Field id={slugId} label="Slug" required hint={`/category/${effectiveSlug}`}>
          <TextInput
            id={slugId}
            value={effectiveSlug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
          />
        </Field>

        <Field id={descriptionId} label="Description" className="sm:col-span-2">
          <TextArea
            id={descriptionId}
            rows={2}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />
        </Field>
      </div>

      <label className="flex items-center gap-2.5 text-sm text-ink-muted">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => {
            setIsActive(event.target.checked);
          }}
          className="size-4 accent-accent"
        />
        Visible to viewers
      </label>

      {error === undefined ? null : <p className="text-xs text-danger">{error}</p>}

      <div className="flex gap-2">
        <Button variant="accent" size="sm" disabled={busy} onClick={submit}>
          {busy ? "Saving…" : "Save"}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
