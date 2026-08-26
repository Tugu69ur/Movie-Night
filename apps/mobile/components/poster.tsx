import { Image } from "expo-image";
import { Text, View } from "react-native";

/**
 * A film poster, or something deliberate when there is no art.
 *
 * `expo-image` rather than RN's `Image`: it has a real disk cache and a crossfade, and a
 * catalogue that scrolls past two hundred posters is exactly where that matters. `recyclingKey`
 * is what stops a FlashList row briefly showing the previous film's poster after recycling.
 */
export function Poster({
  uri,
  title,
  className = "",
}: {
  uri: string | null;
  title: string;
  className?: string;
}) {
  if (uri === null) {
    return (
      <View
        className={`bg-surface-raised items-center justify-center overflow-hidden rounded-card px-2 ${className}`}
      >
        <Text className="text-ink-faint text-center text-xs" numberOfLines={3}>
          {title}
        </Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      recyclingKey={uri}
      contentFit="cover"
      transition={180}
      // The placeholder is the card colour, so a slow image fades in rather than flashing white.
      placeholder={{ blurhash: "L01=,^~q00Rj00WB00of00Rj00WB" }}
      accessibilityIgnoresInvertColors
      alt={`${title} poster`}
      className={`bg-surface-raised overflow-hidden rounded-card ${className}`}
    />
  );
}
