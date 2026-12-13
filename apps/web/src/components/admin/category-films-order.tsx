"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { describeError, useReorderFilmsInCategory } from "@movienight/api";
import type { FilmSummary } from "@movienight/types";
import { useToast } from "@/components/ui/toast";
import { formatCount, metaLine } from "@movienight/format";
import { ReorderableList } from "./reorderable-list";

/**
 * The curated order of one category.
 *
 * Writes through `reorder_films_in_category`, an RPC that rewrites the whole list in a single
 * transaction. That is not an optimisation: `film_categories.position` deliberately carries no
 * unique constraint, precisely so a wholesale rewrite is possible — under one, swapping two rows
 * fails mid-statement (docs/PLAN.md §5).
 *
 * The move is applied on screen first and rolled back if the write fails, so dragging three rows
 * in a row does not stutter against three round trips.
 */
export function CategoryFilmsOrder({
  categoryId,
  films,
}: {
  categoryId: string;
  films: readonly FilmSummary[];
}) {
  const router = useRouter();
  const toast = useToast();
  const reorder = useReorderFilmsInCategory();

  const [order, setOrder] = useState<readonly FilmSummary[]>(films);

  useEffect(() => {
    setOrder(films);
  }, [films]);

  const byId = new Map(order.map((film) => [film.id, film]));

  const handleReorder = (ids: string[]) => {
    const previous = order;
    setOrder(
      ids.flatMap((id) => {
        const film = byId.get(id);
        return film === undefined ? [] : [film];
      }),
    );

    reorder.mutate(
      { categoryId, filmIds: ids },
      {
        onSuccess: () => {
          router.refresh();
        },
        onError: (cause) => {
          setOrder(previous);
          toast.error(describeError(cause, "Дарааллыг өөрчилж чадсангүй.", "mn"));
        },
      },
    );
  };

  return (
    <ReorderableList
      items={order.map((film) => ({ id: film.id, label: film.title }))}
      label="Тохируулсан дарааллаарх кинонууд"
      disabled={reorder.isPending}
      onReorder={handleReorder}
      renderMeta={(id) => {
        const film = byId.get(id);
        if (film === undefined) return null;
        return metaLine([
          film.release_year,
          `${formatCount(film.view_count, "mn")} үзэлт`,
          film.status === "draft" ? "ноорог" : null,
        ]);
      }}
    />
  );
}
