import { useEffect, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFilmById, useSaveWatchProgress, useWatchProgress } from "@movienight/api";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { useViewer } from "@/lib/session";
import { playbackUrlFor } from "@/lib/video";

/** How often a playing film writes its position back. Matches the web player. */
const SAVE_EVERY_MS = 10_000;

/**
 * The player screen.
 *
 * `expo-video` behind the same `VideoProvider` indirection the web player uses: this screen asks
 * `playbackUrlFor` for a URL and never names a provider (CLAUDE.md).
 *
 * The native controls do play/pause, seek, volume and fullscreen — already accessible, already
 * localised, and already the gestures a viewer expects. What this component owns is the resume
 * seek, the progress write-back and turning the whole thing off when the screen goes away.
 */
export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const viewer = useViewer();
  const insets = useSafeAreaInsets();

  const film = useFilmById(id);
  const progress = useWatchProgress(viewer?.id ?? null, id, { enabled: viewer !== null });
  const saveProgress = useSaveWatchProgress(viewer?.id ?? "");

  const url = film.data === null || film.data === undefined ? null : playbackUrlFor(film.data);
  const resumeAt = progress.data?.position_seconds ?? 0;

  /**
   * The writer, behind a ref.
   *
   * The interval below must not be re-created when a render changes the mutation object or the
   * film — restarting the timer on every tick is how "save every ten seconds" becomes "save
   * every frame". A ref keeps the effect's dependency list honest *and* short.
   */
  const saveRef = useRef<(positionSeconds: number, completed: boolean) => void>(() => undefined);
  saveRef.current = (positionSeconds, completed) => {
    const known = viewer !== null && film.data !== null && film.data !== undefined;
    if (!known || positionSeconds <= 0) return;
    saveProgress.mutate({ film_id: id, position_seconds: Math.floor(positionSeconds), completed });
  };

  const player = useVideoPlayer(url, (instance) => {
    // Short films, watched deliberately: audio continuing over the home screen is not what
    // anyone meant by leaving.
    instance.staysActiveInBackground = false;
    instance.timeUpdateEventInterval = 1;
    if (resumeAt > 0) instance.currentTime = resumeAt;
    instance.play();
  });

  /**
   * Seek once the resume position arrives.
   *
   * The player is created before `useWatchProgress` has answered, so the setup callback above
   * only catches the case where it was already cached. This is the cold path.
   */
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || resumeAt <= 0 || player === null) return;
    seeded.current = true;
    player.currentTime = resumeAt;
  }, [resumeAt, player]);

  useEffect(() => {
    if (player === null) return;

    const timer = setInterval(() => {
      if (player.playing) saveRef.current(player.currentTime, false);
    }, SAVE_EVERY_MS);

    return () => {
      clearInterval(timer);
      // One last write on the way out, which is the one that actually makes "resume" work: a
      // viewer who leaves eight seconds after the last tick would otherwise lose them.
      const duration = player.duration;
      const position = player.currentTime;
      saveRef.current(position, duration > 0 && position / duration >= 0.95);
      player.pause();
    };
  }, [player]);

  if (film.isPending) return <LoadingState label="Loading film" />;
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

  if (url === null) {
    return (
      <View className="bg-ground flex-1 items-center justify-center gap-3 p-6">
        <Text className="text-ink text-lg font-semibold">This film is not ready to play.</Text>
        <Text className="text-ink-muted text-center text-sm">
          The video is still processing. Try again shortly.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.back();
          }}
          className="bg-surface-raised mt-2 rounded-pill px-5 py-3"
        >
          <Text className="text-ink text-sm font-semibold">Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      <VideoView
        player={player}
        style={{ flex: 1 }}
        contentFit="contain"
        // Fullscreen locks to landscape, which is the phase brief's "fullscreen + landscape
        // lock" — and it is the only lock worth having: forcing the whole screen sideways for a
        // portrait short film would be worse than leaving it alone.
        fullscreenOptions={{ enable: true, orientation: "landscape", autoExitOnRotate: true }}
        allowsPictureInPicture={false}
        accessibilityLabel={`${film.data?.title ?? "Film"} player`}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close player"
        onPress={() => {
          router.back();
        }}
        style={{ top: insets.top + 8 }}
        className="absolute left-4 h-10 w-10 items-center justify-center rounded-pill bg-black/60 active:opacity-70"
      >
        <Text className="text-ink text-lg">✕</Text>
      </Pressable>
    </View>
  );
}
