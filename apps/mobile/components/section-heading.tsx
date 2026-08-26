import { Link } from "expo-router";
import type { Href } from "expo-router";
import { Text, View } from "react-native";

/** A rail or section title, optionally with a link to the full list. */
export function SectionHeading({
  title,
  href,
  actionLabel = "See all",
}: {
  title: string;
  href?: Href;
  actionLabel?: string;
}) {
  return (
    <View className="flex-row items-center justify-between px-4 pb-3 pt-6">
      <Text className="text-ink text-lg font-semibold">{title}</Text>
      {href === undefined ? null : (
        <Link href={href} className="text-accent text-sm font-semibold">
          {actionLabel}
        </Link>
      )}
    </View>
  );
}
