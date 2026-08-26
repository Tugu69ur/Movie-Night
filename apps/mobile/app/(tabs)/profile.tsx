import { Link } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useContinueWatching, useFavorites, useWatchHistory, watchedRatio } from "@movienight/api";
import { viewerLabel } from "@movienight/format";
import { FilmRail } from "@/components/film-rail";
import { EmptyState } from "@/components/screen-state";
import { useSession } from "@/lib/session";

/**
 * The account tab: who you are, what you saved, where you stopped, what you have seen.
 *
 * Signed out is not an error state here — anonymous viewers browse and watch by design, so this
 * screen explains what an account adds rather than blocking the app behind one.
 */
export default function ProfileScreen() {
  const { viewer, loading, signOut } = useSession();

  const favorites = useFavorites(viewer?.id ?? null);
  const continueWatching = useContinueWatching(viewer?.id ?? null);
  const history = useWatchHistory(viewer?.id ?? null, 12);

  if (loading) return null;

  if (viewer === null) {
    return (
      <View className="bg-ground flex-1 justify-center gap-4 p-6">
        <Text className="text-ink text-2xl font-bold">You are browsing as a guest.</Text>
        <Text className="text-ink-muted text-base leading-6">
          Everything is free to watch without an account. Signing in remembers where you stopped and
          keeps your favourites across devices.
        </Text>
        <Link href="/login" asChild>
          <Pressable
            accessibilityRole="button"
            className="bg-accent mt-2 items-center rounded-pill px-5 py-3.5 active:opacity-80"
          >
            <Text className="text-accent-ink text-base font-semibold">Sign in</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  const resumable = continueWatching.data ?? [];
  const saved = favorites.data?.items ?? [];
  const seen = history.data ?? [];
  const nothingYet = resumable.length === 0 && saved.length === 0 && seen.length === 0;

  return (
    <ScrollView className="bg-ground flex-1" contentContainerStyle={{ paddingBottom: 32 }}>
      <View className="gap-1 px-4 pt-6">
        <Text className="text-ink-faint text-xs font-semibold uppercase tracking-[2px]">
          Signed in as
        </Text>
        <Text className="text-ink text-2xl font-bold">{viewerLabel(viewer.email)}</Text>
        {viewer.email === null ? null : (
          <Text className="text-ink-muted text-sm">{viewer.email}</Text>
        )}
      </View>

      <FilmRail
        title="Continue watching"
        films={resumable.map((item) => item.film)}
        progressFor={(film) => {
          const item = resumable.find((entry) => entry.film.id === film.id);
          return item === undefined ? undefined : (watchedRatio(item) ?? undefined);
        }}
      />

      <FilmRail
        title="Favourites"
        films={saved.map((item) => item.film)}
        href={saved.length === 0 ? undefined : "/favorites"}
      />

      <FilmRail
        title="Watch history"
        films={seen.map((item) => item.film)}
        href={seen.length === 0 ? undefined : "/history"}
      />

      {nothingYet ? (
        <EmptyState
          title="Nothing saved yet."
          body="Films you favourite or start watching show up here."
        />
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void signOut();
        }}
        className="bg-surface-raised mx-4 mt-8 items-center rounded-pill px-5 py-3.5 active:opacity-80"
      >
        <Text className="text-ink text-base font-semibold">Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}
