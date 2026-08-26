import { useState } from "react";
import { Dimensions, Pressable, ScrollView, Text, View } from "react-native";
import { Link } from "expo-router";
import { formatRuntime, metaLine } from "@movienight/format";
import type { FilmSummary } from "@movienight/types";
import { Poster } from "./poster";

/**
 * The featured carousel.
 *
 * A paging `ScrollView` rather than FlashList: this is three to five items that are all on
 * screen's worth of memory anyway, and paging behaviour is what `pagingEnabled` gives for free.
 * The FlashList rule is about unbounded lists.
 *
 * The dots are `accessibilityElementsHidden` and the pages carry their own labels, so a screen
 * reader hears "The Last Tram, 2025, 14 min" rather than "page 2 of 5".
 */
export function HeroCarousel({ films }: { films: readonly FilmSummary[] }) {
  const width = Dimensions.get("window").width;
  const [index, setIndex] = useState(0);

  if (films.length === 0) return null;

  return (
    <View className="gap-3">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
        }}
      >
        {films.map((film) => {
          const meta = metaLine([film.release_year, formatRuntime(film.runtime_seconds)]);
          return (
            <Link key={film.id} href={`/film/${film.slug}`} asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={meta === "" ? film.title : `${film.title}, ${meta}`}
                style={{ width }}
                className="px-4 active:opacity-80"
              >
                <View className="flex-row gap-4">
                  <Poster uri={film.poster_url} title={film.title} className="h-48 w-32" />
                  <View className="flex-1 justify-center gap-2">
                    <Text className="text-accent text-[11px] font-semibold uppercase tracking-[2px]">
                      Featured
                    </Text>
                    <Text className="text-ink text-2xl font-bold" numberOfLines={3}>
                      {film.title}
                    </Text>
                    {meta === "" ? null : <Text className="text-ink-muted text-sm">{meta}</Text>}
                    <View className="bg-accent mt-1 self-start rounded-pill px-4 py-2">
                      <Text className="text-accent-ink text-sm font-semibold">Watch</Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            </Link>
          );
        })}
      </ScrollView>

      {films.length < 2 ? null : (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="flex-row justify-center gap-1.5"
        >
          {films.map((film, dot) => (
            <View
              key={film.id}
              className={`h-1.5 rounded-pill ${dot === index ? "bg-accent w-4" : "bg-surface-hover w-1.5"}`}
            />
          ))}
        </View>
      )}
    </View>
  );
}
