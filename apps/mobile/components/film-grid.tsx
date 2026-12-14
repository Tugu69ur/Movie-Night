import { FlashList } from "@shopify/flash-list";
import { RefreshControl, View } from "react-native";
import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "./film-card";
import { EmptyState } from "./screen-state";
import type { ReactElement } from "react";

/**
 * The two-column grid used by category detail, search results and favorites.
 *
 * `numColumns={2}` on FlashList rather than a wrapping flex row: the list stays virtualised,
 * which a wrapped row is not, and the same grid renders 12 films or 400 without changing shape.
 */
export function FilmGrid({
  films,
  header,
  onEndReached,
  refreshing,
  onRefresh,
  emptyTitle = "Nothing here yet.",
  emptyBody,
  footer,
}: {
  films: readonly FilmSummary[];
  header?: ReactElement;
  onEndReached?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  emptyTitle?: string;
  emptyBody?: string;
  footer?: ReactElement;
}) {
  return (
    <FlashList
      data={films}
      numColumns={2}
      keyExtractor={(film) => film.id}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={<EmptyState title={emptyTitle} body={emptyBody} />}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32 }}
      refreshControl={
        onRefresh === undefined ? undefined : (
          <RefreshControl
            refreshing={refreshing ?? false}
            onRefresh={onRefresh}
            tintColor="#FF4757"
          />
        )
      }
      renderItem={({ item }) => (
        <View className="w-1/2 p-1.5">
          <FilmCard film={item} />
        </View>
      )}
    />
  );
}
