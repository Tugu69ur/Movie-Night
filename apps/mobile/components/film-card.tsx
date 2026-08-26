import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { formatRuntime, metaLine } from "@movienight/format";
import type { FilmSummary } from "@movienight/types";
import { Poster } from "./poster";

/**
 * One film, as a poster card.
 *
 * The whole card is the touch target, not just the title: a 2:3 poster is the thing a thumb
 * aims at. `Link` wraps a `Pressable` so the row keeps link semantics for screen readers while
 * still giving press feedback.
 */
export function FilmCard({
  film,
  width,
  progress,
}: {
  film: FilmSummary;
  /** Fixed width for rails; omit inside a grid column that already constrains it. */
  width?: number;
  /** 0–1. Draws the resume bar on a continue-watching card. */
  progress?: number;
}) {
  const meta = metaLine([film.release_year, formatRuntime(film.runtime_seconds)]);

  return (
    <Link href={`/film/${film.slug}`} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={meta === "" ? film.title : `${film.title}, ${meta}`}
        style={width === undefined ? undefined : { width }}
        className="active:opacity-70"
      >
        <View className="gap-2">
          <View className="aspect-[2/3] w-full">
            <Poster uri={film.poster_url} title={film.title} className="h-full w-full" />

            {progress === undefined ? null : (
              <View className="bg-surface-hover absolute bottom-0 left-0 right-0 h-1 overflow-hidden rounded-b-card">
                <View
                  className="bg-accent h-full"
                  style={{ width: `${Math.min(100, Math.max(2, progress * 100))}%` }}
                />
              </View>
            )}
          </View>

          <View className="gap-0.5">
            <Text className="text-ink text-sm font-semibold" numberOfLines={2}>
              {film.title}
            </Text>
            {meta === "" ? null : (
              <Text className="text-ink-faint text-xs" numberOfLines={1}>
                {meta}
              </Text>
            )}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
