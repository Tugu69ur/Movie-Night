import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useCategories, useContinueWatching, useFeaturedFilms } from "@movienight/api";
import { useQueryClient } from "@tanstack/react-query";
import { CategoryRail } from "@/components/category-rail";
import { FilmRail } from "@/components/film-rail";
import { HeroCarousel } from "@/components/hero-carousel";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { useViewer } from "@/lib/session";

/**
 * Home: featured, continue watching, then a rail per category.
 *
 * A `ScrollView` holds the sections while each rail is its own FlashList. The page is a handful
 * of sections — bounded — and the unbounded thing inside each one is virtualised.
 */
export default function HomeScreen() {
  const viewer = useViewer();
  const queryClient = useQueryClient();

  const featured = useFeaturedFilms(5);
  const categories = useCategories();
  const continueWatching = useContinueWatching(viewer?.id ?? null);

  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void queryClient.invalidateQueries().finally(() => {
      setRefreshing(false);
    });
  }, [queryClient]);

  if (categories.isPending && featured.isPending) return <LoadingState label="Loading films" />;

  if (categories.error !== null) {
    return (
      <ErrorState
        error={categories.error}
        onRetry={() => {
          void categories.refetch();
        }}
      />
    );
  }

  return (
    <ScrollView
      className="bg-ground flex-1"
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#F0B429" />
      }
    >
      <View className="pt-4">
        <HeroCarousel films={featured.data ?? []} />
      </View>

      {continueWatching.data === undefined || continueWatching.data.length === 0 ? null : (
        <FilmRail
          title="Continue watching"
          films={continueWatching.data.map((item) => item.film)}
          progressFor={(film) => {
            const item = continueWatching.data.find((entry) => entry.film.id === film.id);
            if (item === undefined || item.film.runtime_seconds === null) return undefined;
            return item.position_seconds / item.film.runtime_seconds;
          }}
        />
      )}

      {(categories.data ?? []).map((category) => (
        <CategoryRail key={category.id} category={category} />
      ))}

      {(categories.data ?? []).length === 0 ? (
        <Text className="text-ink-muted px-4 pt-10 text-center text-sm">
          Nothing is published yet.
        </Text>
      ) : null}
    </ScrollView>
  );
}
