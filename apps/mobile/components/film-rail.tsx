import { FlashList } from "@shopify/flash-list";
import { View } from "react-native";
import type { FilmSummary } from "@movienight/types";
import { FilmCard } from "./film-card";
import { SectionHeading } from "./section-heading";
import type { Href } from "expo-router";

/** Poster width in a rail. Three-and-a-bit cards on a phone, which is the "there is more" cue. */
const CARD_WIDTH = 116;

/**
 * A horizontal rail of films.
 *
 * FlashList rather than ScrollView even here (CLAUDE.md): a category rail is unbounded, and the
 * home screen stacks six of them. `nestedScrollEnabled` is not needed because the axes differ —
 * the outer list scrolls vertically, each rail horizontally.
 */
export function FilmRail({
  title,
  films,
  href,
  progressFor,
}: {
  title: string;
  films: readonly FilmSummary[];
  href?: Href;
  progressFor?: (film: FilmSummary) => number | undefined;
}) {
  if (films.length === 0) return null;

  return (
    <View>
      <SectionHeading title={title} href={href} />
      <FlashList
        horizontal
        data={films}
        keyExtractor={(film) => film.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        ItemSeparatorComponent={() => <View className="w-3" />}
        renderItem={({ item }) => (
          <FilmCard film={item} width={CARD_WIDTH} progress={progressFor?.(item)} />
        )}
      />
    </View>
  );
}
