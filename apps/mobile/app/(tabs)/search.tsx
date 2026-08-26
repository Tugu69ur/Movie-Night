import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useFilms } from "@movienight/api";
import { FilmGrid } from "@/components/film-grid";
import { ErrorState } from "@/components/screen-state";
import { useRecentSearches } from "@/lib/recent-searches";

/** Long enough that a stopped thumb has stopped, short enough to feel like typing. */
const DEBOUNCE_MS = 300;

/**
 * Search, debounced, over `films.search_vector`.
 *
 * The query is full-text with a `:*` prefix on the last term (§8.7), which is what makes
 * search-as-you-type work — so the debounce is about sparing the network, not about waiting for
 * a whole word.
 *
 * A term is remembered when results come back, not on every keystroke: recording "t", "tr",
 * "tra", "tram" would make the recent list a transcript of the typing.
 */
export default function SearchScreen() {
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const { recent, remember, clear } = useRecentSearches();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(term.trim());
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [term]);

  const active = debounced.length > 1;
  const films = useFilms({ search: debounced, sort: "newest", pageSize: 24 }, { enabled: active });

  useEffect(() => {
    if (active && films.data !== undefined && films.data.items.length > 0) remember(debounced);
  }, [active, films.data, debounced, remember]);

  return (
    <View className="bg-ground flex-1">
      <View className="px-4 pb-2 pt-3">
        <TextInput
          value={term}
          onChangeText={setTerm}
          placeholder="Search films"
          placeholderTextColor="#8B8B95"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Search films"
          className="bg-surface-raised text-ink rounded-card px-4 py-3 text-base"
        />
      </View>

      {active ? null : (
        <View className="px-4 pt-4">
          {recent.length === 0 ? (
            <Text className="text-ink-muted text-sm leading-5">
              Search by title, director, cast or synopsis.
            </Text>
          ) : (
            <>
              <View className="flex-row items-center justify-between pb-2">
                <Text className="text-ink-faint text-xs font-semibold uppercase tracking-[2px]">
                  Recent
                </Text>
                <Pressable accessibilityRole="button" onPress={clear}>
                  <Text className="text-accent text-sm font-semibold">Clear</Text>
                </Pressable>
              </View>
              <View className="flex-row flex-wrap gap-2">
                {recent.map((entry) => (
                  <Pressable
                    key={entry}
                    accessibilityRole="button"
                    onPress={() => {
                      setTerm(entry);
                    }}
                    className="bg-surface-raised rounded-pill px-4 py-2 active:opacity-70"
                  >
                    <Text className="text-ink-muted text-sm">{entry}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      )}

      {active && films.error !== null ? (
        <ErrorState
          error={films.error}
          onRetry={() => {
            void films.refetch();
          }}
        />
      ) : null}

      {active && films.error === null ? (
        <FilmGrid
          films={films.data?.items ?? []}
          emptyTitle={films.isPending ? "Searching…" : `Nothing matches “${debounced}”.`}
          emptyBody={films.isPending ? undefined : "Try a shorter or different term."}
        />
      ) : null}
    </View>
  );
}
