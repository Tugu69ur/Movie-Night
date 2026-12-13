"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface ReorderableItem {
  id: string;
  label: string;
}

/**
 * A list whose order the admin controls.
 *
 * Drag-and-drop *and* a pair of move buttons on every row, because a drag handle on its own is
 * not operable by a keyboard, a switch or a screen reader — and reordering is the entire feature
 * here, not a nicety (CLAUDE.md rule 8). The buttons are the real interface; the drag is the
 * shortcut for people who already reach for a mouse.
 *
 * The new order is applied locally first and `onReorder` is told about it afterwards. A list that
 * waits for a round trip before moving the row feels broken at exactly the moment the admin is
 * dragging the next one — so the parent is expected to roll `items` back if the write fails,
 * which the `useEffect` below then adopts.
 */
export function ReorderableList({
  items,
  label,
  onReorder,
  disabled = false,
  renderMeta,
  renderActions,
}: {
  items: readonly ReorderableItem[];
  label: string;
  onReorder: (ids: string[]) => void;
  disabled?: boolean;
  renderMeta?: (id: string) => ReactNode;
  renderActions?: (id: string) => ReactNode;
}) {
  const [order, setOrder] = useState<ReorderableItem[]>([...items]);
  const [dragging, setDragging] = useState<string | null>(null);

  // The parent is authoritative: a rollback after a failed write, or a refetch, arrives here.
  useEffect(() => {
    setOrder([...items]);
  }, [items]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [lifted] = next.splice(from, 1);
    if (lifted === undefined) return;
    next.splice(to, 0, lifted);
    setOrder(next);
    onReorder(next.map((item) => item.id));
  };

  if (order.length === 0) {
    return (
      <p className="rounded-card bg-surface px-5 py-8 text-sm text-ink-faint">Одоогоор жагсаалт хоосон байна.</p>
    );
  }

  return (
    <ol aria-label={label} className="space-y-2">
      {order.map((item, index) => (
        <li
          key={item.id}
          draggable={!disabled}
          onDragStart={() => {
            setDragging(item.id);
          }}
          onDragEnd={() => {
            setDragging(null);
          }}
          onDragOver={(event) => {
            event.preventDefault();
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (dragging === null) return;
            const from = order.findIndex((candidate) => candidate.id === dragging);
            if (from !== -1) move(from, index);
            setDragging(null);
          }}
          className={cn(
            "flex items-center gap-3 rounded-card bg-surface-raised px-4 py-3 transition-colors",
            dragging === item.id && "opacity-50",
            !disabled && "cursor-grab active:cursor-grabbing",
          )}
        >
          <span aria-hidden="true" className="shrink-0 text-ink-faint select-none">
            ⠿
          </span>

          <span className="w-6 shrink-0 text-sm tabular-nums text-ink-faint">{index + 1}</span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{item.label}</span>
            {renderMeta === undefined ? null : (
              <span className="mt-0.5 block truncate text-xs text-ink-faint">
                {renderMeta(item.id)}
              </span>
            )}
          </span>

          {renderActions === undefined ? null : (
            <span className="flex shrink-0 items-center gap-1">{renderActions(item.id)}</span>
          )}

          <span className="flex shrink-0 items-center gap-1">
            <MoveButton
              direction="up"
              label={item.label}
              disabled={disabled || index === 0}
              onClick={() => {
                move(index, index - 1);
              }}
            />
            <MoveButton
              direction="down"
              label={item.label}
              disabled={disabled || index === order.length - 1}
              onClick={() => {
                move(index, index + 1);
              }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The accessible name carries the row, so a list of them is not twenty identical "Move up"s. */
function MoveButton({
  direction,
  label,
  disabled,
  onClick,
}: {
  direction: "up" | "down";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${label} ${direction === "up" ? "дээш зөөх" : "доош зөөх"}`}
      onClick={onClick}
      className="inline-flex size-7 items-center justify-center rounded-pill text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-30"
    >
      <span aria-hidden="true">{direction === "up" ? "↑" : "↓"}</span>
    </button>
  );
}
