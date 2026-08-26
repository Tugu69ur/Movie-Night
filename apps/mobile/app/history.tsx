import { Stack } from "expo-router";
import { View } from "react-native";
import { useWatchHistory } from "@movienight/api";
import { FilmGrid } from "@/components/film-grid";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { useViewer } from "@/lib/session";

/**
 * Everything the viewer has watched, finished films included.
 *
 * Deliberately not the continue-watching rail: that one hides anything finished or barely
 * started, which is exactly what a history is for.
 */
export default function HistoryScreen() {
  const viewer = useViewer();
  const history = useWatchHistory(viewer?.id ?? null, 48);

  if (history.isPending && viewer !== null) return <LoadingState label="Loading history" />;
  if (history.error !== null) {
    return (
      <ErrorState
        error={history.error}
        onRetry={() => {
          void history.refetch();
        }}
      />
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Watch history" }} />
      <View className="bg-ground flex-1">
        <FilmGrid
          films={(history.data ?? []).map((item) => item.film)}
          emptyTitle="Nothing watched yet."
          emptyBody="Films you start show up here, finished or not."
          refreshing={history.isFetching}
          onRefresh={() => {
            void history.refetch();
          }}
        />
      </View>
    </>
  );
}
