import { Image } from "expo-image";
import { cssInterop } from "nativewind";
import { Text, View } from "react-native";

/**
 * NativeWind only rewrites `className` into `style` for components it knows about, and
 * `expo-image`'s `Image` is not one of them — it is a third-party native view. Without this the
 * class names are dropped silently, the image resolves to zero width and height, and every
 * poster renders as empty space while the data behind it is perfectly fine.
 */
const StyledImage = cssInterop(Image, { className: "style" });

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
    <StyledImage
      source={{ uri }}
      recyclingKey={uri}
      contentFit="cover"
      transition={180}
      accessibilityIgnoresInvertColors
      alt={`${title} poster`}
      className={`bg-surface-raised overflow-hidden rounded-card ${className}`}
    />
  );
}
