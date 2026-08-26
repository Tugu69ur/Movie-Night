import { Link, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import {
  describeError,
  useFilm,
  useIsFavorited,
  useRelatedFilms,
  useToggleFavorite,
  useWatchProgress,
} from "@movienight/api";
import { formatCount, formatRuntime, formatTimecode, metaLine } from "@movienight/format";
import { FilmRail } from "@/components/film-rail";
import { Poster } from "@/components/poster";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { useViewer } from "@/lib/session";
import { playbackUrlFor } from "@/lib/video";

/**
 * Film detail: art, metadata, synopsis, and the way into the player.
 *
 * The play button carries the resume position when there is one, so "Resume from 4:12" is a
 * promise the player screen then keeps — it seeks to exactly that second.
 */
export default function FilmScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const viewer = useViewer();

  const film = useFilm(slug);
  const progress = useWatchProgress(viewer?.id ?? null, film.data?.id ?? "", {
    enabled: viewer !== null && film.data !== undefined,
  });
  const favorited = useIsFavorited(viewer?.id ?? null, film.data?.id ?? "", {
    enabled: viewer !== null && film.data !== undefined,
  });
  const toggleFavorite = useToggleFavorite(viewer?.id ?? "");
  const related = useRelatedFilms(film.data?.id ?? null, 12);

  if (film.isPending) return <LoadingState />;
  if (film.error !== null) {
    return (
      <ErrorState
        error={film.error}
        onRetry={() => {
          void film.refetch();
        }}
      />
    );
  }

  const detail = film.data;
  if (detail === null || detail === undefined) {
    return (
      <View className="bg-ground flex-1 items-center justify-center gap-2 p-6">
        <Text className="text-ink text-lg font-semibold">That film is not here.</Text>
        <Text className="text-ink-muted text-center text-sm">
          It may have been unpublished, or the link may be wrong.
        </Text>
      </View>
    );
  }

  const playable = playbackUrlFor(detail) !== null;
  const resumeAt = progress.data?.position_seconds ?? 0;
  const meta = metaLine([
    detail.release_year,
    formatRuntime(detail.runtime_seconds),
    detail.language,
    `${formatCount(detail.view_count)} views`,
  ]);

  return (
    <>
      <Stack.Screen options={{ title: detail.title }} />
      <ScrollView className="bg-ground flex-1" contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="flex-row gap-4 px-4 pt-20">
          <Poster uri={detail.poster_url} title={detail.title} className="h-52 w-36" />
          <View className="flex-1 gap-2">
            <Text className="text-ink text-2xl font-bold">{detail.title}</Text>
            <Text className="text-ink-faint text-xs leading-5">{meta}</Text>
            {detail.director === null ? null : (
              <Text className="text-ink-muted text-sm">Directed by {detail.director}</Text>
            )}
          </View>
        </View>

        <View className="flex-row items-center gap-3 px-4 pt-6">
          {playable ? (
            <Link href={`/player/${detail.id}`} asChild>
              <Pressable
                accessibilityRole="button"
                className="bg-accent flex-1 items-center rounded-pill px-5 py-3.5 active:opacity-80"
              >
                <Text className="text-accent-ink text-base font-semibold">
                  {resumeAt > 0 ? `Resume from ${formatTimecode(resumeAt)}` : "Play"}
                </Text>
              </Pressable>
            </Link>
          ) : (
            <View className="bg-surface-raised flex-1 items-center rounded-pill px-5 py-3.5">
              <Text className="text-ink-faint text-base font-semibold">Not ready to play yet</Text>
            </View>
          )}

          {viewer === null ? null : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                favorited.data === true ? "Remove from favourites" : "Add to favourites"
              }
              accessibilityState={{ selected: favorited.data === true }}
              disabled={toggleFavorite.isPending}
              onPress={() => {
                // The star flips optimistically inside the hook and rolls itself back on failure;
                // without this the rollback is the only feedback, and it reads as a bug.
                toggleFavorite.mutate(detail.id, {
                  onError: (cause) => {
                    Alert.alert(
                      "Not saved",
                      describeError(cause, `${detail.title} could not be saved.`),
                    );
                  },
                });
              }}
              className="bg-surface-raised rounded-pill px-4 py-3.5 active:opacity-70"
            >
              <Text
                className={
                  favorited.data === true ? "text-accent text-base" : "text-ink-muted text-base"
                }
              >
                {favorited.data === true ? "★" : "☆"}
              </Text>
            </Pressable>
          )}
        </View>

        {detail.synopsis === null ? null : (
          <Text className="text-ink-muted px-4 pt-6 text-base leading-7">{detail.synopsis}</Text>
        )}

        {detail.cast_members.length === 0 ? null : (
          <View className="gap-1 px-4 pt-6">
            <Text className="text-ink-faint text-xs font-semibold uppercase tracking-[2px]">
              Cast
            </Text>
            <Text className="text-ink-muted text-sm leading-6">
              {detail.cast_members.join(", ")}
            </Text>
          </View>
        )}

        {detail.categories.length === 0 ? null : (
          <View className="flex-row flex-wrap gap-2 px-4 pt-6">
            {detail.categories.map((category) => (
              <Link key={category.id} href={`/category/${category.slug}`} asChild>
                <Pressable className="bg-surface-raised rounded-pill px-4 py-2 active:opacity-70">
                  <Text className="text-ink-muted text-sm">{category.name}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        )}

        <FilmRail title="More like this" films={related.data ?? []} />
      </ScrollView>
    </>
  );
}
