import { useCallback, useEffect, useState } from "react";
import { Stack, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";
import { useCategory, useFilms } from "@movienight/api";
import type { FilmSort, FilmSummary } from "@movienight/types";
import { FilmGrid } from "@/components/film-grid";
import { SortBar } from "@/components/sort-bar";
import { ErrorState, LoadingState } from "@/components/screen-state";

const PAGE_SIZE = 24;

/**
 * One category, as a two-column grid with the web's sort options.
 *
 * Pagination is offset (`page`), the project-wide decision (§8.4). A phone has no page controls
 * to click, so the pages are accumulated into one list as the viewer scrolls.
 *
 * They are held in a map keyed by page number rather than appended to an array: a refetch of
 * page 2 then *replaces* page 2, where an append would show every film on it twice. Changing
 * sort clears the map, because page 4 of "newest" has nothing to do with page 4 of "title A–Z".
 */
export default function CategoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [sort, setSort] = useState<FilmSort>("curated");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState<ReadonlyMap<number, readonly FilmSummary[]>>(new Map());

  const category = useCategory(slug);
  const films = useFilms({ categorySlug: slug, sort, page, pageSize: PAGE_SIZE });

  const data = films.data;
  useEffect(() => {
    if (data === undefined) return;
    setPages((current) => {
      const next = new Map(current);
      next.set(data.page, data.items);
      return next;
    });
  }, [data]);

  const items = [...pages.keys()].sort((a, b) => a - b).flatMap((key) => pages.get(key) ?? []);

  const onEndReached = useCallback(() => {
    if (data !== undefined && data.hasMore && !films.isFetching) setPage(data.page + 1);
  }, [data, films.isFetching]);

  const changeSort = (next: FilmSort) => {
    setSort(next);
    setPage(1);
    setPages(new Map());
  };

  if (category.isPending) return <LoadingState />;
  if (category.error !== null) {
    return (
      <ErrorState
        error={category.error}
        onRetry={() => {
          void category.refetch();
        }}
      />
    );
  }

  const description = category.data?.description ?? null;

  return (
    <>
      <Stack.Screen options={{ title: category.data?.name ?? "Category" }} />
      <View className="bg-ground flex-1">
        <FilmGrid
          films={items}
          onEndReached={onEndReached}
          emptyTitle={films.isPending ? "Loading…" : "No films in this category yet."}
          header={
            <View>
              <Text className="text-ink px-4 pt-2 text-2xl font-bold">
                {category.data?.name ?? ""}
              </Text>
              {description === null ? null : (
                <Text className="text-ink-muted px-4 pt-1 text-sm leading-5">{description}</Text>
              )}
              <SortBar value={sort} onChange={changeSort} />
            </View>
          }
          footer={
            films.isFetching && items.length > 0 ? (
              <Text className="text-ink-faint py-6 text-center text-xs">Loading more…</Text>
            ) : undefined
          }
        />
      </View>
    </>
  );
}
