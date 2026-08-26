import { Pressable, ScrollView, Text } from "react-native";
import { type FilmSort } from "@movienight/types";

/**
 * The sort options, as a row of chips.
 *
 * The same five the web catalogue offers, in the same order and with the same labels — a viewer
 * who sorts by "Most viewed" on the web should find the identical thing here. `curated` only
 * means anything inside a category, so the caller decides whether to offer it.
 */
const SORTS: ReadonlyArray<{ value: FilmSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "title_asc", label: "Title A–Z" },
  { value: "most_viewed", label: "Most viewed" },
  { value: "curated", label: "Curated" },
];

export function SortBar({
  value,
  onChange,
  includeCurated = true,
}: {
  value: FilmSort;
  onChange: (sort: FilmSort) => void;
  includeCurated?: boolean;
}) {
  const options = includeCurated ? SORTS : SORTS.filter((sort) => sort.value !== "curated");

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      className="py-3"
    >
      {options.map((sort) => {
        const active = sort.value === value;
        return (
          <Pressable
            key={sort.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              onChange(sort.value);
            }}
            className={`rounded-pill px-4 py-2 ${active ? "bg-accent" : "bg-surface-raised"}`}
          >
            <Text
              className={`text-sm font-semibold ${active ? "text-accent-ink" : "text-ink-muted"}`}
            >
              {sort.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
