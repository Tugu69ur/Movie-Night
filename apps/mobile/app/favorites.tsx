import { Stack } from "expo-router";
import { View } from "react-native";
import { useFavorites } from "@movienight/api";
import { FilmGrid } from "@/components/film-grid";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { useViewer } from "@/lib/session";

/**
 * Everything the viewer has saved.
 *
 * A pushed screen rather than a fifth tab: favourites are a place you go from your profile, not
 * one of the four things the app is for.
 */
export default function FavoritesScreen() {
  const viewer = useViewer();
  const favorites = useFavorites(viewer?.id ?? null, 1, 48);

  if (favorites.isPending && viewer !== null) return <LoadingState label="Loading favourites" />;
  if (favorites.error !== null) {
    return (
      <ErrorState
        error={favorites.error}
        onRetry={() => {
          void favorites.refetch();
        }}
      />
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Favourites" }} />
      <View className="bg-ground flex-1">
        <FilmGrid
          films={(favorites.data?.items ?? []).map((item) => item.film)}
          emptyTitle="Nothing saved yet."
          emptyBody="Tap the star on a film to keep it here."
          refreshing={favorites.isFetching}
          onRefresh={() => {
            void favorites.refetch();
          }}
        />
      </View>
    </>
  );
}
