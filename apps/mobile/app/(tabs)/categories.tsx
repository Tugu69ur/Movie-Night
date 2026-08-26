import { FlashList } from "@shopify/flash-list";
import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useCategories } from "@movienight/api";
import { ErrorState, LoadingState } from "@/components/screen-state";
import { Poster } from "@/components/poster";

/** Every category, in the order the admin arranged them. */
export default function CategoriesScreen() {
  const categories = useCategories();

  if (categories.isPending) return <LoadingState label="Loading categories" />;
  if (categories.error !== null) {
    return (
      <ErrorState
        error={categories.error}
        onRetry={() => {
          void categories.refetch();
        }}
      />
    );
  }

  return (
    <FlashList
      data={categories.data ?? []}
      keyExtractor={(category) => category.id}
      contentContainerStyle={{ padding: 16 }}
      ItemSeparatorComponent={() => <View className="h-3" />}
      renderItem={({ item }) => (
        <Link href={`/category/${item.slug}`} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={item.name}
            className="bg-surface flex-row items-center gap-4 overflow-hidden rounded-card p-3 active:opacity-70"
          >
            <Poster uri={item.artwork_url} title={item.name} className="h-16 w-16" />
            <View className="flex-1 gap-1">
              <Text className="text-ink text-base font-semibold">{item.name}</Text>
              {item.description === null ? null : (
                <Text className="text-ink-muted text-xs leading-4" numberOfLines={2}>
                  {item.description}
                </Text>
              )}
            </View>
            <Text aria-hidden className="text-ink-faint text-lg">
              ›
            </Text>
          </Pressable>
        </Link>
      )}
    />
  );
}
